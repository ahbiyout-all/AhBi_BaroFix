import { sanitizeForPowerShell } from './security';
import { systemApi } from '@/services/systemApi';

export interface AccountStatus {
  adminActive: boolean;
  guestActive: boolean;
  adminName: string;
  guestName: string;
  source: string;
  lastUpdated: string;
}

export type AccountObserverCallback = (status: AccountStatus) => void;

export class AccountStatusObserver {
  private observers: Set<AccountObserverCallback> = new Set();
  private status: AccountStatus = {
    adminActive: false,
    guestActive: false,
    adminName: 'Administrator',
    guestName: 'Guest',
    source: 'None',
    lastUpdated: ''
  };
  private intervalId: any = null;
  private isPolling = false;
  private runSystemAction: any;
  private lang: string;
  private isWinpeMode: boolean;
  private targetDrive: string;
  private addLog: any;

  constructor(runSystemAction: any, lang: string, isWinpeMode: boolean = false, targetDrive: string = 'C', addLog: any = () => {}) {
    this.runSystemAction = runSystemAction;
    this.lang = lang;
    this.isWinpeMode = false;
    this.targetDrive = targetDrive || 'C';
    this.addLog = addLog;
  }

  public updateConfig(lang: string, isWinpeMode: boolean = false, targetDrive: string = 'C', runSystemAction: any = null, addLog: any = null) {
    this.lang = lang;
    this.isWinpeMode = false;
    this.targetDrive = targetDrive || 'C';
    if (runSystemAction) this.runSystemAction = runSystemAction;
    if (addLog) this.addLog = addLog;
  }

  public subscribe(callback: AccountObserverCallback): () => void {
    this.observers.add(callback);
    
    // Immediately notify with current cached status only if we have already fetched actual results
    if (this.status.source !== 'None') {
      callback(this.status);
    }

    // Start background polling if this is the first subscriber
    if (this.observers.size === 1) {
      this.startPolling();
    }

    // Return the unsubscribe handler
    return () => {
      this.observers.delete(callback);
      if (this.observers.size === 0) {
        this.stopPolling();
      }
    };
  }

  public notify() {
    this.observers.forEach(callback => {
      try {
        callback(this.status);
      } catch (err) {
        console.error("Error in AccountStatusObserver callback:", err);
      }
    });
  }

  public async forceCheck() {
    await this.checkStatus();
  }

  private startPolling() {
    if (this.isPolling) return;
    this.isPolling = true;
    
    // Run an initial check immediately
    this.checkStatus();
    
    // Poll every 5 seconds for real-time changes
    this.intervalId = setInterval(() => {
      this.checkStatus();
    }, 5000);
  }

  private stopPolling() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isPolling = false;
  }

  private async checkStatus() {
    if (!this.runSystemAction) return;

    // Use absolute robustness with our SID + ADSI + SAM registry offline/online decoding script
    const escapedDrive = sanitizeForPowerShell(this.targetDrive);
    const winpeFlag = 'false';

    const psCmd = `
$adminName = "Administrator"
$guestName = "Guest"
$adminActive = $false
$guestActive = $false
$source = "Unknown"

try {
    $users = Get-LocalUser -ErrorAction SilentlyContinue
    if ($users) {
        $adminObj = $users | Where-Object { $_.SID.Value -match '-500$' }
        if ($adminObj) { $adminName = $adminObj.Name }
        $guestObj = $users | Where-Object { $_.SID.Value -match '-501$' }
        if ($guestObj) { $guestName = $guestObj.Name }
    }
} catch {}

if ("${winpeFlag}" -eq "true") {
    $drive = "${escapedDrive}"
    if (!$drive) { $drive = "C" }
    $samPath = "$($drive):\\Windows\\System32\\config\\SAM"
    if (Test-Path $samPath) {
        reg unload HKLM\\TEMP_SAM_OBSERVER 2>&1 | Out-Null
        $loaded = reg load HKLM\\TEMP_SAM_OBSERVER "$samPath" 2>&1
        if ($loaded -match "successfully" -or $loaded -match "성공" -or (Test-Path "HKLM:\\TEMP_SAM_OBSERVER")) {
            $F_admin = (Get-ItemProperty "HKLM:\\TEMP_SAM_OBSERVER\\SAM\\Domains\\Account\\Users\\000001F4" -Name F -ErrorAction SilentlyContinue).F
            $F_guest = (Get-ItemProperty "HKLM:\\TEMP_SAM_OBSERVER\\SAM\Domains\\Account\\Users\\000001F5" -Name F -ErrorAction SilentlyContinue).F
            
            if ($F_admin) {
                $adminActive = ($F_admin[56] -band 1) -eq 0
            }
            if ($F_guest) {
                $guestActive = ($F_guest[56] -band 1) -eq 0
            }
            $source = "Offline SAM Hive Registry"
            reg unload HKLM\\TEMP_SAM_OBSERVER 2>&1 | Out-Null
        } else {
            $source = "Offline SAM Load Failed: $loaded"
        }
    } else {
        $source = "Offline SAM Not Found at $samPath"
    }
} else {
    try {
        $adminUser = [ADSI]"WinNT://localhost/$adminName,user"
        $adminActive = !$adminUser.AccountDisabled.Value
        
        $guestUser = [ADSI]"WinNT://localhost/$guestName,user"
        $guestActive = !$guestUser.AccountDisabled.Value
        $source = "ADSI Direct SAM API"
    } catch {
        try {
            $adminActive = (Get-LocalUser -Name $adminName -ErrorAction Stop).Enabled
            $guestActive = (Get-LocalUser -Name $guestName -ErrorAction Stop).Enabled
            $source = "Get-LocalUser API"
        } catch {
            $adminOut = net user "$adminName" 2>&1
            $guestOut = net user "$guestName" 2>&1
            $adminActive = $adminOut -match "Account active\\\\s+Yes" -or $adminOut -match "계정 활성 상태\\\\s+예"
            $guestActive = $guestOut -match "Account active\\\\s+Yes" -or $guestOut -match "계정 활성 상태\\\\s+예"
            $source = "Net User CLI"
        }
    }
}

@{
    adminActive = [bool]$adminActive
    guestActive = [bool]$guestActive
    adminName = $adminName
    guestName = $guestName
    source = $source
} | ConvertTo-Json -Compress
    `.trim();

    try {
      const res = await systemApi.executeSystemAction(
        'accounts-run-raw',
        { cmd: psCmd }
      );

      if (res.success && res.output) {
        // Clean any PowerShell formatting noise or BOM if any
        const cleanJson = res.output.trim().replace(/^\uFEFF/, '');
        try {
          const parsed = JSON.parse(cleanJson);
          if (parsed && typeof parsed === 'object') {
            const hasChanged = 
              this.status.source === 'None' ||
              this.status.adminActive !== !!parsed.adminActive ||
              this.status.guestActive !== !!parsed.guestActive ||
              this.status.adminName !== (parsed.adminName || 'Administrator') ||
              this.status.guestName !== (parsed.guestName || 'Guest');

            this.status = {
              adminActive: !!parsed.adminActive,
              guestActive: !!parsed.guestActive,
              adminName: parsed.adminName || 'Administrator',
              guestName: parsed.guestName || 'Guest',
              source: parsed.source || 'PowerShell',
              lastUpdated: new Date().toLocaleTimeString()
            };

            // Only notify if something actually changed
            if (hasChanged) {
              this.notify();
            }
          }
        } catch (jsonErr) {
          // Fallback parsing or ignore mock outputs
          if (!res.output.includes("Mock response") && !res.output.includes("Action executed via fallback")) {
            console.warn("AccountStatusObserver failed to parse JSON:", res.output, jsonErr);
          }
        }
      }
    } catch (err) {
      console.error("AccountStatusObserver error:", err);
    }
  }
}

// Singleton state management to reuse across tabs/components
let globalObserverInstance: AccountStatusObserver | null = null;

export const getAccountObserver = (
  runSystemAction: any,
  lang: string,
  isWinpeMode: boolean = false,
  targetDrive: string = 'C',
  addLog: any = () => {}
): AccountStatusObserver => {
  if (!globalObserverInstance) {
    globalObserverInstance = new AccountStatusObserver(runSystemAction, lang, isWinpeMode, targetDrive, addLog);
  } else {
    globalObserverInstance.updateConfig(lang, isWinpeMode, targetDrive, runSystemAction, addLog);
  }
  return globalObserverInstance;
};
