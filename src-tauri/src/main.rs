// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::env;
use std::fs::{self, File};
use std::io::Write;
use std::path::Path;
use std::process::Command;
use winreg::enums::*;
use winreg::RegKey;

fn is_winpe() -> bool {
    if Path::new("X:\\Windows\\System32\\winpe.bmp").exists() {
        return true;
    }
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    hklm.open_subkey("SYSTEM\\CurrentControlSet\\Control\\MiniNT").is_ok()
}

#[cfg(windows)]
fn to_wide_null(s: &str) -> Vec<u16> {
    use std::os::windows::ffi::OsStrExt;
    std::ffi::OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn clean_exe_path(path: &Path) -> String {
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

fn is_elevated() -> bool {
    #[cfg(windows)]
    {
        use std::ffi::c_void;
        use std::mem::size_of;
        use std::os::windows::process::CommandExt;
        use std::ptr::null_mut;

        const CREATE_NO_WINDOW: u32 = 0x08000000;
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

        if let Ok(status) = Command::new("fltmc.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .status()
        {
            return status.success();
        }
        return false;
    }
    #[cfg(not(windows))]
    true
}

fn ensure_elevation() -> bool {
    #[cfg(windows)]
    {
        if is_winpe() {
            return true; // In WinPE, process runs as SYSTEM/Administrator by default
        }

        let args: Vec<String> = env::args().collect();
        if args.iter().any(|a| a == "--elevated" || a == "--no-elevate") {
            return true;
        }

        if !is_elevated() {
            if let Ok(current_exe) = env::current_exe() {
                // Prevent inherited RunAsInvoker compatibility shims from stripping UAC elevation
                env::remove_var("__COMPAT_LAYER");

                let exe_str = clean_exe_path(&current_exe);
                let mut forward_args: Vec<String> = args
                    .iter()
                    .skip(1)
                    .filter(|a| *a != "--elevated" && *a != "--no-elevate")
                    .cloned()
                    .collect();
                forward_args.push("--elevated".to_string());
                let params_str = format_win_args(&forward_args);
                let dir_str = current_exe
                    .parent()
                    .map(clean_exe_path)
                    .unwrap_or_default();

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

                let res = unsafe {
                    ShellExecuteW(
                        0,
                        op_w.as_ptr(),
                        file_w.as_ptr(),
                        params_w.as_ptr(),
                        if dir_str.is_empty() { std::ptr::null() } else { dir_w.as_ptr() },
                        1, // SW_SHOWNORMAL
                    )
                };

                // Only exit the current process when the elevated instance actually launched (> 32).
                // If the user canceled UAC or elevation failed, allow launching in restricted mode so UI can guide retry.
                if res > 32 {
                    return false;
                }
            }
        }
    }
    true
}

fn setup_webview2_for_winpe() {
    let extract_dir = "X:\\Temp\\WebView2_Runtime";
    let zip_path = "X:\\Temp\\WebView2.zip";

    // X 드라이브에 WebView2가 없다면 압축 풀기
    if !Path::new(extract_dir).exists() {
        // X:\Temp 폴더 생성
        if let Err(e) = fs::create_dir_all(extract_dir) {
            println!("Failed to create Temp directory: {}", e);
            return;
        }

        let webview_bytes: &[u8] = &[]; // 임시 빈 배열 (실제 적용 시 삭제)

        if webview_bytes.is_empty() {
            println!("WebView2.zip is empty or not included. Skipping extraction.");
        } else {
            // 2. X 드라이브에 zip 파일 쓰기
            if let Ok(mut file) = File::create(zip_path) {
                let _ = file.write_all(webview_bytes);
            }

            // 3. 압축 해제 (zip 크레이트 사용)
            if let Ok(file) = File::open(zip_path) {
                if let Ok(mut archive) = zip::ZipArchive::new(file) {
                    let _ = archive.extract(extract_dir);
                }
            }

            // 4. 다 쓴 zip 파일 삭제
            let _ = fs::remove_file(zip_path);
        }
    }

    // 5. Tauri 프로세스에 환경 변수 설정 (실제 추출된 런타임이 존재할 때만 실행 파일 폴더 지정)
    if Path::new(extract_dir).join("msedgewebview2.exe").exists() {
        env::set_var("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER", extract_dir);
    }
    env::set_var("WEBVIEW2_USER_DATA_FOLDER", "X:\\Temp\\TauriData");
}

fn main() {
    if !ensure_elevation() {
        std::process::exit(0);
    }

    if is_winpe() {
        setup_webview2_for_winpe();
    }
    
    app_lib::run()
}
