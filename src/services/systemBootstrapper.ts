import { systemApi } from '@/services/systemApi';

export interface WinpeDriveInfo {
  drive: string;
  name: string;
  version: string;
}

export interface SystemBootstrapData {
  hasPowerShell: boolean;
  isWinPE: boolean;
  targetDrive: string;
  bootDrive?: string;
  editionId: string;
  displayVersion: string;
  caption: string;
  user: string;
  isAdmin: boolean;
  basePath: string;
  winDrives?: WinpeDriveInfo[];
}

const DETECT_WIN_DRIVES_PS_BLOCK = `
  $target = "C:"
  $drivesList = @()
  try {
    $allDrives = [System.IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq 'Fixed' -and $_.Name -ne 'X:\\' }
    foreach ($disk in $allDrives) {
      $dl = $disk.Name.Substring(0, 2)
      if (Test-Path "$dl\\Windows\\System32") {
        $driveLetter = $dl.Substring(0, 1)
        $osName = "Windows"
        $osVer = ""
        $detectedBuild = 0
        
        $regPath = "$dl\\Windows\\System32\\config\\SOFTWARE"
        if (Test-Path $regPath) {
          try {
            & reg.exe unload "HKLM\\TempOffline_$driveLetter" 2>&1 | Out-Null
            $loadRes = & reg.exe load "HKLM\\TempOffline_$driveLetter" "$regPath" 2>&1
            if ($LASTEXITCODE -eq 0) {
              try {
                $prodName = (Get-ItemProperty "HKLM:\\TempOffline_$driveLetter\\Microsoft\\Windows NT\\CurrentVersion" -Name ProductName -ErrorAction SilentlyContinue).ProductName
                $dispVer = (Get-ItemProperty "HKLM:\\TempOffline_$driveLetter\\Microsoft\\Windows NT\\CurrentVersion" -Name DisplayVersion -ErrorAction SilentlyContinue).DisplayVersion
                $regBuild = (Get-ItemProperty "HKLM:\\TempOffline_$driveLetter\\Microsoft\\Windows NT\\CurrentVersion" -Name CurrentBuild -ErrorAction SilentlyContinue).CurrentBuild
                if (!$regBuild) {
                  $regBuild = (Get-ItemProperty "HKLM:\\TempOffline_$driveLetter\\Microsoft\\Windows NT\\CurrentVersion" -Name CurrentBuildNumber -ErrorAction SilentlyContinue).CurrentBuildNumber
                }
                $parsedBuild = 0
                if ($regBuild -and [int]::TryParse([string]$regBuild, [ref]$parsedBuild)) { $detectedBuild = $parsedBuild }
                if (!$dispVer) {
                  $dispVer = (Get-ItemProperty "HKLM:\\TempOffline_$driveLetter\\Microsoft\\Windows NT\\CurrentVersion" -Name ReleaseId -ErrorAction SilentlyContinue).ReleaseId
                }
                if ($prodName) { $osName = $prodName }
                if ($dispVer) { $osVer = $dispVer }
              } finally {
                & reg.exe unload "HKLM\\TempOffline_$driveLetter" 2>&1 | Out-Null
              }
            }
          } catch {}
        }
        
        try {
          $kernelPath = "$dl\\Windows\\System32\\ntoskrnl.exe"
          if (Test-Path $kernelPath) {
            $vInfo = (Get-Item $kernelPath).VersionInfo
            $prodVer = $vInfo.ProductVersion
            $kBuild = $vInfo.ProductBuildPart
            if (!$kBuild) { $kBuild = $vInfo.FileBuildPart }
            if (!$kBuild -and $prodVer -match '10\\.0\\.(\\d+)') {
              $kBuild = [int]$matches[1]
            }
            if ($kBuild -gt 0) {
              $detectedBuild = [int]$kBuild
            }
            if (!$osVer) {
              $osVer = $prodVer
            }
          }
        } catch {}
        
        if ($detectedBuild -ge 22000) {
          if ($osName -eq "Windows" -or $osName -match "Windows 10/11") {
            $osName = "Windows 11"
          } elseif ($osName -match "Windows 10") {
            $osName = $osName -replace "Windows 10", "Windows 11"
          }
        } elseif ($detectedBuild -ge 10240) {
          if ($osName -eq "Windows" -or $osName -match "Windows 10/11") {
            $osName = "Windows 10"
          }
        } elseif ($detectedBuild -ge 9600) {
          if ($osName -eq "Windows") { $osName = "Windows 8.1" }
        } elseif ($detectedBuild -ge 7600) {
          if ($osName -eq "Windows") { $osName = "Windows 7" }
        } else {
          if ($osVer -match '10\\.0\\.(\\d+)') {
            $b = [int]$matches[1]
            if ($b -ge 22000) {
              if ($osName -eq "Windows" -or $osName -match "Windows 10/11") {
                $osName = "Windows 11"
              } elseif ($osName -match "Windows 10") {
                $osName = $osName -replace "Windows 10", "Windows 11"
              }
            } elseif ($b -ge 10240) {
              if ($osName -eq "Windows") { $osName = "Windows 10" }
            }
          }
        }
        
        $drivesList += "$driveLetter|$osName|$osVer"
      }
    }
  } catch {}
`;

const parseWinDrivesString = (drStr: string): WinpeDriveInfo[] => {
  if (!drStr) return [];
  const parts = drStr.split(';');
  const drivesList: WinpeDriveInfo[] = [];
  for (const part of parts) {
    if (!part) continue;
    const [drive, name, version] = part.split('|');
    if (drive) {
      let resolvedName = name || 'Windows';
      const verStr = version || 'Active';

      const match = verStr.match(/10\.0\.(\d+)/) || verStr.match(/(\d{5})/);
      if (match) {
        const bNum = parseInt(match[1], 10);
        if (bNum >= 22000) {
          if (resolvedName.includes('Windows 10')) {
            resolvedName = resolvedName.replace(/Windows 10/g, 'Windows 11');
          } else if (resolvedName === 'Windows' || resolvedName === 'Windows 10/11') {
            resolvedName = 'Windows 11';
          }
        }
      }

      drivesList.push({
        drive: drive.replace(/[^A-Za-z]/g, '').toUpperCase() || 'C',
        name: resolvedName,
        version: verStr
      });
    }
  }
  return drivesList;
};

let cachedBootstrap: SystemBootstrapData | null = null;
let bootstrapPromise: Promise<SystemBootstrapData> | null = null;

export const getCachedBootstrapData = (): SystemBootstrapData | null => cachedBootstrap;

export const refreshDetectedWindowsDrives = async (): Promise<WinpeDriveInfo[]> => {
  const script = `
    $ErrorActionPreference = "SilentlyContinue"
    ${DETECT_WIN_DRIVES_PS_BLOCK}
    $drStr = $drivesList -join ";"
    if (!$drStr) { $drStr = "C|Windows 10/11|Active" }
    Write-Output "WIN_DRIVES=$drStr"
  `.trim();

  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 10000));
    const res = await Promise.race([systemApi.runPowerShell(script, 'RefreshWinDrives').catch(() => null), timeout]);
    const output = (res as any)?.output;
    if ((res as any)?.success && typeof output === 'string' && output.includes('WIN_DRIVES=')) {
      const line = output
        .split(/\r?\n/)
        .map((l: string) => l.trim())
        .find((l: string) => l.startsWith('WIN_DRIVES='));
      if (line) {
        const parsed = parseWinDrivesString(line.split('=').slice(1).join('='));
        if (parsed.length > 0) {
          if (cachedBootstrap) {
            cachedBootstrap.winDrives = parsed;
          }
          return parsed;
        }
      }
    }
  } catch {
    // Fallback below
  }

  return cachedBootstrap?.winDrives && cachedBootstrap.winDrives.length > 0
    ? cachedBootstrap.winDrives
    : [{ drive: 'C', name: 'Windows 10/11', version: 'Active' }];
};

export const bootstrapSystemEnv = async (): Promise<SystemBootstrapData> => {
  if (cachedBootstrap) return cachedBootstrap;
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    // Default fallback in case things fail
    const data: SystemBootstrapData = {
      hasPowerShell: false,
      isWinPE: false,
      targetDrive: 'C:',
      bootDrive: 'C:',
      editionId: 'Professional',
      displayVersion: '22H2',
      caption: 'Windows 10/11',
      user: 'User',
      isAdmin: true,
      basePath: 'C:\\AhBiYout_Helper'
    };

    try {
      // Determine if PowerShell works and run the unified check script.
      const psScript = `
        $ErrorActionPreference = "SilentlyContinue"
        $out = @{}
        
        # 1. WinPE Detection
        $miniNt = Test-Path "HKLM:\\System\\CurrentControlSet\\Control\\MiniNT"
        $peBmp = Test-Path "X:\\Windows\\System32\\winpe.bmp"
        $osCaption = ""
        try {
          $osObj = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
          if ($osObj -and $osObj.Caption) { $osCaption = $osObj.Caption }
        } catch {
          try { 
            $wmiObj = Get-WmiObject Win32_OperatingSystem -ErrorAction SilentlyContinue
            if ($wmiObj -and $wmiObj.Caption) { $osCaption = $wmiObj.Caption }
          } catch {}
        }
        if (!$osCaption) {
          try {
            $osCaption = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).ProductName
          } catch {}
        }
        try {
          $curBuild = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).CurrentBuild
          if (!$curBuild) { $curBuild = (Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue).CurrentBuildNumber }
          $curBuildNum = 0
          if ($curBuild -and [int]::TryParse([string]$curBuild, [ref]$curBuildNum) -and $curBuildNum -ge 22000) {
            if ($osCaption -match "Windows 10") {
              $osCaption = $osCaption -replace "Windows 10", "Windows 11"
            }
          }
        } catch {}
        
        $isPE = ($miniNt -or $peBmp -or ($osCaption -match "PE"))
        $out.IsPE = if ($isPE) { "YES" } else { "NO" }

        # 2. Target Disk & Offline Kernel Identification (.NET DriveInfo is super fast and avoids WMI hangs)
        ${DETECT_WIN_DRIVES_PS_BLOCK}
        
        $drStr = $drivesList -join ";"
        $sysDrv = if ($env:SystemDrive) { $env:SystemDrive.Substring(0, 2).ToUpper() } else { "C:" }
        $bootDrv = if ($isPE) { "X:" } else { $sysDrv }
        if (!$drStr) {
          $drStr = "C|Windows 10/11|Active"
          $target = if ($isPE) { "C:" } else { $sysDrv }
        } else {
          $firstDrv = "$($drivesList[0].Split('|')[0]):"
          if (!$isPE -and ($drivesList | Where-Object { $_.Split('|')[0].ToUpper() -eq $sysDrv.Substring(0, 1) })) {
            $target = $sysDrv
          } else {
            $target = $firstDrv
          }
        }
        $out.TargetDrive = $target
        $out.BootDrive = $bootDrv
        $out.WinDrives = $drStr

        # 3. Identity & OS Version
        $reg = Get-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" -ErrorAction SilentlyContinue
        $out.EditionID = if ($reg.EditionID) { $reg.EditionID } else { "Professional" }
        $out.DisplayVersion = if ($reg.DisplayVersion) { $reg.DisplayVersion } elseif ($reg.ReleaseId) { $reg.ReleaseId } else { "Unknown" }
        $out.Caption = if ($osCaption) { $osCaption } else { "Windows 10/11" }
        $out.User = $env:USERNAME

        # 4. Admin Check
        $isAdmin = "NO"
        if ($isPE) {
          $isAdmin = "YES"
        } else {
          try {
            $isPrincipalAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
            if ($isPrincipalAdmin) {
              $isAdmin = "YES"
            } else {
              $testKeyPath = "HKLM:\\SOFTWARE\\__AdminCheckTest"
              $testReg = New-Item -Path $testKeyPath -ErrorAction SilentlyContinue
              if ($testReg) {
                $isAdmin = "YES"
                Remove-Item -Path $testKeyPath -Force -ErrorAction SilentlyContinue
              }
            }
          } catch {}
        }
        
        $out.IsAdmin = $isAdmin

        # 5. Paths & Directories
        $docPath = [Environment]::GetFolderPath('MyDocuments')
        if (!$docPath) { $docPath = "$env:USERPROFILE\\Documents" }
        
        $safeDrive = if ($out.TargetDrive) { $out.TargetDrive } else { "C:" }
        $base = if ($out.IsPE -eq "YES") { "$safeDrive\\AhBiYout_Data" } else { "$docPath\\AhBiYout_Helper" }
        $out.BasePath = $base

        # 6. Output Results
        Write-Output "===BOOTSTRAP_DATA==="
        Write-Output "IS_PE=$($out.IsPE)"
        Write-Output "TARGET_DRIVE=$safeDrive"
        Write-Output "BOOT_DRIVE=$($out.BootDrive)"
        Write-Output "EDITION=$($out.EditionID)"
        Write-Output "VERSION=$($out.DisplayVersion)"
        Write-Output "CAPTION=$($out.Caption)"
        Write-Output "USER=$($out.User)"
        Write-Output "IS_ADMIN=$($out.IsAdmin)"
        Write-Output "BASE_DIR=$($out.BasePath)"
        Write-Output "WIN_DRIVES=$($out.WinDrives)"

        $dirs = @("$base", "$base\\Logs", "$base\\Backups\\Registry", "$base\\Backups\\WiFi", "$base\\Temp", "$base\\Storage")
        foreach ($d in $dirs) {
          try {
            if (!(Test-Path $d)) { 
               New-Item -ItemType Directory -Path $d -Force -ErrorAction SilentlyContinue | Out-Null 
            }
          } catch {}
        }
      `.trim();

      const bootstrapTimeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 15000));
      const result = await Promise.race([systemApi.runPowerShell(psScript).catch(() => null), bootstrapTimeout]);
      
      if (result && (result as any).success && (result as any).output && (result as any).output.includes("===BOOTSTRAP_DATA===")) {
        data.hasPowerShell = true;
        const lines = (result as any).output.split(/\r?\n/);
        for (const line of lines) {
          const t = line.trim();
          if (t.startsWith('IS_PE=')) data.isWinPE = t.split('=')[1] === 'YES';
          if (t.startsWith('TARGET_DRIVE=')) data.targetDrive = t.split('=')[1] || 'C:';
          if (t.startsWith('BOOT_DRIVE=')) data.bootDrive = t.split('=')[1] || data.targetDrive;
          if (t.startsWith('EDITION=')) data.editionId = t.split('=')[1] || 'Professional';
          if (t.startsWith('VERSION=')) data.displayVersion = t.split('=')[1] || 'Unknown';
          if (t.startsWith('CAPTION=')) {
            let cap = t.split('=')[1] || 'Windows 10/11';
            if (data.displayVersion?.includes('24H') || data.displayVersion?.includes('23H') || data.displayVersion?.includes('22H') || data.displayVersion?.includes('21H')) {
              if (cap.includes('Windows 10')) {
                cap = cap.replace(/Windows 10/g, 'Windows 11');
              }
            }
            data.caption = cap;
          }
          if (t.startsWith('USER=')) data.user = t.split('=')[1] || 'User';
          if (t.startsWith('IS_ADMIN=')) data.isAdmin = t.split('=')[1] === 'YES';
          if (t.startsWith('BASE_DIR=')) data.basePath = t.split('=').slice(1).join('=');
          if (t.startsWith('WIN_DRIVES=')) {
            const drStr = t.split('=')[1] || '';
            const drivesList = parseWinDrivesString(drStr);
            if (drivesList.length > 0) {
              data.winDrives = drivesList;
            }
          }
        }
        if (!data.winDrives || data.winDrives.length === 0) {
          data.winDrives = [{ drive: 'C', name: 'Windows 10/11', version: 'Active' }];
        }
        systemApi.runCmd(`echo "WebClient" > "${data.basePath}\\Temp\\query"`).catch(() => {});
      } else {
        const cmdScript = `(if exist X:\\Windows\\System32\\winpe.bmp (echo IS_PE=YES) else (echo IS_PE=NO)) & reg query "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" /v EditionID & echo USER=%USERNAME% & (net session >nul 2>&1 && echo IS_ADMIN=YES || echo IS_ADMIN=NO)`;
        const cmdResult = await systemApi.runCmd(cmdScript).catch(() => ({ success: false, output: '' }));
        
        if (cmdResult.output) {
          const out = cmdResult.output;
          if (out.includes('IS_PE=YES')) {
            data.isWinPE = true;
            data.bootDrive = 'X:';
            data.basePath = 'C:\\AhBiYout_Data';
          } else if (out.includes('IS_PE=NO')) {
            data.isWinPE = false;
          }
          const edMatch = out.match(/EditionID\\s+REG_SZ\\s+(\\w+)/);
          if (edMatch) data.editionId = edMatch[1];
          const userMatch = out.match(/USER=(.+)/);
          if (userMatch) data.user = userMatch[1].trim();
          if (data.isWinPE || out.includes('IS_ADMIN=YES')) data.isAdmin = true;
          else if (out.includes('IS_ADMIN=NO')) data.isAdmin = false;
        }
        data.winDrives = [{ drive: 'C', name: 'Windows 10/11', version: 'Active' }];
      }
    } catch (e) {
      console.error("Bootstrap critical failure:", e);
    }

    if (data.isWinPE) {
      data.isAdmin = true;
    } else {
      try {
        const nativeAdmin = await systemApi.checkIsAdmin();
        if (typeof nativeAdmin === 'boolean') {
          data.isAdmin = nativeAdmin;
        }
      } catch {}
    }

    cachedBootstrap = data;
    return data;
  })();

  return bootstrapPromise;
};
