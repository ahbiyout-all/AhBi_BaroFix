fn main() {
    println!("cargo:rerun-if-changed=bin/ahbiyout_core.exe");
    println!("cargo:rerun-if-changed=admin.manifest");

    // Ensure bin/ahbiyout_core.exe exists at build time for include_bytes! macro
    let bin_dir = std::path::Path::new("bin");
    if !bin_dir.exists() {
        let _ = std::fs::create_dir_all(bin_dir);
    }

    let core_path = std::path::Path::new("bin/ahbiyout_core.exe");
    // Refresh from parent bin if available so embedded core stays up to date
    if std::path::Path::new("../bin/ahbiyout_core.exe").exists() {
        let _ = std::fs::copy("../bin/ahbiyout_core.exe", core_path);
    } else if std::path::Path::new("../ahbiyout_core.exe").exists() {
        let _ = std::fs::copy("../ahbiyout_core.exe", core_path);
    } else if !core_path.exists() {
        // Write placeholder binary bytes so compile succeeds even if C++ compilation was skipped
        let _ = std::fs::write(core_path, b"AHBIYOUT_CORE_STUB");
    }

    let windows = tauri_build::WindowsAttributes::new()
        .app_manifest(include_str!("admin.manifest"));
    let attrs = tauri_build::Attributes::new().windows_attributes(windows);
    tauri_build::try_build(attrs).expect("failed to run tauri-build");
}
