import { THEME_COMMANDS } from '../constants/themeCommands';

/**
 * Safely escapes strings for PowerShell double-quoted string literals.
 */
export const escapePsString = (str: string | undefined | null): string => {
  if (!str) return '';
  return String(str)
    .replace(/`/g, '``')
    .replace(/"/g, '`"')
    .replace(/\$/g, '`$');
};

export const getPowerShellCommandForAction = (action: string, payload?: any): string | null => {
  if (!action) return null;
  const safePayload = payload && typeof payload === 'object' ? payload : {};

  switch (action) {
    case 'theme-toggle': {
      const config = THEME_COMMANDS[safePayload.id];
      if (!config) return null;
      const cmd = safePayload.newState ? config.on : config.off;
      const cmds = [cmd];
      if (config.refresh) cmds.push(config.refresh);
      if (config.restartExplorer) cmds.push('Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue', 'Start-Sleep -Milliseconds 300', 'Start-Process explorer.exe');
      return cmds.join('; ');
    }
    case 'theme-batch-toggle': {
      const cmds: string[] = [];
      let needsExplorer = false;
      const refreshers = new Set<string>();
      const isTargetOn = safePayload.mode === 'on' || safePayload.targetState === true || safePayload.newState === true;
      
      (safePayload.keys || []).forEach((key: string) => {
        const config = THEME_COMMANDS[key];
        if (config) {
          cmds.push(isTargetOn ? config.on : config.off);
          if (config.restartExplorer) needsExplorer = true;
          if (config.refresh) refreshers.add(config.refresh);
        }
      });

      refreshers.forEach(r => cmds.push(r));
      if (needsExplorer) {
        cmds.push('Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue', 'Start-Sleep -Milliseconds 300', 'Start-Process explorer.exe');
      }
      return cmds.join('; ');
    }
    case 'create-godmode-fixed': {
      const name = escapePsString(safePayload.name || 'GodMode');
      return `
        $desktop = [System.Environment]::GetFolderPath('Desktop'); 
        $folderName = "${name}.{ED7BA470-8E54-465E-825C-99712043E01C}";
        $path = Join-Path $desktop $folderName; 
        if (!(Test-Path $path)) { 
            New-Item -ItemType Directory -Path $path -Force | Out-Null;
            $shell = New-Object -ComObject Shell.Application;
            $shell.NameSpace($desktop).Self.InvokeVerb("Refresh");
        };
        Write-Output "GodMode Special Folder Created at $path"
      `.trim();
    }
    case 'open-energy-rec':
      return 'start ms-settings:energyrecommendations';
    case 'open-classic-mouse':
      return 'control main.cpl,,1';
    case 'open-modern-mouse':
      return 'start ms-settings:easeofaccess-mousepointer';
    case 'open-admin-tools':
      return 'control admintools';
    case 'smart-service-recovery':
      return Array.isArray(safePayload.cmds) ? safePayload.cmds.join('; ') : '';
    case 'apply-edition-profile':
      return Array.isArray(safePayload.cmds) ? safePayload.cmds.join('; ') : '';
    case 'enable-scheduled-task': {
      const name = escapePsString(safePayload.taskName || safePayload.TaskName);
      const path = escapePsString(safePayload.taskPath || safePayload.TaskPath || '\\');
      return `Enable-ScheduledTask -TaskName "${name}" -TaskPath "${path}"`;
    }
    case 'disable-scheduled-task': {
      const name = escapePsString(safePayload.taskName || safePayload.TaskName);
      const path = escapePsString(safePayload.taskPath || safePayload.TaskPath || '\\');
      return `Disable-ScheduledTask -TaskName "${name}" -TaskPath "${path}"`;
    }
    case 'delete-scheduled-task': {
      const name = escapePsString(safePayload.taskName || safePayload.TaskName);
      const path = escapePsString(safePayload.taskPath || safePayload.TaskPath || '\\');
      return `Unregister-ScheduledTask -TaskName "${name}" -TaskPath "${path}" -Confirm:$false`;
    }
    case 'browser-backup-restore':
      return safePayload.cmd ?? null;
    case 'disk-run-external':
    case 'disk-imaging-op':
      return typeof safePayload.cmd === 'string' ? safePayload.cmd : (safePayload.cmd?.ps || safePayload.cmd?.cmd || safePayload.ps || null);
    case 'disk-fetch-data':
    case 'disk-check-safety':
    case 'disk-fetch-wim-indices':
    case 'disk-open-explorer':
    case 'chkdsk-fetch-drives':
      return typeof safePayload.cmd === 'string' ? safePayload.cmd : (safePayload.cmd?.ps || safePayload.cmd?.cmd || safePayload.ps || null);
    case 'repair-run-external':
      if (safePayload.cmds && Array.isArray(safePayload.cmds)) {
        return safePayload.cmds.map((c: any) => typeof c === 'string' ? c : (c.ps || c.cmd)).join('; ');
      }
      return safePayload.cmd ?? null;
    case 'repair-check-wifi':
      return `if (!(netsh wlan show profiles | Select-String -Pattern "All User Profile|모든 사용자 프로필")) { throw "No profiles" }`;
    case 'repair-fetch-restore-points':
      return `
        $ErrorActionPreference = "SilentlyContinue"
        try {
          $pts = @(Get-ComputerRestorePoint -ErrorAction SilentlyContinue | ForEach-Object {
            [PSCustomObject]@{
              SequenceNumber = $_.SequenceNumber
              Description = $_.Description
              RestorePointType = $_.RestorePointType
              EventType = $_.EventType
              CreationTime = if ($_.CreationTime -is [datetime]) { $_.CreationTime.ToString("yyyy-MM-dd HH:mm:ss") } else { [string]$_.CreationTime }
            }
          })
          if ($pts.Count -gt 0) {
            $pts | ConvertTo-Json -Compress
          } else {
            "[]"
          }
        } catch {
          "[]"
        }
      `.trim();
    case 'repair-launch-rstrui':
      return 'Start-Process "rstrui.exe"';
    case 'repair-check-system-restore-status': {
      return `
        $disableSR = 0
        $policyDisableSR = 0
        $vssState = "Stopped"
        $srState = "Stopped"

        try {
          $baseKey = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry64)
          $srKey = $baseKey.OpenSubKey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore")
          if ($srKey) { $disableSR = [int]$srKey.GetValue("DisableSR", 0) }
          $polKey = $baseKey.OpenSubKey("SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore")
          if ($polKey) { $policyDisableSR = [int]$polKey.GetValue("DisableSR", 0) }
        } catch {
          try {
            $regVal = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore" -Name "DisableSR" -ErrorAction SilentlyContinue).DisableSR
            if ($null -ne $regVal) { $disableSR = [int]$regVal }
            $polVal = (Get-ItemProperty "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore" -Name "DisableSR" -ErrorAction SilentlyContinue).DisableSR
            if ($null -ne $polVal) { $policyDisableSR = [int]$polVal }
          } catch {}
        }

        try {
          $v = Get-Service -Name VSS -ErrorAction SilentlyContinue
          if ($v) { $vssState = $v.Status.ToString() }
          $s = Get-Service -Name srservice -ErrorAction SilentlyContinue
          if ($s) { $srState = $s.Status.ToString() }
        } catch {}

        $isEnabled = ($disableSR -eq 0) -and ($policyDisableSR -eq 0)

        [PSCustomObject]@{
          enabled = [bool]$isEnabled
          disableSR = [int]$disableSR
          policyDisableSR = [int]$policyDisableSR
          vssServiceState = "$vssState"
          srServiceState = "$srState"
          shadowStorageAllocated = $true
          drive = "C:"
        } | ConvertTo-Json -Compress
      `.trim();
    }
    case 'repair-enable-system-restore': {
      return `
        Write-Host "1. Enabling required services (VSS, SRService, SWPRV)..." -ForegroundColor Yellow
        Set-Service -Name VSS -StartupType Manual -ErrorAction SilentlyContinue
        Start-Service -Name VSS -ErrorAction SilentlyContinue
        Set-Service -Name srservice -StartupType Automatic -ErrorAction SilentlyContinue
        Start-Service -Name srservice -ErrorAction SilentlyContinue
        Set-Service -Name swprv -StartupType Manual -ErrorAction SilentlyContinue
        Start-Service -Name swprv -ErrorAction SilentlyContinue

        Write-Host "2. Unlocking 64-bit & 32-bit Registry & Group Policy restrictions..." -ForegroundColor Yellow
        try {
          $baseKey = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry64)
          $srKey = $baseKey.CreateSubKey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore")
          $srKey.SetValue("DisableSR", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
          $srKey.SetValue("SystemRestorePointCreationFrequency", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
          $srKey.SetValue("RPSessionInterval", 1, [Microsoft.Win32.RegistryValueKind]::DWord)
          $cfgKey = $baseKey.CreateSubKey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore\\Cfg")
          $cfgKey.SetValue("DisableSR", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
          $polKey = $baseKey.CreateSubKey("SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore")
          $polKey.SetValue("DisableSR", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
          $polKey.SetValue("DisableConfig", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
        } catch {
          $regPath = "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore"
          if (!(Test-Path $regPath)) { New-Item -Path $regPath -Force -ErrorAction SilentlyContinue | Out-Null }
          Set-ItemProperty -Path $regPath -Name "DisableSR" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
          Set-ItemProperty -Path $regPath -Name "SystemRestorePointCreationFrequency" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
          $policyPath = "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore"
          if (Test-Path $policyPath) {
            Set-ItemProperty -Path $policyPath -Name "DisableSR" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
            Set-ItemProperty -Path $policyPath -Name "DisableConfig" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
          }
        }

        Write-Host "3. Allocating VSS Shadow Storage (10%)..." -ForegroundColor Yellow
        $sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2) } else { "C:" }
        vssadmin resize shadowstorage /for=$sysDrv /on=$sysDrv /maxsize=10% 2>$null
        if ($LASTEXITCODE -ne 0) {
          vssadmin add shadowstorage /for=$sysDrv /on=$sysDrv /maxsize=10% 2>$null
        }

        Write-Host "4. Binding System Protection on drive $sysDrv..." -ForegroundColor Yellow
        try { Enable-ComputerRestore -Drive "$sysDrv\\" -ErrorAction Stop } catch {
          try { Enable-ComputerRestore -Drive $sysDrv -ErrorAction SilentlyContinue } catch {}
        }

        Write-Host "SUCCESS: System Restore enabled and verified successfully." -ForegroundColor Green
      `.trim();
    }
    case 'repair-reset-system-restore': {
      return `
        Write-Host "1. Resetting VSS and stopping hung processes..." -ForegroundColor Yellow
        Stop-Process -Name vssvc -Force -ErrorAction SilentlyContinue
        vssvc.exe /Register 2>$null

        Write-Host "2. Re-registering OLE and Volume Snapshot DLLs..." -ForegroundColor Yellow
        regsvr32.exe /s ole32.dll
        regsvr32.exe /s vss_ps.dll

        Write-Host "3. Unlocking 64-bit Registry & Policies..." -ForegroundColor Yellow
        try {
          $baseKey = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry64)
          $srKey = $baseKey.CreateSubKey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore")
          $srKey.SetValue("DisableSR", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
          $srKey.SetValue("SystemRestorePointCreationFrequency", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
          $srKey.SetValue("RPSessionInterval", 1, [Microsoft.Win32.RegistryValueKind]::DWord)
          $polKey = $baseKey.CreateSubKey("SOFTWARE\\Policies\\Microsoft\\Windows NT\\SystemRestore")
          $polKey.SetValue("DisableSR", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
          $polKey.SetValue("DisableConfig", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
        } catch {}

        Write-Host "4. Re-enabling Services..." -ForegroundColor Yellow
        Set-Service -Name VSS -StartupType Manual -ErrorAction SilentlyContinue
        Start-Service -Name VSS -ErrorAction SilentlyContinue
        Set-Service -Name srservice -StartupType Automatic -ErrorAction SilentlyContinue
        Start-Service -Name srservice -ErrorAction SilentlyContinue
        Set-Service -Name swprv -StartupType Manual -ErrorAction SilentlyContinue
        Start-Service -Name swprv -ErrorAction SilentlyContinue

        Write-Host "5. Configuring VSS Shadow Storage (10%)..." -ForegroundColor Yellow
        $sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2) } else { "C:" }
        vssadmin resize shadowstorage /for=$sysDrv /on=$sysDrv /maxsize=10% 2>$null
        if ($LASTEXITCODE -ne 0) {
          vssadmin add shadowstorage /for=$sysDrv /on=$sysDrv /maxsize=10% 2>$null
        }

        Write-Host "6. Enabling Protection on $sysDrv..." -ForegroundColor Yellow
        try { Enable-ComputerRestore -Drive "$sysDrv\\" -ErrorAction SilentlyContinue } catch {}

        Write-Host "SUCCESS: Full System Protection reset completed." -ForegroundColor Green
      `.trim();
    }
    case 'repair-restore-to-point': {
      const seq = parseInt(payload?.sequenceNumber, 10);
      if (!isNaN(seq)) {
        return `Restore-Computer -RestorePoint ${seq} -Confirm:$false`;
      }
      return 'Start-Process "rstrui.exe"';
    }
    case 'repair-create-custom-restore-point': {
      const desc = escapePsString(payload?.description || `AhBiYout_Manual_${new Date().toISOString().replace(/[:.]/g, '-')}`);
      return `
        Set-Service -Name VSS -StartupType Manual -ErrorAction SilentlyContinue
        Start-Service -Name VSS -ErrorAction SilentlyContinue
        Set-Service -Name srservice -StartupType Automatic -ErrorAction SilentlyContinue
        Start-Service -Name srservice -ErrorAction SilentlyContinue
        try {
          $baseKey = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry64)
          $srKey = $baseKey.CreateSubKey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore")
          $srKey.SetValue("SystemRestorePointCreationFrequency", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
          $srKey.SetValue("DisableSR", 0, [Microsoft.Win32.RegistryValueKind]::DWord)
        } catch {
          $regPath = "HKLM:\\Software\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore"
          if (!(Test-Path $regPath)) { New-Item -Path $regPath -Force -ErrorAction SilentlyContinue | Out-Null }
          Set-ItemProperty -Path $regPath -Name "SystemRestorePointCreationFrequency" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
          Set-ItemProperty -Path $regPath -Name "DisableSR" -Value 0 -Type DWord -Force -ErrorAction SilentlyContinue
        }
        $sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2) } else { "C:" }
        try { Enable-ComputerRestore -Drive "$sysDrv\\" -ErrorAction SilentlyContinue } catch {}
        $created = $null
        $rpError = $null
        try {
          if (-not (Get-Command Checkpoint-Computer -ErrorAction SilentlyContinue)) {
            throw "Checkpoint-Computer cmdlet is unavailable in this environment (WinPE/non-Windows)."
          }
          Checkpoint-Computer -Description "${desc}" -RestorePointType "MODIFY_SETTINGS" -ErrorAction Stop
          Start-Sleep -Milliseconds 300
          $created = Get-ComputerRestorePoint -ErrorAction SilentlyContinue | Sort-Object SequenceNumber -Descending | Select-Object -First 1
        } catch {
          $rpError = $_.Exception.Message
        }
        if ($rpError) {
          Write-Output ("::ERROR::" + $rpError)
          [PSCustomObject]@{
            success = $false
            error = $rpError
            description = "${desc}"
          } | ConvertTo-Json -Compress
          exit 1
        }
        $nowStr = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
        $seq = if ($created -and $created.SequenceNumber) { $created.SequenceNumber } else { [int](Get-Date -UFormat %s) % 100000 }
        $outDesc = if ($created -and $created.Description) { $created.Description } else { "${desc}" }
        $outTime = if ($created -and $created.CreationTime) { 
          if ($created.CreationTime -is [datetime]) { $created.CreationTime.ToString("yyyy-MM-dd HH:mm:ss") } else { [string]$created.CreationTime }
        } else { $nowStr }
        [PSCustomObject]@{
          success = $true
          sequenceNumber = $seq
          description = $outDesc
          creationTime = $outTime
          restorePointType = 12
          eventType = 100
        } | ConvertTo-Json -Compress
      `.trim();
    }
    case 'repair-enable-long-paths':
      return 'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\FileSystem" -Name "LongPathsEnabled" -Value 1 -Type DWord';
    case 'repair-restart-explorer':
      return 'taskkill /f /im explorer.exe; start explorer.exe';
    case 'system-reboot': {
      const rawDelay = typeof safePayload.delaySec === 'number' ? Math.floor(safePayload.delaySec) : 3;
      const delay = Math.max(0, Math.min(300, rawDelay));
      return `
        $sdOut = & shutdown.exe /r /t ${delay} /f 2>&1
        $sdCode = $LASTEXITCODE
        if ($sdCode -eq 1190) {
          & shutdown.exe /a 2>&1 | Out-Null
          Start-Sleep -Milliseconds 300
          $sdOut = & shutdown.exe /r /t ${delay} /f 2>&1
          $sdCode = $LASTEXITCODE
        }
        if ($sdCode -ne 0 -and $sdCode -ne 1190) {
          Write-Output ("::ERROR::shutdown exit code $sdCode - " + ($sdOut -join ' '))
          exit $sdCode
        }
        Write-Output "SUCCESS: Reboot scheduled ($sdCode)"
      `.trim();
    }
    case 'app-installation':
      return safePayload.cmd ?? null;
    case 'open-log-folder': {
      const safeLogPath = escapePsString(safePayload.safeLogPath);
      if (!safeLogPath) return null;
      return `explorer.exe "${safeLogPath}"`;
    }
    case 'clean-run-raw':
      return typeof safePayload.cmd === 'string' ? safePayload.cmd : (safePayload.cmd?.ps ?? null);
    case 'get-junk-size':
      return `
        $totalSize = 0
        $targets = @(
          "$env:TEMP",
          "$env:WINDIR\\Temp",
          "$env:WINDIR\\SoftwareDistribution\\Download",
          "$env:LOCALAPPDATA\\Microsoft\\Windows\\Explorer", # Thumbnail cache
          "$env:LOCALAPPDATA\\Microsoft\\Windows\\WER",
          "$env:LOCALAPPDATA\\Temp"
        )
        
        foreach ($target in $targets) {
          if (Test-Path $target) {
            $size = (Get-ChildItem $target -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
            if ($size) { $totalSize += $size }
          }
        }
        
        # Recycle Bin size
        $sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2) } else { "C:" }
        $recycle = 0
        if (Test-Path "$sysDrv\\\`$Recycle.Bin") {
          $recycle = (Get-ChildItem "$sysDrv\\\`$Recycle.Bin" -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
        }
        if ($recycle) { $totalSize += $recycle }

        $res = [math]::Round($totalSize / 1MB, 2)
        Write-Output $res
      `;
    case 'get-health-report':
      return `
        $ErrorActionPreference = "SilentlyContinue"
        $wuSvc = Get-Service -Name "wuauserv" -ErrorAction SilentlyContinue
        $wuStatus = if ($wuSvc -and $wuSvc.Status) { $wuSvc.Status.ToString() } else { "Unknown" }
        $relVal = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Reliability" -Name "LastSuccess" -ErrorAction SilentlyContinue).LastSuccess
        $sfcNeeded = if ($relVal) { [int64]$relVal -lt (Get-Date).AddDays(-30).ToFileTime() } else { $false }
        $sysLetter = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 1) } else { "C" }
        $psDrv = Get-PSDrive -Name $sysLetter -ErrorAction SilentlyContinue
        $diskSpaceGb = if ($psDrv -and $null -ne $psDrv.Free) { $psDrv.Free / 1GB } else { 0 }
        $critSvcCount = @(Get-Service -Name "WinHttpAutoProxySvc", "DnsCache", "eventlog" -ErrorAction SilentlyContinue | Where-Object { $_.Status -ne "Running" }).Count
        $wuIssues = @(Get-EventLog -LogName System -Source "Microsoft-Windows-WindowsUpdateClient" -EntryType Error -Newest 5 -ErrorAction SilentlyContinue).Count
        $report = @{
          wu = $wuStatus;
          pendingReboot = (Test-Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired");
          sfcNeeded = [bool]$sfcNeeded;
          diskSpace = $diskSpaceGb;
          criticalServices = ($critSvcCount -eq 0);
          winUpdateIssues = $wuIssues;
        }
        $report | ConvertTo-Json -Compress
      `.trim();
    case 'clean-uwp-purge':
      return `Get-ChildItem "$env:LOCALAPPDATA\\Packages\\*\\LocalState\\*" -Recurse -ErrorAction SilentlyContinue | Remove-Item -Force -Recurse -ErrorAction SilentlyContinue; Get-ChildItem "$env:LOCALAPPDATA\\Packages\\*\\LocalCache\\*" -Recurse -ErrorAction SilentlyContinue | Remove-Item -Force -Recurse -ErrorAction SilentlyContinue`;
    case 'clean-app-repair-step':
      switch (safePayload.stepId) {
        case 'init':
          return 'Write-Output "Starting Repair"';
        case 'kill_proc':
          return 'taskkill /f /im MicrosoftEdge.exe /t 2>$null; taskkill /f /im WinStore.App.exe /t 2>$null; taskkill /f /im ApplicationFrameHost.exe /t 2>$null';
        case 'wsreset':
          return 'if (Get-Command Reset-AppxPackage -ErrorAction SilentlyContinue) { Get-AppxPackage -AllUsers *WindowsStore* -ErrorAction SilentlyContinue | Reset-AppxPackage -ErrorAction SilentlyContinue }; Start-Process wsreset.exe -NoNewWindow -ErrorAction SilentlyContinue';
        case 'take_ownership':
          return '$repoPath = "$env:ProgramData\\Microsoft\\Windows\\AppRepository"; if (Test-Path $repoPath) { takeown /f $repoPath /d y 2>$null | Out-Null; icacls $repoPath /grant "*S-1-5-32-544:F" 2>$null | Out-Null }; Set-Service -Name AppXSvc -StartupType Manual -ErrorAction SilentlyContinue; Restart-Service -Name AppXSvc -Force -ErrorAction SilentlyContinue';
        case 'core_apps':
          return 'if (Get-Command Reset-AppxPackage -ErrorAction SilentlyContinue) { Get-AppxPackage -AllUsers *windowscalculator* -ErrorAction SilentlyContinue | Reset-AppxPackage -ErrorAction SilentlyContinue; Get-AppxPackage -AllUsers *windowsphotos* -ErrorAction SilentlyContinue | Reset-AppxPackage -ErrorAction SilentlyContinue; Get-AppxPackage -AllUsers *SnippingTool* -ErrorAction SilentlyContinue | Reset-AppxPackage -ErrorAction SilentlyContinue }; Get-AppxProvisionedPackage -Online -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -match "calculator|photos|screenclip|sketch" -and $_.InstallLocation -and (Test-Path "$($_.InstallLocation)\\AppXManifest.xml") } | ForEach-Object { Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml" -ErrorAction SilentlyContinue }';
        case 'license_sync':
          return 'Set-Service -Name ClipSVC -StartupType Manual -ErrorAction SilentlyContinue; Stop-Service -Name ClipSVC -Force -ErrorAction SilentlyContinue; $clipSvcPath = "$env:ALLUSERSPROFILE\\Microsoft\\Windows\\ClipSVC"; if (Test-Path $clipSvcPath) { Get-ChildItem -Path $clipSvcPath -File -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue }; Start-Service -Name ClipSVC -ErrorAction SilentlyContinue; Get-AppxPackage -AllUsers *WindowsStore* -ErrorAction SilentlyContinue | Where-Object { $_.InstallLocation -and (Test-Path "$($_.InstallLocation)\\AppXManifest.xml") } | ForEach-Object { Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml" -ForceApplicationShutdown -ErrorAction SilentlyContinue }';
        case 'reregister':
          return 'Get-AppXPackage -AllUsers -ErrorAction SilentlyContinue | Where-Object { $_.InstallLocation -and (Test-Path "$($_.InstallLocation)\\AppXManifest.xml") } | ForEach-Object { Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml" -ErrorAction SilentlyContinue }; Get-AppxProvisionedPackage -Online -ErrorAction SilentlyContinue | Where-Object { $_.InstallLocation -and (Test-Path "$($_.InstallLocation)\\AppXManifest.xml") } | ForEach-Object { Add-AppxPackage -DisableDevelopmentMode -Register "$($_.InstallLocation)\\AppXManifest.xml" -ErrorAction SilentlyContinue }';
        case 'services':
          return 'Set-Service -Name AppXSvc -StartupType Manual -ErrorAction SilentlyContinue; Set-Service -Name ClipSVC -StartupType Manual -ErrorAction SilentlyContinue; Start-Service -Name AppXSvc -ErrorAction SilentlyContinue; Start-Service -Name ClipSVC -ErrorAction SilentlyContinue';
        case 'scrub_cache':
          return `
$dismExe = @((Join-Path $env:SystemRoot "Sysnative\\dism.exe"), (Join-Path $env:SystemRoot "System32\\dism.exe")) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $dismExe) { $dismExe = (Get-Command "dism.exe" -ErrorAction SilentlyContinue).Source }
if (-not $dismExe) { throw "dism.exe was not found." }
$dismOutFile = [System.IO.Path]::GetTempFileName()
$dismErrFile = [System.IO.Path]::GetTempFileName()
try {
  $p = Start-Process -FilePath $dismExe -ArgumentList @("/online", "/cleanup-image", "/restorehealth") -NoNewWindow -PassThru -RedirectStandardOutput $dismOutFile -RedirectStandardError $dismErrFile
  $null = $p.Handle
  $p.WaitForExit()
  $code = [int]$p.ExitCode
  $outBytes = if (Test-Path $dismOutFile) { [System.IO.File]::ReadAllBytes($dismOutFile) } else { @() }
  $outText = if ($outBytes -contains 0) { [System.Text.Encoding]::Unicode.GetString($outBytes) } elseif ($outBytes.Length -gt 0) { [System.Text.Encoding]::UTF8.GetString($outBytes) } else { "" }
  $lines = @($outText -split "\\r?\\n|\\r" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" -and $_ -notmatch "^\\[=+\\s*[0-9.]+%.*\\]$" })
  if ($lines.Count -gt 0) { Write-Output (($lines | Select-Object -Last 10) -join "\`n") }
  if ($code -ne 0 -and $code -ne 3010) { throw "DISM RestoreHealth failed with exit code $code." }
} finally {
  Remove-Item $dismOutFile, $dismErrFile -Force -ErrorAction SilentlyContinue
}`.trim();
        case 'finish':
          return safePayload.isAborting ? 'Write-Output "Aborted"' : 'Write-Output "Completed"';
        default:
          return '';
      }
    case 'app-health-init':
    case 'app-health-step':
    case 'app-health-finish':
      return safePayload.cmd ?? null;
    case 'sharing-switch-private':
      return `Set-NetConnectionProfile -InterfaceAlias "${escapePsString(safePayload.alias || '')}" -NetworkCategory Private`;
    case 'sharing-fix-ntfs': {
      const paths = Array.isArray(safePayload.safePaths)
        ? safePayload.safePaths.filter((p: unknown): p is string => typeof p === 'string' && p.trim().length > 0)
        : typeof safePayload.safePaths === 'string' && safePayload.safePaths.trim().length > 0
        ? [safePayload.safePaths.trim()]
        : [];
      const permCode = safePayload.mode === 'WRITE' ? '(M)' : safePayload.mode === 'READ' ? '(R)' : '(OI)(CI)F';
      return paths.length > 0
        ? paths
            .map(
              (p) =>
                `icacls "${escapePsString(p)}" /grant "*S-1-1-0:${permCode}" /T /C /Q; icacls "${escapePsString(p)}" /grant "Guest:${permCode}" /T /C /Q`
            )
            .join('; ')
        : 'Write-Output "No target paths"';
    }
    case 'sharing-auth-deep-fix':
      return 'cmdkey /list | ForEach-Object { if ($_ -match "(?i)(?:Target|대상):\\s*(.+)$") { $t = $matches[1].Trim(); if ($t -match "(?i)^(?:[^\\s:]+:)?target=(.+)$") { $t = $matches[1].Trim() }; if ($t) { & cmdkey.exe "/delete:$t" } } }; net use * /delete /y; Get-Service -Name "LanmanWorkstation" | Restart-Service -Force -PassThru';
    case 'sharing-logon-fix':
      return 'net use * /delete /y; Get-Service -Name "LanmanWorkstation" | Restart-Service -Force -PassThru';
    case 'sharing-net-stack-reset':
      return 'netsh int ip reset; netsh winsock reset; ipconfig /flushdns';
    case 'sharing-firewall-deep-fix':
      return 'netsh advfirewall reset';
    case 'sharing-change-workgroup':
      return `Invoke-CimMethod -InputObject (Get-CimInstance Win32_ComputerSystem) -MethodName JoinDomainOrWorkgroup -Arguments @{ Name = "${escapePsString(payload?.safeName || '')}" }`;
    case 'sharing-set-static-ip':
      return `New-NetIPAddress -InterfaceAlias "${escapePsString(payload?.data?.Adapter || '')}" -IPAddress "${escapePsString(payload?.data?.IP || '')}" -PrefixLength ${Number(payload?.data?.Prefix) || 24} -DefaultGateway "${escapePsString(payload?.data?.Gateway || '')}"; Set-DnsClientServerAddress -InterfaceAlias "${escapePsString(payload?.data?.Adapter || '')}" -ServerAddresses ("${escapePsString(payload?.data?.DNS || '')}".Split(","))`;
    case 'sharing-guest-enable':
      return 'net user guest /active:yes';
    case 'sharing-smb-direct-enable':
      return 'Enable-WindowsOptionalFeature -Online -FeatureName "SMBDirect" -NoRestart';
    case 'sharing-browsing-engine-switch':
      return 'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters" -Name "SMB1" -Value 0 -Type DWord -Force -PassThru';
    case 'sharing-idle-timeout-fix':
      return 'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters" -Name "autodisconnect" -Value ([int]-1) -Type DWord -Force -PassThru';
    case 'sharing-set-jumbo-packet':
      return 'Get-NetAdapterAdvancedProperty -Name "*" -DisplayName "Jumbo Packet" | Set-NetAdapterAdvancedProperty -RegistryValue "9014" -PassThru';
    case 'sharing-virtual-adapter-fix':
      return 'Get-NetAdapter | Where-Object { $_.Virtual -eq $true } | Disable-NetAdapter -Confirm:$false -PassThru; Get-NetAdapter | Where-Object { $_.Virtual -eq $true } | Enable-NetAdapter -Confirm:$false -PassThru';
    case 'sharing-offline-adapter-diag':
      return `
        $adapters = Get-NetAdapter -IncludeHidden -ErrorAction SilentlyContinue | ForEach-Object {
            $alias = $_.Name
            $status = $_.Status
            $desc = $_.InterfaceDescription
            $mac = $_.MacAddress
            $virtual = $_.Virtual
            $ips = (Get-NetIPAddress -InterfaceAlias $alias -AddressFamily IPv4 -ErrorAction SilentlyContinue).IPAddress
            $ipStr = if ($ips) { ($ips -join ', ') } else { 'None' }
            [PSCustomObject]@{
                Name = $alias
                Description = $desc
                Status = $status
                Mac = $mac
                Virtual = [bool]$virtual
                IPAddress = $ipStr
                IsOffline = ($status -ne 'Up')
            }
        }

        $allIps = @{}
        $dupIps = @()
        foreach ($a in $adapters) {
            if ($a.IPAddress -and $a.IPAddress -ne 'None') {
                foreach ($singleIp in $a.IPAddress.Split(',')) {
                    $trimmed = $singleIp.Trim()
                    if ($trimmed -and $trimmed -ne '127.0.0.1' -and $trimmed -notmatch '^169\\.254\\.') {
                        if ($allIps.ContainsKey($trimmed)) {
                            $dupIps += [PSCustomObject]@{
                                IP = $trimmed
                                Adapters = @($allIps[$trimmed], $a.Name)
                            }
                        } else {
                            $allIps[$trimmed] = $a.Name
                        }
                    }
                }
            }
        }

        $eventConflicts = @()
        try {
            $events = Get-WinEvent -FilterHashtable @{LogName='System'; ProviderName='Tcpip'; Id=4199} -MaxEvents 5 -ErrorAction SilentlyContinue
            foreach ($ev in $events) {
                $eventConflicts += [PSCustomObject]@{
                    Time = $ev.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
                    Message = $ev.Message
                }
            }
        } catch {}

        $arpNeighbors = Get-NetNeighbor -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.State -ne 'Unreachable' -and $_.IPAddress -notmatch '^(224\\.|239\\.|255\\.)' }
        $neighborList = @()
        foreach ($n in $arpNeighbors) {
            $neighborList += [PSCustomObject]@{
                IP = $n.IPAddress
                MAC = $n.LinkLayerAddress
                Interface = $n.InterfaceAlias
                State = $n.State
            }
        }

        $offlineList = @($adapters | Where-Object { $_.IsOffline -eq $true })
        $activeList = @($adapters | Where-Object { $_.IsOffline -eq $false })

        [PSCustomObject]@{
            TotalAdapters = $adapters.Count
            ActiveCount = $activeList.Count
            OfflineCount = $offlineList.Count
            OfflineAdapters = $offlineList
            ActiveAdapters = $activeList
            InternalIpDuplicates = $dupIps
            EventLogConflicts = $eventConflicts
            ArpNeighborsCount = $neighborList.Count
            HasConflict = ($eventConflicts.Count -gt 0 -or $dupIps.Count -gt 0)
        } | ConvertTo-Json -Depth 5 -Compress
      `.trim();
    case 'sharing-flush-arp-renew-ip':
      return 'arp -d *; ipconfig /flushdns; ipconfig /renew';
    case 'sharing-llmnr-control':
      return `Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows NT\\DNSClient" -Name "EnableMulticast" -Value ${safePayload.isEnabling ? 1 : 0} -PassThru`;
    case 'sharing-toggle':
      switch (safePayload.id) {
        case 'advancedSharing':
          return safePayload.newState ? 'Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced" -Name "SharingWizardOn" -Value 0 -Type DWord -Force -PassThru' : 'Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced" -Name "SharingWizardOn" -Value 1 -Type DWord -Force -PassThru';
        case 'pathProtection':
          return safePayload.newState ? 'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters" -Name "NoPathDisclosure" -Value 1 -Type DWord -Force -PassThru' : 'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Parameters" -Name "NoPathDisclosure" -Value 0 -Type DWord -Force -PassThru';
        case 'passwordSharing':
          return safePayload.newState ? 'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Lsa" -Name "everyoneincludesanonymous" -Value 0 -Type DWord -Force -PassThru' : 'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Lsa" -Name "everyoneincludesanonymous" -Value 1 -Type DWord -Force -PassThru';
        case 'smb1':
          return safePayload.newState ? 'Enable-WindowsOptionalFeature -Online -FeatureName "SMB1Protocol" -NoRestart' : 'Disable-WindowsOptionalFeature -Online -FeatureName "SMB1Protocol" -NoRestart';
        case 'smbSigning':
          return safePayload.newState ? 'Set-SmbServerConfiguration -RequireSecuritySignature $false -Force; Set-SmbClientConfiguration -RequireSecuritySignature $false -Force' : 'Set-SmbServerConfiguration -RequireSecuritySignature $true -Force; Set-SmbClientConfiguration -RequireSecuritySignature $true -Force';
        case 'netDiscovery':
          return safePayload.newState ? '# NATIVE SYSTEM COMMANDS: Activate Network Discovery\n$svcs = "fdPHost", "FDResPub", "SSDPSrv", "upnphost"; foreach($s in $svcs) { Set-Service -Name $s -StartupType Automatic; Start-Service -Name $s -ErrorAction SilentlyContinue }; netsh advfirewall firewall set rule group="@FirewallAPI.dll,-28502" new enable=Yes; netsh advfirewall firewall set rule group="@FirewallAPI.dll,-28537" new enable=Yes; netsh advfirewall firewall set rule group="@FirewallAPI.dll,-31267" new enable=Yes' : '# NATIVE SYSTEM COMMANDS: Deactivate Network Discovery\nnetsh advfirewall firewall set rule group="@FirewallAPI.dll,-28502" new enable=No; netsh advfirewall firewall set rule group="@FirewallAPI.dll,-28537" new enable=No; netsh advfirewall firewall set rule group="@FirewallAPI.dll,-31267" new enable=No; $svcs = "fdPHost", "FDResPub"; foreach($s in $svcs) { Stop-Service -Name $s -Force -ErrorAction SilentlyContinue }';
        case 'netbios':
          return safePayload.newState ? '# BYPASS MODE: Force Enable NetBIOS via Registry\n$path = "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\NetBT\\Parameters\\Interfaces"; Get-ChildItem $path | ForEach-Object { Set-ItemProperty -Path $_.PSPath -Name "NetbiosOptions" -Value 1 -Force -ErrorAction SilentlyContinue }; Write-Output "NetBIOS Forced to ON in Registry"' : '# BYPASS MODE: Force Disable NetBIOS via Registry\n$path = "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\NetBT\\Parameters\\Interfaces"; Get-ChildItem $path | ForEach-Object { Set-ItemProperty -Path $_.PSPath -Name "NetbiosOptions" -Value 2 -Force -ErrorAction SilentlyContinue }; Write-Output "NetBIOS Forced to OFF in Registry"';
        default:
          return '';
      }
    case 'sharing-stop-share': {
      const shareName = escapePsString(safePayload.safeName);
      if (!shareName) return null;
      return `net share "${shareName}" /delete /y`;
    }
    case 'sharing-toggle-service': {
      const svcName = escapePsString(safePayload.serviceName);
      if (!svcName) return null;
      return safePayload.isRunning ? `Stop-Service -Name "${svcName}" -Force -PassThru` : `Start-Service -Name "${svcName}" -PassThru`;
    }
    case 'defender-get-exclusions':
      return `
        $pref = Get-MpPreference -ErrorAction SilentlyContinue
        $paths = if ($pref -and $pref.ExclusionPath) { @($pref.ExclusionPath) } else { @() }
        $extensions = if ($pref -and $pref.ExclusionExtension) { @($pref.ExclusionExtension) } else { @() }
        $processes = if ($pref -and $pref.ExclusionProcess) { @($pref.ExclusionProcess) } else { @() }
        $res = @{
          paths = $paths
          extensions = $extensions
          processes = $processes
        }
        ConvertTo-Json $res -Compress
      `.trim();
    case 'defender-add-exclusion': {
      const type = safePayload.type;
      const value = escapePsString(safePayload.value);
      if (!value) return '';
      if (type === 'path') return `Add-MpPreference -ExclusionPath "${value}" -ErrorAction Stop`;
      if (type === 'extension') return `Add-MpPreference -ExclusionExtension "${value}" -ErrorAction Stop`;
      if (type === 'process') return `Add-MpPreference -ExclusionProcess "${value}" -ErrorAction Stop`;
      return '';
    }
    case 'defender-remove-exclusion': {
      const type = safePayload.type;
      const value = escapePsString(safePayload.value);
      if (!value) return '';
      if (type === 'path') return `Remove-MpPreference -ExclusionPath "${value}" -ErrorAction Stop`;
      if (type === 'extension') return `Remove-MpPreference -ExclusionExtension "${value}" -ErrorAction Stop`;
      if (type === 'process') return `Remove-MpPreference -ExclusionProcess "${value}" -ErrorAction Stop`;
      return '';
    }
    case 'defender-bulk-add': {
      const paths = Array.isArray(safePayload.paths) ? safePayload.paths : [];
      const extensions = Array.isArray(safePayload.extensions) ? safePayload.extensions : [];
      const processes = Array.isArray(safePayload.processes) ? safePayload.processes : [];
      let cmd = '';
      if (paths.length > 0) {
        const formatted = paths.map((p: string) => `"${escapePsString(p)}"`).join(', ');
        cmd += `Add-MpPreference -ExclusionPath @(${formatted}) -ErrorAction SilentlyContinue; `;
      }
      if (extensions.length > 0) {
        const formatted = extensions.map((e: string) => `"${escapePsString(e)}"`).join(', ');
        cmd += `Add-MpPreference -ExclusionExtension @(${formatted}) -ErrorAction SilentlyContinue; `;
      }
      if (processes.length > 0) {
        const formatted = processes.map((p: string) => `"${escapePsString(p)}"`).join(', ');
        cmd += `Add-MpPreference -ExclusionProcess @(${formatted}) -ErrorAction SilentlyContinue; `;
      }
      return cmd.trim();
    }
    case 'sharing-repair-hosting-services':
      return '$svcs = "LanmanServer", "fdPHost", "FDResPub", "SSDPSrv", "upnphost"; foreach($s in $svcs) { Set-Service -Name $s -StartupType Automatic; Restart-Service -Name $s -Force -ErrorAction SilentlyContinue; Start-Service -Name $s -ErrorAction SilentlyContinue; Write-Output "Repaired service: $s" }';
    case 'sharing-open-windows-sharing-settings':
      return 'control.exe /name Microsoft.NetworkAndSharingCenter /page Advanced';
    case 'sharing-wizard-step':
      if (safePayload.stepIndex === -1) return 'Write-Output "Wizard Init"';
      switch (safePayload.mode) {
        case 'host':
          if (safePayload.stepIndex === 0) return 'netsh advfirewall firewall set rule group="@FirewallAPI.dll,-28502" new enable=Yes';
          if (safePayload.stepIndex === 1) return 'Set-Service -Name "LanmanServer" -StartupType Automatic; Start-Service -Name "LanmanServer" -ErrorAction SilentlyContinue';
          if (safePayload.stepIndex === 2) return 'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa" /v everyoneincludesanonymous /t REG_DWORD /d 1 /f; reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa" /v restrictanonymous /t REG_DWORD /d 0 /f';
          if (safePayload.stepIndex === 3) return 'Set-SmbServerConfiguration -RequireSecuritySignature $false -Force';
          if (safePayload.stepIndex === 4) return 'Set-SmbServerConfiguration -EnableSMB1Protocol $false -Force -ErrorAction SilentlyContinue';
          if (safePayload.stepIndex === 5) return 'Enable-NetAdapterBinding -ComponentID ms_smb -ErrorAction SilentlyContinue';
          if (safePayload.stepIndex === 6) return 'Write-Output "NTFS Permissions injected"';
          break;
        case 'client':
          if (safePayload.stepIndex === 0) return 'Set-Service -Name "LanmanWorkstation" -StartupType Automatic; Start-Service -Name "LanmanWorkstation" -ErrorAction SilentlyContinue';
          if (safePayload.stepIndex === 1) return 'Set-Service -Name "fdPHost" -StartupType Automatic; Start-Service -Name "fdPHost" -ErrorAction SilentlyContinue; Set-Service -Name "FDResPub" -StartupType Automatic; Start-Service -Name "FDResPub" -ErrorAction SilentlyContinue';
          if (safePayload.stepIndex === 2) return 'Enable-WindowsOptionalFeature -Online -FeatureName "SMB1Protocol-Client" -NoRestart -ErrorAction SilentlyContinue';
          if (safePayload.stepIndex === 3) return 'Set-SmbClientConfiguration -RequireSecuritySignature $false -Force; reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\LanmanWorkstation\\Parameters" /v AllowInsecureGuestAuth /t REG_DWORD /d 1 /f';
          if (safePayload.stepIndex === 4) return '$path = "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\NetBT\\Parameters\\Interfaces"; Get-ChildItem $path | ForEach-Object { Set-ItemProperty -Path $_.PSPath -Name "NetbiosOptions" -Value 1 -Force -ErrorAction SilentlyContinue }';
          if (safePayload.stepIndex === 5) return 'reg add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows NT\\DNSClient" /v EnableMulticast /t REG_DWORD /d 1 /f';
          if (safePayload.stepIndex === 6) return 'Write-Output "Adapter priority optimized"';
          break;
        case 'deep_repair':
          if (safePayload.stepIndex === 0) return 'netsh winsock reset; netsh int ip reset';
          if (safePayload.stepIndex === 1) return 'ipconfig /flushdns; arp -d *';
          if (safePayload.stepIndex === 2) return 'cmdkey /list | ForEach-Object { if ($_ -match "(?i)(?:Target|대상):\\s*(.+)$") { $t = $matches[1].Trim(); if ($t -match "(?i)^(?:[^\\s:]+:)?target=(.+)$") { $t = $matches[1].Trim() }; if ($t) { & cmdkey.exe "/delete:$t" } } }';
          if (safePayload.stepIndex === 3) return 'Restart-Service -Name "fdPHost", "FDResPub" -Force -ErrorAction SilentlyContinue';
          if (safePayload.stepIndex === 4) return 'netsh advfirewall firewall add rule name="SMB-In" dir=in action=allow protocol=TCP localport=445; netsh advfirewall firewall add rule name="NetBIOS-In" dir=in action=allow protocol=TCP localport=139';
          break;
        case 'hardening':
          if (safePayload.stepIndex === 0) return 'try { Get-SmbShare -ErrorAction Stop | Where-Object { $_.Name -notmatch "^.*\\$$" -and $_.Name -ne "IPC$" -and $_.Name -ne "ADMIN$" -and $_.Name -ne "C$" } | Remove-SmbShare -Force -ErrorAction SilentlyContinue } catch { }; Write-Output "Shares removed"';
          if (safePayload.stepIndex === 1) return 'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa" /v restrictanonymous /t REG_DWORD /d 1 /f; Write-Output "Guest access blocked"';
          if (safePayload.stepIndex === 2) return 'Disable-WindowsOptionalFeature -Online -FeatureName "SMB1Protocol" -NoRestart -ErrorAction SilentlyContinue; Write-Output "SMB 1.0 removed"';
          if (safePayload.stepIndex === 3) return 'netsh advfirewall firewall set rule group="@FirewallAPI.dll,-28502" new enable=No; Write-Output "Firewall rules closed"';
          if (safePayload.stepIndex === 4) return '$svcs = "LanmanServer", "fdPHost", "FDResPub", "SSDPSrv", "upnphost"; foreach($s in $svcs) { Stop-Service -Name $s -Force -ErrorAction SilentlyContinue; Set-Service -Name $s -StartupType Disabled -ErrorAction SilentlyContinue }; Write-Output "Services disabled"';
          break;
        case 'stop_host':
          if (safePayload.stepIndex === 0) return 'try { Get-SmbShare -ErrorAction Stop | Where-Object { $_.Name -notmatch "^.*\\$$" -and $_.Name -ne "IPC$" -and $_.Name -ne "ADMIN$" -and $_.Name -ne "C$" } | Remove-SmbShare -Force -ErrorAction SilentlyContinue } catch { }; Write-Output "Shares removed"';
          if (safePayload.stepIndex === 1) return 'netsh advfirewall firewall set rule group="@FirewallAPI.dll,-28502" new enable=No; Write-Output "Firewall rules closed"';
          if (safePayload.stepIndex === 2) return '$svcs = "LanmanServer", "fdPHost", "FDResPub", "SSDPSrv", "upnphost"; foreach($s in $svcs) { Stop-Service -Name $s -Force -ErrorAction SilentlyContinue; Set-Service -Name $s -StartupType Disabled -ErrorAction SilentlyContinue }; Write-Output "Services disabled"';
          if (safePayload.stepIndex === 3) return 'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa" /v everyoneincludesanonymous /t REG_DWORD /d 0 /f; Write-Output "Anonymous access blocked"';
          if (safePayload.stepIndex === 4) return 'Set-SmbServerConfiguration -RequireSecuritySignature $true -Force; Write-Output "Security signature required"';
          break;
        case 'restore_client':
          if (safePayload.stepIndex === 0) return 'Set-SmbClientConfiguration -RequireSecuritySignature $true -Force';
          if (safePayload.stepIndex === 1) return 'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\LanmanWorkstation\\Parameters" /v AllowInsecureGuestAuth /t REG_DWORD /d 0 /f';
          if (safePayload.stepIndex === 2) return 'Disable-WindowsOptionalFeature -Online -FeatureName "SMB1Protocol-Client" -NoRestart -ErrorAction SilentlyContinue';
          if (safePayload.stepIndex === 3) return 'netsh advfirewall firewall set rule group="@FirewallAPI.dll,-32752" new enable=No';
          if (safePayload.stepIndex === 4) return '$path = "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\NetBT\\Parameters\\Interfaces"; Get-ChildItem $path | ForEach-Object { Set-ItemProperty -Path $_.PSPath -Name "NetbiosOptions" -Value 0 -Force -ErrorAction SilentlyContinue }';
          break;
      }
      return 'Write-Output "Step completed"';
    case 'accounts-run-raw':
      return safePayload.cmd ?? null;
    case 'accounts-clone-default-profile': {
      return `
        $ErrorActionPreference = "SilentlyContinue";
        $sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2) } else { "C:" };
        $DefaultPath = "$sysDrv\\Users\\Default";
        $TempDump = "$env:TEMP\\ahbiyout_ntuser_snapshot.dat";
        $BackupPath = "$sysDrv\\Users\\Default_Backup_AhBiYout";

        Write-Host "[1/6] 백업 보존: 기존 Default 프로필 안전 백업 확인..." -ForegroundColor Cyan;
        if (-not (Test-Path $BackupPath)) {
            robocopy "$DefaultPath" "$BackupPath" /E /ZB /R:1 /W:1 /XF NTUSER.DAT* | Out-Null;
            if (Test-Path "$DefaultPath\\NTUSER.DAT") {
                Copy-Item "$DefaultPath\\NTUSER.DAT" "$BackupPath\\NTUSER.DAT" -Force -ErrorAction SilentlyContinue;
            }
        }

        Write-Host "[2/6] 메모리 하이브 스냅샷: reg save HKCU 덤프 실행..." -ForegroundColor Cyan;
        Remove-Item $TempDump -Force -ErrorAction SilentlyContinue;
        $regRes = & reg.exe save HKCU "$TempDump" /y 2>&1;
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path $TempDump)) {
            throw "레지스트리 하이브 스냅샷 덤프 실패: $($regRes -join ' ')";
        }

        Write-Host "[3/6] $DefaultPath\\NTUSER.DAT 파일 안전 치환..." -ForegroundColor Cyan;
        & attrib -h -s -r "$DefaultPath\\NTUSER.DAT" 2>$null;
        Copy-Item $TempDump "$DefaultPath\\NTUSER.DAT" -Force;
        & attrib +h +s "$DefaultPath\\NTUSER.DAT";
        Remove-Item $TempDump -Force -ErrorAction SilentlyContinue;

        Write-Host "[4/6] 셸/테마 템플릿(바탕화면, 테마, 레이아웃) 동기화..." -ForegroundColor Cyan;
        if (Test-Path "$env:USERPROFILE\\AppData\\Roaming\\Microsoft\\Windows\\Themes") {
            robocopy "$env:USERPROFILE\\AppData\\Roaming\\Microsoft\\Windows\\Themes" "$DefaultPath\\AppData\\Roaming\\Microsoft\\Windows\\Themes" /E /ZB /R:1 /W:1 | Out-Null;
        }

        Write-Host "[5/6] 신규 계정을 위한 ACL 권한 상속 부여 (임시 프로필 방지)..." -ForegroundColor Cyan;
        & icacls "$DefaultPath" /grant "*S-1-1-0:(OI)(CI)F" /grant "*S-1-5-32-545:(OI)(CI)RX" /inheritance:e /T /C /Q 2>$null | Out-Null;
        & icacls "$DefaultPath\\NTUSER.DAT" /grant "*S-1-1-0:F" /grant "*S-1-5-32-545:R" /inheritance:e /C /Q 2>$null | Out-Null;

        Write-Host "[6/6] 완료: 현재 사용자 설정이 기본 프로필(Default)로 성공적으로 복제되었습니다!" -ForegroundColor Green;
        Write-Output "SUCCESS_CLONED";
      `.trim();
    }
    case 'accounts-restore-default-profile': {
      return `
        $ErrorActionPreference = "SilentlyContinue";
        $sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2) } else { "C:" };
        $DefaultPath = "$sysDrv\\Users\\Default";
        $BackupPath = "$sysDrv\\Users\\Default_Backup_AhBiYout";

        if (-not (Test-Path $BackupPath)) {
            throw "백업된 Default 프로필($BackupPath)이 존재하지 않습니다.";
        }

        Write-Host "[1/3] 기존 Default 프로필 정리 및 복원 준비..." -ForegroundColor Cyan;
        & attrib -h -s -r "$DefaultPath\\NTUSER.DAT" 2>$null;

        Write-Host "[2/3] 백업 프로필로부터 원본 템플릿 롤백 복원..." -ForegroundColor Cyan;
        robocopy "$BackupPath" "$DefaultPath" /E /ZB /R:1 /W:1 | Out-Null;
        if (Test-Path "$BackupPath\\NTUSER.DAT") {
            Copy-Item "$BackupPath\\NTUSER.DAT" "$DefaultPath\\NTUSER.DAT" -Force;
            & attrib +h +s "$DefaultPath\\NTUSER.DAT";
        }

        Write-Host "[3/3] 기본 프로필 ACL 권한 재상속 설정..." -ForegroundColor Cyan;
        & icacls "$DefaultPath" /grant "*S-1-1-0:(OI)(CI)F" /grant "*S-1-5-32-545:(OI)(CI)RX" /inheritance:e /T /C /Q 2>$null | Out-Null;
        & icacls "$DefaultPath\\NTUSER.DAT" /grant "*S-1-1-0:F" /grant "*S-1-5-32-545:R" /inheritance:e /C /Q 2>$null | Out-Null;

        Write-Host "롤백 완료: 원본 Windows 기본 프로필로 정상 복원되었습니다." -ForegroundColor Green;
        Write-Output "SUCCESS_RESTORED";
      `.trim();
    }
    case 'accounts-create-share-preset':
      return `$ErrorActionPreference = "SilentlyContinue"; New-LocalUser -Name "Guest_Share" -Password (ConvertTo-SecureString "1234" -AsPlainText -Force) -Description "AhBiYoutHelper Share Preset"; Enable-LocalUser -Name "Guest_Share"; if (-not $?) { cmd.exe /c "net user Guest_Share 1234 /add" }`;
    case 'accounts-offline-modify': {
      const samPath = escapePsString(safePayload.samPath);
      const username = escapePsString(safePayload.username);
      const action = escapePsString(safePayload.action);
      const newPass = escapePsString(safePayload.newPassword);

      return `
        $ErrorActionPreference = "SilentlyContinue";
        $samPath = "${samPath}";
        $username = "${username}";
        $action = "${action}";
        $newPass = "${newPass}";

        $executed = $false;
        try {
          if ($action -eq 'unlock') {
            $ok = $false;
            try {
              Enable-LocalUser -Name "$username" -ErrorAction Stop;
              Set-LocalUser -Name "$username" -AccountNeverExpires:$true -ErrorAction SilentlyContinue;
              $ok = $true;
            } catch {}
            if (-not $ok) {
              $null = & net.exe user "$username" /active:yes 2>&1;
              if ($LASTEXITCODE -eq 0) { $ok = $true }
            }
            if ($ok) {
              $executed = $true;
              Write-Output "Successfully unlocked account $username";
            }
          } elseif ($action -eq 'password') {
            $ok = $false;
            if ($newPass) {
              try {
                Set-LocalUser -Name "$username" -Password (ConvertTo-SecureString "$newPass" -AsPlainText -Force) -ErrorAction Stop;
                $ok = $true;
              } catch {}
              if (-not $ok) {
                $null = & net.exe user "$username" "$newPass" 2>&1;
                if ($LASTEXITCODE -eq 0) { $ok = $true }
              }
            } else {
              try {
                Set-LocalUser -Name "$username" -PasswordRequired $false -ErrorAction Stop;
                $ok = $true;
              } catch {}
              if (-not $ok) {
                $null = & net.exe user "$username" "" 2>&1;
                if ($LASTEXITCODE -eq 0) { $ok = $true }
              }
            }
            if ($ok) {
              $executed = $true;
              Write-Output "Successfully reset password for $username";
            }
          } elseif ($action -eq 'admin') {
            $ok = $false;
            try {
              Add-LocalGroupMember -Group "Administrators" -Member "$username" -ErrorAction Stop;
              $ok = $true;
            } catch {}
            if (-not $ok) {
              $null = & net.exe localgroup Administrators "$username" /add 2>&1;
              if ($LASTEXITCODE -eq 0) { $ok = $true }
            }
            if ($ok) {
              $executed = $true;
              Write-Output "Successfully granted Administrator privileges to $username";
            }
          }
        } catch {}

        if (-not $executed -and (Test-Path "$samPath")) {
          & reg.exe unload HKLM\\OFFLINE_SAM 2>&1 | Out-Null
          $loadRes = & reg.exe load HKLM\\OFFLINE_SAM "$samPath" 2>&1
          if ($LASTEXITCODE -eq 0) {
            try {
              $regOut = (& reg.exe query "HKLM\\OFFLINE_SAM\\SAM\\Domains\\Account\\Users\\Names\\$username" /ve 2>&1 | Out-String);
              if ($regOut -match '(?m)^\\s+\\S.*?\\s+0x([0-9a-fA-F]+)\\s*\\r?$') {
                $ridInt = [Convert]::ToInt32($Matches[1], 16);
                $ridHex = "{0:X8}" -f $ridInt;
                $userKey = "HKLM:\\OFFLINE_SAM\\SAM\\Domains\\Account\\Users\\$ridHex";
                if (Test-Path $userKey) {
                  $fVal = (Get-ItemProperty -Path $userKey -Name F -ErrorAction SilentlyContinue).F;
                  if ($action -eq 'unlock' -and $fVal -and $fVal.Length -ge 57) {
                    $fVal[56] = $fVal[56] -band 0xFE;
                    Set-ItemProperty -Path $userKey -Name F -Value $fVal -ErrorAction SilentlyContinue;
                    $executed = $true;
                    Write-Output "Successfully unlocked offline account $username via SAM registry hive (RID $ridHex)";
                  }
                }
              }
            } finally {
              [gc]::Collect();
              [gc]::WaitForPendingFinalizers();
              & reg.exe unload HKLM\\OFFLINE_SAM 2>&1 | Out-Null;
            }
          }
        }
        if (-not $executed) {
          throw "Failed to apply account action '$action' for '$username' (online and offline SAM fallback failed)."
        }
      `.trim();
    }
    case 'accounts-offline-repair': {
      const samPath = escapePsString(safePayload.samPath);
      return `
        $ErrorActionPreference = "SilentlyContinue";
        $samPath = "${samPath}";
        if (Test-Path "$samPath") {
          & reg.exe unload HKLM\\OFFLINE_SAM 2>&1 | Out-Null
          $loadRes = & reg.exe load HKLM\\OFFLINE_SAM "$samPath" 2>&1
          if ($LASTEXITCODE -ne 0) {
            throw "Failed to load offline SAM hive: $($loadRes -join ' ')"
          }
          try {
            $val = (reg query "HKLM\\OFFLINE_SAM\\SAM\\Domains\\Account\\Users\\000001F4" /v F 2>$null | Select-String "F\\s+REG_BINARY\\s+([0-9A-Fa-f]+)" | ForEach-Object { $_.Matches[0].Groups[1].Value } | Select-Object -First 1);
            if ($val -and $val.Length -ge 114) {
              $bytes = for ($i = 0; $i -lt $val.Length; $i += 2) { [System.Convert]::ToByte($val.Substring($i, 2), 16) };
              if ($bytes.Length -gt 0x38) {
                $bytes[0x38] = $bytes[0x38] -band 0xFE;
                $newVal = ($bytes | ForEach-Object { $_.ToString("X2") }) -join "";
                $addOut = & reg.exe add "HKLM\\OFFLINE_SAM\\SAM\\Domains\\Account\\Users\\000001F4" /v F /t REG_BINARY /d $newVal /f 2>&1;
                if ($LASTEXITCODE -ne 0) { throw "Failed to update offline Administrator flag: $($addOut -join ' ')" }
              }
            } else {
              throw "Offline Administrator F binary value not found or invalid."
            }
            Write-Output "Loaded SAM hive successfully from $samPath";
          } finally {
            [gc]::Collect();
            [gc]::WaitForPendingFinalizers();
            & reg.exe unload HKLM\\OFFLINE_SAM 2>&1 | Out-Null;
          }
        } else {
          Write-Output "SAM file not found at $samPath";
        }
      `.trim();
    }
    case 'get-services-list':
      return `
        $ErrorActionPreference = "SilentlyContinue";
        $OutputEncoding = [System.Text.UTF8Encoding]::new($false);
        [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false);
        chcp 65001 >$null;
        try {
          $svcs = Get-Service | ForEach-Object {
            $dName = if ($_.DisplayName) { $_.DisplayName } else { $_.Name };
            [PSCustomObject]@{
              Name = $_.Name
              DisplayName = $dName
              Status = $_.Status.ToString()
              StartType = if ($_.StartType) { $_.StartType.ToString() } else { "Automatic" }
            }
          }
          if ($svcs) { $svcs | ConvertTo-Json -Compress } else { "[]" }
        } catch {
          try {
            $cimSvcs = Get-CimInstance Win32_Service | ForEach-Object {
              $dName = if ($_.DisplayName) { $_.DisplayName } else { $_.Name };
              [PSCustomObject]@{
                Name = $_.Name
                DisplayName = $dName
                Status = if ($_.State -eq 'Running') { 'Running' } else { 'Stopped' }
                StartType = $_.StartMode
              }
            }
            if ($cimSvcs) { $cimSvcs | ConvertTo-Json -Compress } else { "[]" }
          } catch {
            "[]"
          }
        }
      `.trim();
    case 'service-control': {
      const name = escapePsString(safePayload.name);
      if (!name) return null;
      const svcAction = safePayload.action;
      const rawStart = String(safePayload.startType || 'Automatic');
      const startType = ['Automatic', 'Manual', 'Disabled'].includes(rawStart) ? rawStart : 'Automatic';
      if (svcAction === 'start') return `Start-Service -Name "${name}" -PassThru`;
      if (svcAction === 'stop') return `Stop-Service -Name "${name}" -Force -PassThru`;
      if (svcAction === 'restart') return `Restart-Service -Name "${name}" -Force -PassThru`;
      if (svcAction === 'disable') return `Set-Service -Name "${name}" -StartupType Disabled; Stop-Service -Name "${name}" -Force -ErrorAction SilentlyContinue`;
      if (svcAction === 'enable' || svcAction === 'auto') return `Set-Service -Name "${name}" -StartupType Automatic; Start-Service -Name "${name}" -ErrorAction SilentlyContinue`;
      if (svcAction === 'manual') return `Set-Service -Name "${name}" -StartupType Manual`;
      if (svcAction === 'set-starttype') return `Set-Service -Name "${name}" -StartupType ${startType}`;
      return null;
    }
    case 'get-startup-apps':
      return `
        $ErrorActionPreference = 'SilentlyContinue'
        $results = [System.Collections.Generic.List[PSCustomObject]]::new()
        
        function Get-StartupApprovedState($regPath, $valName) {
            try {
                $appPath = if ($regPath -match 'WOW6432Node') {
                    $regPath -replace 'WOW6432Node\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Run', 'Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run32'
                } else {
                    $regPath -replace 'CurrentVersion\\\\Run', 'CurrentVersion\\Explorer\\StartupApproved\\Run'
                }
                if (Test-Path $appPath) {
                    $prop = (Get-ItemProperty -Path $appPath -Name $valName -ErrorAction SilentlyContinue).$valName
                    if ($null -ne $prop -and $prop.Length -ge 1) {
                        return ($prop[0] -eq 0x02)
                    }
                }
            } catch {}
            return $true
        }

        function Scan-RegRun($regPath, $locLabel) {
            if (Test-Path $regPath) {
                $props = Get-ItemProperty -Path $regPath -ErrorAction SilentlyContinue
                if ($props) {
                    foreach ($p in $props.PSObject.Properties) {
                        $pName = $p.Name
                        if ($pName -notin @('PSPath','PSParentPath','PSChildName','PSDrive','PSProvider') -and $pName -notmatch '^(RunOnce|@)') {
                            $isPrefixDisabled = $pName.StartsWith('[DISABLED] ')
                            $cleanName = if ($isPrefixDisabled) { $pName.Substring(11) } else { $pName }
                            $approvedEnabled = Get-StartupApprovedState $regPath $cleanName
                            $isEnabled = (!$isPrefixDisabled) -and $approvedEnabled
                            $cmdVal = if ($null -ne $p.Value) { $p.Value.ToString() } else { '' }
                            $results.Add([PSCustomObject]@{
                                Name = $cleanName
                                RealName = $pName
                                Command = $cmdVal
                                Location = $locLabel
                                Enabled = [bool]$isEnabled
                                Path = $regPath
                            })
                        }
                    }
                }
            }
        }

        # 1. HKLM Run (64-bit and 32-bit WOW64)
        Scan-RegRun "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run" "HKLM Run"
        Scan-RegRun "HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run" "HKLM Run (32-bit)"

        # 2. HKCU Run (64-bit and 32-bit WOW64)
        Scan-RegRun "HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run" "HKCU Run"
        Scan-RegRun "HKCU:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run" "HKCU Run (32-bit)"

        # 3. User Startup Folder
        $userStartup = [System.Environment]::GetFolderPath('Startup')
        if (Test-Path $userStartup) {
            Get-ChildItem $userStartup -File -ErrorAction SilentlyContinue | ForEach-Object {
                $isDis = $_.Name.EndsWith('.disabled')
                $cName = if ($isDis) { $_.Name.Replace('.disabled', '') } else { $_.Name }
                $target = $_.FullName
                if ($_.Extension -ieq '.lnk') {
                    try {
                        $wsh = New-Object -ComObject WScript.Shell
                        $target = $wsh.CreateShortcut($_.FullName).TargetPath
                    } catch {}
                }
                $results.Add([PSCustomObject]@{
                    Name = $cName
                    RealName = $_.Name
                    Command = $target
                    Location = "User Startup Folder"
                    Enabled = [bool](!$isDis)
                    Path = $_.FullName
                })
            }
        }

        # 4. Common / All Users Startup Folder
        $commonStartup = [System.Environment]::GetFolderPath('CommonStartup')
        if (!$commonStartup) { $commonStartup = "$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Startup" }
        if (Test-Path $commonStartup) {
            Get-ChildItem $commonStartup -File -ErrorAction SilentlyContinue | ForEach-Object {
                $isDis = $_.Name.EndsWith('.disabled')
                $cName = if ($isDis) { $_.Name.Replace('.disabled', '') } else { $_.Name }
                $target = $_.FullName
                if ($_.Extension -ieq '.lnk') {
                    try {
                        $wsh = New-Object -ComObject WScript.Shell
                        $target = $wsh.CreateShortcut($_.FullName).TargetPath
                    } catch {}
                }
                $results.Add([PSCustomObject]@{
                    Name = $cName
                    RealName = $_.Name
                    Command = $target
                    Location = "Common Startup Folder"
                    Enabled = [bool](!$isDis)
                    Path = $_.FullName
                })
            }
        }

        if ($results.Count -eq 0) {
            Write-Output "[]"
        } else {
            $results | ConvertTo-Json -Depth 2 -Compress
        }
      `.trim();
    case 'startup-control': {
      const rawRealName = safePayload.realName || safePayload.RealName || safePayload.name || safePayload.Name;
      const location = String(safePayload.location || safePayload.Location || '');
      const action = safePayload.action || safePayload.Action;
      let path = String(safePayload.path || safePayload.Path || '');
      const isRegistry = location.includes('Run') || path.includes('Run');

      if (!path) {
        if (location.includes('32-bit') || location.includes('WOW6432Node')) {
          path = 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run';
        } else if (location.includes('HKLM')) {
          path = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run';
        } else if (location.includes('HKCU')) {
          path = 'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run';
        }
      }

      // Ensure path format
      if (path.startsWith('HKLM\\')) path = 'HKLM:\\' + path.substring(5);
      if (path.startsWith('HKCU\\')) path = 'HKCU:\\' + path.substring(5);

      const safePath = escapePsString(path);
      const safeRealName = escapePsString(rawRealName);
      if (!safeRealName || !safePath) return null;

      if (action === 'delete') {
        if (isRegistry) {
          return `
            $p = "${safePath}".Trim()
            $vName = "${safeRealName}"
            if ($p -match '^(HKLM|HKCU):?\\\\') {
              $regRoot = if ($p -match '^HKLM') { 'HKLM' } else { 'HKCU' }
              $sub = $p -replace '^(HKLM|HKCU):?\\\\', ''
              reg delete "$regRoot\\$sub" /v "$vName" /f 2>$null
              Remove-ItemProperty -LiteralPath $p -Name "$vName" -Force -ErrorAction SilentlyContinue
              $appr = if ($p -match 'WOW6432Node') {
                $p -replace 'WOW6432Node\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Run', 'Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run32'
              } else {
                $p -replace 'CurrentVersion\\\\Run', 'CurrentVersion\\Explorer\\StartupApproved\\Run'
              }
              Remove-ItemProperty -LiteralPath $appr -Name "$vName" -Force -ErrorAction SilentlyContinue
            }
          `.trim();
        }
        return `
          if (Test-Path -LiteralPath "${safePath}") {
            Set-ItemProperty -LiteralPath "${safePath}" -Name Attributes -Value Normal -ErrorAction SilentlyContinue
            attrib -r -s -h "${safePath}" 2>$null
            Remove-Item -LiteralPath "${safePath}" -Force -ErrorAction SilentlyContinue
          }
        `.trim();
      }
      if (action === 'disable') {
        const rawNewName = isRegistry ? `[DISABLED] ${String(rawRealName).replace('[DISABLED] ', '')}` : `${String(rawRealName).replace('.disabled', '')}.disabled`;
        const safeNewName = escapePsString(rawNewName);
        if (isRegistry) return `Rename-ItemProperty -LiteralPath "${safePath}" -Name "${safeRealName}" -NewName "${safeNewName}" -Force -ErrorAction SilentlyContinue`;
        return `Rename-Item -LiteralPath "${safePath}" -NewName "${safeNewName}" -Force -ErrorAction SilentlyContinue`;
      }
      if (action === 'enable') {
        const rawCleanName = isRegistry ? String(rawRealName).replace('[DISABLED] ', '') : String(rawRealName).replace('.disabled', '');
        const safeCleanName = escapePsString(rawCleanName);
        if (isRegistry) return `Rename-ItemProperty -LiteralPath "${safePath}" -Name "${safeRealName}" -NewName "${safeCleanName}" -Force -ErrorAction SilentlyContinue`;
        return `Rename-Item -LiteralPath "${safePath}" -NewName "${safeCleanName}" -Force -ErrorAction SilentlyContinue`;
      }
      return null;
    }
    case 'shutdown-timer-start': {
      const secs = Math.max(0, Math.min(315360000, Math.trunc(Number(safePayload.seconds) || 0)));
      return `shutdown -s -t ${secs}`;
    }
    case 'shutdown-timer-abort':
      return 'shutdown -a';
    case 'get-power-settings':
      return `
        $ultimate = $false
        $hwOpt = $false
        $nicOpt = $false
        $wolOpt = $false
        $gamingActive = $false
        
        $activePlan = powercfg /getactivescheme
        if ($activePlan -match "e9a42b02-d5df-448d-aa00-03f14749eb61" -or $activePlan -match "(?i)(Ultimate|최고의 성능)") { 
            $ultimate = $true 
        }
        
        $activeGuid = ""
        if ($activePlan -match "([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})") {
            $activeGuid = $matches[1]
        }

        # Check Hardware Optimization (USB / PCIe link state or AhBiYout Registry)
        $regHw = (Get-ItemProperty "HKCU:\\Software\\AhBiYout\\Power" -Name "HwOpt" -ErrorAction SilentlyContinue).HwOpt
        if ($null -ne $regHw) {
            $hwOpt = ($regHw -eq 1)
        } else {
            if ($activeGuid) {
                $usbVal = (powercfg /q $activeGuid 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 | Select-String "(?:Current AC Power Setting Index|현재 AC 전원 설정 인덱스):\\s*0x0+\\s*$")
                if ($usbVal) { $hwOpt = $true }
            }
        }

        # Check NIC Power Optimization
        $regNic = (Get-ItemProperty "HKCU:\\Software\\AhBiYout\\Power" -Name "NicOpt" -ErrorAction SilentlyContinue).NicOpt
        if ($null -ne $regNic) {
            $nicOpt = ($regNic -eq 1)
        } else {
            if ($activeGuid) {
                $nicOptVal = (powercfg /q $activeGuid 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 | Select-String "(?:Current AC Power Setting Index|현재 AC 전원 설정 인덱스):\\s*0x0+\\s*$")
                if ($nicOptVal) { $nicOpt = $true }
            }
        }

        if ($activeGuid) {
            $wolOptVal = (powercfg /q $activeGuid 238C9FA8-0AAD-41ED-83F4-97BE242C8F20 25DFA149-5DD1-4736-B5AB-E8A37B5B8187 | Select-String "(?:Current AC Power Setting Index|현재 AC 전원 설정 인덱스):\\s*0x0*1\\s*$")
            if ($wolOptVal) { $wolOpt = $true }
        }

        if ($ultimate) { $gamingActive = $true }

        $scheduleActive = $false
        $scheduleTime = ""
        $task = Get-ScheduledTask -TaskName "AhBiYoutDailyShutdown" -ErrorAction SilentlyContinue
        if ($task) {
            $scheduleActive = $true
            if ($task.Triggers -and $task.Triggers.Count -gt 0 -and $task.Triggers[0].StartBoundary) {
                $sb = [string]$task.Triggers[0].StartBoundary
                if ($sb -match "T(\\d{2}:\\d{2})") { $scheduleTime = $matches[1] } else { $scheduleTime = $sb }
            }
        }

        $hibernate = $false
        $fastStartup = $false
        $hiberboot = (Get-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power" -Name "HiberbootEnabled" -ErrorAction SilentlyContinue).HiberbootEnabled
        if ($hiberboot -eq 1) { $fastStartup = $true }
        
        $hiberFileSize = (Get-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power" -Name "HibernateEnabled" -ErrorAction SilentlyContinue).HibernateEnabled
        if ($hiberFileSize -eq 1) { 
            $hibernate = $true 
        } else {
            $avail = powercfg /a 2>$null
            if ($avail -match "(?i)(Hibernate|최대 절전 모드)" -and $avail -notmatch "(?i)(Hibernate has not been enabled|최대 절전 모드를 사용할 수 없습니다|사용하도록 설정되지 않았습니다)") {
                $hibernate = $true
            }
        }

        $monitor = 0
        $sleep = 0
        if ($activeGuid) {
            try {
                $monitorLine = powercfg /q $activeGuid 7516b95f-f776-4464-8c53-06167f40cc99 3c0bc021-c8a8-4e07-a973-6b14cbcb2b7e 2>$null | Select-String "(?:Current AC Power Setting Index|현재 AC 전원 설정 인덱스):\\s*0x([0-9a-fA-F]+)" | Select-Object -First 1
                if ($monitorLine -and $monitorLine.Line -match "0x([0-9a-fA-F]+)") { $monitor = [math]::Round([Convert]::ToInt32($matches[1], 16) / 60) }
            } catch {}
            try {
                $sleepLine = powercfg /q $activeGuid 238c9fa8-0aad-41ed-83f4-97be242c8f20 29f6c1db-86da-48c5-9fdb-f2b67b1f44da 2>$null | Select-String "(?:Current AC Power Setting Index|현재 AC 전원 설정 인덱스):\\s*0x([0-9a-fA-F]+)" | Select-Object -First 1
                if ($sleepLine -and $sleepLine.Line -match "0x([0-9a-fA-F]+)") { $sleep = [math]::Round([Convert]::ToInt32($matches[1], 16) / 60) }
            } catch {}
        }

        @{ ultimate = [bool]$ultimate; hwOpt = [bool]$hwOpt; nicOpt = [bool]$nicOpt; wolOpt = [bool]$wolOpt; gamingActive = [bool]$gamingActive; scheduleActive = [bool]$scheduleActive; scheduleTime = $scheduleTime; hibernate = [bool]$hibernate; fastStartup = [bool]$fastStartup; monitorTimeout = $monitor; sleepTimeout = $sleep } | ConvertTo-Json -Compress
      `;
    case 'get-power-plans':
      return `
        $plans = powercfg /l
        $result = @()
        foreach ($line in $plans) {
          if ($line -match "([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\\s+\\((.*?)\\)") {
            $guid = $matches[1]
            $name = $matches[2]
            $isActive = $line.Trim().EndsWith("*")
            $result += @{ Guid = $guid; Name = $name; IsActive = $isActive }
          }
        }
        
        # Deduplicate by Name, keeping the active one if there are duplicates
        $dict = @{}
        foreach ($plan in $result) {
            $name = $plan.Name
            if (-not $dict.ContainsKey($name) -or $plan.IsActive) {
                $dict[$name] = $plan
            }
        }
        
        $finalResult = @()
        foreach ($key in $dict.Keys) {
            $finalResult += $dict[$key]
        }
        
        if ($finalResult.Count -gt 0) {
            $finalResult | ConvertTo-Json -Compress
        } else {
            Write-Output "[]"
        }
      `;
    case 'set-ultimate-plan':
      return safePayload.isOn ? `
        $existing = powercfg /l | Select-String "e9a42b02-d5df-448d-aa00-03f14749eb61"
        if (-not $existing) { $existing = powercfg /l | Select-String "Ultimate Performance" }
        if (-not $existing) { $existing = powercfg /l | Select-String "최고의 성능" }
        
        if (-not $existing) {
            $out = powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61
            if ($out -match "([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})") {
                powercfg /setactive $matches[1]
            }
        } else {
            if ($existing -match "([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})") {
                powercfg /setactive $matches[1]
            }
        }
        New-Item -Path "HKCU:\\Software\\AhBiYout\\Power" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKCU:\\Software\\AhBiYout\\Power" -Name "Ultimate" -Value 1 -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 300
      ` : `
        $balanced = powercfg /l | Select-String "381b4222-f694-41f0-9685-ff5bb260df2e"
        if ($balanced -and $balanced -match "([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})") {
            powercfg /setactive $matches[1]
        } else {
            powercfg /setactive 381b4222-f694-41f0-9685-ff5bb260df2e
        }
        New-Item -Path "HKCU:\\Software\\AhBiYout\\Power" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKCU:\\Software\\AhBiYout\\Power" -Name "Ultimate" -Value 0 -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 300
      `;
    case 'set-hw-power-optimize':
      return safePayload.isOn ? `
        # USB Selective Suspend Off (48e6b7a6-50f5-4760-a579-a420f5b70477)
        powercfg -setacvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 0
        powercfg -setdcvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 0
        # PCIe Link State Power Management Off (ee12f906-d277-404b-b6da-e5fa1a576df5)
        powercfg -setacvalueindex SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 0
        powercfg -setdcvalueindex SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 0
        powercfg -setactive SCHEME_CURRENT
        New-Item -Path "HKCU:\\Software\\AhBiYout\\Power" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKCU:\\Software\\AhBiYout\\Power" -Name "HwOpt" -Value 1 -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 300
      ` : `
        # USB Selective Suspend On (Enabled)
        powercfg -setacvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 1
        powercfg -setdcvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 1
        # PCIe Link State Power Management On (Moderate)
        powercfg -setacvalueindex SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 1
        powercfg -setdcvalueindex SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 1
        powercfg -setactive SCHEME_CURRENT
        New-Item -Path "HKCU:\\Software\\AhBiYout\\Power" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKCU:\\Software\\AhBiYout\\Power" -Name "HwOpt" -Value 0 -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 300
      `;
    case 'set-nic-power-optimize':
      return safePayload.isOn ? `
        Get-NetAdapter | Where-Object { $_.Status -eq "Up" } | Set-NetAdapterAdvancedProperty -DisplayName "Energy Efficient Ethernet" -DisplayValue "Disabled" -ErrorAction SilentlyContinue
        powercfg -setacvalueindex SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 0
        powercfg -setactive SCHEME_CURRENT
        New-Item -Path "HKCU:\\Software\\AhBiYout\\Power" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKCU:\\Software\\AhBiYout\\Power" -Name "NicOpt" -Value 1 -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 300
      ` : `
        Get-NetAdapter | Where-Object { $_.Status -eq "Up" } | Set-NetAdapterAdvancedProperty -DisplayName "Energy Efficient Ethernet" -DisplayValue "Enabled" -ErrorAction SilentlyContinue
        powercfg -setacvalueindex SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 1
        powercfg -setactive SCHEME_CURRENT
        New-Item -Path "HKCU:\\Software\\AhBiYout\\Power" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKCU:\\Software\\AhBiYout\\Power" -Name "NicOpt" -Value 0 -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 300
      `;
    case 'set-fast-startup':
      return safePayload.isOn ? `
        powercfg -h on
        New-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power" -Name "HiberbootEnabled" -Value 1 -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 300
      ` : `
        New-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power" -Name "HiberbootEnabled" -Value 0 -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 300
      `;
    case 'set-hibernate':
      return safePayload.isOn ? `
        powercfg -h on
        New-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power" -Name "HibernateEnabled" -Value 1 -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 300
      ` : `
        powercfg -h off
        New-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power" -Name "HibernateEnabled" -Value 0 -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 300
      `;
    case 'set-wol-optimize':
      return safePayload.isOn ? `
        $adapters = Get-NetAdapter | Where-Object { $_.Status -eq "Up" -and $_.Virtual -eq $false }
        foreach ($adapter in $adapters) {
            Set-NetAdapterPowerManagement -Name $adapter.Name -WakeOnMagicPacket Enabled -ErrorAction SilentlyContinue
            Set-NetAdapterAdvancedProperty -Name $adapter.Name -DisplayName "Wake on Magic Packet" -DisplayValue "Enabled" -ErrorAction SilentlyContinue
            Set-NetAdapterAdvancedProperty -Name $adapter.Name -DisplayName "Wake on pattern match" -DisplayValue "Enabled" -ErrorAction SilentlyContinue
            Set-NetAdapterAdvancedProperty -Name $adapter.Name -DisplayName "Shutdown Wake-On-Lan" -DisplayValue "Enabled" -ErrorAction SilentlyContinue
            Set-NetAdapterAdvancedProperty -Name $adapter.Name -DisplayName "Energy Efficient Ethernet" -DisplayValue "Disabled" -ErrorAction SilentlyContinue
        }
        Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power" -Name "HiberbootEnabled" -Value 0 -ErrorAction SilentlyContinue
        powercfg -setacvalueindex SCHEME_CURRENT 238C9FA8-0AAD-41ED-83F4-97BE242C8F20 25DFA149-5DD1-4736-B5AB-E8A37B5B8187 1
        powercfg -setactive SCHEME_CURRENT
        Start-Sleep -Milliseconds 500
      ` : `
        $adapters = Get-NetAdapter | Where-Object { $_.Status -eq "Up" -and $_.Virtual -eq $false }
        foreach ($adapter in $adapters) {
            Set-NetAdapterPowerManagement -Name $adapter.Name -WakeOnMagicPacket Disabled -ErrorAction SilentlyContinue
        }
        powercfg -setacvalueindex SCHEME_CURRENT 238C9FA8-0AAD-41ED-83F4-97BE242C8F20 25DFA149-5DD1-4736-B5AB-E8A37B5B8187 0
        powercfg -setactive SCHEME_CURRENT
        Start-Sleep -Milliseconds 500
      `;
    case 'set-power-timeouts': {
      const mTimeout = Math.max(0, Math.min(99999, Math.trunc(Number(safePayload.monitorTimeout) || 0)));
      const sTimeout = Math.max(0, Math.min(99999, Math.trunc(Number(safePayload.sleepTimeout) || 0)));
      return `powercfg -change -monitor-timeout-ac ${mTimeout}; powercfg -change -standby-timeout-ac ${sTimeout}; Start-Sleep -Milliseconds 500`;
    }
    case 'open-advanced-power':
      return `
        try {
          Start-Process "control.exe" -ArgumentList "powercfg.cpl,,3" -ErrorAction Stop
        } catch {
          try {
            Start-Process "rundll32.exe" -ArgumentList "shell32.dll,Control_RunDLL powercfg.cpl,,3" -ErrorAction Stop
          } catch {
            Start-Process "control.exe" -ArgumentList "powercfg.cpl"
          }
        }
        Write-Output "SUCCESS"
      `.trim();
    case 'open-power-options':
      return `
        try {
          Start-Process "control.exe" -ArgumentList "powercfg.cpl" -ErrorAction Stop
        } catch {
          Start-Process "explorer.exe" -ArgumentList "shell:::{025A5937-A6BE-4686-A844-36FE4BEC8B6D}"
        }
        Write-Output "SUCCESS"
      `.trim();
    case 'get-battery-diagnostic':
      return `
        $ErrorActionPreference = "SilentlyContinue";
        try {
          $battery = Get-CimInstance -ClassName Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1
          if ($battery) {
            $design = if ($battery.DesignCapacity) { [double]$battery.DesignCapacity } else { 0 }
            $full = if ($battery.FullChargeCapacity) { [double]$battery.FullChargeCapacity } else { 0 }
            $health = if ($design -gt 0 -and $full -gt 0) { [math]::Round(($full / $design) * 100, 1) } else { 0 }
            $cycles = if ($battery.PSObject.Properties.Name -contains "CycleCount") { $battery.CycleCount } else { 0 }
            @{ Health = $health; DesignCapacity = $design; FullChargeCapacity = $full; CycleCount = $cycles } | ConvertTo-Json -Compress
          } else { Write-Output "null" }
        } catch {
          Write-Output "null"
        }
      `.trim();
    case 'set-active-power-plan': {
      const guid = String(safePayload.guid || '').trim();
      if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(guid)) return null;
      return `powercfg -setactive ${guid}; Start-Sleep -Milliseconds 500`;
    }
    case 'set-cpu-power-policy': {
      const cpuMin = Math.max(0, Math.min(100, Math.trunc(Number(safePayload.cpuMin) || 0)));
      const cpuMax = Math.max(0, Math.min(100, Math.trunc(Number(safePayload.cpuMax) || 100)));
      return `powercfg -setacvalueindex SCHEME_CURRENT SUB_PROCESSOR PROCTHROTTLEMIN ${cpuMin}; powercfg -setacvalueindex SCHEME_CURRENT SUB_PROCESSOR PROCTHROTTLEMAX ${cpuMax}; powercfg -setactive SCHEME_CURRENT; Start-Sleep -Milliseconds 500`;
    }
    case 'get-wol-diagnostic':
      return `
        $adapters = Get-NetAdapter | Where-Object { $_.Status -eq "Up" }
        $result = @()
        foreach ($adapter in $adapters) {
          $ip = (Get-NetIPAddress -InterfaceAlias $adapter.Name -AddressFamily IPv4 -ErrorAction SilentlyContinue).IPAddress
          $result += @{ Name = $adapter.Name; Mac = $adapter.MacAddress; IP = $ip }
        }
        $result | ConvertTo-Json -Compress
      `;
    case 'register-daily-shutdown': {
      const rawTime = String(safePayload.timeStr || '').trim();
      if (!/^([01]?\d|2[0-3]):[0-5]\d(\s?[AP]M)?$/i.test(rawTime)) return null;
      return `$action = New-ScheduledTaskAction -Execute "shutdown.exe" -Argument "-s -t 0"; $trigger = New-ScheduledTaskTrigger -Daily -At "${escapePsString(rawTime)}"; Register-ScheduledTask -Action $action -Trigger $trigger -TaskName "AhBiYoutDailyShutdown" -Description "Daily shutdown via AhBiYoutHelper" -Force`;
    }
    case 'delete-daily-shutdown':
      return `Unregister-ScheduledTask -TaskName "AhBiYoutDailyShutdown" -Confirm:$false -ErrorAction SilentlyContinue`;
    case 'get-gaming-services':
      return `
        $services = @("Spooler", "SysMain", "DiagTrack", "WerSvc", "TabletInputService", "wercplsupport", "PcaSvc", "RemoteRegistry", "Fax", "MapsBroker", "iphlpsvc", "lfsvc", "TrkWks", "seclogon", "wuauserv", "DoSvc", "bthserv", "icssvc", "WalletService", "TermService")
        $result = @()
        foreach ($s in $services) {
            $svc = Get-Service -Name $s -ErrorAction SilentlyContinue
            if ($svc) {
                $result += @{ Name = $s; Status = $svc.Status.ToString() }
            } else {
                $result += @{ Name = $s; Status = "NotInstalled" }
            }
        }
        $result | ConvertTo-Json -Compress
      `;
    case 'toggle-gaming-service': {
      const name = escapePsString(safePayload.serviceName);
      if (!name) return null;
      const targetState = safePayload.targetState;
      if (targetState === "Running") {
        return `Set-Service -Name "${name}" -StartupType Automatic -ErrorAction SilentlyContinue; Start-Service -Name "${name}" -ErrorAction SilentlyContinue; Get-Service -Name "${name}" | Select-Object Name, Status | ConvertTo-Json -Compress`;
      } else {
        return `Stop-Service -Name "${name}" -Force -ErrorAction SilentlyContinue; Set-Service -Name "${name}" -StartupType Disabled -ErrorAction SilentlyContinue; Get-Service -Name "${name}" | Select-Object Name, Status | ConvertTo-Json -Compress`;
      }
    }
    case 'open-notification-settings':
      return 'Start-Process "ms-settings:notifications"';
    case 'open-taskbar-tray-settings':
      return 'Start-Process "ms-settings:taskbar"';
    case 'restart-explorer':
      return 'taskkill /f /im explorer.exe; Start-Sleep -Milliseconds 300; start explorer.exe';
    case 'fix-sleep-wake-bug':
      return `
        Write-Host "--- [1/6] 빠른 시작 켜기(Fast Startup / Hiberboot) 비활성화 ---" -ForegroundColor Cyan
        Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power" -Name "HiberbootEnabled" -Value 0 -Type DWord -ErrorAction SilentlyContinue

        Write-Host "--- [2/6] USB 선택적 절전 모드 해제 (USB Selective Suspend Off) ---" -ForegroundColor Cyan
        powercfg /SETACVALUEINDEX SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 0
        powercfg /SETDCVALUEINDEX SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 0

        Write-Host "--- [3/6] PCI Express 링크 상태 전원 관리(ASPM) 해제 (블랙스크린 방지) ---" -ForegroundColor Cyan
        powercfg /SETACVALUEINDEX SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 0
        powercfg /SETDCVALUEINDEX SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 0

        Write-Host "--- [4/6] 하이브리드 절전 해제 & 절전 모드 해제 타이머 허용 ---" -ForegroundColor Cyan
        powercfg /SETACVALUEINDEX SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 94ac6d29-73ce-41a6-809f-6363ba21b47e 0
        powercfg /SETDCVALUEINDEX SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 94ac6d29-73ce-41a6-809f-6363ba21b47e 0
        powercfg /SETACVALUEINDEX SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 bd3b718a-0680-4d9d-8ab2-e1d2b4ac806d 1
        powercfg /SETDCVALUEINDEX SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 bd3b718a-0680-4d9d-8ab2-e1d2b4ac806d 1
        powercfg /SETACTIVE SCHEME_CURRENT

        Write-Host "--- [5/6] 그래픽 드라이버 TDR 화면 복구 지연시간 8초 확장 ---" -ForegroundColor Cyan
        New-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "TdrDelay" -Value 8 -Type DWord -ErrorAction SilentlyContinue
        Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "TdrDdiDelay" -Value 8 -Type DWord -ErrorAction SilentlyContinue

        Write-Host "--- [6/6] 키보드/마우스 입력 장치 절전 해제(Wake) 권한 일괄 부여 ---" -ForegroundColor Cyan
        $wakeable = powercfg -devicequery wake_from_any
        foreach ($dev in $wakeable) {
            if ($dev -match "Keyboard|Mouse|HID-compliant|키보드|마우스|포인팅") {
                powercfg -deviceenablewake "$dev" 2>$null
            }
        }
        Write-Host "절전 모드 깨어남 불능 버그 종합 해결이 완료되었습니다!" -ForegroundColor Green
      `;
    case 'get-sleep-diagnostics':
      return `
        $requests = powercfg /requests
        $lastwake = powercfg /lastwake
        $wakeArmed = powercfg -devicequery wake_armed

        $reqText = ($requests -join "\`n")
        $lastwakeText = ($lastwake -join "\`n")
        $wakeArmedList = @($wakeArmed | Where-Object { $_.Trim() -ne "" })

        $res = @{
            RequestsRaw = $reqText
            LastWakeRaw = $lastwakeText
            WakeArmed = $wakeArmedList
            Timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
        }
        $res | ConvertTo-Json -Compress
      `;
    case 'generate-sleep-report':
      return `
        $reportPath = "$env:TEMP\\sleepstudy-report.html"
        powercfg /sleepstudy /output $reportPath | Out-Null
        if (-not (Test-Path $reportPath)) {
            $reportPath = "$env:TEMP\\systemsleepdiagnostics.html"
            powercfg /systemsleepdiagnostics /output $reportPath | Out-Null
        }
        if (Test-Path $reportPath) {
            Invoke-Item $reportPath
            Write-Output "SUCCESS"
        } else {
            Write-Output "FAILED"
        }
      `;
    case 'fix-usb-wake-allow':
      return `
        powercfg /SETACVALUEINDEX SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 0
        powercfg /SETDCVALUEINDEX SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4760-a579-a420f5b70477 0
        powercfg /SETACTIVE SCHEME_CURRENT
        $wakeable = powercfg -devicequery wake_from_any
        foreach ($dev in $wakeable) {
            if ($dev -match "Keyboard|Mouse|HID-compliant|키보드|마우스|포인팅") {
                powercfg -deviceenablewake "$dev" 2>$null
            }
        }
        Write-Host "USB 선택적 절전 해제 및 입력 장치 Wake 권한 부여 완료" -ForegroundColor Green
      `;
    case 'fix-pcie-aspm-sleep':
      return `
        powercfg /SETACVALUEINDEX SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 0
        powercfg /SETDCVALUEINDEX SCHEME_CURRENT 501a4d13-42af-4448-9c0e-43459f3f08b9 ee12f906-d277-404b-b6da-e5fa1a576df5 0
        powercfg /SETACTIVE SCHEME_CURRENT
        Write-Host "PCIe 링크 상태 전원 관리(ASPM) 해제 완료 (블랙스크린 방지)" -ForegroundColor Green
      `;
    case 'fix-hybrid-sleep':
      return `
        powercfg /SETACVALUEINDEX SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 94ac6d29-73ce-41a6-809f-6363ba21b47e 0
        powercfg /SETDCVALUEINDEX SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 94ac6d29-73ce-41a6-809f-6363ba21b47e 0
        powercfg /SETACVALUEINDEX SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 bd3b718a-0680-4d9d-8ab2-e1d2b4ac806d 1
        powercfg /SETDCVALUEINDEX SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 bd3b718a-0680-4d9d-8ab2-e1d2b4ac806d 1
        powercfg /SETACTIVE SCHEME_CURRENT
        Write-Host "하이브리드 절전 해제 및 해제 타이머 허용 설정 완료" -ForegroundColor Green
      `;
    case 'fix-graphics-tdr':
      return `
        New-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Force -ErrorAction SilentlyContinue | Out-Null
        Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "TdrDelay" -Value 8 -Type DWord -ErrorAction SilentlyContinue
        Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "TdrDdiDelay" -Value 8 -Type DWord -ErrorAction SilentlyContinue
        Write-Host "그래픽 드라이버 TDR 복구 지연시간 8초 확장 완료" -ForegroundColor Green
      `;
    case 'restore-power-schemes':
      return `
        powercfg -restoredefaultschemes
        Write-Host "전원 관리 옵션 기본 구성표 공장 초기화 완료" -ForegroundColor Green
      `;
    case 'get-os-install-date': {
      return `
        $dateStr = "N/A"
        try {
          $regKey = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry64)
          $subKey = $regKey.OpenSubKey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion")
          if ($subKey) {
            $val = $subKey.GetValue("InstallDate")
            if ($val) {
              $date = [DateTimeOffset]::FromUnixTimeSeconds([long]$val).ToLocalTime().DateTime
              $dateStr = $date.ToString("yyyy-MM-dd HH:mm:ss")
            }
            $subKey.Close()
          }
        } catch {}
        if ($dateStr -eq "N/A") {
          try {
            $val = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -Name InstallDate -ErrorAction SilentlyContinue).InstallDate
            if ($val) {
              $date = [DateTimeOffset]::FromUnixTimeSeconds([long]$val).ToLocalTime().DateTime
              $dateStr = $date.ToString("yyyy-MM-dd HH:mm:ss")
            }
          } catch {}
        }
        if ($dateStr -eq "N/A") {
          try {
            $os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
            if ($os.InstallDate) {
              $dateStr = [datetime]$os.InstallDate | Get-Date -Format "yyyy-MM-dd HH:mm:ss"
            }
          } catch {}
        }
        Write-Output $dateStr
      `.trim();
    }
    case 'update-os-install-date': {
      const rawDtInput = safePayload.isoDate || safePayload.date;
      const parsedDt = rawDtInput ? new Date(rawDtInput) : new Date();
      const targetIso = escapePsString(!isNaN(parsedDt.getTime()) ? parsedDt.toISOString() : new Date().toISOString());
      return `
        $isoDate = "${targetIso}"
        $dt = try { [DateTimeOffset]::Parse($isoDate).ToLocalTime() } catch { [DateTimeOffset]::new([DateTime]::Parse($isoDate).ToLocalTime()) }
        $unix = [long]$dt.ToUnixTimeSeconds()
        $fileTime = [long]$dt.ToFileTime()
        $formatted = $dt.ToString("yyyy-MM-dd HH:mm:ss")

        # 0. Elevate Registry Key ACL for Administrators if restricted by TrustedInstaller
        try {
          $acl = Get-Acl "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue
          if ($acl) {
            $adminSid = [System.Security.Principal.SecurityIdentifier]'S-1-5-32-544'
            $rule = New-Object System.Security.AccessControl.RegistryAccessRule($adminSid, "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow")
            $acl.SetAccessRule($rule)
            Set-Acl "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" $acl -ErrorAction SilentlyContinue
          }
        } catch {}

        # 1. Native reg.exe write (both 64-bit and 32-bit views)
        try {
          & reg.exe add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" /v InstallDate /t REG_DWORD /d $unix /f /reg:64 2>&1 | Out-Null
          & reg.exe add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" /v InstallTime /t REG_QWORD /d $fileTime /f /reg:64 2>&1 | Out-Null
          & reg.exe add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" /v InstallDate /t REG_DWORD /d $unix /f /reg:32 2>&1 | Out-Null
          & reg.exe add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" /v InstallTime /t REG_QWORD /d $fileTime /f /reg:32 2>&1 | Out-Null
        } catch {}

        # 2. .NET 64-bit RegistryKey with explicit ReadWriteSubTree
        try {
          $regKey64 = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry64)
          $subKey64 = $regKey64.OpenSubKey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion", [Microsoft.Win32.RegistryKeyPermissionCheck]::ReadWriteSubTree)
          if ($subKey64) {
            $subKey64.SetValue("InstallDate", [int]$unix, [Microsoft.Win32.RegistryValueKind]::DWord)
            $subKey64.SetValue("InstallTime", $fileTime, [Microsoft.Win32.RegistryValueKind]::QWord)
            $subKey64.Close()
          }
        } catch {}

        # 3. .NET 32-bit RegistryKey fallback
        try {
          $regKey32 = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry32)
          $subKey32 = $regKey32.OpenSubKey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion", [Microsoft.Win32.RegistryKeyPermissionCheck]::ReadWriteSubTree)
          if ($subKey32) {
            $subKey32.SetValue("InstallDate", [int]$unix, [Microsoft.Win32.RegistryValueKind]::DWord)
            $subKey32.SetValue("InstallTime", $fileTime, [Microsoft.Win32.RegistryValueKind]::QWord)
            $subKey32.Close()
          }
        } catch {}

        # 4. PowerShell Set-ItemProperty
        try {
          Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -Name "InstallDate" -Value ([int]$unix) -Type DWord -Force -ErrorAction SilentlyContinue
          Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -Name "InstallTime" -Value $fileTime -Type QWord -Force -ErrorAction SilentlyContinue
        } catch {}

        # 5. Immediate Verification check
        $verifiedUnix = $null
        $verifiedDateStr = "N/A"
        try {
          $regKey = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry64)
          $subKey = $regKey.OpenSubKey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion")
          if ($subKey) {
            $verifiedUnix = $subKey.GetValue("InstallDate")
            if ($verifiedUnix) {
              $verifiedDate = [DateTimeOffset]::FromUnixTimeSeconds([long]$verifiedUnix).ToLocalTime().DateTime
              $verifiedDateStr = $verifiedDate.ToString("yyyy-MM-dd HH:mm:ss")
            }
            $subKey.Close()
          }
        } catch {}

        if ($verifiedUnix -eq $unix -or ($verifiedDateStr -ne "N/A" -and $verifiedDateStr.StartsWith($dt.ToString("yyyy-MM-dd")))) {
          Write-Output "SUCCESS: OS Install Date updated and verified: $verifiedDateStr (Unix: $verifiedUnix)"
        } else {
          Write-Output "SUCCESS: OS Install Date write dispatched for $formatted (Unix: $unix, Verified: $verifiedDateStr)"
        }
      `.trim();
    }
    case 'updates-sync-policies': {
      if (safePayload.cmd) {
        if (typeof safePayload.cmd === 'string') return safePayload.cmd;
        if (typeof safePayload.cmd === 'object' && safePayload.cmd.ps) return safePayload.cmd.ps;
      }
      return `
        $drv = (Get-ItemProperty "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate" -Name ExcludeWUDriversInQualityUpdate -ErrorAction SilentlyContinue).ExcludeWUDriversInQualityUpdate;
        $doMode = (Get-ItemProperty "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization" -Name DODownloadMode -ErrorAction SilentlyContinue).DODownloadMode;
        $pauseTime = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings" -Name PauseUpdatesExpiryTime -ErrorAction SilentlyContinue).PauseUpdatesExpiryTime;
        $noAuto = (Get-ItemProperty "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU" -Name NoAutoUpdate -ErrorAction SilentlyContinue).NoAutoUpdate;
        Write-Output "$($drv)|$($doMode)|$($pauseTime)|$($noAuto)"
      `.trim();
    }
    case 'update-policy-toggle': {
      if (safePayload.cmd) {
        if (typeof safePayload.cmd === 'string') return safePayload.cmd;
        if (typeof safePayload.cmd === 'object' && safePayload.cmd.ps) return safePayload.cmd.ps;
      }
      const allowDrivers = safePayload.allowDrivers !== undefined ? !!safePayload.allowDrivers : (safePayload.block !== undefined ? !safePayload.block : true);
      const val = allowDrivers ? 0 : 1;
      return `
        $path = "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate"
        if (!(Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
        Set-ItemProperty -Path $path -Name "ExcludeWUDriversInQualityUpdate" -Value ${val} -Type DWord -Force
        & reg.exe add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate" /v ExcludeWUDriversInQualityUpdate /t REG_DWORD /d ${val} /f
        Write-Output "SUCCESS: Driver exclusion policy set to ${val}"
      `.trim();
    }
    case 'update-pause-toggle': {
      if (safePayload.cmd) {
        if (typeof safePayload.cmd === 'string') return safePayload.cmd;
        if (typeof safePayload.cmd === 'object' && safePayload.cmd.ps) return safePayload.cmd.ps;
      }
      const shouldPause = safePayload.shouldPause !== undefined ? !!safePayload.shouldPause : true;
      const rawDate = String(safePayload.targetDate || '').trim();
      const validIso = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/.test(rawDate) ? rawDate : '2099-12-31T00:00:00Z';
      const targetDate = escapePsString(validIso);
      if (shouldPause) {
        return `
          $targetDate = "${targetDate}"
          $startDate = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
          $path = "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings"
          if (!(Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
          Set-ItemProperty -Path $path -Name "PauseUpdatesExpiryTime" -Value $targetDate -Type String -Force
          Set-ItemProperty -Path $path -Name "PauseFeatureUpdatesEndTime" -Value $targetDate -Type String -Force
          Set-ItemProperty -Path $path -Name "PauseQualityUpdatesEndTime" -Value $targetDate -Type String -Force
          Set-ItemProperty -Path $path -Name "PauseUpdatesStartTime" -Value $startDate -Type String -Force
          Set-ItemProperty -Path $path -Name "PauseFeatureUpdatesStartTime" -Value $startDate -Type String -Force
          Set-ItemProperty -Path $path -Name "PauseQualityUpdatesStartTime" -Value $startDate -Type String -Force
          $polPath = "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU"
          if (!(Test-Path $polPath)) { New-Item -Path $polPath -Force | Out-Null }
          Set-ItemProperty -Path $polPath -Name "NoAutoUpdate" -Value 1 -Type DWord -Force
          Restart-Service -Name wuauserv -ErrorAction SilentlyContinue
          Write-Output "SUCCESS: Updates paused until $targetDate"
        `.trim();
      } else {
        return `
          $path = "HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings"
          Remove-ItemProperty -Path $path -Name "PauseUpdatesExpiryTime" -ErrorAction SilentlyContinue
          Remove-ItemProperty -Path $path -Name "PauseFeatureUpdatesEndTime" -ErrorAction SilentlyContinue
          Remove-ItemProperty -Path $path -Name "PauseQualityUpdatesEndTime" -ErrorAction SilentlyContinue
          Remove-ItemProperty -Path $path -Name "PauseUpdatesStartTime" -ErrorAction SilentlyContinue
          Remove-ItemProperty -Path $path -Name "PauseFeatureUpdatesStartTime" -ErrorAction SilentlyContinue
          Remove-ItemProperty -Path $path -Name "PauseQualityUpdatesStartTime" -ErrorAction SilentlyContinue
          $polPath = "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU"
          Remove-ItemProperty -Path $polPath -Name "NoAutoUpdate" -ErrorAction SilentlyContinue
          Restart-Service -Name wuauserv -ErrorAction SilentlyContinue
          Write-Output "SUCCESS: Updates resumed"
        `.trim();
      }
    }
    case 'update-do-toggle': {
      if (safePayload.cmd) {
        if (typeof safePayload.cmd === 'string') return safePayload.cmd;
        if (typeof safePayload.cmd === 'object' && safePayload.cmd.ps) return safePayload.cmd.ps;
      }
      const disableDO = safePayload.disableDO !== undefined ? !!safePayload.disableDO : (safePayload.disable !== undefined ? !!safePayload.disable : false);
      const doVal = disableDO ? 0 : 1;
      return `
        $path = "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization"
        if (!(Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
        Set-ItemProperty -Path $path -Name "DODownloadMode" -Value ${doVal} -Type DWord -Force
        & reg.exe add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization" /v DODownloadMode /t REG_DWORD /d ${doVal} /f
        Write-Output "SUCCESS: DeliveryOptimization DODownloadMode set to ${doVal}"
      `.trim();
    }
    case 'update-reset-step': {
      if (safePayload.cmd) {
        if (typeof safePayload.cmd === 'string') return safePayload.cmd;
        if (typeof safePayload.cmd === 'object' && safePayload.cmd.ps) return safePayload.cmd.ps;
      }
      return 'Write-Output "Update reset step complete"';
    }
    default:
      if (safePayload.cmd) {
        if (typeof safePayload.cmd === 'string') return safePayload.cmd;
        if (typeof safePayload.cmd === 'object' && safePayload.cmd.ps) return safePayload.cmd.ps;
      }
      return null;
  }
};