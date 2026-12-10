; AhBiYout Helper - Custom NSIS Installation Script (v0.3.0)
; Configures installer details, directory architecture (modules, bin, Logs, Backups), and desktop shortcuts

!macro customHeader
  ; Force NSIS installer to show detailed file extraction and folder creation
  ShowInstDetails show
  ShowUnInstDetails show
!macroend

!macro customInstall
  DetailPrint "============================================================"
  DetailPrint "  AHBIYOUT HELPER - SYSTEM INSTALLATION & MODULE EXTRACTION"
  DetailPrint "============================================================"
  DetailPrint "Target Installation Folder: $INSTDIR"
  
  ; 1. Create directory architecture
  DetailPrint "[1/5] Creating directory architecture..."
  CreateDirectory "$INSTDIR\modules"
  DetailPrint "  -> Created Folder: $INSTDIR\modules"
  CreateDirectory "$INSTDIR\bin"
  DetailPrint "  -> Created Folder: $INSTDIR\bin"
  CreateDirectory "$INSTDIR\Logs"
  DetailPrint "  -> Created Folder: $INSTDIR\Logs"
  CreateDirectory "$INSTDIR\Backups"
  DetailPrint "  -> Created Folder: $INSTDIR\Backups"
  
  ; 2. Ensure main binary exists under both naming conventions (AhBiYoutHelper.exe and AhBiYout-Helper.exe)
  DetailPrint "[2/5] Verifying Main Control Process..."
  IfFileExists "$INSTDIR\AhBiYout-Helper.exe" 0 +3
    IfFileExists "$INSTDIR\AhBiYoutHelper.exe" +2 0
      CopyFiles /SILENT "$INSTDIR\AhBiYout-Helper.exe" "$INSTDIR\AhBiYoutHelper.exe"
      
  IfFileExists "$INSTDIR\AhBiYoutHelper.exe" 0 +3
    IfFileExists "$INSTDIR\AhBiYout-Helper.exe" +2 0
      CopyFiles /SILENT "$INSTDIR\AhBiYoutHelper.exe" "$INSTDIR\AhBiYout-Helper.exe"

  ; Determine source executable path
  StrCpy $0 "$INSTDIR\AhBiYoutHelper.exe"
  IfFileExists $0 have_source 0
  StrCpy $0 "$INSTDIR\AhBiYout-Helper.exe"
  IfFileExists $0 have_source 0
  StrCpy $0 "$INSTDIR\${APP_EXECUTABLE_FILENAME}"

have_source:
  DetailPrint "  -> Main Source Binary: $0"

  ; 3. Extract / deploy AhBiYout_AllInOne.exe standalone master suite into modules folder
  DetailPrint "[3/5] Deploying AhBiYout_AllInOne.exe into modules..."
  
  IfFileExists "$INSTDIR\modules\AhBiYout_AllInOne.exe" +2 0
    CopyFiles /SILENT $0 "$INSTDIR\modules\AhBiYout_AllInOne.exe"
  DetailPrint "  -> Module (All-in-One): $INSTDIR\modules\AhBiYout_AllInOne.exe"

  ; 4. Deploy C++ Native Sidecar Core into bin folder
  DetailPrint "[4/5] Linking Native C++ Core Sidecar..."
  IfFileExists "$INSTDIR\ahbiyout_core.exe" 0 +3
    CopyFiles /SILENT "$INSTDIR\ahbiyout_core.exe" "$INSTDIR\bin\ahbiyout_core.exe"
    Delete "$INSTDIR\ahbiyout_core.exe"
    
  DetailPrint "  -> Core Binary: $INSTDIR\bin\ahbiyout_core.exe"

  ; 5. Create Desktop and Start Menu Shortcuts
  DetailPrint "[5/5] Creating Desktop & Start Menu Shortcuts..."
  CreateShortCut "$DESKTOP\AhBiYout Helper.lnk" "$0" "" "$0" 0
  DetailPrint "  -> Desktop Shortcut Created: $DESKTOP\AhBiYout Helper.lnk"

  ; Start Menu folder with main app and All-in-One suite
  CreateDirectory "$SMPROGRAMS\AhBiYout Helper"
  CreateShortCut "$SMPROGRAMS\AhBiYout Helper\AhBiYout Helper.lnk" "$0"
  CreateShortCut "$SMPROGRAMS\AhBiYout Helper\AhBiYout All-in-One Suite.lnk" "$INSTDIR\modules\AhBiYout_AllInOne.exe"
  DetailPrint "  -> Start Menu Shortcuts Configured"

  DetailPrint "============================================================"
  DetailPrint "  [SUCCESS] All files and modules installed to $INSTDIR"
  DetailPrint "============================================================"
!macroend

!macro customUnInstall
  DetailPrint "Removing AhBiYout Helper Shortcuts and Modules..."
  Delete "$DESKTOP\AhBiYout Helper.lnk"
  RMDir /r "$SMPROGRAMS\AhBiYout Helper"
  RMDir /r "$INSTDIR\modules"
  RMDir /r "$INSTDIR\bin"
  RMDir /r "$INSTDIR\Logs"
  RMDir /r "$INSTDIR\Backups"
  DetailPrint "Cleanup completed."
!macroend
