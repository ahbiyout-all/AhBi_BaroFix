; AhBi_BaroFix - Custom NSIS Installation Script (v0.72.11)
; Unpacked Multi-File Deployment | Existing Install Detection | Silent (/S) Support | Dual Firewall Registration

!include "LogicLib.nsh"

!define APP_BASE_NAME "AhBi_BaroFix"
!define APP_VERSION_TAG "v0.72.11"
!define APP_VERSIONED_NAME "AhBi_BaroFix v0.72.11"

!macro customHeader
  ShowInstDetails show
  ShowUnInstDetails show
!macroend

!macro customInit
  ; Detect previous installation via Uninstall registry or default target executable
  StrCpy $R1 ""
  ReadRegStr $R1 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${UNINSTALL_APP_KEY}" "UninstallString"
  ${If} $R1 == ""
    ReadRegStr $R1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${UNINSTALL_APP_KEY}" "UninstallString"
  ${EndIf}
  ${If} $R1 == ""
    ReadRegStr $R1 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\AhBiYoutHelperPro" "UninstallString"
  ${EndIf}

  ${If} $R1 != ""
  ${OrIf} ${FileExists} "$INSTDIR\AhBi_BaroFix.exe"
  ${OrIf} ${FileExists} "$INSTDIR\AhBiYout-Helper.exe"
    ${If} ${Silent}
      ; Silent (/S) mode: automatically proceed without prompt
      Nop
    ${Else}
      MessageBox MB_YESNOCANCEL|MB_ICONQUESTION \
        "이미 ${APP_BASE_NAME} (또는 이전 버전)이 설치되어 있습니다.$\n$\n[예(Yes)] 기존 버전을 먼저 삭제 후 새로 설치$\n[아니오(No)] 기존 경로에 덮어쓰기 설치$\n[취소(Cancel)] 설치 중단" \
        IDYES _ahbi_uninstall_existing IDNO _ahbi_overwrite_existing
      Abort

    _ahbi_uninstall_existing:
      ${If} $R1 != ""
        ExecWait '$R1 /S _?=$INSTDIR'
      ${EndIf}
      RMDir /r "$INSTDIR\resources"
      Delete "$INSTDIR\AhBi_BaroFix.exe"
      Delete "$INSTDIR\AhBiYout-Helper.exe"
      Delete "$INSTDIR\AhBiYoutHelper.exe"

    _ahbi_overwrite_existing:
    ${EndIf}
  ${EndIf}
!macroend

!macro customInstall
  DetailPrint "============================================================"
  DetailPrint "  ${APP_VERSIONED_NAME} - UNPACKED MULTI-FILE INSTALLATION"
  DetailPrint "============================================================"
  DetailPrint "Target Installation Folder: $INSTDIR"

  ; 1. Create runtime directories (no portable copies or extra documentation)
  DetailPrint "[1/4] Creating unpacked runtime directory structure..."
  CreateDirectory "$INSTDIR\bin"
  CreateDirectory "$INSTDIR\Logs"
  CreateDirectory "$INSTDIR\Backups"
  FileOpen $R7 "$INSTDIR\install.mode" w
  FileWrite $R7 "installed"
  FileClose $R7

  ; Remove legacy portable/doc leftovers if upgrading over older version
  RMDir /r "$INSTDIR\modules"
  Delete "$INSTDIR\README.md"
  Delete "$INSTDIR\docs\*.*"
  RMDir "$INSTDIR\docs"

  ; 2. Verify Main Unpacked Executable
  DetailPrint "[2/4] Verifying Unpacked Main Executable..."
  StrCpy $0 "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  IfFileExists "$0" _ahbi_have_exe 0
  StrCpy $0 "$INSTDIR\AhBi_BaroFix.exe"
_ahbi_have_exe:
  DetailPrint "  -> Main Executable: $0"

  ; Relocate native C++ core sidecar into bin\ if extracted at root
  IfFileExists "$INSTDIR\ahbiyout_core.exe" 0 +3
    CopyFiles /SILENT "$INSTDIR\ahbiyout_core.exe" "$INSTDIR\bin\ahbiyout_core.exe"
    Delete "$INSTDIR\ahbiyout_core.exe"

  ; 3. Silently register Windows Firewall rules for Base Name & Versioned Name
  DetailPrint "[3/4] Registering Windows Firewall rules silently..."
  nsExec::ExecToStack 'netsh advfirewall firewall delete rule name="${APP_BASE_NAME}"'
  Pop $R9
  Pop $R8
  nsExec::ExecToStack 'netsh advfirewall firewall delete rule name="${APP_VERSIONED_NAME}"'
  Pop $R9
  Pop $R8

  ; Base App Name rules (Inbound + Outbound)
  nsExec::ExecToStack 'netsh advfirewall firewall add rule name="${APP_BASE_NAME}" dir=in action=allow program="$0" enable=yes profile=any'
  Pop $R9
  Pop $R8
  nsExec::ExecToStack 'netsh advfirewall firewall add rule name="${APP_BASE_NAME}" dir=out action=allow program="$0" enable=yes profile=any'
  Pop $R9
  Pop $R8

  ; Versioned App Name rules (Inbound + Outbound)
  nsExec::ExecToStack 'netsh advfirewall firewall add rule name="${APP_VERSIONED_NAME}" dir=in action=allow program="$0" enable=yes profile=any'
  Pop $R9
  Pop $R8
  nsExec::ExecToStack 'netsh advfirewall firewall add rule name="${APP_VERSIONED_NAME}" dir=out action=allow program="$0" enable=yes profile=any'
  Pop $R9
  Pop $R8

  IfFileExists "$INSTDIR\bin\ahbiyout_core.exe" 0 _ahbi_skip_core_fw
    nsExec::ExecToStack 'netsh advfirewall firewall delete rule name="${APP_BASE_NAME} Core"'
    Pop $R9
    Pop $R8
    nsExec::ExecToStack 'netsh advfirewall firewall add rule name="${APP_BASE_NAME} Core" dir=out action=allow program="$INSTDIR\bin\ahbiyout_core.exe" enable=yes profile=any'
    Pop $R9
    Pop $R8
_ahbi_skip_core_fw:
  DetailPrint "  -> Firewall rules registered: ${APP_BASE_NAME} & ${APP_VERSIONED_NAME}"

  ; 4. Create Desktop and Start Menu Shortcuts
  DetailPrint "[4/4] Creating Desktop & Start Menu Shortcuts..."
  CreateShortCut "$DESKTOP\${APP_BASE_NAME}.lnk" "$0" "" "$0" 0
  CreateDirectory "$SMPROGRAMS\${APP_BASE_NAME}"
  CreateShortCut "$SMPROGRAMS\${APP_BASE_NAME}\${APP_BASE_NAME}.lnk" "$0" "" "$0" 0

  DetailPrint "============================================================"
  DetailPrint "  [SUCCESS] ${APP_VERSIONED_NAME} installed cleanly."
  DetailPrint "============================================================"
!macroend

!macro customUnInstall
  DetailPrint "Cleaning up ${APP_BASE_NAME} Firewall Rules, Shortcuts, and Runtime Data..."
  nsExec::ExecToStack 'netsh advfirewall firewall delete rule name="${APP_BASE_NAME}"'
  Pop $R9
  Pop $R8
  nsExec::ExecToStack 'netsh advfirewall firewall delete rule name="${APP_VERSIONED_NAME}"'
  Pop $R9
  Pop $R8
  nsExec::ExecToStack 'netsh advfirewall firewall delete rule name="${APP_BASE_NAME} Core"'
  Pop $R9
  Pop $R8

  Delete "$DESKTOP\${APP_BASE_NAME}.lnk"
  Delete "$DESKTOP\AhBiYout Helper.lnk"
  RMDir /r "$SMPROGRAMS\${APP_BASE_NAME}"
  RMDir /r "$SMPROGRAMS\AhBiYout Helper"
  RMDir /r "$INSTDIR\bin"
  RMDir /r "$INSTDIR\Logs"
  RMDir /r "$INSTDIR\Backups"
  RMDir /r "$INSTDIR\modules"
  Delete "$INSTDIR\install.mode"
  DetailPrint "Uninstall cleanup completed."
!macroend
