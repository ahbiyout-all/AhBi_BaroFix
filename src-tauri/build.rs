fn main() {
    // Ensure bin/ahbiyout_core.exe exists at build time for include_bytes! macro
    let bin_dir = std::path::Path::new("bin");
    if !bin_dir.exists() {
        let _ = std::fs::create_dir_all(bin_dir);
    }
    
    let core_path = std::path::Path::new("bin/ahbiyout_core.exe");
    if !core_path.exists() {
        // If precompiled binary from parent exists, copy it
        if std::path::Path::new("../bin/ahbiyout_core.exe").exists() {
            let _ = std::fs::copy("../bin/ahbiyout_core.exe", core_path);
        } else if std::path::Path::new("../ahbiyout_core.exe").exists() {
            let _ = std::fs::copy("../ahbiyout_core.exe", core_path);
        } else {
            // Write placeholder binary bytes so compile succeeds even if C++ compilation was skipped
            let _ = std::fs::write(core_path, b"AHBIYOUT_CORE_STUB");
        }
    }

    tauri_build::build()
}
