; AhBi_BaroFix - Tauri NSIS Installer Hooks (v0.72.11)
; Silent Windows Firewall Rule Registration (Base + Versioned) & Runtime Directory Setup

!define AHBI_APP_NAME "AhBi_BaroFix"
!define AHBI_APP_VERSIONED "AhBi_BaroFix v0.72.11"

!macro NSIS_HOOK_POSTINSTALL
  CreateDirectory "$INSTDIR\bin"
  CreateDirectory "$INSTDIR\Logs"
  CreateDirectory "$INSTDIR\Backups"

  ; Remove legacy/duplicate rules before registering current rules
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="${AHBI_APP_NAME}"'
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="${AHBI_APP_VERSIONED}"'
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="${AHBI_APP_NAME} Core"'

  ; Register Inbound & Outbound rules for Base App Name & Versioned Name
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="${AHBI_APP_NAME}" dir=in action=allow program="$INSTDIR\AhBi_BaroFix.exe" enable=yes profile=any'
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="${AHBI_APP_NAME}" dir=out action=allow program="$INSTDIR\AhBi_BaroFix.exe" enable=yes profile=any'
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="${AHBI_APP_VERSIONED}" dir=in action=allow program="$INSTDIR\AhBi_BaroFix.exe" enable=yes profile=any'
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="${AHBI_APP_VERSIONED}" dir=out action=allow program="$INSTDIR\AhBi_BaroFix.exe" enable=yes profile=any'

  IfFileExists "$INSTDIR\bin\ahbiyout_core.exe" 0 +2
    nsExec::ExecToLog 'netsh advfirewall firewall add rule name="${AHBI_APP_NAME} Core" dir=out action=allow program="$INSTDIR\bin\ahbiyout_core.exe" enable=yes profile=any'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="${AHBI_APP_NAME}"'
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="${AHBI_APP_VERSIONED}"'
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="${AHBI_APP_NAME} Core"'
  RMDir /r "$INSTDIR\bin"
  RMDir /r "$INSTDIR\Logs"
  RMDir /r "$INSTDIR\Backups"
!macroend
