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
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    hklm.open_subkey("SYSTEM\\CurrentControlSet\\Control\\MiniNT").is_ok()
}

fn is_elevated() -> bool {
    #[cfg(windows)]
    {
        // Check administrator privilege via 'net session' command
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        if let Ok(status) = Command::new("cmd")
            .args(&["/c", "net session >nul 2>&1"])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
        {
            return status.success();
        }
    }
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
                use std::os::windows::process::CommandExt;
                const CREATE_NO_WINDOW: u32 = 0x08000000;
                
                // Pass existing args plus --elevated using PowerShell array syntax
                let mut forward_args = Vec::new();
                for arg in args.iter().skip(1) {
                    forward_args.push(format!("'{}'", arg.replace('\'', "''")));
                }
                forward_args.push("'--elevated'".to_string());
                let arg_str = forward_args.join(", ");

                let ps_cmd = format!(
                    "Start-Process -FilePath '{}' -ArgumentList @({}) -Verb RunAs",
                    current_exe.to_string_lossy().replace('\'', "''"),
                    arg_str
                );

                let _ = Command::new("powershell")
                    .args(&["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps_cmd])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn();

                return false; // Exit current non-elevated process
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
