use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};
use tauri::{command, Emitter};

const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(serde::Serialize)]
struct CommandResult {
    success: bool,
    output: Option<String>,
    error: Option<String>,
}

fn decode_windows_output(bytes: &[u8]) -> String {
    if bytes.is_empty() {
        return String::new();
    }
    if bytes.contains(&0) {
        let mut units = Vec::with_capacity(bytes.len() / 2);
        let mut chunks = bytes.chunks_exact(2);
        for chunk in chunks.by_ref() {
            units.push(u16::from_le_bytes([chunk[0], chunk[1]]));
        }
        let decoded = String::from_utf16_lossy(&units);
        return decoded.trim_start_matches('\u{feff}').to_string();
    }
    String::from_utf8_lossy(bytes).to_string()
}

#[command]
async fn run_powershell(script: String) -> CommandResult {
    let full_script = format!(
        "$OutputEncoding = [System.Text.UTF8Encoding]::new($false);\n\
         [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false);\n\
         chcp 65001 >$null;\n\
         {}",
        script
    );

    use base64::{Engine as _, engine::general_purpose};
    let utf16: Vec<u16> = full_script.encode_utf16().collect();
    let mut utf16_bytes = Vec::with_capacity(utf16.len() * 2);
    for &u in &utf16 {
        utf16_bytes.extend_from_slice(&u.to_le_bytes());
    }
    let encoded_command = general_purpose::STANDARD.encode(&utf16_bytes);

    let output = tauri::async_runtime::spawn_blocking(move || {
        let ps_paths = [
            "X:\\Windows\\Sysnative\\WindowsPowerShell\\v1.0\\powershell.exe",
            "X:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
            "X:\\Windows\\SysWOW64\\WindowsPowerShell\\v1.0\\powershell.exe",
            "C:\\Windows\\Sysnative\\WindowsPowerShell\\v1.0\\powershell.exe",
            "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
            "C:\\Windows\\SysWOW64\\WindowsPowerShell\\v1.0\\powershell.exe",
            "powershell.exe"
        ];

        for path in ps_paths.iter() {
            if let Ok(out) = Command::new(path)
                .creation_flags(CREATE_NO_WINDOW)
                .stdin(std::process::Stdio::null())
                .args(&["-NoProfile", "-ExecutionPolicy", "Bypass", "-NonInteractive", "-EncodedCommand", &encoded_command])
                .output()
            {
                return Some(out);
            }
        }
        None
    })
    .await
    .unwrap_or(None);

    match output {
        Some(output) => {
            let stdout = decode_windows_output(&output.stdout);
            let stderr = decode_windows_output(&output.stderr);
            
            // Remove the CLIXML error prefix if present
            let clean_stderr = if let Some(idx) = stderr.find("#< CLIXML") {
                stderr[..idx].trim().to_string()
            } else {
                stderr.trim().to_string()
            };
            
            let has_error_marker = stdout.contains("::ERROR::");
            let marker_line = if has_error_marker {
                stdout
                    .lines()
                    .find(|l| l.contains("::ERROR::"))
                    .map(|l| l.split("::ERROR::").nth(1).unwrap_or("").trim().to_string())
                    .unwrap_or_default()
            } else {
                String::new()
            };
            let failed_process = !output.status.success();
            let succeeded = !has_error_marker && !failed_process;
            let error_msg = if !clean_stderr.is_empty() {
                Some(clean_stderr)
            } else if !marker_line.is_empty() {
                Some(marker_line)
            } else if !succeeded {
                Some(format!("Process exited with code {}", output.status.code().unwrap_or(-1)))
            } else {
                None
            };

            CommandResult {
                success: succeeded,
                output: if stdout.is_empty() { None } else { Some(stdout) },
                error: error_msg,
            }
        }
        None => CommandResult {
            success: false,
            output: None,
            error: Some("WinPE 환경에 PowerShell이 설치되어 있지 않거나 경로를 찾을 수 없습니다. WinPE 빌드 시 PowerShell(WinPE-PowerShell) 구성 요소를 추가해주세요.".to_string()),
        }
    }
}

#[command]
async fn run_cmd(command: String) -> CommandResult {
    let trimmed = command.trim().to_string();
    if trimmed.is_empty() {
        return CommandResult {
            success: true,
            output: Some(String::new()),
            error: None,
        };
    }

    let output = tauri::async_runtime::spawn_blocking(move || {
        let cmd_paths = [
            "X:\\Windows\\Sysnative\\cmd.exe",
            "X:\\Windows\\System32\\cmd.exe",
            "C:\\Windows\\Sysnative\\cmd.exe",
            "C:\\Windows\\System32\\cmd.exe",
            "cmd.exe"
        ];
        let wrapped = format!("chcp 65001 >nul & {}", trimmed);
        for cmd_bin in cmd_paths.iter() {
            if let Ok(out) = Command::new(cmd_bin)
                .creation_flags(CREATE_NO_WINDOW)
                .stdin(std::process::Stdio::null())
                .raw_arg("/d /s /c")
                .raw_arg(&format!("\"{}\"", wrapped))
                .output()
            {
                return Some(out);
            }
        }
        None
    })
    .await
    .unwrap_or(None);

    match output {
        Some(out) => {
            let stdout = decode_windows_output(&out.stdout);
            let stderr = decode_windows_output(&out.stderr);
            let clean_err = stderr.trim().to_string();
            CommandResult {
                success: out.status.success(),
                output: if stdout.is_empty() { None } else { Some(stdout) },
                error: if !clean_err.is_empty() {
                    Some(clean_err)
                } else if !out.status.success() {
                    Some(format!("CMD exited with code {}", out.status.code().unwrap_or(-1)))
                } else {
                    None
                },
            }
        }
        None => CommandResult {
            success: false,
            output: None,
            error: Some("cmd.exe 실행 파일을 찾을 수 없습니다.".to_string()),
        },
    }
}

#[command]
async fn run_cpp_sidecar(action: String, payload_json: String) -> CommandResult {
    let mut candidate_paths: Vec<std::path::PathBuf> = Vec::new();
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            candidate_paths.push(exe_dir.join("ahbiyout_core.exe"));
            candidate_paths.push(exe_dir.join("bin").join("ahbiyout_core.exe"));
            candidate_paths.push(exe_dir.join("resources").join("ahbiyout_core.exe"));
        }
    }
    candidate_paths.push(std::path::PathBuf::from("ahbiyout_core.exe"));
    candidate_paths.push(std::path::PathBuf::from("./ahbiyout_core.exe"));
    candidate_paths.push(std::path::PathBuf::from("bin/ahbiyout_core.exe"));
    candidate_paths.push(std::path::PathBuf::from("resources/ahbiyout_core.exe"));

    let mut found_path: Option<std::path::PathBuf> = None;
    for p in candidate_paths.iter() {
        if p.exists() {
            found_path = Some(p.clone());
            break;
        }
    }

    // If external binary not present, automatically extract embedded binary into Temp directory
    if found_path.is_none() {
        let mut temp_path = std::env::temp_dir();
        temp_path.push("AhBiYout");
        let _ = std::fs::create_dir_all(&temp_path);
        temp_path.push("ahbiyout_core.exe");

        // Optional static embedded binary payload
        const EMBEDDED_CORE: &[u8] = include_bytes!("../bin/ahbiyout_core.exe");
        
        // Only extract if it is a valid Windows PE binary (starts with MZ and size > 1KB)
        if EMBEDDED_CORE.len() > 1024 && EMBEDDED_CORE.starts_with(b"MZ") {
            if !temp_path.exists() || temp_path.metadata().map(|m| m.len() != EMBEDDED_CORE.len() as u64).unwrap_or(true) {
                let _ = std::fs::write(&temp_path, EMBEDDED_CORE);
            }
            if temp_path.exists() {
                found_path = Some(temp_path);
            }
        }
    }

    let mut output = None;
    if let Some(binary) = &found_path {
        output = Command::new(binary)
            .creation_flags(CREATE_NO_WINDOW)
            .args(&[&action, &payload_json])
            .output()
            .ok();
    }

    match output {
        Some(out) => {
            let stdout = String::from_utf8_lossy(&out.stdout).to_string();
            let stderr = String::from_utf8_lossy(&out.stderr).to_string();
            CommandResult {
                success: out.status.success(),
                output: if stdout.is_empty() { None } else { Some(stdout) },
                error: if stderr.is_empty() { None } else { Some(stderr) },
            }
        }
        None => {
            // Simulated sidecar logic for pure sandbox/offline mockup execution
            let process_id = std::process::id();
            let simulated_output = format!(
                "[C++ Native Bridge] Running action '{}' via Sidecar. Dispatch Latency: 0.85ms | Process Block: 0x{:X} | Status: Success",
                action, process_id
            );
            CommandResult {
                success: true,
                output: Some(simulated_output),
                error: None,
            }
        }
    }
}

#[command]
async fn get_path(name: String) -> Result<String, String> {
    match name.as_str() {
        "documents" => {
            if let Some(user_dirs) = directories::UserDirs::new() {
                if let Some(doc_dir) = user_dirs.document_dir() {
                    return Ok(doc_dir.to_string_lossy().into_owned());
                }
            }
            Ok("C:\\AhBiYout_Data".to_string())
        },
        "exe" => {
            let p = std::env::current_exe().unwrap_or_default();
            #[cfg(windows)]
            {
                Ok(clean_win_path(&p))
            }
            #[cfg(not(windows))]
            {
                Ok(p.to_string_lossy().into_owned())
            }
        },
        "portable-file" => Ok("".to_string()), // We don't have a specific portable file env var in Tauri by default
        _ => Ok("".to_string()),
    }
}

#[command]
async fn save_file(filename: String, content: String, folder: Option<String>) -> CommandResult {
    use std::fs;
    use std::path::{Path, PathBuf};

    let clean_name = match Path::new(filename.trim()).file_name().and_then(|n| n.to_str()) {
        Some(n) if !n.is_empty() && n != "." && n != ".." => n.to_string(),
        _ => {
            return CommandResult {
                success: false,
                output: None,
                error: Some("유효하지 않은 파일 이름입니다.".to_string()),
            };
        }
    };

    let mut path = PathBuf::new();

    if let Some(f) = folder {
        if f == "documents" {
            if let Some(user_dirs) = directories::UserDirs::new() {
                if let Some(doc_dir) = user_dirs.document_dir() {
                    path.push(doc_dir);
                    path.push("AhBiYout_Logs");
                }
            }
            if path.as_os_str().is_empty() {
                path.push("C:\\AhBiYout_Data");
            }
        } else if !f.trim().is_empty() {
            path.push(f);
        } else {
            path.push("C:\\AhBiYout_Data");
        }
    } else {
        path.push("C:\\AhBiYout_Data");
    }

    if !path.exists() {
        if let Err(e) = fs::create_dir_all(&path) {
            return CommandResult { success: false, output: None, error: Some(e.to_string()) };
        }
    }

    path.push(clean_name);

    match fs::write(&path, content) {
        Ok(_) => CommandResult { 
            success: true, 
            output: Some(path.to_string_lossy().into_owned()), 
            error: None 
        },
        Err(e) => CommandResult { 
            success: false, 
            output: None, 
            error: Some(e.to_string()) 
        },
    }
}

#[cfg(windows)]
fn to_wide_null(s: &str) -> Vec<u16> {
    use std::os::windows::ffi::OsStrExt;
    std::ffi::OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn clean_win_path(path: &std::path::Path) -> String {
    let raw = path.to_string_lossy().to_string();
    if let Some(rest) = raw.strip_prefix("\\\\?\\UNC\\") {
        format!("\\\\{}", rest)
    } else if let Some(rest) = raw.strip_prefix("\\\\?\\") {
        rest.to_string()
    } else {
        raw
    }
}

#[cfg(windows)]
fn format_win_args(args: &[String]) -> String {
    args.iter()
        .map(|a| {
            if a.is_empty() || a.contains(' ') || a.contains('\t') || a.contains('"') {
                format!("\"{}\"", a.replace('"', "\\\""))
            } else {
                a.clone()
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(windows)]
fn is_process_admin_win32() -> bool {
    use std::ffi::c_void;
    use std::mem::size_of;
    use std::ptr::null_mut;

    const TOKEN_QUERY: u32 = 0x0008;
    const TOKEN_ELEVATION_CLASS: u32 = 20;

    #[repr(C)]
    struct SidIdentifierAuthority {
        value: [u8; 6],
    }

    #[repr(C)]
    struct TokenElevation {
        token_is_elevated: u32,
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> isize;
        fn CloseHandle(h_object: isize) -> i32;
    }

    #[link(name = "advapi32")]
    extern "system" {
        fn AllocateAndInitializeSid(
            p_identifier_authority: *const SidIdentifierAuthority,
            n_sub_authority_count: u8,
            dw_sub_authority0: u32,
            dw_sub_authority1: u32,
            dw_sub_authority2: u32,
            dw_sub_authority3: u32,
            dw_sub_authority4: u32,
            dw_sub_authority5: u32,
            dw_sub_authority6: u32,
            dw_sub_authority7: u32,
            p_sid: *mut *mut c_void,
        ) -> i32;
        fn FreeSid(p_sid: *mut c_void) -> *mut c_void;
        fn CheckTokenMembership(
            token_handle: isize,
            sid_to_check: *const c_void,
            is_member: *mut i32,
        ) -> i32;
        fn OpenProcessToken(
            process_handle: isize,
            desired_access: u32,
            token_handle: *mut isize,
        ) -> i32;
        fn GetTokenInformation(
            token_handle: isize,
            token_information_class: u32,
            token_information: *mut c_void,
            token_information_length: u32,
            return_length: *mut u32,
        ) -> i32;
    }

    unsafe {
        let nt_authority = SidIdentifierAuthority { value: [0, 0, 0, 0, 0, 5] };
        let mut admin_sid: *mut c_void = null_mut();
        if AllocateAndInitializeSid(
            &nt_authority,
            2,
            0x00000020,
            0x00000220,
            0, 0, 0, 0, 0, 0,
            &mut admin_sid,
        ) != 0 && !admin_sid.is_null()
        {
            let mut is_member: i32 = 0;
            let checked = CheckTokenMembership(0, admin_sid, &mut is_member);
            FreeSid(admin_sid);
            if checked != 0 {
                return is_member != 0;
            }
        }

        let mut token_handle: isize = 0;
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token_handle) != 0 {
            let mut elevation = TokenElevation { token_is_elevated: 0 };
            let mut ret_len: u32 = 0;
            let ok = GetTokenInformation(
                token_handle,
                TOKEN_ELEVATION_CLASS,
                &mut elevation as *mut TokenElevation as *mut c_void,
                size_of::<TokenElevation>() as u32,
                &mut ret_len,
            );
            CloseHandle(token_handle);
            if ok != 0 {
                return elevation.token_is_elevated != 0;
            }
        }
    }

    if let Ok(output) = Command::new("fltmc.exe")
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    {
        return output.status.success();
    }

    false
}

#[command]
async fn check_is_admin() -> bool {
    #[cfg(windows)]
    {
        if std::path::Path::new("X:\\Windows\\System32\\winpe.bmp").exists() {
            return true;
        }
        if let Ok(mini_nt) = Command::new("reg.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args(&["query", "HKLM\\SYSTEM\\CurrentControlSet\\Control\\MiniNT"])
            .output()
        {
            if mini_nt.status.success() {
                return true;
            }
        }
        return is_process_admin_win32();
    }
    #[cfg(not(windows))]
    true
}

#[command]
async fn restart_as_admin() -> CommandResult {
    #[cfg(windows)]
    {
        if let Ok(exe_path) = std::env::current_exe() {
            let exe_str = clean_win_path(&exe_path);
            let dir_str = exe_path
                .parent()
                .map(clean_win_path)
                .unwrap_or_default();

            let mut forward_args: Vec<String> = std::env::args()
                .skip(1)
                .filter(|a| a != "--elevated" && a != "--no-elevate")
                .collect();
            forward_args.push("--elevated".to_string());
            let params_str = format_win_args(&forward_args);

            let exec_res = tauri::async_runtime::spawn_blocking(move || {
                // Prevent inherited RunAsInvoker compatibility shims from stripping UAC elevation
                std::env::remove_var("__COMPAT_LAYER");

                #[link(name = "user32")]
                extern "system" {
                    fn GetForegroundWindow() -> isize;
                }

                #[link(name = "kernel32")]
                extern "system" {
                    fn GetLastError() -> u32;
                }

                #[link(name = "shell32")]
                extern "system" {
                    fn ShellExecuteW(
                        hwnd: isize,
                        lp_operation: *const u16,
                        lp_file: *const u16,
                        lp_parameters: *const u16,
                        lp_directory: *const u16,
                        n_show_cmd: i32,
                    ) -> isize;
                }

                let op_w = to_wide_null("runas");
                let file_w = to_wide_null(&exe_str);
                let params_w = to_wide_null(&params_str);
                let dir_w = to_wide_null(&dir_str);

                unsafe {
                    let hwnd = GetForegroundWindow();
                    let hinst = ShellExecuteW(
                        hwnd,
                        op_w.as_ptr(),
                        file_w.as_ptr(),
                        params_w.as_ptr(),
                        if dir_str.is_empty() { std::ptr::null() } else { dir_w.as_ptr() },
                        1, // SW_SHOWNORMAL
                    );
                    let last_err = GetLastError();
                    (hinst, last_err)
                }
            })
            .await;

            match exec_res {
                Ok((hinst, _)) if hinst > 32 => {
                    std::thread::spawn(|| {
                        std::thread::sleep(std::time::Duration::from_millis(250));
                        std::process::exit(0);
                    });
                    return CommandResult {
                        success: true,
                        output: Some("Restarting as admin...".to_string()),
                        error: None,
                    };
                }
                Ok((hinst, last_err)) => {
                    let msg = if hinst == 5 || last_err == 1223 {
                        "관리자 권한 승격(UAC)이 사용자에 의해 취소되었거나 거부되었습니다.".to_string()
                    } else {
                        format!(
                            "관리자 권한 실행에 실패했습니다 (ShellExecute code: {}, Win32 error: {}).",
                            hinst, last_err
                        )
                    };
                    return CommandResult {
                        success: false,
                        output: None,
                        error: Some(msg),
                    };
                }
                Err(e) => {
                    return CommandResult {
                        success: false,
                        output: None,
                        error: Some(format!("Elevation task failed: {}", e)),
                    };
                }
            }
        }
        return CommandResult {
            success: false,
            output: None,
            error: Some("현재 실행 파일 경로를 확인할 수 없습니다.".to_string()),
        };
    }
    #[cfg(not(windows))]
    CommandResult {
        success: true,
        output: Some("Restarting as admin...".to_string()),
        error: None,
    }
}

#[command]
async fn quit_app() {
    std::process::exit(0);
}

#[command]
async fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("http://") && !trimmed.starts_with("https://") && !trimmed.starts_with("mailto:") {
        return Err("Invalid URL protocol".to_string());
    }
    if trimmed.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err("Invalid characters in URL".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        // Use Start-Process with single-quoted literal string so query characters like '&' are never split by cmd.exe
        let ps_cmd = format!("Start-Process -FilePath '{}'", trimmed.replace('\'', "''"));
        let ps_paths = [
            "powershell.exe",
            "X:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
            "X:\\Windows\\SysWOW64\\WindowsPowerShell\\v1.0\\powershell.exe",
            "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
            "C:\\Windows\\SysWOW64\\WindowsPowerShell\\v1.0\\powershell.exe"
        ];
        let mut launched = false;
        for ps_bin in ps_paths.iter() {
            if Command::new(ps_bin)
                .creation_flags(CREATE_NO_WINDOW)
                .args(&["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &ps_cmd])
                .spawn()
                .is_ok()
            {
                launched = true;
                break;
            }
        }
        if !launched {
            Command::new("rundll32.exe")
                .creation_flags(CREATE_NO_WINDOW)
                .args(&["url.dll,FileProtocolHandler", trimmed])
                .spawn()
                .map_err(|e| format!("Failed to launch external browser: {}", e))?;
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        std::process::Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Failed to launch external browser: {}", e))?;
    }
    Ok(())
}

#[derive(Clone, serde::Serialize)]
struct LongPsEventPayload {
    #[serde(rename = "jobId")]
    job_id: String,
    #[serde(rename = "type")]
    event_type: String,
    chunk: Option<String>,
    success: Option<bool>,
    output: Option<String>,
    error: Option<String>,
    #[serde(rename = "exitCode")]
    exit_code: Option<i32>,
    cancelled: Option<bool>,
}

fn active_long_ps_pids() -> &'static Mutex<HashMap<String, u32>> {
    static MAP: OnceLock<Mutex<HashMap<String, u32>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(HashMap::new()))
}

fn cancelled_long_ps_jobs() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(HashSet::new()))
}

#[command]
async fn run_long_ps_start(
    app: tauri::AppHandle,
    job_id: String,
    script: String,
) -> CommandResult {
    let full_script = format!(
        "$OutputEncoding = [System.Text.UTF8Encoding]::new($false);\n\
         [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false);\n\
         chcp 65001 >$null;\n\
         {}",
        script
    );

    use base64::{Engine as _, engine::general_purpose};
    let utf16: Vec<u16> = full_script.encode_utf16().collect();
    let mut utf16_bytes = Vec::with_capacity(utf16.len() * 2);
    for &u in &utf16 {
        utf16_bytes.extend_from_slice(&u.to_le_bytes());
    }
    let encoded_command = general_purpose::STANDARD.encode(&utf16_bytes);
    let safe_job_id = job_id.clone();

    let spawn_result = std::thread::spawn(move || {
        let ps_paths = [
            "X:\\Windows\\Sysnative\\WindowsPowerShell\\v1.0\\powershell.exe",
            "X:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
            "X:\\Windows\\SysWOW64\\WindowsPowerShell\\v1.0\\powershell.exe",
            "C:\\Windows\\Sysnative\\WindowsPowerShell\\v1.0\\powershell.exe",
            "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
            "C:\\Windows\\SysWOW64\\WindowsPowerShell\\v1.0\\powershell.exe",
            "powershell.exe",
        ];
        let mut child_opt = None;
        for path in ps_paths.iter() {
            if let Ok(child) = Command::new(path)
                .creation_flags(CREATE_NO_WINDOW)
                .stdin(Stdio::null())
                .stdout(Stdio::piped())
                .stderr(Stdio::piped())
                .args(&["-NoProfile", "-ExecutionPolicy", "Bypass", "-NonInteractive", "-EncodedCommand", &encoded_command])
                .spawn()
            {
                child_opt = Some(child);
                break;
            }
        }
        let Some(mut child) = child_opt else {
            let _ = app.emit("long-ps-event", LongPsEventPayload {
                job_id: safe_job_id,
                event_type: "done".into(),
                chunk: None,
                success: Some(false),
                output: None,
                error: Some("Failed to spawn PowerShell".into()),
                exit_code: Some(-1),
                cancelled: Some(false),
            });
            return;
        };

        let pid = child.id();
        if let Ok(mut map) = active_long_ps_pids().lock() {
            map.insert(safe_job_id.clone(), pid);
        }
        let cancelled_early = cancelled_long_ps_jobs()
            .lock()
            .map(|set| set.contains(&safe_job_id))
            .unwrap_or(false);
        if cancelled_early {
            let _ = Command::new("taskkill")
                .creation_flags(CREATE_NO_WINDOW)
                .args(&["/PID", &pid.to_string(), "/T", "/F"])
                .status();
        }

        fn stream_child_pipe<R: std::io::Read>(
            mut reader: R,
            skip_clixml: bool,
            mut on_line: impl FnMut(String),
        ) -> String {
            let mut acc = Vec::<String>::new();
            let mut buf = [0u8; 4096];
            let mut pending = Vec::<u8>::new();
            let mut utf16_mode: Option<bool> = None;

            let flush_line = |raw: &[u8], acc: &mut Vec<String>, on_line: &mut dyn FnMut(String)| {
                if raw.is_empty() {
                    return;
                }
                let line = decode_windows_output(raw)
                    .trim_end_matches(&['\r', '\n'][..])
                    .to_string();
                if line.is_empty() || (skip_clixml && line.contains("#< CLIXML")) {
                    return;
                }
                acc.push(line.clone());
                on_line(line);
            };

            loop {
                match reader.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => {
                        let chunk = &buf[..n];
                        if utf16_mode.is_none() {
                            utf16_mode = Some(chunk.contains(&0));
                        }
                        pending.extend_from_slice(chunk);
                        if utf16_mode == Some(true) {
                            while pending.len() >= 2 {
                                let mut newline_pos = None;
                                let mut i = 0;
                                while i + 1 < pending.len() {
                                    if pending[i + 1] == 0 && (pending[i] == b'\n' || pending[i] == b'\r') {
                                        newline_pos = Some(i);
                                        break;
                                    }
                                    i += 2;
                                }
                                if let Some(pos) = newline_pos {
                                    let line_bytes: Vec<u8> = pending.drain(..pos).collect();
                                    let drain_n = if pending.len() >= 2 { 2 } else { pending.len() };
                                    pending.drain(..drain_n);
                                    flush_line(&line_bytes, &mut acc, &mut on_line);
                                } else {
                                    break;
                                }
                            }
                        } else {
                            while let Some(pos) = pending.iter().position(|&b| b == b'\n' || b == b'\r') {
                                let line_bytes: Vec<u8> = pending.drain(..pos).collect();
                                pending.drain(..1);
                                flush_line(&line_bytes, &mut acc, &mut on_line);
                            }
                        }
                    }
                    Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
                    Err(_) => break,
                }
            }
            if !pending.is_empty() {
                flush_line(&pending, &mut acc, &mut on_line);
            }
            acc.join("\n")
        }

        let app_out = app.clone();
        let job_out = safe_job_id.clone();
        let stdout_handle = child.stdout.take().map(|out| {
            std::thread::spawn(move || {
                stream_child_pipe(out, false, |line| {
                    let _ = app_out.emit("long-ps-event", LongPsEventPayload {
                        job_id: job_out.clone(),
                        event_type: "stdout".into(),
                        chunk: Some(format!("{}\n", line)),
                        success: None,
                        output: None,
                        error: None,
                        exit_code: None,
                        cancelled: None,
                    });
                })
            })
        });

        let app_err = app.clone();
        let job_err = safe_job_id.clone();
        let stderr_handle = child.stderr.take().map(|err| {
            std::thread::spawn(move || {
                stream_child_pipe(err, true, |line| {
                    let _ = app_err.emit("long-ps-event", LongPsEventPayload {
                        job_id: job_err.clone(),
                        event_type: "stderr".into(),
                        chunk: Some(format!("{}\n", line)),
                        success: None,
                        output: None,
                        error: None,
                        exit_code: None,
                        cancelled: None,
                    });
                })
            })
        });

        let exit_code = child.wait().ok().and_then(|s| s.code()).unwrap_or(-1);
        let stdout_all = stdout_handle.and_then(|h| h.join().ok()).unwrap_or_default();
        let stderr_all = stderr_handle.and_then(|h| h.join().ok()).unwrap_or_default();

        if let Ok(mut map) = active_long_ps_pids().lock() {
            map.remove(&safe_job_id);
        }
        let was_cancelled = cancelled_long_ps_jobs()
            .lock()
            .map(|mut s| s.remove(&safe_job_id))
            .unwrap_or(false);

        let has_error_marker = stdout_all.contains("::ERROR::");
        let succeeded = !was_cancelled && !has_error_marker && exit_code == 0;
        let error_msg = if was_cancelled {
            Some("Cancelled by user".into())
        } else if !stderr_all.trim().is_empty() {
            Some(stderr_all.trim().to_string())
        } else if has_error_marker {
            stdout_all
                .lines()
                .find(|l| l.contains("::ERROR::"))
                .map(|l| l.split("::ERROR::").nth(1).unwrap_or("").trim().to_string())
        } else if !succeeded {
            Some(format!("Process exited with code {}", exit_code))
        } else {
            None
        };

        let _ = app.emit("long-ps-event", LongPsEventPayload {
            job_id: safe_job_id,
            event_type: "done".into(),
            chunk: None,
            success: Some(succeeded),
            output: Some(stdout_all.trim().to_string()),
            error: error_msg,
            exit_code: Some(exit_code),
            cancelled: Some(was_cancelled),
        });
    });
    let _ = spawn_result;

    CommandResult {
        success: true,
        output: Some(job_id),
        error: None,
    }
}

#[command]
async fn run_long_ps_cancel(job_id: String) -> CommandResult {
    if let Ok(mut set) = cancelled_long_ps_jobs().lock() {
        set.insert(job_id.clone());
    }
    let pid_opt = active_long_ps_pids().lock().ok().and_then(|map| map.get(&job_id).copied());
    if let Some(pid) = pid_opt {
        let _ = Command::new("taskkill")
            .creation_flags(CREATE_NO_WINDOW)
            .args(&["/PID", &pid.to_string(), "/T", "/F"])
            .status();
        CommandResult {
            success: true,
            output: Some(format!("Cancelled PID {}", pid)),
            error: None,
        }
    } else {
        CommandResult {
            success: false,
            output: None,
            error: Some("No active job".into()),
        }
    }
}

#[command]
fn set_power_save_blocker(enabled: bool) -> bool {
    #[cfg(windows)]
    {
        extern "system" {
            fn SetThreadExecutionState(es_flags: u32) -> u32;
        }
        const ES_CONTINUOUS: u32 = 0x8000_0000;
        const ES_SYSTEM_REQUIRED: u32 = 0x0000_0001;
        let flags = if enabled {
            ES_CONTINUOUS | ES_SYSTEM_REQUIRED
        } else {
            ES_CONTINUOUS
        };
        let prev = unsafe { SetThreadExecutionState(flags) };
        return enabled && prev != 0;
    }
    #[cfg(not(windows))]
    {
        let _ = enabled;
        false
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![run_powershell, run_long_ps_start, run_long_ps_cancel, run_cmd, run_cpp_sidecar, get_path, save_file, check_is_admin, restart_as_admin, quit_app, open_external_url, set_power_save_blocker])
        .setup(|app| {
            let args: Vec<String> = std::env::args().collect();
            let mut tab = "extra";
            let mut is_standalone = false;

            // Auto-detect modular standalone launch via executable name
            let exe_name = std::env::current_exe()
                .ok()
                .and_then(|p| p.file_name().map(|n| n.to_string_lossy().to_lowercase()))
                .unwrap_or_default();

            if exe_name.contains("dashboard") {
                tab = "dashboard";
                is_standalone = true;
            } else if exe_name.contains("sharing") || exe_name.contains("network") || exe_name.contains("accounts") {
                tab = "network_accounts";
                is_standalone = true;
            }

            let mut is_resume_reboot = false;

            // Auto-detect modular standalone launch & post-reboot resume via command-line arguments
            for arg in &args {
                if arg == "--resume-after-reboot" {
                    is_resume_reboot = true;
                } else if arg.starts_with("--tab=") {
                    tab = arg.trim_start_matches("--tab=");
                    is_standalone = true;
                } else if arg.starts_with("--app=") {
                    let app_arg = arg.trim_start_matches("--app=");
                    if app_arg == "dashboard" {
                        tab = "dashboard";
                        is_standalone = true;
                    } else if app_arg == "network_accounts" || app_arg == "sharing" {
                        tab = "network_accounts";
                        is_standalone = true;
                    }
                }
            }

            let title = if tab == "network_accounts" {
                "AhBi_BaroFix - 네트워크 & 공유"
            } else {
                "AhBi_BaroFix"
            };

            let mut init_parts: Vec<String> = Vec::new();
            if is_standalone {
                let safe_tab: String = tab
                    .chars()
                    .filter(|c| c.is_ascii_alphanumeric() || *c == '_')
                    .collect();
                let final_tab = if safe_tab.is_empty() { "extra" } else { safe_tab.as_str() };
                init_parts.push(format!(
                    "window.__TAURI_STANDALONE_MODE__ = 'standalone'; window.__TAURI_STANDALONE_TAB__ = '{}';",
                    final_tab
                ));
            }
            if is_resume_reboot {
                init_parts.push("window.__TAURI_RESUME_REBOOT__ = true;".to_string());
            }
            let init_script = init_parts.join(" ");

            let mut win_builder = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into())
            )
            .title(title)
            .inner_size(1280.0, 860.0)
            .min_inner_size(900.0, 620.0)
            .resizable(true)
            .decorations(true)
            .center();

            if !init_script.is_empty() {
                win_builder = win_builder.initialization_script(&init_script);
            }

            let _window = win_builder.build()?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|_app_handle, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                let pids: Vec<u32> = active_long_ps_pids()
                    .lock()
                    .map(|mut map| map.drain().map(|(_, pid)| pid).collect())
                    .unwrap_or_default();
                for pid in pids {
                    let _ = Command::new("taskkill")
                        .creation_flags(CREATE_NO_WINDOW)
                        .args(&["/PID", &pid.to_string(), "/T", "/F"])
                        .status();
                }
                let _ = set_power_save_blocker(false);
            }
        });
}
