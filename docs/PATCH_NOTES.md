# 🛠 AhBi_BaroFix v0.73.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.73.0 (One-Click Manual Registration for Detected False-Positive Errors)
- **배포일**: 2027년 1월 2일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 발견된 오류 원클릭 수동 예외 등록·일괄 등록 서비스 추가 (`homeOfficeExclusionService.ts`)
- 진단 도메인에서 기본 분류를 자동 추정하는 `inferExclusionCategoryFromDomain`, 비활성 기본 규칙(별칭 포함)을 즉시 활성화하는 `enableBuiltinExclusionRule`, 보호/잠금/치명적(`critical`) 항목을 안전하게 차단하면서 수동 등록 또는 기본 규칙 활성화를 수행하는 `registerDetectedIssueAsManualException`, 그리고 다건 일괄 처리용 `registerDetectedIssuesBatch`를 추가했습니다.
- 저장 시 기존 `HOME_OFFICE_EXCLUSION_EVENT`가 발행되어 진단 목록·요약·예외 서랍·설정 모달이 즉시 동기화됩니다.

### 2. 오탐지 제외 예외 관리 모달 & 진단 감사 목록 원클릭 등록 UI (`FalsePositiveExceptionManagerModal.tsx`, `DiagnosticIssuesAuditView.tsx`)
- `FalsePositiveExceptionManagerModal`의 **`목록` 탭 상단**에 접기/펼치기가 가능한 **`발견된 오류 원클릭 수동등록`** 패널(`모두 등록`, 개별 `편집 등록`·`원클릭 등록`/`규칙 활성화`)을 추가하고, **`추가` 탭** 후보 목록도 동일한 원클릭/편집 등록 행으로 개편했습니다.
- 설정 화면 등에서 실시간 진단 결과 없이 모달을 열어도 `getScanHistory()`의 최신 진단 기록(`issueSummaries`)을 자동 폴백으로 불러와 원클릭 수동 등록할 수 있도록 지원했습니다.
- `DiagnosticIssuesAuditView`의 예외 등록 가능 오류 행 `무시` 버튼 옆에 **`예외 등록`** 버튼(`audit-fp-register-*`)과 인라인 상태 안내 배너(`audit-fp-quick-notice`)를 추가하고, 회귀 테스트 `TS-104`를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.12 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.12 (Native Sidecar Error Honesty, UTF-16LE Streaming, PowerShell Error Priority, Dialog/PID Parity & Offline SAM Reg Add)
- **배포일**: 2027년 1월 2일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 네이티브 사이드카 허위 성공 제거, UTF-16LE 스트리밍 및 오류 우선순위 교정 (`lib.rs`, `main.js`)
- `ahbiyout_core.exe`가 없을 때 Tauri(`run_cpp_sidecar`)와 Electron(`run-cpp-sidecar`)이 모의 `success: true`를 반환하던 문제를 `success: false`와 명확한 폴백 안내 오류로 수정했습니다.
- 장기 실행 스트리밍 디코더(`stream_child_pipe`, `createStreamDecoder`)가 첫 청크만으로 UTF-16LE 모드를 `false`로 영구 고정해 한글 선두 UTF-16LE 출력이 깨지던 결함을 수정하고, Tauri `run_long_ps_cancel`의 PID 등록 전 선행 취소 시에도 `success: true`("Cancellation queued")를 반환하도록 정렬했습니다.
- Tauri·Electron의 동기/장기 PowerShell 실행기(`run_powershell`, `run_long_ps_start`, `executePowerShell`)에서 정상 종료(`succeeded`) 시 불필요한 `error` 필드를 비우고, 실패 시 노이즈 `stderr`보다 구조화된 `::ERROR::` 메시지를 우선 반환하도록 개선했습니다.

### 2. Tauri/Electron IPC 패리티, PID 입력 검증, `Reset-AppxPackage` 가드 및 오프라인 `SAM` 쓰기 보강 (`systemApi.ts`, `powerShellCommands.ts`, `main.js`)
- `systemApi.runNativeCpp` Electron 분기에서도 Tauri와 동일하게 `cmd` 객체가 평탄화된 `processedPayload`를 전달하고, Tauri 파일 대화상자(`showOpenDialog`/`showSaveDialog`)의 `title`·`defaultPath` 누락과 Electron `runCmd` 다중 행 정규화(`normalizedCmd`) 누락을 복구했습니다.
- `systemApi.killProcess`에 양의 정수 PID 검증을 추가하고, 구형 Windows 10/LTSC 환경에서 `CommandNotFoundException`을 유발하던 `clean-app-repair-step`(`wsreset`, `core_apps`)의 `Reset-AppxPackage` 호출을 `Get-Command` 가드로 감쌌으며, `accounts-offline-repair`를 `reg.exe add ... /t REG_BINARY` 및 `$LASTEXITCODE` 검증으로 통일하고 회귀 테스트 `TS-103`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.11 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.11 (Tauri/Electron Reboot 1190 Parity, Restore Point Fallback & Error Clarity, Offline SAM GC & Storage CIM Fallbacks)
- **배포일**: 2027년 1월 1일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Tauri/Electron 재부팅 예약(`1190`) 패리티 및 복원 지점 폴백/오류 진단 복구 (`powerShellCommands.ts`, `useSystem.ts`, `systemApi.ts`)
- `powerShellCommands.ts`의 `system-reboot` 기본 지연 시간을 Electron(`main.js`)과 동일한 `3초`로 통일하고, 기존 Windows Update 재부팅 예약과 충돌하는 종료 코드 `1190` 반환 시 `shutdown.exe /a` 후 재예약하도록 수정했습니다.
- `repair-create-custom-restore-point` 실패 시 JSON만 출력하고 `exit 1`로 종료되어 호출 측에 실제 원인이 가려지던 문제를 `::ERROR::$rpError` 출력 추가로 해결하고, `useSystem.createRestorePoint()`가 네이티브 사이드카 복구(`resetAndEnableProtection`) 실패 시 PowerShell `repair-reset-system-restore` 폴백을 자동 실행하며 JSON 오류 원인을 파싱하도록 보강했습니다.
- Electron 라이브 모드에서 `repair-create-custom-restore-point` 실패 시에도 로컬 fallback 목록에 허위 복원 지점이 사전 추가되던 `systemApi.ts` 순서를 실제 성공 응답(`result && result.success`) 이후로 교정했습니다.

### 2. 오프라인 `SAM` 하이브 GC 언로드 및 경량/WinPE Storage CIM 폴백 보강 (`main.js`, `fixCommandCatalog.ts`, `winpeOfflineScanner.ts`)
- `main.js`의 `accounts-toggle-offline` `finally` 블록에서 `reg.exe unload HKLM\OFFLINE_SAM` 호출 전 `[gc]::Collect()`와 `[gc]::WaitForPendingFinalizers()`를 실행해 핸들 잠금으로 인한 언로드 실패를 예방했습니다.
- `fixCommandCatalog.ts`(`captureWim`, `applyWim`, `formatPartition`) 및 `winpeOfflineScanner.ts` 오프라인 디스크 SMART 점검에서 `Get-Volume`/`Get-Disk`/`Get-Partition`/`Get-PhysicalDisk` 미지원 또는 빈 결과 시 `Get-CimInstance Win32_*` 폴백으로 동작하도록 보강하고, 회귀 테스트 `TS-102` 및 `docs/` 전체 문서를 최신 버전과 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.72.10 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.10 (PowerShell Quoting Safety, NIC Power Toggle Off, Cmdkey Target Parsing & Sharing NTFS Array)
- **배포일**: 2027년 1월 1일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 로그·오프라인 레지스트리 백업 PowerShell 따옴표 이스케이프 불일치 수정 (`useSystem.ts`)
- `escapePsString()`이 큰따옴표(`"..."`) 문맥용으로 이스케이프한 경로(`$`, `` ` ``, `"`)를 PowerShell 작은따옴표(`'...'`) 내부에 삽입해 경로에 `$`나 `'`가 포함될 경우 리터럴 백틱 오동작 또는 구문 오류가 발생하던 문제를 `loadTodayLogs`, `getLogFilesList`, `readLogFileContent`, `backupOfflineRegistry`에서 `"..."` 큰따옴표로 수정했습니다.

### 2. NIC 전원 관리 OFF 토글 복원 및 공유 폴더 NTFS 권한 배열 처리 보완 (`main.js`, `powerShellCommands.ts`)
- Electron `set-nic-power-optimize` 핸들러가 `isOn: false`일 때도 무조건 `Disable-NetAdapterPowerManagement`만 실행해 끄기(복원) 전환이 동작하지 않던 결함을 `Enable-NetAdapterPowerManagement` 분기로 수정했습니다.
- `sharing-fix-ntfs` 명령 빌더가 문자열 배열 `safePaths` 전달 시 빈 경로(`icacls ""`)가 생성되던 문제를 배열·단일 문자열·권한 모드(`WRITE`/`READ`) 모두 안전하게 생성하도록 보완했습니다.

### 3. Windows 자격 증명 삭제(`cmdkey /list`) 대상 이름 파싱 수정 (`main.js`, `powerShellCommands.ts`)
- `cmdkey /list` 출력의 `Target: LegacyGeneric:target=...` / `대상: Domain:target=...` 형식에서 `<유형>:target=` 접두사를 그대로 `cmdkey /delete:`에 넘겨 `요소를 찾을 수 없습니다`로 실패하던 문제를 순수 대상 이름만 추출하도록 개선했으며 회귀 테스트 `TS-101`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.9 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.9 (Offline Hive MDM & Unload Accuracy, WinPE CMD DISM Exit, BCD Backup/GPT Guard & Tauri Disk Query)
- **배포일**: 2027년 1월 1일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 오프라인 하이브 MDM 등록 감지 및 언로드 검증 정확도 수정 (`offlineHiveDiagnostics.ts`)
- `HKLM:\` 접두사 누락과 `$ek.PSPath` 오전달로 항상 비어 있던 `Microsoft\Enrollments` MDM/Intune 감지 로직을 `.NET RegistryKey.OpenSubKey` 직접 순회 및 `Dispose` 정리 방식으로 복구했습니다.
- JSON 직렬화가 `finally` 블록의 `Invoke-VerifiedHiveUnload` 실행 전에 수행되어 언로드 실패 시에도 `unloadVerified: true`로 보고되던 문제를 `finally` 이후 `$reportObj` 직렬화로 수정했습니다.

### 2. WinPE CMD DISM 종료 코드 파싱 및 EFI/BCD 복구 안전성 보강 (`winpeOfflineScanner.ts`, `winpeBootRecoveryService.ts`)
- 괄호 블록 내 `%ERRORLEVEL%` 조기 확장으로 항상 `DISM_EXIT=0`(정상)으로 오인하던 WinPE CMD `CheckHealth` 점검을 `&& echo DISM_EXIT=0 || echo DISM_EXIT=FAIL` 방식으로 교체하고 파서가 `FAIL` 상태를 경고로 표시하도록 수정했습니다.
- `bcdedit.exe` 백업 호출을 표준 인자 순서(`/store` 선행 후 `/export`)로 정렬하고 실제 백업 성공 및 파일 생성 여부를 검증하도록 개선했으며, `ALL` 모드 복구 시 GPT 디스크에 불필요한 `bootsect /mbr`를 실행하지 않도록 보호했습니다.

### 3. Tauri 환경 디스크 정보 조회 실측 연결 (`systemApi.ts`)
- `systemApi.getNativeDiskInfo()`가 Tauri 런타임에서 하드코딩된 모의 디스크 데이터(Samsung SSD 980 PRO 1TB)로 폴백되던 결함을 수정해 `Get-Disk`/`Get-Partition`/`Get-Volume` 및 `Get-CimInstance` 기반 실측 조회를 수행하고 실패 시 모의 데이터 대신 오류를 반환하도록 보완했으며 회귀 테스트 `TS-100`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.8 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.8 (Tauri Cancel Race, saveFile Mapping, HKCR/HKU PSDrive Fixes & Korean CLI Parsing)
- **배포일**: 2027년 1월 1일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Tauri 백엔드 장기 작업 취소 경합·파일 저장 경로 매핑·업데이트 핸드오프 수정 (`lib.rs`, `systemApi.ts`)
- `run_long_ps_start` 직후 PID가 등록되기 전에 취소 요청이 도착하면 프로세스가 종료되지 않고 계속 실행되던 경합 조건을 PID 등록 직후 `cancelled_long_ps_jobs` 재확인 및 즉시 `taskkill`로 해결했습니다.
- Tauri의 `save_file` 응답(`output`)을 `systemApi.saveFile`의 `path` 필드로 매핑해 호출 측이 저장 경로를 정상 수신하도록 수정하고, Tauri 자동 업데이트 핸드오프 스크립트에서 `Get-CimInstance`가 `null`을 반환할 때 발생하던 문법 오류를 방어했습니다.

### 2. 미마운트 레지스트리 드라이브(`HKCR:`/`HKU:`)·오프라인 언로드·업데이트 일시 중지 키 보완 (`fixCommandCatalog.ts`, `main.js`)
- PowerShell 기본 환경에 없는 `HKCR:`(`takeOwnership`/`removeTakeOwnership`)를 `HKLM:\SOFTWARE\Classes\...`로, `main.js` `accounts-msa-clean`의 `HKU:`를 `Registry::HKEY_USERS\...`로 교체해 무음 실패를 제거하고, `accounts-msa-clean`/`accounts-fix-logon` 오프라인 하이브 언로드 전 GC 정리를 추가했습니다.
- `pauseUpdate`가 Windows 11 UI에서 인식하는 `PauseFeatureUpdatesEndTime`/`PauseQualityUpdatesEndTime`을 함께 기록하도록 통일하고, 오프라인 `fixWinRE`가 `recoveryenabled=Yes` 설정 실패 시 거짓 성공 대신 `{current}` 재시도 후 정확한 실패를 보고하도록 개선했습니다.

### 3. 한국어 Windows CLI 출력 파싱 보강 (`fixCommandCatalog.ts`, `windowsAutoScanner.ts`)
- `resetNetwork`(`netsh int ip reset` → `재설정`), `pingIpScan`(`arp -a` → `동적|정적`), `w32tm`(`원본`, `로컬 CMOS 시계`, `단계/위상 오프셋`), `netsh winhttp`(`프록시 서버 없음`), `winmgmt`(`일관되지`), `reagentc`(`사용 안 함|비활성`)의 한국어 출력을 영문과 함께 매칭하도록 보강하고 회귀 테스트 `TS-99`를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.7 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.7 (Windows 11 24H2 CIM Disk Fallback, Korean diskpart & Korean BitLocker Detection)
- **배포일**: 2027년 1월 1일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Windows 11 24H2 디스크 정보 조회 실패 방지 및 한글 `diskpart` 지원 (`main.js`)
- `get-native-disk-info`가 `wmic.exe`가 제거된 Windows 11 24H2+에서 빈 목록을 반환하지 않도록 `Get-CimInstance`(`Win32_DiskDrive`/`Win32_DiskPartition`/`Win32_LogicalDisk`/`Win32_LogicalDiskToPartition`) 폴백을 추가했습니다.
- 읽기 전용 실행 경로(USB/ISO)에서 실패할 수 있던 `diskpart` 임시 스크립트 경로를 쓰기 가능한 임시 폴더(`getTempPath()`)로 이동하고, `diskpart` 폴백 파서가 한글 출력(`디스크 ###`, `볼륨 ###`, `파티션`, `이동식`)도 인식하도록 보완했습니다.

### 2. 한국어 Windows `manage-bde` BitLocker 잠금·보호 상태 감지 수정 (`windowsAutoScanner.ts`, `winpeOfflineScanner.ts`)
- 실시간·오프라인(WinPE) 진단이 영문 BitLocker 출력만 검색해 한국어 Windows에서 잠금(`잠금 상태: 잠김`)·보호(`보호 상태: 보호 켜짐`)·해독(`완전히 암호 해독됨`) 상태를 놓치던 문제를 영문·한글 동시 매칭으로 수정하고 회귀 테스트 `TS-98`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.6 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.6 (Offline SAM RID Regex Fix & main.js Accounts/Sharing/Power/InstallDate Handler Parity)
- **배포일**: 2027년 1월 1일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 오프라인 SAM 계정 RID 파싱 정규식 복구 (`powerShellCommands.ts`)
- `accounts-offline-modify`의 `reg.exe query` RID 추출 정규식이 템플릿 문자열 내 단일 역슬래시로 깨져 실제로 매칭되지 않던 문제를 이중 이스케이프 및 `\r?$` 지원으로 수정해 WinPE 오프라인 계정 잠금 해제가 정상 동작하도록 복구했습니다.

### 2. Electron 메인 프로세스(`main.js`) 계정·공유·전원·설치일 핸들러 결함 일괄 수정
- `sharing-toggle`의 `passwordSharing`이 `everyoneincludesanonymous` 값을 반대로 설정하던 문제(`newState ? 0 : 1`로 통일), `sharing-virtual-adapter-fix`가 물리 Wi-Fi/유선 어댑터를 제외하고 가상 어댑터에 최고 우선순위를 주던 조건 반전 버그를 수정했습니다.
- `sharing-change-workgroup`의 존재하지 않는 `Rename-Computer -Workgroup` 파라미터를 `Invoke-CimMethod` 호출로 교체하고, `sharing-auth-deep-fix`·`sharing-firewall-deep-fix`·`sharing-wizard-step`의 `cmdkey`(`대상:`) 및 방화벽 그룹(`@FirewallAPI.dll,-28502`)을 한국어 Windows 호환 방식으로 통일했습니다.
- `accounts-msa-clean`의 `LimitBlankPasswordUse` 삭제 시 `/v` 플래그 누락, `accounts-offline-repair`의 언로드 전 GC 정리 누락, `gaming-mode-restore-power`의 `powercfg /setactive SCHEME_CURRENT` 누락, `update-os-install-date`의 `([int]$unix)` 괄호 누락을 함께 수정하고 회귀 테스트 `TS-97`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.5 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.5 (PowerCfg GUID Accuracy, StartupApproved Path Fix, Real Battery Diagnostics & Update Pause Registry Keys)
- **배포일**: 2027년 1월 1일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 잘못된 전원 설정(`powercfg`) GUID·별칭 교체 및 설정 값 오탐 방지 (`powerShellCommands.ts`, `fixCommandCatalog.ts`, `windowsAutoScanner.ts`, `main.js`)
- USB 선택적 절전, PCI Express 링크 상태 전원 관리(ASPM), 하이브리드 절전 및 `main.js` NIC·하드웨어 전원 최적화에서 무음 실패하던 비표준 GUID와 존재하지 않는 `SLEEPIDLE` 별칭을 공식 Windows `powercfg` GUID로 교체했습니다.
- `powercfg /q` 파싱 시 `Possible Setting Index`나 부분 문자열(`0x0`이 `0x00000001`에 매칭)에 의한 오탐을 막기 위해 `Current AC Power Setting Index` / `현재 AC 전원 설정 인덱스` 줄만 정확히 검사하도록 수정했습니다.

### 2. 시작 프로그램 승인 경로·오프라인 SAM 언로드·배터리 실측·예약 종료·업데이트 일시중지 키 보정 (`powerShellCommands.ts`, `main.js`)
- `get-startup-apps`·`startup-control`이 `CurrentVersion\`을 누락해 존재하지 않는 경로를 조회·삭제하던 문제를 바로잡고, 32비트(`WOW6432Node`) 항목은 `StartupApproved\Run32`를 참조하도록 수정했습니다.
- `accounts-offline-repair`의 오프라인 SAM 언로드 전 GC 정리를 추가하고, `get-power-settings` 예약 종료 작업명을 `AhBiYoutDailyShutdown`으로 통일했으며, `get-battery-diagnostic`의 고정 더미 JSON을 `Win32_Battery` 실측 조회로 교체했습니다.
- `main.js` 업데이트 일시중지·재개 시 Windows가 인식하는 `PauseFeatureUpdatesEndTime`·`PauseQualityUpdatesEndTime` 레지스트리 값 이름을 사용하도록 수정하고 회귀 테스트 `TS-96`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.4 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.4 (Korean Windows CLI/BCD Compatibility, CIM Workgroup Fix, Firewall Resource IDs & BIOS bcdboot Target)
- **배포일**: 2027년 1월 1일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 한국어 Windows 명령 출력 파싱 및 방화벽·CIM 호출 오류 수정 (`powerShellCommands.ts`, `windowsAutoScanner.ts`, `winpeOfflineScanner.ts`)
- `repair-check-wifi`의 Wi-Fi 프로필 확인이 영문(`All User Profile`)만 검색해 한국어 Windows에서 항상 실패하던 문제를 `모든 사용자 프로필` 동시 매칭으로 수정했습니다.
- `sharing-change-workgroup`에서 CIM 객체에 존재하지 않는 `.JoinDomainOrWorkgroup()`을 직접 호출해 실패하던 오류를 `Invoke-CimMethod` 호출로 교체했습니다.
- `sharing-wizard-step`의 방화벽 규칙 그룹(`File and Printer Sharing`, `Network Discovery`)을 로캘 독립 리소스 ID(`@FirewallAPI.dll,-28502`, `@FirewallAPI.dll,-32752`)로 교체하고, `cmdkey /list` 자격 증명 정리도 영문·한글(`Target|대상`) 모두 인식하도록 보완했습니다.
- `sharing-idle-timeout-fix`·`sharing-browsing-engine-switch`에 `-Type DWord -Force` 및 `([int]-1)` 형변환을 명시해 레지스트리 쓰기 오류를 예방하고, 실시간·오프라인 자동 스캔의 `bcdedit` 플래그 감지(`testsigning`, `nointegritychecks`, `recoveryenabled`)도 한글 출력(`예`/`아니요`)을 함께 인식하도록 보강했습니다.

### 2. WinPE 부트 복구 BIOS 대상 지정·BCD 백업 경로 정리·카운트다운 타이머 누수 방지 (`winpeBootRecoveryService.ts`, `Footer.tsx`)
- `buildEfiBcdAuditScript`가 한국어 Windows에서 `식별자` 항목을 세지 못해 부팅 항목 수가 0으로 표시되던 문제를 수정하고, BIOS/MBR `bcdboot.exe` 복구 시 `/s "$($drv):"` 대상 드라이브를 명시해 오프라인 부트 파일 복사가 정확히 동작하도록 개선했습니다.
- BCD 백업 기본 저장 위치를 `Logs`에서 `Backups\Boot`로 바로잡고, `Footer`의 RAM 실행 카운트다운 `setInterval`이 컴포넌트 해제 시 정리되도록 보완했습니다. 회귀 테스트 `TS-95`를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.3 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.3 (Win10 Detection Fix, WinPE Offline SAM Unlock, PowerShell Parameter Fixes & Live Defender Policy Cleanup)
- **배포일**: 2027년 1월 1일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Windows 10 버전 오판 및 PowerShell 실행 오류 수정 (`systemBootstrapper.ts`, `powerShellCommands.ts`)
- `systemBootstrapper`에서 `DisplayVersion`에 `21H`/`22H`가 포함되면 Windows 10을 Windows 11로 잘못 표기하던 문자열 치환을 제거하고 빌드 번호(`>= 22000`) 기준 판별만 사용하도록 바로잡았습니다.
- `repair-enable-system-restore`·`repair-create-custom-restore-point` 폴백 경로의 잘못된 `Set-ItemProperty -PropertyType DWORD` 인자를 `-Type DWord`로 수정하고, `update-os-install-date`의 `-Value [int]$unix`가 문자열로 해석되지 않도록 `([int]$unix)`로 보정했습니다.
- `accounts-offline-modify`가 WinPE에서 온라인 명령 실패 시에도 성공 처리하던 문제를 수정하고, 오프라인 SAM 하이브 RID 조회를 `reg.exe query` 파싱 방식과 GC 후 언로드로 교체해 오프라인 계정 잠금 해제가 실제로 동작하도록 개선했습니다.

### 2. 실시간 Defender 정책 정리·서비스 검증 강화·동적 부팅 드라이브 적용 (`offlineHiveDiagnostics.ts`, `rollbackService.ts`, `useSystem.ts`)
- 실시간 `fixDefender` 복구 시 `Real-Time Protection\DisableRealtimeMonitoring` 그룹 정책 키도 함께 제거해 실시간 보호 활성화가 정책에 의해 막히지 않도록 보완했습니다.
- `sanitizeServiceName`이 하이픈(`-`)이나 점(`.`)으로 시작하는 토큰을 서비스명으로 허용하지 않도록 검증 규칙을 강화하고, `createRestorePoint`의 보호 활성화 대상이 고정 `C:\` 대신 현재 `bootDrive`를 따르도록 수정했습니다. 회귀 테스트 `TS-94`를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.2 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.2 (External Popup Isolation, Offline ETA/CMD Log Fix, Clipboard Fallback & Recurrence Summary Sync)
- **배포일**: 2027년 1월 1일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 외부 팝업 보안 격리 및 WinPE CMD 오류 코드 누락 수정 (`main.js`, `windowsLogDiagnosticsService.ts`)
- Electron `setWindowOpenHandler`가 모든 새 창에 `preload.js` 권한을 부여하던 문제를 수정해 로컬 앱 창에만 허용하고, 외부 `http:`/`https:`/`mailto:` URL은 기본 브라우저(`shell.openExternal`)로 열리도록 격리했습니다.
- WinPE CMD 폴백의 `findstr` 제외 필터가 `0x0`으로 시작하는 실제 비영(non-zero) 오류 코드(`0x0000001e`, `0x00000005` 등)까지 누락시키던 부분을 단어 경계 정규식(`0x00*\>`)으로 바로잡았습니다.

### 2. 멀티 부팅 ETA·실행 엔진 복원·재발 안내·클립보드 폴백 보강 (`DiagnosticScopeConfigSection.tsx`, `useAppStore.ts`, `DiagnosticResultsSummaryView.tsx`, `clipboard.ts`)
- `DiagnosticScopeConfigSection`이 선택된 `targetDrive`를 `getRuntimeScanContext(targetDrive)`에 전달하도록 수정해 멀티 부팅 오프라인 드라이브의 예상 소요 시간 계산이 실제 대상과 일치하도록 맞췄습니다.
- 저장된 `executionEngine` 설정이 앱 재시작 시 복원되지 않던 누락을 수정하고, 고객용 요약 카드에 재부팅 후 반복 재발 건수(`recurringCount`)가 반영되도록 연결했습니다.
- WinPE·비HTTPS WebView 환경에서 클립보드 복사가 실패하던 화면들(상세 리포트, 실패 근거, 배너 명령어, 가이드 스크립트, 출고 요약, 수신함 주소)에 공용 `copyTextWithFallback`을 적용하고 회귀 테스트 `TS-93`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.1 (Domain Summary FP Sync, Timeout Promise Safety, Catalog & Long-Task UI Fixes)
- **배포일**: 2026년 12월 31일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 교차 오탐 억제 후 영역별 건강 점수·체크 상태 불일치 수정 (`windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`)
- `buildFullScanReport`에서 교차 검증(`applyCrossDomainFalsePositiveGuards`)이 오탐 이슈를 제외한 뒤에도 `domainSummaries` 내부의 `issues`, `checks`, `healthyCount`, `healthPercent` 및 `overallHealthScore`에 감점이 남아 있던 문제를 수정했습니다.
- 도메인 타임아웃(`Promise.race`) 경합 후 백그라운드 프로브가 뒤늦게 실패할 때 미처리 Promise 거부가 발생하지 않도록 `scanPromise.catch` 안전 가드를 추가했습니다.
- 단일 영역 재스캔(`handleRescanSingleDomain`) 후 자동 선택 대상에 정책 잠금/오탐 억제 항목이 포함되지 않도록 동기화된 `nextReport.domainSummaries`를 기준으로 선택하도록 수정했습니다.

### 2. 원클릭 카탈로그·장기 복구 카드 UI 및 렌더링 안정성 개선 (`ExtraTab.tsx`, `FixCatalogPanel.tsx`, `LongTaskProgressCard.tsx`)
- `ExtraTab`에서 `allHelpEntries`를 메모이제이션해 타이머 갱신마다 전체 프리셋 개수가 불필요하게 재계산되지 않도록 최적화하고, `LongTaskProgressCard`에 `isBusy`를 전달해 실행 중 대안/재시도 버튼 중복 클릭을 방지했습니다.
- 추천 스트립 카드에 완료 상태(`완료됨` / `다시 실행`) 표시를 추가하고, 검색어가 비어 있을 때 프리셋·카테고리 필터 결과 0건 안내에 빈 따옴표(`""`)가 출력되던 문구 오류를 수정했습니다. 회귀 테스트 `TS-92`를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.72.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.72.0 (Scan Speed & Accuracy, Catalog Intelligence & Safety Presets, Long-Task & Offline Recovery Guidance)
- **배포일**: 2026년 12월 31일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 자동 스캔 속도 최적화·타임아웃 가드·교차 오탐 억제 규칙 강화 (`windowsAutoScanner.ts`, `scanDurationEstimator.ts`, `homeOfficeExclusionService.ts`, `environmentContextService.ts`)
- Live Windows 스캔 워커 동시 실행 수(`computeScanWorkerConcurrency`: 온라인 3, 오프라인 WinPE 2)와 LPT 스케줄링(`orderScanDomainsForThroughput`)을 적용하고, 도메인별 타임아웃 가드(`DOMAIN_SCAN_TIMEOUT_MS`: 빠른 45초 / 심층 120초 + `createDomainTimeoutResult`)로 일부 WMI/디스크 지연이 전체 스캔을 멈추지 않도록 보강했습니다.
- 중복 감지 이슈를 최고 심각도로 병합하는 `deduplicateScanIssues`와 교차 근거 검증 기반 오탐 필터(`applyCrossDomainFalsePositiveGuards`: `drv_ntbtlog_not_loaded`, `net_netsetup_log_errors`, 타사 백신 활성 시 `RealTime=false` 없는 `sec_defender_stale`, 여유 드라이브의 단순 셰이더/프리페치 안내)를 추가했습니다.
- `PROTECTED_CRITICAL_ISSUE_IDS`에 `bsod_whea_hw`, `drv_codeintegrity_blocks`, `int_efi_low_space`, `int_winre_disabled`, `sec_smb1_enabled`, `sec_taskmgr_locked`, `sec_driver_testsig`를 추가해 치명적 장애가 예외 처리로 가려지지 않도록 강화했습니다.

### 2. 원클릭 복구 카탈로그 검색·맞춤 추천·안전 프리셋 개선 (`fixCatalogIntelligence.ts`, `FixCatalogPanel.tsx`, `ExtraTab.tsx`)
- 5종 실행/안전 프리셋(`전체 도구`, `안전 우선 (LOW)`, `무재부팅 즉시 적용`, `WinPE · 오프라인 지원`, `안전모드 호환`)과 프리셋별 실시간 개수를 제공합니다.
- 다중 토큰 AND 매칭 및 한/영 증상·오류코드 동의어 부스팅 기반 랭킹(`scoreCatalogEntryMatch` · `filterAndRankCatalogEntries`)을 적용해 원하는 복구 도구를 정확하게 상단에 노출합니다.
- 직전 실패 대안 · 최신 자동 스캔 감지 항목 · WinPE 오프라인 필수 도구 · 안전 기본 도구를 상황별로 우선 추천하는 상단 추천 스트립(`getRecommendedCatalogFixes`)을 신설했습니다.

### 3. 장시간 복구·오프라인 환경 예외 처리 및 복구 안내 강화 (`longTaskProgressService.ts`, `fixFailureDiagnosisService.ts`, `useLongTaskRunner.ts`, `LongTaskProgressCard.tsx`)
- 장기 실행(`sfc`, `dism`, `masterRepair`) 중 45초 이상 출력이 멈출 때 WinSxS/CBS 검증 진행 대기 배지(`long-task-silence-badge`)를 표시해 정상 진행 여부를 명확히 안내합니다.
- 중단/오류 발생 시 8개 실패 유형(`offline_target_missing`, `offline_source_missing`, `pending_reboot_lock`, `sfc_unrepaired_run_dism`, `permission_denied`, `timeout`, `cancelled_midway`, `generic_error`)별 원인과 CBS 로그 경로, 원클릭 대안 복구·재시도·진단 로그 복사 버튼(`long-task-recovery-guide`)을 제공합니다.
- 오프라인 대상(`isOfflineTarget: true`)에서 실행한 경우 대안 추천 시 온라인 전용 복구(`clearWUDataStore` 등)를 자동 제외하고 WinPE 오프라인 호환 도구만 안내하도록 `analyzeLongTaskFailure`와 `diagnoseFixFailure`를 보강했습니다. 회귀 테스트 `TS-91`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.71.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.71.1 (Hive Drive Feedback Reset, Live Unlock Status & Alternative Attempt Tracking Fixes)
- **배포일**: 2026년 12월 31일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 오프라인 하이브 드라이브 변경 시 이전 백업 피드백 초기화 (`useOfflineHiveOperations.ts`, `AutoDiagnosticsPanel.tsx`)
- `OfflineHiveAuditDrawer`에서 대상 드라이브(`C:`, `D:` 등)를 전환할 때 이전 드라이브의 하이브 백업 완료/실패 배너(`hiveBackupFeedback`)가 잔존하지 않도록 `clearHiveBackupFeedback()`을 연동했습니다.

### 2. 검증 요약 카드 인라인 해제 배지 전환 및 실시간 시도 이력 반영 (`DiagnosticVerificationSummary.tsx`)
- 검증 결과 카드에서 `루프 차단 해제`를 실행한 뒤에도 버튼이 그대로 활성 상태로 남던 문제를 수정하여, live `recurrences` 상태에 따라 즉시 **`루프 차단 해제됨`** 배지로 전환되도록 개선했습니다.
- `audit.triedFixKeys` 스냅샷과 실시간 `recurrences.triedFixKeys`를 병합해 대안 실행 후 재스캔 전에도 다음 미시도 대안이 즉시 갱신되도록 보강했습니다.

### 3. 대안 복구 실행 시 시도 이력 영속화 및 재부팅 세션 `issueId` 보존 (`remediationBaselineService.ts`, `PostRebootRecurrencePanel.tsx`, `AutoDiagnosticsPanel.tsx`)
- `appendTriedFixKeyToRecurrence`·`recordAlternativeAttemptOnRecurrenceAndPersist` 및 `handleApplyAlternativeForRecurrence`를 추가해 재발 카드/검증 카드에서 대안 복구를 실행하면 `triedFixKeys`·기준선 상태가 즉시 저장됩니다.
- 재부팅이 필요한 대안 복구 실행 시 실제 `issueId`를 `RebootResumeSession.beforeIssues`에 보존해 재부팅 후 동일 오류 해결/재발 판정 및 루프 가드가 정확히 이어지도록 수정했습니다. 회귀 테스트 `TS-90`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.71.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.71.0 (Post-Reboot Recurrence Unlock UI, Customer/Engineer Recurrence Reports & Diagnostics Modularization)
- **배포일**: 2026년 12월 31일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 재부팅 루프 차단 해제 UI 및 누적 재발 이력 패널 (`PostRebootRecurrencePanel.tsx`, `remediationBaselineService.ts`, `DiagnosticVerificationSummary.tsx`)
- `remediationBaselineService`에 `listPostRebootRecurrences`·`removePostRebootRecurrenceFromBaseline`·`clearPostRebootRecurrenceEntryAndPersist`·`clearAllPostRebootRecurrencesAndPersist`를 추가해 항목별 개별 차단 해제와 스테일 상태 캐시(`issueStateCache`) 동시 정리를 지원합니다.
- `PostRebootRecurrencePanel` 누적 이력 패널에서 재발 횟수·최초/최근 발생 시각·시도한 `fixKey` 이력·진단 판정·미시도 대안 실행 버튼을 한눈에 확인하고 **항목별 `루프 차단 해제`** 및 **`전체 차단 해제`**를 즉시 수행할 수 있습니다.
- `DiagnosticVerificationSummary`의 각 재발 항목 카드 안에도 인라인 **`루프 차단 해제`** 버튼을 함께 배치했습니다.

### 2. 재발 원인·시도 이력을 포함한 고객용·엔지니어용 요약 복사 (`repairComparisonSummary.ts`, `PostRebootRecurrencePanel.tsx`, `DiagnosticVerificationSummary.tsx`)
- `buildPostRebootRecurrenceReportText`를 추가해 **고객용 요약**(쉬운 원인 안내·시도한 복구 조치·재부팅 주의사항)과 **엔지니어용 분석 리포트**(`issueId`·도메인·발생 시각·시도 `fixKey` 이력·진단 판정 코드·남은 대안·최근 실행 오류)를 생성합니다.
- `PostRebootRecurrencePanel`과 검증 요약 카드 상단 배너 양쪽에서 원클릭 복사(`execCommand('copy')` 폴백·실패 안내·언마운트 타이머 정리 포함)를 지원합니다.

### 3. 대형 UI 모듈 선제 분할 (`ExtraTab.tsx`, `AutoDiagnosticsPanel.tsx`)
- `ExtraTab.tsx`에서 `ExtraFeatureTabsBar`와 `PostRebootResumeBanner`를 분리해 1,046줄에서 **822줄**로 경량화했습니다.
- `AutoDiagnosticsPanel.tsx`에서 `useOfflineHiveOperations`와 `useDiagnosticReportActions`(`printHtmlViaHiddenIframe` 공용 헬퍼 통합 포함)를 분리해 3,146줄에서 **~2,808줄** 수준으로 축소했습니다. 회귀 테스트 `TS-89`를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.70.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.70.0 (Post-Reboot Infinite Loop Guard & Automatic Advanced Diagnostic Analysis Mode)
- **배포일**: 2026년 12월 31일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 재부팅 후 동일 오류 재검출 시 고급 진단 분석 모드 자동 전환 (`remediationBaselineService.ts`, `AutoDiagnosticsPanel.tsx`)
- `evaluatePostRebootEscalation` 순수 의사결정 헬퍼를 추가해 재부팅 후에도 미해결(`still_detected`) 오류가 남으면 **전문가 모드(`expert`) · 정밀 스캔(`deep`) · 상세 근거 탭(`details`) · 이상 항목만 보기**로 자동 전환합니다.
- 재발한 영역과 해당 항목의 기술 상세(`expandedTechIds`)를 자동 펼침 처리하고, `bsod_driver` 재발 시 BSOD 분석 조회 창을 함께 열어 즉시 원인 분석에 진입할 수 있도록 보강했습니다.

### 2. 신규 스캔·일괄 실행 전 구간 무한 재부팅 루프 차단 (`remediationBaselineService.ts`, `AutoDiagnosticsPanel.tsx`, `rebootResumeService.ts`)
- `partitionBatchIssuesForLoopGuard`를 추가해 `handleStartScan`의 자동 선택과 `executeBatchAndVerify` 일괄 적용 모두에서 **이전 재부팅에서 이미 실패한 동일 복구 명령**의 반복 실행을 차단합니다(미시도 대안 복구는 허용).
- `RebootResumeSession`에 `rebootCycleCount` 추적을 추가해 재부팅 반복 주기를 세션 수준에서 기록하도록 보강했습니다.

### 3. 검증 요약 카드 고급 진단 전환 안내 및 바로가기 (`DiagnosticVerificationSummary.tsx`)
- **`고급 진단 분석 모드 전환됨`** 배지와 **`상세 근거 분석 보기`** 버튼을 추가하고 상단 상태 배너에도 루프 차단·고급 모드 전환 사유를 명확히 표시했습니다. 회귀 테스트 `TS-88`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.69.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.69.0 (Post-Reboot Recurring Error Handling, Loop Prevention & Untried Alternative Escalation)
- **배포일**: 2026년 12월 31일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 재부팅 완료 후 동일 오류 숨김(`reboot_pending_cached`) 결함 수정 (`remediationBaselineService.ts`)
- `reconcileDomainResultWithBaselineCache`가 재부팅 완료 시각(`lastRebootResumedAt`) 이후에도 `needsReboot` 캐시로 동일 오류를 `reboot_pending_cached` 처리해 숨기던 문제를 수정했습니다.
- 재부팅 이후 재발이 기록된 항목(`postRebootRecurrences`)은 해소 확인 전까지 스테일 기준선 캐시로 가려지지 않도록 보호하며, 해당 캐시 엔트리를 즉시 무효화합니다.

### 2. 재부팅 간 재발 횟수·시도 이력 영속화 및 무한 재부팅 루프 방지 (`remediationBaselineService.ts`, `AutoDiagnosticsPanel.tsx`)
- `RemediationBaselineState`에 `postRebootRecurrences`를 추가해 디스크(`remediation_baseline.json`)에 영속 저장·병합하며, 항목이 최종 해소되면 자동 삭제합니다.
- 재부팅 후 `still_detected`로 판정된 항목은 `resolvedPreviewKeysRef`에서 제거하고 `filterAutoSelectableIssuesAfterReboot`를 통해 다음 자동 일괄 선택에서 제외해 **동일 명령 반복 → 재부팅 루프**를 방지합니다.

### 3. 검증 리포트 재발 배지 및 미시도 대안 복구 바로 실행 연동 (`DiagnosticVerificationSummary.tsx`, `AutoDiagnosticsPanel.tsx`)
- `AutoDiagnosticsPanel`에서 누락되어 있던 `<DiagnosticVerificationSummary onApplyAlternative>`를 연결해 검증 카드에서 대안 복구를 즉시 실행할 수 있도록 수정했습니다.
- 메모리 초기화(재부팅) 이후에도 재발 횟수(`attemptCount`)를 `diagnoseFixFailure`에 반영하고, `pickNextUntriedAlternativeFixKey`로 이미 시도한 명령을 건너뛴 다음 대안을 추천하며, 모든 대안을 시도한 경우 수동/WinRE 점검 안내를 표시합니다. 회귀 테스트 `TS-87`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.68.2 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.68.2 (Tauri Exit Process Cleanup, Safe Print Iframe Lifecycle, Inbox Print Feedback & Filter/Modal State Resets)
- **배포일**: 2026년 12월 31일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Tauri 종료 시 장기 실행 PowerShell 프로세스 강제 정리 (`src-tauri/src/lib.rs`)
- `tauri::RunEvent::Exit`에서 `active_long_ps_pids()`에 남아 있는 실행 중인 PID를 모두 수거해 Windows `taskkill /PID <pid> /T /F`(`CREATE_NO_WINDOW`)로 종료한 뒤 절전 방지를 해제하도록 보강했습니다.

### 2. 숨김 인쇄 Iframe 조기 제거 방지 및 공용 인쇄 경로 통합 (`printTemplateService.ts`, `DeliveryReportTab.tsx`, `ServerInboxTab.tsx`)
- `printHtmlViaHiddenIframe`이 고정 `1.5초` 타이머 대신 `afterprint` 이벤트(`{ once: true }`)와 `60초` 안전 폴백 타이머로 Iframe을 안전하게 1회만 정리하도록 개선했습니다.
- `DeliveryReportTab.handlePrintCertificate`의 중복 인라인 Iframe 코드를 제거하고 `printHtmlViaHiddenIframe`을 재사용하도록 통합했습니다.
- `ServerInboxTab` 미리보기 모달의 **인쇄** 버튼에서도 반환값을 검사해 성공/실패 알림을 표시하도록 수정했습니다.

### 3. 모달 복사 상태 및 필터 펼치기 상태 자동 초기화 (`WizardSyncHistoryModal.tsx`, `FixCatalogPanel.tsx`, `ExtraTab.tsx`)
- `WizardSyncHistoryModal`이 닫힐 때 `copyState`와 지연 타이머를 즉시 초기화해 재오픈 시 이전 복사 배지가 남지 않도록 수정했습니다.
- `FixCatalogPanel`에서 검색어·카테고리·출처·`원클릭 연동만` 필터가 바뀔 때 `showAllWizardResults`를 자동으로 접어 목록 상태를 일관되게 유지하도록 개선했으며, 회귀 테스트 `TS-86`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.68.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.68.1 (Sleep Guard Race & Tauri Support, Filtered Sync Copy Counts, Customer Summary Accuracy & KB Search Strip)
- **배포일**: 2026년 12월 31일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 장기 복구 절전 방지 해제 레이스 수정 및 Tauri 네이티브 절전 차단 추가 (`systemApi.ts`, `useLongTaskRunner.ts`, `src-tauri/src/lib.rs`)
- `systemApi.setPowerSaveBlocker`에 순차 번호(`__ahbiPowerSaveSeq`) 가드를 추가하고, `useLongTaskRunner`에서 작업 종료 후 늦게 도착한 활성화 응답을 즉시 해제하도록 보강했습니다.
- Tauri Windows 런타임에 `kernel32::SetThreadExecutionState` 기반 `set_power_save_blocker` 네이티브 명령과 종료(`RunEvent::Exit`) 해제 훅을 추가했습니다.
- 자동 재검사 설정 저장소를 `safeStorage`로 통일했습니다(`longTaskProgressService.ts`).

### 2. 수집 이력 복사 수치·오류 피드백·타이머 정리 및 고객 요약 정확도 개선 (`WizardSyncHistoryModal.tsx`, `repairComparisonSummary.ts`, `DiagnosticResultsSummaryView.tsx`)
- 필터 적용 상태에서 **요약 복사** 시 `filteredHistory` 기준의 성공/실패 건수를 정확히 계산하도록 수정하고, `execCommand` 폴백·복사 실패 안내(`복사 실패`)·언마운트 타이머 정리를 추가했습니다.
- `buildCustomerRepairSummary`가 `remainingCountOverride`(`displayedIssueCount`)를 받아 무시 처리·제외된 항목을 `남은 항목`에 중복 포함하지 않도록 개선했습니다.

### 3. 원클릭 연동 가이드 카운트 정합성 정렬 및 검색 연관 가이드 연결 (`FixCatalogPanel.tsx`)
- **`원클릭 연동만 (N)`** 버튼 개수를 실제 `FIX_COMMAND_CATALOG` 존재 여부 필터(`linkedVisibleEntries.length`)와 일치시켰습니다.
- 미사용이던 `matchWizardIssuesForFixKey`를 `FixCatalogPanel` 검색 결과 영역(`연관 지식베이스 가이드`)에 연결했으며, 회귀 테스트 `TS-85`를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.68.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.68.0 (Wizard KB Utilization, Long-Task Sleep Guard & Auto-Rescan, Scanner Modularization & Customer Repair Summary)
- **배포일**: 2026년 12월 31일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Windows Fix Wizard 지식베이스 활용도 고도화 (`wizardKnowledgeService.ts`, `WizardSyncHistoryModal.tsx`, `FixCatalogPanel.tsx`)
- **수집 이력 필터·내보내기·요약 복사**: `WizardSyncHistoryModal`에 상태(`성공`/`실패`)·출처(`앱 실행`/`자동 재시도`/`수동`)·키워드 검색 필터와 **CSV/JSON 다운로드**(CSV 수식 주입 방지 처리 포함) 및 요약 복사 기능을 추가했습니다.
- **원클릭 복구 연동 필터 & 통계**: `getWizardKnowledgeStats`, `matchWizardIssuesForFixKey` 헬퍼를 추가하고 `FixCatalogPanel`에 **`원클릭 연동만 (N)`** 토글 버튼을 신설해 바로 실행 가능한 수집 가이드를 즉시 선별할 수 있도록 개선했습니다.

### 2. 장기 복구(SFC · DISM · 마스터 복구) 중 절전 방지 & 완료 후 자동 재검사 연계 (`main.js`, `preload.js`, `systemApi.ts`, `useLongTaskRunner.ts`, `LongTaskProgressCard.tsx`, `ExtraTab.tsx`, `AutoDiagnosticsPanel.tsx`)
- Electron `powerSaveBlocker`(`prevent-app-suspension`) IPC 및 브라우저 Screen Wake Lock 폴백을 연동해 장기 복구 실행 중 자동으로 절전 진입을 차단하고, 완료·중단·오류·앱 종료 시 즉시 해제합니다.
- `LongTaskProgressCard`에 **`절전 방지 중`** 배지, **`복구 완료 후 자동 진단 재검사 자동 실행`** 설정(`localStorage` 영구 저장), 완료 후 **`지금 다시 검사`** 버튼을 추가해 `AutoDiagnosticsPanel`과 자동 연계되도록 구성했습니다.

### 3. `windowsAutoScanner.ts` 대형 모듈 분할 (`windowsScannerUtils.ts`, `winpeOfflineScanner.ts`)
- **8,785줄 → 6,093줄(-30.6%)**: 순수 CMD/진단 공용 헬퍼를 `windowsScannerUtils.ts`(92줄)로, WinPE 오프라인 스캔 루틴을 `winpeOfflineScanner.ts`(2,646줄)로 분리해 기존 공개 API와 정적 테스트 호환성을 100% 유지하면서 유지보수성을 높였습니다.

### 4. 수리 전후 비교 요약 & 고객 안내 문구 개선 (`repairComparisonSummary.ts`, `DiagnosticResultsSummaryView.tsx`, `DeliveryReportTab.tsx`)
- 진단 비교 결과에 맞춰 비전문가도 쉽게 이해할 수 있는 **고객 안내용 수리 전후 요약** 카드와 원클릭 **`고객 안내 문구 복사`** 버튼을 추가했습니다.
- `DeliveryReportTab` 메모 영역에 **`추천 안내` 원클릭 상용구 프리셋 4종**(시스템 복구 완료, 재부팅 안내, 백업·관리 권장, 출고 안정화 완료)을 추가하고 회귀 테스트 `TS-84`를 구축했습니다.

---

# 🛠 AhBi_BaroFix v0.67.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.67.1 (Process Cleanup, Tauri Streaming Safety, Incremental Polling & Sync Log Hygiene)
- **배포일**: 2026년 12월 31일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Electron PowerShell 종료 정리 및 창 숨김 · 임시 파일 누수 방지 (`main.js`)
- `activeSyncPsJobs` 추적 집합을 추가하고 `app.on('will-quit')`에서 실행 중인 장기·일반 PowerShell 프로세스 트리(`taskkill /T /F` 또는 `SIGTERM`)와 임시 `.ps1` 파일을 모두 정리하도록 보강했습니다.
- `executePowerShell` 실행 시 `windowsHide: true`를 명시하고, 프로세스 생성 실패(`spawnErr`) 시 임시 파일을 즉시 삭제하도록 수정했습니다.

### 2. Tauri 장기 작업 리스너 예외 방어 및 증분 로그 폴링 전환 (`systemApi.ts`, `longTaskProgressService.ts`)
- `startLongPowerShell`의 Tauri 분기에서 `@tauri-apps/api/event` 동적 로드 및 `listen` 등록을 `try/catch`로 감싸 실패 시 `finishOnce`로 종료 이벤트를 전달함으로써 전역 작업 잠금(`activeTaskLock`)이 고착되는 문제를 예방했습니다.
- `buildPollingRunnerPs`가 450ms마다 로그 전체를 재독해하던 방식을 `FileStream.Seek` 기반 증분 바이트 오프셋 읽기(`Read-IncrementalChunk`, UTF-16LE 짝수 바이트 정렬 포함)로 전환해 장기 복구 중 CPU·I/O 부하를 크게 줄였습니다.

### 3. 지식베이스 수집 로그 중복·스팸 제거 및 기본 모드 이력 버튼 노출 (`App.tsx`, `FixCatalogPanel.tsx`)
- 오프라인 시작 시 중복 로그 기록을 제거하고, 자동 재시도(`deferred`) 실패 로그가 반복 누적되지 않도록 억제(`startup`/`manual` 실패 및 복구 성공만 로그 기록)했습니다.
- `FixCatalogPanel`의 동기화 버튼 호출에 `'manual'` 출처를 명시하고, 전문가 모드 여부와 무관하게 `표시 중 N개` 옆에서 **수집 이력** 버튼을 바로 열 수 있도록 이동했으며, 회귀 테스트 `TS-83`을 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.67.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.67.0 (Extended Repair Timeouts, Wizard Sync History & Deterministic Batch Ordering)
- **배포일**: 2026년 12월 31일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 장기 복구(SFC · DISM · 마스터 복구) 타임아웃 상한 연장 (`systemApi.ts`)
- **계층형 타임아웃 상향**: `LONG_RUNNING_PS_TIMEOUT_MS`(`sfc`/`chkdsk`/`wim`)를 **2시간(120분)**, `DISM_PS_TIMEOUT_MS`(`dism`/`scrub_cache`)를 **3시간(180분)**, `MASTER_REPAIR_PS_TIMEOUT_MS`(`masterRepair`)를 **4시간(240분)**으로 연장하고, 시간 단위 라벨 포맷(`formatTimeoutLabel`)을 개선했습니다.

### 2. Windows Fix Wizard 수집·동기화 이력 영구 기록 및 조회 모달 신설 (`wizardKnowledgeService.ts`, `useKnowledgeStore.ts`, `App.tsx`, `WizardSyncHistoryModal.tsx`)
- 매 앱 실행(`startup`), 자동 재시도(`deferred`), 수동 동기화(`manual`) 결과를 성공/실패 여부·미러 출처·총 건수·신규/갱신 건수·원본 갱신 시각과 함께 `localStorage`(`ahbi_barofix_wizard_sync_history_v1`, 최대 50건) 및 앱 시스템 로그(`addLog`)에 모두 기록합니다.
- 원클릭 해결 카탈로그 화면(`FixCatalogPanel`)에 **수집 이력** 버튼 및 조회 모달(`WizardSyncHistoryModal`)을 추가해 이력 열람·즉시 재동기화·이력 비우기를 지원합니다.

### 3. 자동 진단 일괄 복구 순서 고정 및 핵심 대형 파일 모듈 분할 (`batchRemediationOrder.ts`, `systemApiMockHelpers.ts`, `scanHistoryStorage.ts`)
- 일괄 복구 실행 순서를 **일반(비재부팅) → 재부팅 필요 일반 → 잠금 해제 사전 작업(`deletePendingXml`/`resetSecPol`/`disableVbs`) → `DISM` → `SFC` → `masterRepair`** 순으로 고정하고, 각 단계 내부는 심각도(`심각` → `주의` → `참고`) 순으로 정렬해 잠금 해제 체크포인트 시 일반 재부팅 복구가 뒤로 밀리던 문제를 해결했습니다.
- `systemApi.ts`·`windowsAutoScanner.ts`·`AutoDiagnosticsPanel.tsx`의 독립 책임을 `systemApiMockHelpers.ts`, `scanHistoryStorage.ts`, `batchRemediationOrder.ts`로 분리하고 회귀 테스트 `TS-82`를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.66.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.66.1 (Full One-Click Fix Catalog Reliability & Windows 10/11 Compatibility Patch)
- **배포일**: 2026년 12월 30일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 원클릭 오류 해결 카탈로그(182종) 반전·스텁·타임아웃·무응답 명령 전면 수정 (`fixCommandCatalog.ts`, `systemApi.ts`)
- **역전·스텁 14종 정상화**: `fastStartup`(`HiberbootEnabled=0`), `pathProtection`(`NoPathDisclosure=1`), `advancedSharing`(`SharingWizardOn=0` + 로케일 무관 방화벽 그룹 `@FirewallAPI.dll,-28502`), `driverUpdate`(`ExcludeWUDriversInQualityUpdate=1`), `tcpPing`(`TcpAckFrequency`/`TCPNoDelay=1`), `accountPreset`(`Guest_Share` 계정 생성), `logonFix`, `energyRec`(`ms-settings:energyrecommendations`), `smartAppControl`, `pingIpScan`(ICMP+TCP 445 스캔), `winPurify`(실제 다중 경로 정리+해제 용량 집계), `uwpPurge`(UWP 캐시 정리), `appRepair`(기본 앱 매니페스트 재등록)을 실제 의도대로 수정하고, 디스크 파괴 명령(`captureWim`/`applyWim`/`formatPartition`)은 디스크 점검 및 안전 가이드 출력으로 정비했습니다.
- **무한 대기·타임아웃·잘못된 플래그 해결**: `fixMsiExecReg`/`fixInstaller`의 잘못된 `msiexec /unreg`를 `/unregister` + `Start-Process -Wait`로 교체하고, `resetStore` 행 현상을 완화했으며, `reRegisterApps`/`appRepair`에 10분 타임아웃(`APPX_REPAIR_PS_TIMEOUT_MS`)을 배정했습니다.

### 2. PowerShell 5.1 / Windows 11 호환성 · `Sysnative` · 서비스 실패 전파 · WinPE 배지 일관성 (`fixCommandCatalog.ts`, `helpData.ts`, `rebootResumeService.ts`)
- 존재하지 않는 `Reset-AppxPackage` 호출 7종(`fixDefender`, `fixGameBar`, `resetSearchApp`, `resetPhotosApp`, `resetSnippingTool`, `resetCalculator`, `resetStickyNotes`)을 PS 5.1 호환 캐시 정리 + `Add-AppxPackage -Register` 방식으로 교체하고, `fixTouchpad`에 Windows 11 `TextInputManagementService`를 추가했습니다.
- 서비스 재시작·레지스트리 키 자동 생성(`New-Item`)·CLI `$LASTEXITCODE`·`Sysnative\` 경로 탐색(`vssadmin`, `lodctr`, `reagentc`, `winmgmt`) 및 다국어 SID(`-500`/`-501`) 계정 감지를 전수 적용하고, `HELP_DATA.winpeReady` 배지를 `OFFLINE_SUPPORTED_FIX_KEYS`와 100% 일치시켰습니다.
- 회귀 테스트 `TS-81`을 추가하고 전 프로젝트 버전을 `v0.66.1`로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.66.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.66.0 (Header Quick-Launch External SFC & DISM Command Runners)
- **배포일**: 2026년 12월 30일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 상단 헤더 바로가기 `외부 SFC` · `외부 DISM` 명령어 실행기 버튼 신설 (`EngineerMenuBar.tsx`, `externalRunnerService.ts`, `systemApi.ts`)
- 상단 헤더(`EngineerMenuBar`)에 원클릭 **`외부 SFC`**, **`외부 DISM`** 버튼을 추가해 별도 64비트 Windows 명령 프롬프트(`Sysnative\cmd.exe /k`) 창에서 즉시 실행할 수 있습니다.
- 온라인 환경에서는 `sfc /scannow` · `dism /Online /Cleanup-Image /RestoreHealth`를 실행하고, WinPE·오프라인 대상 드라이브 선택 시에는 `/OFFBOOTDIR`·`/OFFWINDIR` · `/Image:`·`/ScratchDir:` 인자를 자동 적용합니다.
- 비관리자 제한 모드에서도 `RunAs` 권한 상승으로 연결하고, 웹 프리뷰에서는 실행 예정 명령 안내 배너를 표시합니다.

### 2. 회귀 단위 테스트 및 버전 동기화 (`tests/core.unit.test.ts`, `docs/*`)
- `TS-80` 스위트(총 80개 스위트 · 211종 테스트)를 추가하고 전 프로젝트 버전을 `v0.66.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.65.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.65.1 (Audit Hardening: Inbox Phone Search, CP949/UTF-8 Streaming, Global Task Lock & Cancel Races)
- **배포일**: 2026년 12월 30일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 수신함 전화번호(하이픈 제외) 서버 검색 및 디바운스·경쟁 상태 보호 (`reportServerService.ts`, `deliveryHistorySearch.ts`, `main.js`, `ServerInboxTab.tsx`)
- `buildDeliveryServerPayload`와 `main.js`(`ingestServerReport`)에 `customerPhone` 메타데이터를 저장하고, `queryReportIndex`에서 숫자 정규화 검색(`01012345678` ↔ `010-1234-5678`)을 지원합니다.
- `ServerInboxTab`에 220ms 검색 디바운스, 요청 순서 보호(`loadSeqRef`), 로컬 필터 반영 총 건수(`displayTotal`)를 적용했습니다.

### 2. Tauri·Electron·PowerShell 실시간 스트리밍 인코딩 하드닝 및 누수 방지 (`src-tauri/src/lib.rs`, `main.js`, `longTaskProgressService.ts`, `systemApi.ts`)
- Tauri `run_long_ps_start`를 바이트 기반 스트리밍(`stream_child_pipe` + `decode_windows_output`)으로 교체해 한국어 Windows CP949/UTF-16LE 출력에서도 루프가 중단되지 않도록 수정했습니다.
- Electron `main.js`에 `StringDecoder('utf8')`와 UTF-16LE 짝수 바이트 정렬 버퍼를 적용하고, PowerShell `Read-SharedChunk`에 UTF-16LE 짝수 정렬 및 엄격한 UTF-8 실패 시 시스템 ANSI(CP949) 폴백을 추가했습니다.
- `systemApi.ts`의 Electron `startLongPowerShell` 호출을 `try/catch`로 감싸 IPC 실패 시 리스너·타임아웃 타이머가 누수되지 않도록 보완했습니다.

### 3. 장기 복구 전역 실행 잠금·진행률 역행 방지·빠른 취소 레이스 해소 (`useLongTaskRunner.ts`)
- SFC·DISM·마스터 복구 실행 중 `activeTaskLock`을 획득해 상단 진행 바 표시 및 중복 작업 차단을 보장하고, 종료/오류/언마운트 시 안전하게 해제합니다.
- 다중 줄 청크 처리 시 `prev.percent` 대신 `nextPercent`와 비교해 진행률 역행을 막고, `cancelRequestedRef`/`jobDoneRef`로 시작 직후 취소와 완료 후 오래된 핸들 잔류를 방지합니다.

### 4. 회귀 단위 테스트 및 버전 동기화 (`tests/core.unit.test.ts`, `docs/*`)
- 위 7건 결함을 검증하는 `TS-79`(총 79개 스위트 · 209종 테스트)를 추가하고 전 프로젝트 버전을 `v0.65.1`로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.65.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.65.0 (Real-Time SFC/DISM Streaming Progress & Cancel, History Search/Reprint & Core Split)
- **배포일**: 2026년 12월 30일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 장기 복구(SFC·DISM·마스터 복구) 실시간 진행률·로그·중단 기능 (`longTaskProgressService.ts`, `LongTaskProgressCard.tsx`, Electron/Tauri IPC)
- `sfc`, `dism`, `masterRepair` 실행 시 실시간 스트리밍 출력(`FileShare.ReadWrite` 폴링)으로 UTF-16LE `\r` 기반 진행률(`%`), 단계(`STEP 1/2`·`2/2`), 경과 시간(`mm:ss`/`hh:mm:ss`), 최대 대기 시간(30/60/90분), 자동 스크롤 로그 콘솔을 표시합니다.
- 연속 진행률 노이즈 줄을 자동 병합해 로그 폭주를 방지하고, 네이티브 팝업 없는 2단계 인라인 `작업 중단` 확인 버튼으로 Electron(`main.js`)·Tauri(`src-tauri/src/lib.rs`) 모두에서 `taskkill /PID <pid> /T /F` 트리 종료를 수행합니다.

### 2. 출고 검수서·수신함 고객명/연락처/문서번호 통합 검색 및 원클릭 재인쇄 (`deliveryHistorySearch.ts`, `DeliveryReportTab.tsx`, `ServerInboxTab.tsx`)
- 하이픈 없는 전화번호(`01012345678` ↔ `010-1234-5678`), 고객명, 문서/주문번호, 모델/시리얼, PC 태그 통합 검색과 검색어 지우기(`X`) 버튼을 출고 검수서 발급 이력과 수신함에 적용했습니다.
- 출고 검수서 이력 카드에 `재인쇄` 버튼을 추가해 불러오기 없이 숨김 `iframe`(`printHtmlViaHiddenIframe`)으로 즉시 출력할 수 있습니다.

### 3. 대형 핵심 엔진 모듈 분할 (`DiagnosticStatusStrips.tsx`, `scanDurationEstimator.ts`)
- `AutoDiagnosticsPanel.tsx`에서 `DiagnosticRebootGuidanceBanner`와 `DiagnosticResultsTabSwitcher`를 분리해 **3,208줄 → 3,114줄**로 경량화했습니다.
- `windowsAutoScanner.ts`에서 소요 시간·고부하 점검 영향 추정 로직을 `scanDurationEstimator.ts`로 분리하고 기존 내보내기 호환성을 100% 유지했습니다(**8,926줄 → 8,838줄**).

### 4. 회귀 단위 테스트 및 버전 동기화 (`tests/core.unit.test.ts`, `docs/*`)
- 스트리밍 파서/스크립트/IPC 계약, 이력 검색·재인쇄, 모듈 분리 재내보내기/라인 한도를 검증하는 `TS-78`(총 78개 스위트 · 206종 테스트)을 추가하고 `v0.65.0` 버전을 전 파일에 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.64.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.64.0 (Windows Home Missing-Tool Auto-Detection & Direct Registry Bypass Fallbacks)
- **배포일**: 2026년 12월 30일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Windows Home 도구 누락 자동 감지 카탈로그 신설 (`src/services/fixCommandCatalog.ts`)
- `HOME_TOOL_FALLBACK_CATALOG` 및 `detectHomeToolFallback` 헬퍼를 신설해 `gpedit`·`resetGPO`·`resetSecPol`·`clearBranchCache`·`resetWinRM`(레지스트리 우회)과 `fixHyperV`(미지원 차단) 6종을 단일 진실 공급원(SSoT)으로 통합했습니다.
- `HOME_UNSUPPORTED_FIX_KEYS`와 `HOME_ADAPTED_WARNINGS`가 이 카탈로그에서 자동 파생되어 사전 점검 경고와 실제 스크립트 동작이 일치합니다.

### 2. 대체 레지스트리 우회 스크립트 하드닝 (`fixCommandCatalog.ts`)
- **`gpedit`**: `Sysnative` 우선으로 `gpedit.msc` 존재 여부와 `dism.exe`를 확인하고, Windows Home에서 `.mum` 패키지 누락 또는 DISM 설치 실패 시 정책 레지스트리 루트(`HKLM`/`HKCU\...\Policies\Microsoft\Windows`, `EnableLUA=1`)를 안전하게 구성하는 `[HOME_REG_FALLBACK]` 우회를 적용합니다.
- **`resetGPO`**: `gpupdate.exe` 미존재/실패 시 `GroupPolicy` 폴더 정리와 함께 잔여 잠금 레지스트리(`NoAutoUpdate`, `AUOptions`, `DisableCMD`, `DisableTaskMgr`, `DisableRegistryTools`)를 직접 해제하고 `EnableLUA=1`을 복원합니다.
- **`resetSecPol`**: `Sysnative\secedit.exe` 우선 탐색 및 Home 폴백 시 UAC·정책 잠금 해제와 함께 LSA 보안 정책 레지스트리(`LimitBlankPasswordUse=1`, `EveryoneIncludesAnonymous=0`)를 직접 복원합니다.
- **`clearBranchCache` / `resetWinRM`**: `Clear-BCCache` 미지원 시 배달 최적화 캐시(`DeliveryOptimization\Cache`) 정리 및 정책 점검으로 우회하고, `winrm quickconfig` 제한/실패 시 `WSMAN\Service\AllowAutoConfig=1` 레지스트리 및 `WinRM` 수동 시작 모드로 우회합니다.

### 3. 실패 원인 오분류 방지 및 UI 우회 안내 배너 (`fixFailureDiagnosisService.ts`, `ExtraTab.tsx`)
- `diagnoseFixFailure`가 `gpedit.msc`·`gpupdate.exe`·`secedit.exe`·`Clear-BCCache`·`vmcompute` 누락 오류를 `command_defect`(명령어 오류)가 아닌 **`environment_blocked`(에디션 미지원)**로 정확히 분류하도록 개선했습니다.
- `ExtraTab`이 실행 결과의 `[HOME_REG_FALLBACK]` 마커를 감지해 우회 적용 내용을 경고 배너로 명확히 표시합니다.

### 4. 회귀 단위 테스트 및 문서/버전 동기화 (`tests/core.unit.test.ts`, `docs/*`)
- Windows Home 폴백 카탈로그·레지스트리 우회 스크립트·오분류 방지·UI 배너를 검증하는 `TS-77`(총 77개 스위트 · 202종 테스트)을 추가하고 `v0.64.0` 버전을 전 파일에 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.63.2 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.63.2 (Tiered 30m / 60m / 90m Timeouts for SFC, DISM & Master Repair)
- **배포일**: 2026년 12월 30일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. SFC·DISM·마스터 복구 단계별 장기 타임아웃 확대 (`src/services/systemApi.ts`)
- 저사양/HDD PC나 느린 Windows Update 미러에서 DISM이 기본 30분 이상 소요되는 현장 상황을 반영해 단일 15분 제한을 **작업별 3단계 타임아웃**으로 상향했습니다.
  - `sfc` · `chkdsk` · `wim` · `imaging-op`: **30분** (`1,800,000ms`)
  - `dism` · `scrub_cache`: **60분** (`3,600,000ms`)
  - `master-repair` (DISM + SFC 연속 실행): **90분** (`5,400,000ms`)
- 타임아웃 초과 오류 메시지를 분/초 병기(`60m (3600s)`) 형식으로 개선하고, `TS-76-2` 회귀 검증을 갱신했습니다.

---

# 🛠 AhBi_BaroFix v0.63.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.63.1 (SFC & DISM Execution Hardening, 15-Min Timeout, Sysnative & UTF-16LE Fix)
- **배포일**: 2026년 12월 30일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. SFC·DISM 조기 타임아웃 및 실행 경로 오류 수정 (`systemApi.ts`, `useSystem.ts`)
- 기존 PowerShell 실행 타임아웃 판별에서 `sfc`가 완전히 누락되어 25초 만에 강제 중단되고, `dism.exe` 대소문자·확장자 민감 검사로 인해 일반 `dism` 명령이 조기 타임아웃(25초/3분)되던 결함을 수정했습니다.
- `isLongRunningPowerShell` / `getPowerShellTimeoutMs` 헬퍼를 신설해 `sfc`·`dism`·`master-repair`·`chkdsk`·`scrub_cache`를 대소문자 구분 없이 감지하고 대기 시간을 **15분(900초)**으로 확대했습니다.
- `useSystem.ts` `runOnSystem` 호출 시 `actionName`으로 작업 설명/명령 라벨을 전달해 장기 작업 타임아웃 감지가 항상 동작하도록 수정했고, `executeSystemAction`에서 C++ 사이드카가 `sfc`/`dism`/`master-repair`를 가로채지 않도록 제외했으며 웹 프리뷰 모의 응답도 명확화했습니다.

### 2. 64비트 `Sysnative` 우선 탐색, UTF-16LE 디코딩 및 `stdin` 닫기 (`main.js`, `src-tauri/src/lib.rs`)
- Electron(`main.js`)과 Tauri(`src-tauri/src/lib.rs`) 모두 32비트 호스트의 WOW64 리디렉션(Error 11 / `sfc.exe` 누락)을 방지하기 위해 `Sysnative` PowerShell/CMD 경로를 최우선으로 탐색하도록 수정했습니다.
- `spawn` 및 `Command`에 `stdin` 닫기(`stdio: ['ignore', 'pipe', 'pipe']` / `Stdio::null()`)를 적용해 하위 도구의 입력 대기 정지를 방지했습니다.
- Tauri `run_powershell`/`run_cmd`에 UTF-16LE 자동 감지 디코더(`decode_windows_output`)와 `::ERROR::` 마커 추출 로직을 추가하고, Electron `run-cmd`도 버퍼 확장(16MB)·UTF-16LE 디코딩·`exitCode` 반환을 지원하도록 개선했습니다.

### 3. SFC·DISM 스크립트 하드닝 및 한국어/영문 결과 판별 보강 (`fixCommandCatalog.ts`, `powerShellCommands.ts`, `fixFailureDiagnosisService.ts`)
- `buildHardenedSfcScript`·`buildHardenedDismScript` 공통 헬퍼를 신설해 온라인/오프라인 `sfc`, `dism`, `masterRepair`, `scrub_cache`를 모두 `Sysnative` 우선 탐색 + `Start-Process` 임시 파일 리디렉션(데드락 방지) + `.Handle`/`WaitForExit()` 기반 정확한 `ExitCode` 수집 + 원시 바이트 UTF-16LE/UTF-8 자동 디코딩 + 진행률 스팸 제거로 통일했습니다.
- `sfc`가 일부 파일을 복구하지 못했거나 관리자 권한이 부족한 경우(한국어/영문 모두) `CBS.log` 확인 및 DISM 선행 안내를 포함해 명확한 실패 사유를 반환하도록 `resolveFixExecutionResult`와 함께 보강했습니다. (오프라인 DISM의 후행 역슬래시 따옴표 이스케이프 결함도 함께 수정했습니다.)

### 4. 회귀 단위 테스트 및 문서/버전 동기화 (`tests/core.unit.test.ts`, `docs/*`)
- `sfc`/`dism` 스크립트 하드닝·오프라인 인자·타임아웃·`Sysnative`·UTF-16LE 디코딩·한국어/영문 실패 판별을 검증하는 `TS-76`(총 76개 스위트 · 199종 테스트)을 추가하고 `v0.63.1` 버전을 전 파일에 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.63.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.63.0 (Windows Home Edition Compatibility Safeguards & Direct Fallbacks)
- **배포일**: 2026년 12월 30일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Windows Home(`Core` 계열) 자동 감지 및 사전 점검 분기 (`systemBootstrapper.ts`, `windowsAutoScanner.ts`, `fixCommandCatalog.ts`)
- `isWindowsHomeEditionId` / `isWindowsHomeFromCaption` 헬퍼를 신설해 `Core`·`CoreN`·`CoreSingleLanguage`·`CoreCountrySpecific`·`Home` 계열을 정확히 식별하고 `RuntimeScanContext`·`FixRuntimeContext`에 전파했습니다.
- `evaluateFixPreflight`에 `home_edition_unsupported` 차단 코드 및 적응형 경고(`warningKo`/`warningEn`)를 추가해 Windows Home에서 미지원인 `Hyper-V`(`fixHyperV`)를 사전 차단하고, `resetSecPol`·`resetGPO`·`gpedit` 실행 시 Home 안전 안내를 상태 배너에 즉시 표시합니다.

### 2. Home 취약 복구 스크립트 하드닝 및 Device Encryption 안내 (`fixCommandCatalog.ts`, `environmentContextService.ts`, `DiagnosticPreFlightBar.tsx`)
- `resetSecPol`은 Windows Home 또는 `secedit`/`defltbase.inf` 미존재·실패 시 `EnableLUA=1` 등 UAC 레지스트리를 직접 복원하도록 폴백을 내장했습니다.
- `resetGPO`는 `gpupdate.exe` 존재 여부를 점검해 미지원 환경 오류를 방지하고, `gpedit`은 `.mum` 패키지 부재 시 허위 성공 대신 명확한 오류를 반환하며 DISM 종료 코드를 검증합니다. `fixHyperV`도 `vmcompute` 서비스 미존재 시 즉시 실패 안내합니다.
- `environmentContextService`가 Windows Home의 **장치 암호화(Device Encryption)** 환경에 맞춘 Microsoft 계정 복구 키 안내와 `rel-windows-home-compat` 환경 관계를 자동 표시하며, 사전 점검 바(`DiagnosticPreFlightBar`)에 `Windows Home 호환 모드` 표시를 추가했습니다.

### 3. 회귀 테스트 확장 및 문서/버전 동기화 (`tests/core.unit.test.ts`, `docs/*`)
- Windows Home 감지·사전 점검·스크립트 하드닝·장치 암호화 안내·UI 연동을 검증하는 `TS-75`(총 75개 스위트 · 196종 테스트)를 추가하고 `v0.63.0` 버전을 전 파일에 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.62.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.62.0 (Modularization of Oversized Tabs, Unified Fix Preflight Checks & Repair Price Presets)
- **배포일**: 2026년 12월 30일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 대형 탭·모달 모듈화 및 내부 구조 경량화 (`src/components/extra/*`, `src/components/delivery/*`)
- `ExtraTab.tsx`(3,407줄 → 959줄, **72% 감량**)에서 카테고리 아코디언/검색/지식베이스 영역을 `FixCatalogPanel.tsx`로, 즐겨찾기·최근 실행 영역을 `FavoritesRecentPanel.tsx`로 분리했습니다.
- `DeliveryReportTab.tsx`(3,105줄 → 2,330줄)에서 저장장치 구성 카드를 `DeliveryStorageSection.tsx`로, 12종 체크리스트·프리셋·제외 바를 `DeliveryChecklistSection.tsx`로 분리하고, `CustomPrintTemplateModal.tsx`(1,044줄 → 906줄)에서 영수증·단가 편집 탭을 `ReceiptPricingTab.tsx`로 분리해 유지보수성을 높였습니다.

### 2. 부가 도구 수동 복구 사전 점검 및 카탈로그 스크립트 통일 (`fixCommandCatalog.ts`, `ExtraTab.tsx`)
- `ExtraTab.tsx`에 중복 잔존하던 182개 인라인 `handle*` PowerShell 래퍼 함수를 전면 제거하고, `fixSpotlight`·`msaClean`·`generateBatteryReport`·`takeOwnership`·`createRestorePoint`에 남아 있던 환경/ACL/WinPE 안전 가드를 `FIX_COMMAND_CATALOG`로 통합했습니다.
- `evaluateFixPreflight(fixKey, ctx, options)`를 신설해 미등록 명령(`unknown_fix`), WinPE 복원 지점 제한(`winpe_restore_point_unsupported`), 오프라인 대상 실행 제한(`offline_unsupported`)을 단일 경로로 사전 검증하고, 모든 수동 복구가 `runSystemAction` + `resolveFixExecutionResult`로 일관되게 판별되도록 통일했습니다.

### 3. 수리 영수증 공임·부품 단가 프리셋, 부가세 내역 토글 및 자동 합계 (`printTemplateService.ts`, `ReceiptPricingTab.tsx`)
- PC 매장 현장용 기본 공임·부품·패키지 단가 프리셋 8종(`DEFAULT_REPAIR_PRICE_PRESETS`)을 추가하고, 카테고리 필터(`전체`/`공임`/`부품`/`패키지`)·원클릭 항목 추가(동일 품목/단가 수량 자동 +1)·행 단위 `프리셋 저장`·커스텀 프리셋 추가/삭제/기본값 복원을 구현했습니다.
- `summarizeRepairTotals`로 품목 수·총 수량·공급가·부가세(10%)·총 합계를 실시간 계산하고 `includeVatBreakdown` 토글을 A4/80mm 감열 영수증 양쪽 출력물에 반영했습니다(기존 저장 데이터와 100% 하위 호환).

### 4. 회귀 단위 테스트 및 문서 동기화 (`tests/core.unit.test.ts`, `docs/*`)
- 분리된 컴포넌트 구조에 맞게 기존 UI 검증 테스트(`TS-36-2`, `TS-37-2`, `TS-39-2`, `TS-45-3`, `TS-71-1`, `TS-73-1`)를 갱신하고, `TS-74` 회귀 테스트(총 74개 스위트 · 193종 테스트)를 추가했으며 `v0.62.0` 버전을 전 파일에 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.61.2 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.61.2 (Deep Audit Fixes, Delivery Header Cleanup, Inbox Boundary Validation & Regression Sync)
- **배포일**: 2026년 12월 29일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 출고 검수서 상단 워크플로우 정리 및 진단 반영 시 시리얼 보존 (`DeliveryReportTab.tsx`)
- 출고 검수서 상단 헤더를 **제목·이력 제어 영역**과 **문서 작성/출력/양식·규칙/서버 전송 3영역 그룹 툴바**의 2단 구조로 정돈해 작은 창에서도 버튼 겹침 없이 직관적으로 작업할 수 있도록 개선했습니다.
- **최근 진단 불러오기(`applyReport`)** 실행 시 기존에 자동 추출하거나 입력해 둔 메인보드 시리얼(`boardSerial`)이 초기화되지 않고 함께 유지되도록 보완했습니다.

### 2. 수신 서버 입력 경계 · 수신함 이미지 폴백 · 모달 PDF 파일명·언마운트 가드 보강 (`main.js`, `ServerInboxTab.tsx`, `CustomPrintTemplateModal.tsx`)
- `main.js`의 `ingestServerReport`에서 누락·null·배열·비객체 `body.payload`를 크기 계산 및 압축 저장 전에 HTTP `400`으로 사전 거부하도록 입력 경계를 강화했습니다.
- `ServerInboxTab`의 `buildPrintableDocument`에서 수신 보고서 내 `stampImageDataUrl`/`signatureImageDataUrl`을 `sanitizeShopImageDataUrl`로 먼저 검증해, 비정상 URL이 로컬 매장 직인·서명 폴백을 가리지 않도록 수정했습니다.
- `CustomPrintTemplateModal`에서 PDF 저장 시 모달 내에서 방금 수정한 `customerName`·`customerPhone`·`pcTag`가 생성 파일 이름에 즉시 반영되도록 병합하고, 하드웨어 S/N 추출 및 PDF 내보내기 비동기 흐름에 `mountedRef` 언마운트 가드를 추가했습니다.

### 3. 부가 도구 서비스 복구 명령 카탈로그 통합 (`ExtraTab.tsx`)
- `handleRepairServices`가 raw `net start` 인라인 명령 대신 `FIX_COMMAND_CATALOG.repairServices.cmd`를 실행하도록 통합해 이미 실행 중인 서비스 오류 및 `Disabled` 상태 서비스 미기동 문제를 일관되게 해결하도록 정비했습니다.

### 4. 회귀 테스트 확장 및 공식 문서 동기화 (`tests/core.unit.test.ts`, `docs/*`)
- 위 5건의 개선 사항을 검증하는 `TS-73` 회귀 테스트(`TS-73-1`~`TS-73-4`, 총 73개 스위트 · 190종 테스트)를 추가하고, `PATCH_NOTES.md`, `TEST_SCENARIOS.md`, `INDEX.md`, `README.md`, `GOOGLE_BLOG_POST.md` 및 SemVer `v0.61.2` 버전을 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.61.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.61.1 (Deep Self-Reflection Audit, Modal/Filename Isolation, S/N Persistence, PS Hardening & Docs Sync)
- **배포일**: 2026년 12월 29일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 인쇄 HTML 속성 이스케이프 · 수신함 `편집 후 인쇄` 모달/파일명 격리 (`printTemplateService.ts`, `CustomPrintTemplateModal.tsx`, `ServerInboxTab.tsx`)
- `renderFooterAndSignature`의 `stampImageDataUrl`/`signatureImageDataUrl` 속성 출력에 `escapePrintHtml` 정제를 추가하고, 수신함 `buildPrintableDocument`가 로컬 매장 직인·서명 이미지를 폴백으로 포함하도록 보완했습니다.
- 수신 보고서 `편집 후 인쇄`(`report_edit`) 세션에서 `#tpl-save-btn`을 숨겨 기본 매장 템플릿이 덮어쓰이지 않도록 차단하고, 모달 초기화 시 수신 원본 시드(`seedDraftOverride`) 복원, `template` 모드 재오픈 시 `editorTab`을 `'shop'`으로 재설정하며, PDF 저장 시 `seedOverrides`(고객명·문서번호·일자·태그)를 파일명 규칙에 반영했습니다.
- `ServerInboxTab`의 비동기 IPC 응답·타이머에 `mountedRef` 언마운트 가드를 보강했습니다.

### 2. 부품 시리얼(S/N) `boardSerial` 영속화 및 상태 초기화 정렬 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- `DeliverySpecsSnapshot`에 선택형 `boardSerial`을 추가하고 하드웨어 S/N 추출·미리보기·빠른 검수 스캔·이력 불러오기/새 문서 초기화 시 `boardSerial`/`extractedPartSerials`/`excludedUsbCount`가 일관되게 보존·초기화되도록 수정했으며, 알림 타이머(`noticeTimerRef`) 언마운트 정리를 추가했습니다.

### 3. 복구 카탈로그 PowerShell 스크립트 안정화 (`fixCommandCatalog.ts`)
- `resetDefenderSigs`가 `ProgramData\Microsoft\Windows Defender\Platform\*\MpCmdRun.exe` 최신 경로를 우선 탐색하고 바이너리 미존재/종료 코드 실패를 정확히 보고하도록 보강했습니다.
- `repairServices`가 이미 실행 중인 서비스에 오류를 내는 `net start` 대신 `Get-Service` 상태 점검 및 `Disabled` 자동 해제(`Manual`/`Automatic`) 후 미실행 서비스만 기동하도록 개선했습니다.

### 4. 공식 문서 현행화 및 회귀 단위 테스트 확장 (`docs/*`, `tests/core.unit.test.ts`)
- `USER_GUIDE.md` 및 `GOOGLE_BLOG_POST.md`에서 은퇴 기능(서버 백업/예외 동기화/통계 차트) 설명을 현행 구조(`수신함 · 인쇄`, `편집 후 인쇄`, 커스텀 템플릿·영수증, S/N 자동 추출, 생성 파일 이름 규칙, 2탭 예외 관리)로 최신화하고 `TS-72`(총 186종) 회귀 테스트를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.61.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.61.0 (Diagnostics/Fix Accuracy, Auto Hardware S/N Extraction, Inbox Edit-and-Print & Backend Cleanup)
- **배포일**: 2026년 12월 29일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 진단·복구 정확도 및 오류 해결 개선 (`main.js`, `fixCommandCatalog.ts`, `fixFailureDiagnosisService.ts`, `ExtraTab.tsx`)
- `executePowerShell`에서 `stderr` 없이 `::ERROR::` 마커만 반환되는 실패를 정상 추출하도록 보강하고, `resolveFixExecutionResult` 판별기를 도입해 `::ERROR::` 출력·`0`/`3010` 이외의 종료 코드(`SFC`, `DISM`, `netsh` 등)·치명적 오류 텍스트가 성공으로 오인되는 문제를 차단했습니다.
- Windows Update 초기화, 프린터 스풀러, 네트워크/방화벽/전원/WMI/BITS/WinHTTP/WinRE/SMB1 복구 명령이 타임스탬프 백업 폴더(`.old_yyyyMMdd_HHmmss`)와 `Disabled` 서비스 자동 해제·`-ErrorAction Stop` 및 종료 코드 검증을 수행하며, `ExtraTab`이 `getContextualFixCommandSpec`을 우선 실행하도록 정렬했습니다.

### 2. Windows 부품 시리얼(S/N) 자동 추출 및 매장 템플릿 양방향 통합 (`deliveryInspectionService.ts`, `printTemplateService.ts`, `DeliveryReportTab.tsx`, `CustomPrintTemplateModal.tsx`, `SettingsModal.tsx`)
- CIM/WMI(`Win32_BaseBoard`, `Win32_BIOS`, `Win32_PhysicalMemory`, `Get-Disk`/`Get-PhysicalDisk`, `Win32_Processor`, `Win32_VideoController`)에서 CPU·메인보드·RAM 슬롯별·SSD/NVMe(USB 제외)·GPU 사양과 시리얼 번호를 자동 추출하고 OEM 더미 문자열(`Default string`, `To be filled by O.E.M.` 등)을 걸러 채워주는 **시리얼 자동 추출** 기능을 추가했습니다.
- 매장 정보(`DeliveryShopProfile`)와 커스텀 인쇄 템플릿(`CustomPrintTemplateConfig`) 간 상호/연락처/주소/담당자/보증 문구를 양방향 실시간 동기화했습니다.

### 3. 수신함 바로 편집 후 인쇄 및 미사용 백업·예외동기화 백엔드 정리 (`ServerInboxTab.tsx`, `main.js`, `preload.js`, `systemApi.ts`, `reportServerService.ts`, `types.ts`)
- 사장님 PC `수신함 · 인쇄` 탭에 **편집 후 인쇄** 버튼을 추가해 수신된 출고 검수서·자동 진단 보고서를 커스텀 인쇄 모달(`report_edit` 세션 모드)로 바로 불러와 고객·점검·시리얼·수리 금액을 수정하고 기본 저장 템플릿 덮어쓰기 없이 즉시 A4/80mm 인쇄·PDF 저장할 수 있습니다.
- 화면에서 이미 은퇴한 `.ahbibak.gz` 서버 백업 엔진·스케줄러(7종 IPC)와 `/api/exceptions` 중앙 동기화 라우트·IPC(3종)를 백엔드/프리로더/서비스에서 완전히 제거하고 단일 포트 HTTP 보고서 수신(`/api/health`, `/api/reports`)만 깔끔하게 유지했습니다.

---

# 🛠 AhBi_BaroFix v0.60.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.60.0 (Preset Delivery Report Generated Filename Rules)
- **배포일**: 2026년 12월 29일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 출고 검수서 생성 파일 이름 규칙 미리 설정 (`deliveryInspectionService.ts`, `DeliveryNumberingRulesModal.tsx`, `DeliveryReportTab.tsx`, `ServerInboxTab.tsx`, `printTemplateService.ts`)
- 기존 **매장 문서번호 · 주문번호 규칙 설정** 모달(`번호 · 파일명 규칙`)에 **출고 검수서 생성 파일 이름 규칙** 편집기를 추가했습니다.
- **접두어(`{PREFIX}`), 구분자(`_` / `-` / 공백), 패턴 토큰(`{DATE}`, `{YYYY}`, `{MM}`, `{DD}`, `{HHMM}`, `{SHOP}`, `{CUSTOMER}`, `{CERT}`, `{ORDER}`, `{TAG}`, `{FORMAT}`)** 및 **5종 프리셋**(기본/고객 중심/매장·PC 관리용/주문번호 기준/중복방지)을 실시간 `.pdf`/`.html` 미리보기와 함께 저장할 수 있습니다.
- Windows 예약 파일명(`CON`, `NUL` 등), 금지 문자, 경로 탈출(`..`), 빈 토큰 중복 구분자를 자동 정제하며, **출고 검수서 PDF/HTML/TXT 저장**, **수신함 PDF 저장**, **커스텀 템플릿/영수증 PDF 저장** 모두에 일괄 적용됩니다.

---

# 🛠 AhBi_BaroFix v0.59.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.59.0 (Custom Shop Print Template Modal & Live A4/80mm Receipt Preview)
- **배포일**: 2026년 12월 29일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 출고 검수서 · 수리 내역 영수증 커스텀 템플릿 설정 모달 추가 (`printTemplateService.ts`, `CustomPrintTemplateModal.tsx`)
- PC방/컴퓨터 매장 사장님이 **상호명, 사업자등록번호, 연락처, 주소, 담당자, 점검 항목, 부품 시리얼(S/N), 수리·교체 내역 및 금액, 보증/하단 안내 문구**를 직접 편집·저장하고 **A4 표준 문서** 또는 **80mm 감열 영수증** 형식으로 즉시 출력할 수 있는 설정 모달을 추가했습니다.
- 우측 **실시간 샌드박스 인쇄 미리보기(`iframe sandbox=""`)**에서 출고 검수서와 수리 영수증을 전환해 확인하고, **바로 인쇄 / PDF 저장 / 기본값 복원(2단계 확인)**을 바로 실행할 수 있습니다.
- `수신함 · 인쇄` 탭(`템플릿 · 영수증`)과 `출고 검수서` 탭(`양식 · 영수증` — 현재 감지된 부품 사양·고객 정보 자동 연동) 모두에서 열 수 있습니다.

---

# 🛠 AhBi_BaroFix v0.58.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.58.0 (Streamlined HTTP Report Receiver & Direct Print Inbox)
- **배포일**: 2026년 12월 29일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 단일 포트 HTTP 수신 → 바로 인쇄 전용 수신함 복구 (`ServerInboxTab.tsx`, `ExtraTab.tsx`)
- 사장님 자리 PC에서 작업장 PC가 전송한 **출고 검수서(및 자동 진단 보고서)**를 단일 HTTP 포트로 수신해 즉시 출력할 수 있도록, 백업·복원·예외 동기화·통계 등 부가 기능을 모두 제외한 **경량 `수신함 · 인쇄` 탭**을 복구했습니다.
- **수신 대기 중 5초 자동 갱신**, 원클릭 **바로 인쇄**(숨김 `iframe` 기반 A4 인쇄), **샌드박스 A4 미리보기 및 PDF 저장**, **2단계 삭제 확인**, **LAN 수신 주소 원클릭 복사**, **앱 실행 시 자동 시작 토글**, 기존 연결 키 감지 시 **키 해제** 버튼만 포함했습니다.
- `ServerBackupCard.tsx` 및 예외 서버 동기화·차트 등 저가치 기능은 계속 제거된 상태를 유지합니다.

---

# 🛠 AhBi_BaroFix v0.57.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.57.0 (Retire Install-Only LAN Server Inbox & Backup UI)
- **배포일**: 2026년 12월 29일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 설치형 전용 보고서 수신 서버·백업/복원 UI 제거 (`ServerInboxTab.tsx`, `ServerBackupCard.tsx`, `ExtraTab.tsx`)
- 실제 수리 현장에서 활용도가 낮은 **내장 서버 수신함 탭(677줄)**과 **서버 백업/복원 관리 카드(653줄)** 파일을 삭제하고 `ExtraTab.tsx`에서 `server_inbox` 탭·`isInstalledEdition` 상태 조회·미사용 `Server` 아이콘을 정리했습니다.
- 기존 **A4 인쇄/PDF 내보내기**, **진단 리포트 복사/저장**, 그리고 외부 전송용 `ServerSyncModal`은 안전하게 유지됩니다.

---

# 🛠 AhBi_BaroFix v0.56.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.56.0 (Remove Over-Engineered Exception Stats Chart, Server Sync UI & Recharts)
- **배포일**: 2026년 12월 29일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 오탐지 누적 통계 차트 · 중앙 서버 동기화 UI 제거 (`ExceptionCategoryStatsChart.tsx`, `ExceptionServerSyncPanel.tsx`)
- 수리 도구 본업 대비 과설계된 **통계·차트(Recharts, 981줄)** 및 **예외 중앙 서버 동기화 패널(684줄)** 파일을 삭제하고, `FalsePositiveExceptionManagerModal.tsx`를 **예외 목록 조회 · 수동 추가** 2탭 구조로 단순화했습니다.
- 핵심 기능인 **예외 목록 검색/필터/토글/삭제, 수동 추가, 핵심 오류 보호 및 실시간 자동 보호(Auto-Guard) 요약 카드**는 그대로 유지됩니다.

### 2. `recharts` 종속성 제거 (`package.json`, `package-lock.json`)
- 앱 내 유일한 사용처가 삭제됨에 따라 무거운 `recharts` 패키지와 하위 전이 패키지들을 제거하고 `package-lock.json`을 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.55.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.55.0 (Remove Read-Only PowerShell Script Viewer)
- **배포일**: 2026년 12월 29일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 읽기 전용 PowerShell 스크립트 뷰어 완전 제거 (`CommandTerminal.tsx`, `App.tsx`, `useSystem.ts`)
- 전문가 모드 하단에 남아 있던 `CommandTerminal.tsx`(실행된 PowerShell 스크립트 읽기 전용 뷰어) 파일과 `App.tsx`의 지연 로딩·렌더링 블록, `useSystem.ts`의 불필요한 `lastCommands` 상태/갱신 로직을 모두 삭제했습니다.
- `TS-31-2` 및 `TS-66-1` 테스트를 완전 삭제 검증 기준으로 갱신했습니다.

---

# 🛠 AhBi_BaroFix v0.54.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.54.0 (Remove Fake Sandbox Terminal & Misleading Daemon Mock Entries)
- **배포일**: 2026년 12월 29일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 가짜 샌드박스 터미널 제거 및 읽기 전용 PowerShell 스크립트 뷰어 전환 (`CommandTerminal.tsx`)
- **허위 시뮬레이션 전면 제거**: 하드코딩된 가짜 응답(`nginx_proxy`, `Powershell_Sandbox`, `local.ahbiyout`, `192.168.1.100`, 가짜 `sfc /scannow` / `gpupdate` 결과)과 가짜 대화형 프롬프트를 삭제했습니다.
- **실제 명령어 보기·복사·저장 강화**: 실제 앱이 실행·생성한 PowerShell 명령어만 표시하며, `전체 복사`(실패 안내 포함)와 `.ps1 저장`(`ahbi_barofix_commands.ps1`, `URL.revokeObjectURL` 메모리 해제)을 유지했습니다.

### 2. 존재하지 않는 백그라운드 데몬 모의 항목 정리 (`mockDataStore.ts`, `systemApi.ts`)
- **오해 유발 항목 제거**: 실제 설치·상주하지 않는 `AhBiYout Helper Daemon` (`ahbiyout_core.exe --daemon`, `REG_AhBiYoutHelper`, `HKLM_Run_AhBiYout`) 모의 시작 프로그램 항목을 삭제했습니다.
- **네이티브 엔진 보존 확인**: `ahbiyout-core.cpp` 및 `ahbiyout_core.rc`는 `src/native/*.cpp`와 함께 실제 C++ 사이드카(`ahbiyout_core.exe`)로 빌드되는 파일임을 확인하여 그대로 유지했습니다.

### 3. `TS-65-1` 단위 테스트 인자 수정 및 `TS-66` 회귀 검증 추가 (`tests/core.unit.test.ts`)
- `TS-65-1`의 `recordFixAppliedBaseline`/`recordIssueStateAfterFixAndPersist` 호출 시그니처를 실제 타입과 일치시켰고, `TS-66`으로 가짜 터미널·데몬 항목 재유입을 차단합니다.

---

# 🛠 AhBi_BaroFix v0.53.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.53.0 (Manual Remediation Baseline Cache Reset & Full Rescan Trigger)
- **배포일**: 2026년 12월 29일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 전역 설정 기반 베이스라인 캐시 수동 초기화 UI 신설 (`SettingsModal.tsx`, `remediationBaselineService.ts`)
- **캐시 요약 및 2단계 안전 확인**: 설정(`일반`) 탭에 현재 저장된 도메인/복구 컷오프·상태 캐시 건수를 보여주는 `settings-baseline-reset-section`을 추가하고, 네이티브 팝업 없는 인라인 2단계 확인 UI로 오작동 초기화를 방지했습니다.
- **초기화 후 전체 검사 원클릭 연동**: `캐시만 초기화` 및 `초기화 후 전체 검사 시작` 버튼을 제공하며, 작업 실행 중(`activeTaskLock`)에는 버튼이 안전하게 잠깁니다.

### 2. 탭·진단 패널 간 초기화/전체 재검사 실시간 동기화 (`ExtraTab.tsx`, `AutoDiagnosticsPanel.tsx`)
- **공용 이벤트 버스 (`REMEDIATION_BASELINE_RESET_EVENT`)**: `emitRemediationBaselineReset` 및 `getRemediationBaselineSummary` 헬퍼를 통해 설정 창·자동 진단 패널·서브 탭 전환(`auto_scan`)이 즉시 동기화되어 이전 캐시 없이 8대 영역 심층 전체 검사를 처음부터 수행할 수 있습니다.
- **진단 패널 바로가기 추가**: 자동 진단 기준선 표시 줄에도 `초기화 후 전체 검사`(`baseline-reset-and-rescan-btn`) 버튼을 함께 제공합니다.

---

# 🛠 AhBi_BaroFix v0.52.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.52.0 (Remediation Baseline State Cache & Registry/Filesystem Reconciliation)
- **배포일**: 2026년 12월 29일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 레지스트리·파일 시스템 상태 캐시(Remediation Baseline) 대조 엔진 신설 (`remediationBaselineService.ts`)
- **상태 스냅샷 및 지문 캐시 (`issueStateCache`)**: 기존 타임스탬프 컷오프에 더해 수정 완료된 항목의 대상 종류(`registry`/`filesystem`/`mixed`), 정규화 근거 지문(FNV-1a 해시), 실제 레지스트리 값 해시·파일 수정 시각/크기 스냅샷을 드라이브별로 저장하고 디스크 복원 시 최신 시각 기준으로 안전 병합합니다(최대 120건).
- **단일 배치 읽기 전용 프로브 (`collectLiveArtifactsForIssues`)**: 해당 영역에 캐시된 후보 이슈가 있을 때만 단 1회의 읽기 전용 PowerShell 프로브로 레지스트리/파일 상태를 조회해 불필요한 스캔 지연을 방지합니다.
- **회귀·정책·실패 은폐 차단 가드 (`reconcileDomainResultWithBaselineCache`)**: 파일 신규 생성/변경(`LastWriteTime`/크기/해시), 레지스트리 값 드리프트, TTL 만료, 다른 대상 드라이브, `policyLocked` 항목, 비재부팅 레지스트리 실패 지속 상태는 절대 숨기지 않으며, 공유 프로브 ID는 잔여 이슈가 없을 때만 `passed`로 전환합니다.

### 2. 자동 스캔 · 사후 검증 파이프라인 통합 (`windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`, `DiagnosticVerificationSummary.tsx`)
- **도메인·전체 리포트 집계**: `scanWindowsDomain`에서 캐시 대조를 실행해 중복 제거 건수(`baselineReconciledCount`)와 내역(`baselineReconciledIssues`)을 리포트에 기록하고, `AutoDiagnosticsPanel`의 복구 완료 3개 경로에서 사후 상태를 자동 저장합니다.
- **투명한 캐시 요약 표시**: 기준선 상태 바에 현재 저장된 상태 캐시 건수를 표시하고, 재검증 요약 배너(`verify-baseline-protection-note`)에 레지스트리·파일 상태 캐시로 중복 제외된 건수를 안내합니다.

---

# 🛠 AhBi_BaroFix v0.51.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.51.0 (Post-Fix Verification Hardening, File-Log Cutoff Filtering & 4-State Audit)
- **배포일**: 2026년 12월 29일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 사후 검증 컷오프 필터링 전면 확장 (`windowsAutoScanner.ts`, `windowsLogDiagnosticsService.ts`)
- **미필터 이벤트·파일 로그 컷오프 반영**: `CBS.log`·`Panther\setuperr.log`, 사용자 프로필 오류(1511/1515), `integrity_disk` NTFS/디스크/컨트롤러 이벤트(`diskExcludedCount`), `peripherals_audio` `PrintService/Admin` 이벤트(`printExcludedCount`)에 복구 기준선(`LastWriteTime`/`TimeCreated`) 필터링을 적용하고 제외 건수를 집계합니다.
- **확장 로그(Live · 오프라인/WinPE) 컷오프 연동**: `windowsLogDiagnosticsService.ts`의 파일형 로그와 `Setup.evtx` 및 오프라인 스크립트에도 `$cutoff`·`$extExcluded` 필터링을 적용해 복구 이전 과거 기록의 중복 재검출을 줄이고 배터리 등 하드웨어 상태 리포트는 계속 점검합니다.

### 2. 기준선 디스크 영속성 보장 및 `auto_scan` 명시적 성공 판정 (`remediationBaselineService.ts`, `ExtraTab.tsx`, `rebootResumeService.ts`)
- **비동기 디스크 저장 완료 대기**: `recordFixAppliedBaselineAndPersist` / `recordPostRebootBaselineCutoffAndPersist`를 신설하고 복구 적용·재부팅 복귀 경로에서 `await`로 디스크 반영을 보장해 재부팅/재실행 직후 기준선 유실을 방지했습니다.
- **묵시적 성공 폴백 제거**: `auto_scan` 경로에서 실행 핸들러가 명시적 `boolean` 또는 `{ success }` 결과를 반환하지 않으면 실패(`false`)로 처리해 미적용 항목이 완료 처리되는 오탐을 차단했습니다.

### 3. 정밀 4상태 검증 감사 및 UI 분포 표시 (`remediationBaselineService.ts`, `AutoDiagnosticsPanel.tsx`, `DiagnosticVerificationSummary.tsx`)
- **정확 ID 매칭 + 4상태(및 실패) 판정**: 공통 `buildVerificationAudit` 엔진을 `remediationBaselineService.ts`로 이전해 동일 `recommendedFixKey` 공유로 인한 무관 이슈 오탐을 없애고 `해결 확인(resolved)` · `재부팅 대기(pending_reboot)` · `과거 로그 잔존(historical_log_only)` · `실제 미해결(still_detected)` · `적용 실패(failed)` 상태를 구분합니다.
- **재시도 버튼 정밀 게이트**: 실패 원인 분석 및 대안 재실행 버튼은 실제 오류(`failed`/`still_detected`) 항목에만 노출하며, `AutoDiagnosticsPanel.tsx`의 중복 로직을 제거해 코드 크기를 경량화했습니다.

---

# 🛠 AhBi_BaroFix v0.50.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.50.0 (App Preview & Chunk Cycle Fix, Real-Time Scan Stream & Detailed Error Reporting)
- **배포일**: 2026년 12월 28일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 프리뷰 호스트 차단(HTTP 403) 및 프로덕션 순환 청크 흑백 화면 오류 수정 (`vite.config.ts`)
- **리버스 프록시 호스트 허용 (`allowedHosts: true`)**: Vite 7 개발 서버가 외부 프리뷰 도메인(`*.run.app`)의 `Host` 헤더를 HTTP 403으로 차단해 앱이 실행되지 않던 문제를 해결했습니다.
- **`vendor-react` 순환 참조 해소**: `manualChunks`의 문자열 부분 일치(`id.includes('react')`)로 인해 `react-redux`·`react-is`·`use-sync-external-store` 등이 `vendor-react`와 `vendor-commons` 간 ESM 순환 청크(`vendor-commons <-> vendor-react`)를 만들어 백/흑 빈 화면이 발생하던 문제를 정확한 경로 정규식(`/\/node_modules\/(react|react-dom|scheduler)\//`)으로 수정했습니다.

### 2. 자동 시스템 상태 진단 결함 격리 · 실시간 진행 스트림 · 상세 오류 리포트 (`windowsAutoScanner.ts`, `diagnosticReportFormatter.ts`, `DiagnosticScanProgressPanel.tsx`, `DiagnosticResultsSummaryView.tsx`)
- **진단 엔진 예외 격리 (`runWindowsAutoScan`)**: 텔레메트리 수집 또는 개별 도메인 스캔 도중 예외가 발생해도 전체 자동 스캔이 중단되지 않도록 격리해 안전 기본값(`telemetry_fetch_fallback`) 및 명시적 실패 프로브(`chk_domain_exception_*`)와 경고 이슈를 생성하고 나머지 영역 진단을 끝까지 완수합니다.
- **실시간 진행 지표 및 발견 오류 라이브 피드 (`DiagnosticScanProgressPanel.tsx`)**: 완료된 영역부터 통과/경고·실패 프로브와 치명(Critical) 이슈 집계를 실시간 표시하고(`scan-live-metrics-strip`), 스크롤 가능한 라이브 피드(`live-diagnostic-findings-feed`)로 발견된 오류와 실패 프로브를 즉시 보여줍니다.
- **심각도 분포 및 원클릭 상세 오류 리포트 복사 (`DiagnosticResultsSummaryView.tsx`, `diagnosticReportFormatter.ts`)**: 요약 화면에 심각도 분포(`Critical`/`Warning`/`Info`/실패·경고 프로브)를 상시 표시하고, `buildDetailedErrorSummaryText` 포매터로 프로브 측정값·근거·영향·권장 조치 키까지 구조화된 상세 오류 리포트를 클립보드로 원클릭 복사할 수 있습니다.

---

# 🛠 AhBi_BaroFix v0.49.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.49.0 (Top-Bar System Restore Point Button & CI Lockfile Sync)
- **배포일**: 2026년 12월 28일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 상단 바 Windows 시스템 복원 지점 원클릭 생성 버튼 (`EngineerMenuBar.tsx`, `powerShellCommands.ts`, `useSystem.ts`)
- **상단 바 빠른 실행 버튼 (`복원 지점`)**: 주요 레지스트리 수정이나 DISM/SFC 복구 작업 전 어느 화면에서나 클릭 한 번으로 Windows 시스템 복원 지점을 생성할 수 있는 버튼을 상단 바에 추가했습니다.
- **안전 가드 · 진행 상태 · 실패 안내 연동**: 생성 중 전역 작업 잠금과 버튼 상태(`생성 중...` / `복원 지점 저장됨` / `생성 실패`)를 표시하고, WinPE·오프라인 대상 환경에서는 자동으로 비활성화됩니다. 실패 시 `RecoveryGuidanceAlertPanel`과 연동해 관리자 권한 재실행·대체 가이드를 바로 안내합니다.
- **정직한 오류 반환**: `repair-create-custom-restore-point` PowerShell 명령이 `Checkpoint-Computer` 실패 시 가짜 성공 대신 `success = $false`와 실제 오류 메시지를 반환하도록 수정했습니다.

### 2. GitHub Actions CI `npm ci` 실패 해결 (`package-lock.json`)
- `package.json`에 추가된 `recharts` 및 하위 의존성 37종을 `package-lock.json`에 동기화해 `npm ci` 클린 설치가 오류 없이 통과하도록 복구했습니다.

---

# 🛠 AhBi_BaroFix v0.48.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.48.1 (Extended Log Runtime Accuracy & WinPE Fallback Hotfix)
- **배포일**: 2026년 12월 28일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 확장 Windows 로그 진단 7건 런타임 결함 수정 (`windowsLogDiagnosticsService.ts`, `windowsAutoScanner.ts`)
- **`SrtTrail.txt` `Error code = 0x0` 오탐 수정 (Live/오프라인 PowerShell · WinPE CMD)**: 공백 역추적 정규식(`(?!0x0+\b)`)을 제거하고 `0x0` 정상 종료 코드를 명시적으로 제외해 정상 부팅 기록이 치명적 실패로 오판되는 문제를 해결했습니다.
- **`CompatData*.xml` 속성 순서 및 `BlockType` 호환 수정**: `Name` 속성이 `BlockingType`보다 먼저 나오거나 `BlockType="Hard"`로 기록되는 실제 Windows XML 형식을 모두 탐지하도록 개선했습니다.
- **`NetSetup.LOG` 오류 코드 필터 정확도 보강**: 3자리 이상의 `0x1..4*` Win32 오류 코드를 포함하고, 같은 줄에 `0x0`이 섞인 실제 실패 행이 누락되지 않도록 수정했습니다.
- **`powercfg` 한국어 HTML 리포트 파싱 지원**: `설계 용량` / `전체 충전 용량` 및 `N개의 오류` / `N개의 경고` 한국어 Windows 출력 형식을 TS 파서와 Live/오프라인 PowerShell 모두에 반영했습니다.
- **거짓 정상 방지 (PowerShell 실패 · WinPE CMD `.evtx` 미검사 · OS 미존재 드라이브)**: PowerShell 실행/JSON 파싱 실패 시 가짜 정상 대신 경고 상태(`chk_ext_logs_probe_status_*`)를 표시하고, WinPE CMD 폴백에서는 `ntbtlog.txt`(UTF-16LE)를 `type` 파이프로 읽으며 `$WINDOWS.~BT\Sources\Panther\setupact.log`를 함께 점검하고 CMD가 읽을 수 없는 `.evtx` 항목을 거짓 정상으로 출력하지 않도록 수정했습니다. 또한 대상 드라이브에 `Windows\System32`가 없을 때(`chk_winpe_target_missing`) 확장 스캔이 중복 실행되지 않도록 차단했습니다.

---

# 🛠 AhBi_BaroFix v0.48.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.48.0 (Full Windows Log & Artifact Diagnostics Expansion — 110 Deep / 49 Quick Probes)
- **배포일**: 2026년 12월 28일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 미참조 Windows 기록 문서·이벤트 채널 18종 전면 통합 (`windowsLogDiagnosticsService.ts`, `previewProbeCatalog.ts`, `windowsAutoScanner.ts`)
- **심층 스캔 확장 (92개 → 110개 / 빠른 점검 49개 유지 / `DISM·WMI 고속 제외` 108개)**: 신규 모듈 `windowsLogDiagnosticsService.ts`에 순수 TypeScript 파서와 Live PowerShell · 오프라인/WinPE PowerShell · WinPE 무-PowerShell CMD 폴백(파일형 로그)을 통합했습니다.
  - **부팅 · 복구 (4종)**: `SrtTrail.txt`(시동 복구 실패 원인), `ntbtlog.txt`(`BOOTLOG_NOT_LOADED`), `Kernel-Boot/Operational`, `Wininit`/`Chkdsk` (`Application` ID `1001`)
  - **업데이트 · 설치 (4종)**: `Setup.evtx`(KB 실패/롤백), `Panther\setupact.log` & `CompatData*.xml`(업그레이드 호환성 차단), `MoSetup\BlueBox.log` & `WindowsUpdate\*.etl`(`ReportingEvents.log` 폴백), `BITS-Client/Operational`
  - **네트워크 · 드라이버 (3종)**: `NetSetup.LOG`, `WLAN-AutoConfig/Operational`, `CodeIntegrity/Operational`(서명·HVCI 차단)
  - **충돌 · 안정성 (2종)**: `WER\ReportArchive\*\Report.wer` **내용 파싱**(반복 충돌 앱·결함 모듈·예외 코드), `Win32_ReliabilityRecords`(신뢰성 모니터 14일, 실시간 전용)
  - **전원 · 장치 · 보안 (5종)**: 기존 `powercfg` 리포트(`energy`/`battery`/`sleepstudy`) HTML 파싱 + `SRUDB.dat` 누적 용량, `DeviceSetupManager/Admin` & `Kernel-PnP/Configuration`, `Windows Defender/Operational`(탐지·격리·보호 중단), `TaskScheduler/Operational` & `Security.evtx`(4625/4740 **건수 요약만**, 계정명·자격증명 비수집)
- **단위 테스트 확장 (`TS-60`, 총 60개 스위트 · 157종)**: 11개 로그 파서 정합성, 18종 카탈로그·`FIX_COMMAND_CATALOG` 키 검증, 드라이브 문자열 정규화, `Security.evtx` 건수 전용 비식별 처리 및 WinPE CMD 폴백을 검증하고 `TS-03`/`TS-20-3` 기준을 `49 / 110 / 108`로 갱신했습니다.

---

# 🛠 AhBi_BaroFix v0.47.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.47.1 (Self-Reflection Deep Audit, Input/URL/Host Hardening & Recovery Accuracy Patch)
- **배포일**: 2026년 12월 27일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 보안 · 입력 검증 강화 (`systemApi.ts`, `main.js`, `reportServerService.ts`, `fixFailureDiagnosisService.ts`)
- **외부 링크 프로토콜 검증 강화**: 렌더러(`openExternalUrl`)와 Electron 메인(`open-external-url`) 모두 `URL` 파싱 및 제어 문자 차단을 통해 `http:`·`https:`·`mailto:` 스킴만 허용하고 비허용/손상 URL을 사전 차단했습니다.
- **보고서 서버 대상 주소 검증 일원화**: `main.js`(`validateOutboundServerTarget`)와 `reportServerService.ts`(`validateServerHost`)에서 링크-로컬(`169.254.*`), 지정되지 않은 주소(`0.0.0.0`·`::`), IPv4 매핑 메타데이터(`::ffff:169.254.*`), `fe80:*` 링크-로컬 IPv6, `metadata` 별칭 및 잘못된 IPv4 옥텟을 일관되게 차단하면서 사내 LAN/로컬호스트(`192.168.*`, `10.*`, `127.0.0.1`, `::1`) 연동은 그대로 유지합니다.
- **서버 예외 동기화 메타데이터 정제**: `main.js`에 `sanitizeServerAutoRegisteredMeta`를 신설해 `autoRegisteredMeta`의 예약 키(`__proto__`, `constructor`, `prototype`), 비정상 ID, 배열, 120개 초과 항목 및 비규격 필드 값을 저장/병합 전에 차단·정규화합니다.
- **오프라인 `DISM /Image:` 드라이브 문자 정규화**: `buildOneClickRecoveryGuide`에서 `effectiveDrive`를 엄격히 단일 드라이브 문자(`/^[A-Z]:?\\*$/`)로 검증·정규화해 이중 백슬래시(`D:\\`) 및 비정상 문자열 혼입을 방지했습니다.

### 2. 복구 명령 정확도 · 멀티부팅 오프라인 감지 · 비동기 안전성 개선 (`fixFailureDiagnosisService.ts`, `AccessibleStatusBanner.tsx`, `RecoveryGuidanceAlertPanel.tsx`, `FalsePositiveExceptionManagerModal.tsx`, `DiagnosticScanProgressPanel.tsx`, `TS-59`)
- **최적화 복구 안내 명령 오매핑 수정**: `buildOneClickRecoveryGuide`에서 `enableUltimatePerformance`가 전원 명령(`powercfg`) 대신 `dosvc`로 빠지던 버그와 `winPurify`(`cleanmgr /sagerun:1`)·`repairServices`(`wuauserv`/`LanmanServer`/`LanmanWorkstation`) 안내 명령을 정확하게 분기하도록 수정했습니다.
- **전역 상태 배너 및 진행 패널 개선**: `AccessibleStatusBanner`와 `DiagnosticScanProgressPanel`이 `getRuntimeScanContext(targetDrive)`를 사용해 멀티부팅 오프라인 대상 드라이브를 일관되게 인식하도록 수정했습니다. 또한 비연관 일반 오류 배너가 44vh 가이드 패널을 무조건 자동 확장하지 않도록 제한하고, 관리자 승격(`elevateSeqRef`·`mountedRef`)과 클립보드 복사 실패 안내(`copyError`·`recovery-alert-copy-error`)를 추가했습니다.
- **서버 동기화 중복 실행·언마운트 보호**: `FalsePositiveExceptionManagerModal`의 `handleServerPull`/`handleServerPush`에 `syncBusyRef` 동시 실행 차단 및 `mountedRef` 수명주기 가드를 추가했습니다.
- **`TS-59` (3종 추가, 총 59개 스위트 · 154종)**: 최적화 복구 명령 정합성, 오프라인 드라이브 정규화, URL/호스트/`autoRegisteredMeta` 보안 검증, 멀티부팅 오프라인 배너·복사 오류 안내·동기화 가드 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.47.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.47.0 (One-Click Alternative Recovery Alert UI & Deep Audit Hardening)
- **배포일**: 2026년 12월 24일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 자동 복구 · DISM/WMI 최적화 권한 오류 및 실패 원클릭 대체 복구 알림 UI (`AccessibleStatusBanner.tsx`, `RecoveryGuidanceAlertPanel.tsx`)
- **전역 실시간 복구 가이드 알림 패널 신설 (`RecoveryGuidanceAlertPanel.tsx`)**: 자동 복구(단일/일괄) 또는 `DISM`·`WMI`·`SFC`·배달 최적화·전원·성능 카운터 최적화 실행 중 권한 오류(`0x80070005`·`Error 740`·비관리자) 또는 실행 실패가 발생하면 하단 상태 배너 위로 단계별 원인 진단과 원클릭 복구 패널을 즉시 펼칩니다(`Escape` 접기 · 라이트/다크 테마 지원).
- **원클릭 관리자 승격 및 1순위 대체 복구 버튼**: 하단 알림 바(`AccessibleStatusBanner.tsx`)와 확장 패널 양쪽에서 **`관리자 재실행` / `관리자 권한으로 즉시 재실행`**(`systemApi.restartAsAdmin`), **`1순위 대안 실행`**(`ahbi-run-builtin-fix` 디스패치), 순위별 대체 복구 즉시 실행, 그리고 `winmgmt /verifyrepository && winmgmt /salvagerepository` · `DISM /Online /Cleanup-Image /StartComponentCleanup` · `0x800f081f` 오프라인 ISO `/Source:WIM:` 복구 명령 복사 버튼을 바로 제공합니다.

### 2. DISM·WMI·최적화 대체 복구 매핑 확장 및 심층 자아성찰 오류 수정 (`fixFailureDiagnosisService.ts`, `ExtraTab.tsx`, `ExceptionServerSyncPanel.tsx`, `TS-58`)
- **DISM·WMI·최적화 대체 전략 대폭 확장 (`ALTERNATIVE_FIX_MAP`)**: `resetWMI`, `masterRepair`, `repairServices`, `updateReset`, `clearWUCache`, `clearCatroot2`, `clearBitsQueue`, `fixWinRE`, `fixDeliveryOpt`, `clearDeliveryOptCache`, `deliveryOptimization`, `resetPerfCounters`, `rebuildPerfCounters`, `netReset`, `winPurify`, `ultimatePower`, `enableUltimatePerformance`, `resetPowerPlans`의 추천 대안을 추가하고 `dism`에 `sfc` 대안을 보강했으며 `buildOneClickRecoveryGuide`·`getLatestFixExecutionFailure`를 구현했습니다.
- **심층 감사(Self-Reflection) 발견 결함 수정**:
  - `ALTERNATIVE_FIX_MAP.fixPrintSpooler`가 카탈로그에 존재하지 않던 `'clearPrintQueue'` 키를 참조해 스풀러 대안이 누락되던 결함을 실제 키 `'fixPrintQueue'`로 수정했습니다.
  - 명시적 `fixKey` 알림에 타 명령 실패 이력이 혼입되거나 비연관 일반 오류 배너가 오래된 `getLatestFixExecutionFailure()` 기록을 표시하지 않도록 10분 유효창과 자동 복구 컨텍스트 격리를 적용했습니다.
  - `ExtraTab.tsx` `handleResetWMI`의 `return runSystemAction(...)` 반환 누락을 보완하고, `ExceptionServerSyncPanel.tsx`에서 `전체 교체` 확인 시 미저장 설정 자동 반영 및 포트 번호 입력 지우기 UX를 개선했습니다.
  - **`TS-58` (2종 추가, 총 58개 스위트 · 151종)**: 전체 `ALTERNATIVE_FIX_MAP` 카탈로그 실존 전수 검증, 권한/DISM/WMI/일괄 실패 가이드·격리 및 알림 UI 안전 연동을 검증합니다.

---

# 🛠 AhBi_BaroFix v0.46.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.46.0 (Central Server Sync Settings & Live Status UI in Exception Manager Dialog)
- **배포일**: 2026년 12월 24일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 관리 대화상자 내 `서버 동기화` 설정·상태 탭 신설 (`ExceptionServerSyncPanel.tsx`, `FalsePositiveExceptionManagerModal.tsx`)
- **4번째 탭(`서버 동기화`) 및 하단 실시간 상태 표시**: 예외 목록 관리 대화상자 안에서 보고서 수신 서버의 IP/호스트명·포트·작업 PC 표시 이름·HTTPS·세션 전용 공유 키(디스크 미저장)를 직접 입력·저장하고 즉시 연결 테스트를 수행할 수 있으며, 하단 상태 표시를 눌러 설정 탭으로 바로 이동할 수 있습니다.
- **정직한 동기화 상태 카드 및 안전 교체 확인**: 마지막 시도 유형(`연결 테스트`·`서버에서 받기`·`서버로 올리기`), 시각, 응답 시간(`ms`), 서버 버전, 리비전(`rN`), 병합/서버 보관 건수 및 오류 사유를 투명하게 표시합니다. `병합 (권장)` / `전체 교체` 모드를 선택할 수 있으며 `전체 교체` 실행 시에는 인라인 2단계 확인(`Escape` 취소 지원)을 거쳐 오작동을 방지합니다.

### 2. 비비밀 동기화 상태 기록 도우미 및 단위 테스트 (`reportServerService.ts`, `TS-57`)
- **상태 메타데이터 저장소 추가 (`ahbi_exception_sync_status_v1`)**: 공유 키를 제외한 비비밀 동기화 결과만 저장·복원·초기화하는 `loadExceptionSyncStatus` / `saveExceptionSyncStatus` / `clearExceptionSyncStatus`와 `testReportServerEndpoint` 래퍼를 추가했습니다.
- **`TS-57` (2종 추가, 총 57개 스위트 · 149종)**: 비밀키 비저장·상태 메타데이터 영속성, `ExceptionServerSyncPanel` 및 `FalsePositiveExceptionManagerModal` 탭/상태/안전 API 연동, `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.45.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.45.0 (DISM/WMI Fast-Skip Progress Status & Estimated Duration Display)
- **배포일**: 2026년 12월 24일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. `DISM·WMI 고속 제외` 예상 소요 시간 · 단축 시간 사전 안내 (`windowsAutoScanner.ts`, `DiagnosticScopeConfigSection.tsx`)
- **시간 비교 계산기 신설 (`estimateHeavyCheckTimeImpact`)**: 현재 선택된 영역 기준으로 `DISM·WMI` 정밀 검사 포함/고속 제외 시 각각의 예상 소요 시간(`minSec`~`maxSec`), 최대 단축 시간 및 건너뛰는 항목 수를 정확히 계산합니다.
- **범위 설정 영역 실시간 안내 배너**: 심층 스캔 시 `DISM·WMI 고속 제외` 토글 바로 아래에 현재 모드의 예상 시간과 단축 시간(무결성·디스크 미선택 시 영향 없음 안내 포함)을 표시하며, `무결성·디스크` 카드에도 `· 고속 제외` / `· DISM/WMI` 상태를 함께 표기합니다.

### 2. 스캔 진행 중 실시간 `DISM·WMI` 상태 및 남은 예상 시간 표시 (`DiagnosticScanProgressPanel.tsx`)
- **진행 페이로드 확장 (`ScanProgressPayload`)**: `runWindowsAutoScan`이 `skipHeavyChecks`, `scanDepth`, `estimatedMinSec`, `estimatedMaxSec`를 함께 전달해 `AutoDiagnosticsPanel.tsx` 수정 없이(`< 3250` 라인 유지) 진행 패널에 실시간 반영합니다.
- **남은 예상 시간 & 진행 배너**: 경과 시간 옆에 `약 N초 남음` / `마무리 집계 중`을 표시하고, **`DISM·WMI 고속 제외 진행 중`**(건너뛴 항목 수 · 예상 총 시간 · 최대 단축 시간) 또는 **`DISM 저장소 · WMI 일관성 정밀 검사 진행 중`** 상태 바와 도메인 타일별 라벨(`고속 점검 중` / `DISM·WMI 점검` / `대기(제외)`)을 제공합니다.
- **`TS-56` (2종 추가, 총 56개 스위트 · 147종)**: `estimateHeavyCheckTimeImpact` 정합성, `ScanProgressPayload` 필드 및 범위/진행 패널 연동을 검증합니다.

---

# 🛠 AhBi_BaroFix v0.44.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.44.0 (Live Auto-Guard Summary Card & Always-Visible TOP 10 Chart in Manager Dialog)
- **배포일**: 2026년 12월 24일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 관리 대화상자 내 실시간 자동 보호(`Auto-Guard`) 차단 건수 요약 카드 추가 (`FalsePositiveExceptionManagerModal.tsx`)
- **상시 노출 요약 카드**: 예외 목록 조회·수동 추가·통계 탭 어디서나 현재 진단에서 자동 보호로 차단된 실시간 건수(`현재 N건`), 누적 차단 건수(`누적 M건`), 활성 보호 규칙 수를 즉시 확인할 수 있습니다.
- **차단 내역 펼치기 및 TOP 10 바로가기**: 실시간 차단 항목이 존재하면 각 항목명·ID와 정확한 보호 사유를 펼침 영역으로 조회할 수 있으며, 우측 **`TOP 10 차트`** 버튼으로 통계 탭의 TOP 10 순위 영역으로 즉시 이동합니다.

### 2. 통계 패널 내 `가장 자주 걸린 오탐지 항목 TOP 10` 차트 상시 표시 (`ExceptionCategoryStatsChart.tsx`)
- **별도 모드 전환 없는 상시 시각화**: 기존 `카테고리별 누적 막대`·`누적 추이 (영역)` 하단에 Recharts 수평 `BarChart`와 `#1`~`#10` 순위 목록을 함께 배치해 통계 탭 진입 즉시 최다 오탐지 항목을 파악하고 클릭으로 해당 카테고리 목록으로 이동할 수 있습니다.
- **`TS-55` (2종 추가, 총 55개 스위트 · 145종)**: 실시간 자동 보호 요약 카드·펼침 사유·바로가기 연동 및 상시 표시 TOP 10 차트/순위 목록, 안전 API 준수, `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.43.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.43.0 (Auto-Fix Elevation & Alternative Guidance, Upgraded Stats Charts & Central Server Sync)
- **배포일**: 2026년 12월 24일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 자동 복구 안정성 · 관리자 권한 재실행 및 원클릭 대체 복구 안내 강화 (`fixFailureDiagnosisService.ts`, `FixFailureDiagnosisCard.tsx`, `DiagnosticVerificationSummary.tsx`)
- **권한 상승 및 1순위 대안 자동 추천**: `diagnoseFixFailure`가 모든 판별 분기에서 `elevationRecommended`(비관리자 + `0x80070005`/`Error 740` 등)와 `recommendedNextFixKey`를 계산하고, `getAlternativeFixPlan(fixKey, isOfflineTarget)`이 우선순위(`#1`~), 카탈로그 라벨, `오프라인 지원` 여부를 포함한 단계별 대체 복구 계획을 제공합니다.
- **실패 카드·재검증 요약 원클릭 액션**: `FixFailureDiagnosisCard`에 **`관리자 권한으로 앱 재실행`**, **`1순위 대안 바로 실행`**, 펼침형 단계별 대안 목록, **`근거 복사`** 버튼을 추가했으며, `DiagnosticVerificationSummary`의 실패/`still_detected` 항목에서도 바로 관리자 재실행 및 대안 실행을 수행할 수 있습니다.

### 2. 오탐지 누적 통계 · Recharts 시각화 고도화 (`homeOfficeExclusionService.ts`, `ExceptionCategoryStatsChart.tsx`)
- **자동 보호(`Auto-Guard`) · 항목별 누적 집계 확장**: `HomeOfficeFilterStatsSnapshot`에 `guardedCounts`/`totalGuarded`/`itemCounts`(스냅샷당 상위 60개 항목)를 추가하고, 제외되거나 자동 보호로 차단된 회차를 정확히 기록합니다.
- **기간 필터 · TOP 10 · CSV/PNG 내보내기 · 막대 클릭 드릴다운**: `최근 7회` / `최근 15회` / `전체` 기간 필터, **`카테고리별 누적 막대`**(자동 보호 건수 병기), **`누적 추이 (영역)`**, **`TOP 10 오탐지`** 수평 막대 차트, UTF-8 BOM 및 수식 안전 CSV 저장, 2배 해상도 오프스크린 `<canvas>` PNG 저장, 막대/행 클릭 시 해당 카테고리 목록 탭 이동(`onSelectCategory`)을 추가했습니다.

### 3. 보고서 수신 서버 기반 오탐지 예외 · 통계 중앙 동기화 (`main.js`, `preload.js`, `reportServerService.ts`, `FalsePositiveExceptionManagerModal.tsx`, `ServerInboxTab.tsx`)
- **서버 중앙 저장소 및 인증 API**: 설치형 수신 서버에 `exception_sync.json`(원자적 쓰기·2MB 본문 상한·최대 200개 수동 규칙/60회차 통계)과 `GET`/`POST /api/exceptions`(페어링 키 검증·속도 제한)를 추가하고, HTTP 응답 수신 버퍼를 `2MB`로 확장했습니다.
- **관리 대화상자·수신함 연동 및 단위 테스트 확장**: `FalsePositiveExceptionManagerModal`에 카테고리 필터 드롭다운과 **`서버에서 받기` / `서버로 올리기`** 버튼을, `ServerInboxTab`에 **`공유 오탐지 예외·통계 요약`** 카드를 추가했습니다. **`TS-54` (3종, 총 54개 스위트 · 143종)**로 3대 개선 축을 검증했으며 `AutoDiagnosticsPanel.tsx`는 수정하지 않고 `< 3250` 라인 한도를 유지했습니다.

---

# 🛠 AhBi_BaroFix v0.42.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.42.0 (Recharts Cumulative Filtered Exception Chart by Category)
- **배포일**: 2026년 12월 24일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Recharts 기반 카테고리별 누적 오탐지 필터링 차트 신설 (`ExceptionCategoryStatsChart.tsx`)
- **상단 핵심 지표 스트립**: `총 누적 필터링`, `현재 진단 제외됨`, `기록된 진단 회차`, `활성 예외 규칙` 4개 지표를 `tabular-nums` 정렬로 한눈에 표시합니다.
- **2가지 시각화 모드 및 이중 테마 툴팁**: `카테고리별 누적 막대`(`BarChart`: `누적 · 현재 필터링`과 `등록 규칙 출처별` 기본/자동/사용자 전환 지원) 및 `누적 추이 (영역)`(`AreaChart`: 4개 카테고리 누적 곡선)을 제공하며, 라이트/다크 테마에 맞춘 React JSX 커스텀 툴팁과 하단 요약 테이블을 함께 표시합니다.
- **이중 집계 방지 및 투명한 빈 상태**: 현재 진단 회차(`reportScanId`)가 이미 누적 이력에 기록된 경우 `이전 누적 필터링(priorFiltered)` + `현재 진단 제외(filteredNow)`로 분리해 중복 합산을 방지하며, 누적 기록이 없을 때 임의 데이터를 채우지 않고 정직한 안내와 `등록된 규칙 출처 분포 보기` 바로가기를 제공합니다.

### 2. 회차별 누적 필터링 통계 기록 엔진 (`homeOfficeExclusionService.ts`)
- **자동 스냅샷 저장 및 상한 관리**: `recordFilteredExclusionStats`, `clearFilteredExclusionStats`, `MAX_FILTER_STATS_HISTORY`(최대 30회차)를 추가해 실제 제외된 항목(`decision.excluded === true`)만 4개 카테고리(`dev_diag`, `cache_cleanup`, `perf_tuning`, `optional_service`)별로 집계·저장합니다. `scanId` 중복 기록 차단, 0건 회차 생략, `localStorage` 값 정화를 지원합니다.
- **차트 데이터 빌더**: `buildCategoryRuleBreakdownChartData`, `buildCumulativeFilterTrendChartData`를 통해 규칙 출처별 분포(`builtin`/`auto`/`manual`)와 회차별 누적 추이를 계산합니다.

### 3. 관리 대화상자 `통계 · 차트` 탭 연동 및 단위 테스트 확장 (`FalsePositiveExceptionManagerModal.tsx`, `DiagnosticResultsSummaryView.tsx`, `HomeOfficeExclusionDrawer.tsx`, `tests/core.unit.test.ts`)
- **관리 대화상자 탭 통합**: `FalsePositiveExceptionManagerModal`에 `통계 · 차트` 탭(`fp-manager-tab-stats`)과 인라인 2단계 `누적 통계 초기화` 확인을 통합하고, `DiagnosticResultsSummaryView` → `HomeOfficeExclusionDrawer` 경로로 `reportScanId`를 전달해 스캔 결과를 자동 집계합니다. `AutoDiagnosticsPanel.tsx`는 수정하지 않고 `< 3250` 라인 한도를 유지했습니다.
- **`TS-53` (3종 추가, 총 53개 스위트 · 140종)**: 카테고리별 누적 집계·`scanId` 중복 방지·30회차 상한·초기화(`TS-53-1`), 출처 분포 및 누적 추이 빌더 계산 정합성(`TS-53-2`), Recharts 차트/이중 집계 방지/안전 API·진입점 연동 및 라인 한도(`TS-53-3`)를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.41.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.41.0 (Manual False-Positive Exception Manager Dialog & Custom Rule CRUD)
- **배포일**: 2026년 12월 24일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 사용자 직접 관리용 오탐지 제외 예외 대화상자 신설 (`FalsePositiveExceptionManagerModal.tsx`)
- **통합 예외 목록 조회 · 필터 · 검색**: `전체` / `사용자 추가` / `자동 등록` / `기본 규칙` 세그먼트 필터와 ID·제목·사유 통합 검색을 통해 현재 활성화된 모든 오탐지 제외 항목(등록 출처·분류·적용 범위·진단 영역·등록 시각·적용 상태)을 한눈에 조회할 수 있습니다.
- **수동 예외 추가 폼 및 현재 진단 빠른 선택**: 항목 ID·표시 이름·분류·적용 범위·진단 영역·제외 사유(최대 300자)를 직접 입력해 추가하거나, 현재 스캔 결과 중 안전한 비심각(`non-critical`) 항목을 원클릭으로 자동 채우기 할 수 있습니다.
- **개별 삭제 · 일괄 비우기 및 안전 접근성**: 사용자 추가 항목 개별 삭제, 자동 등록 항목 단건 해제·삭제(재등록 방지), 인라인 확인 기반 일괄 비우기(`Escape` 취소 지원), 기본 규칙 활성/비활성 전환을 지원하며 네이티브 `alert`/`confirm`/`open` 없이 안전하게 구현했습니다.

### 2. 사용자 예외 CRUD 서비스 · 핵심 오류 보호 · 리포트 연동 (`homeOfficeExclusionService.ts`, `diagnosticReportFormatter.ts`)
- **수동 예외 저장/검증 (`customEntries`)**: `addCustomExclusionEntry`, `removeCustomExclusionEntry`, `clearCustomExclusionEntries`, `getHomeOfficeExclusionDisplayMeta`를 추가하고 ID 형식·제목 필수·중복 차단·최대 200건 제한 및 `localStorage` 정화 로직을 적용했습니다.
- **핵심 시스템 오류 보호 (`isProtectedCriticalIssueId`)**: 디스크 SMART/NTFS/여유 공간 부족, Defender/방화벽/UAC 비활성, BSOD(`bsod_code_*`)·WHEA·Kernel-Power 41, DNS/DHCP/WLAN·WU 비활성/오류 코드, DISM/하이브 손상 등 핵심 안전 항목은 수동 예외로 숨길 수 없도록 실시간 경고와 서버측 차단 규칙을 모두 적용했습니다.
- **단건 자동 등록 해제 및 재등록 차단 (`removeAutoRegisteredException`)**: 자동 등록된 항목을 개별 삭제하면 `autoRegisteredIds`/`autoRegisteredMeta`에서 제거함과 동시에 해당 규칙을 opt-out 처리해 다음 렌더링 시 즉시 재등록되지 않도록 보장합니다.
- **4종 리포트 · 감사 뷰 통합**: 프로필이 `전체 보기(off)` 상태여도 사용자가 수동 추가한 항목은 `policyLocked` 항목을 제외하고 즉시 제외 처리되며, 감사 뷰 및 MD/HTML/CSV 리포트에 사용자 입력 제목·사유가 그대로 표기됩니다.

### 3. 다중 진입점 연동 및 단위 테스트 확장 (`DiagnosticResultsSummaryView.tsx`, `HomeOfficeExclusionDrawer.tsx`, `SettingsModal.tsx`, `tests/core.unit.test.ts`)
- **언제 어디서나 바로 열기**: 자동 진단 요약 화면(`예외 목록 추가 · 삭제` 버튼), 제외 항목 서랍(`수동 추가·삭제`), 전역 환경 설정 모달(`일반 설정` 탭 → `조회 · 추가/삭제`)에서 즉시 대화상자를 열 수 있습니다. `AutoDiagnosticsPanel.tsx`는 한 줄도 수정하지 않고 `< 3250` 라인 한도를 유지했습니다.
- **`TS-52` (3종 추가, 총 52개 스위트 · 137종)**: 수동 CRUD·ID 검증·중복 차단·핵심 오류 보호(`TS-52-1`), 단건 자동 등록 해제 opt-out·`off` 프로필 적용·`policyLocked` 우선권·리포트 사유 표기(`TS-52-2`), 다중 진입점 연동·보안·라인 한도(`TS-52-3`)를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.40.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.40.0 (Auto-Registering High-False-Positive Exception Rules & Evidence-Aware Auto-Guard)
- **배포일**: 2026년 12월 24일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 정밀 진단 오탐지 예외 규칙 확장 (`homeOfficeExclusionService.ts`: 44종 → 50종)
- **가정·사무 공통 고(高)오탐지 4종 추가 (`home_office` 총 44종)**: `sec_defender_stale`(실시간 보호가 켜진 상태에서 정의 날짜만 일시 지연 경고 — `RealTime=false`는 자동 보호 유지), `net_adapter_driver_errors`(Wi-Fi 로밍·공유기 재부팅·VPN 재연결 등 최근 48시간 NDIS/WLAN 재설정 경고), `hive_crashcontrol_disabled`(오프라인 `SYSTEM` 하이브 CrashControl 덤프 기록 꺼짐), `hive_tdr_delay`(오프라인 `SYSTEM` 하이브 기본 GPU `TdrDelay` 2초 안내)를 추가했습니다.
- **가정용 전용 2종 추가 (`home` 총 50종)**: `sec_wscsvc_stopped`(부팅 직후 지연 시작·타사 보안 도구 사용 가정용 PC `wscsvc` 중지), `sim_dns_stale`(가정용 Wi-Fi·절전 공유기 일시 DNS 캐시 응답 지연)를 추가했습니다.

### 2. 근거 문자열 기반 `Auto-Guard` 및 고오탐지 예외 자동 등록 엔진 신설 (`keepWhenEvidenceIncludes`, `autoRegisterFalsePositiveExceptions`)
- **근거 문자열 기반 자동 보호 (`keepWhenEvidenceIncludes`)**: 이슈의 `evidenceKo`/`evidenceEn`에 실제 위험 근거(예: `RealTime=false`)가 포함된 경우 다른 연관 오류가 없어도 자동으로 제외를 중단하고 `실사용 영향` 목록에 유지합니다.
- **정밀 진단 시 안전한 고오탐지 항목 자동 등록**: `home_office`/`home` 프로필 활성 시 `autoRegisterFalsePositiveExceptions`가 `Auto-Guard`·`policyLocked`·사용자 수동 해제(`disabledIds`)를 통과한 신규 고오탐지 항목을 예외 목록(`autoRegisteredIds` 및 등록 시각 메타데이터)에 자동으로 영구 등록합니다.

### 3. UI 컨트롤 연동 (`HomeOfficeExclusionDrawer.tsx`, `DiagnosticResultsSummaryView.tsx`)
- **자동 등록 제어 및 투명한 표시**: 제외 항목 관리 서랍에 **`정밀 진단 시 안전한 고오탐지 항목을 예외 목록에 자동 등록`** 토글, **`자동 등록됨`** 배지, **`자동 등록 비우기`** 버튼을 추가하고, 요약 화면 필터 스트립에 `자동 등록 N종` 배지를 표시합니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-44-1` 현행화 + `TS-51` (3종 추가, 총 51개 스위트 · 134종)**: 신규 6종 규칙 범위·보안 검증(`TS-51-1`), `RealTime=false` 근거 보호 및 연관 실제 오류 자동 유지(`TS-51-2`), 자동 등록·차단(보호됨/수동 해제/`policyLocked`/`off`)·비우기·UI 연동 및 `AutoDiagnosticsPanel.tsx` 라인 한도 유지(`TS-51-3`)를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.39.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.39.1 (Deep Self-Reflection Audit & Integrity/UX Hardening)
- **배포일**: 2026년 12월 24일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 해결 실패 진단 오염 차단 및 Win32 단일 자리 오류 코드 추출 보강 (`fixFailureDiagnosisService.ts`)
- **오류 근거 혼선 방지**: `clearFixExecutionFailure(fixKey)` 호출 시 잔류 원시 명령 캡처(`lastRawCommandFailure`)도 함께 비워, 직전 성공 작업의 오래된 오류 로그가 다음 실패 항목의 진단 근거로 잘못 귀속되는 현상을 차단했습니다.
- **단일 자리 Win32 오류 코드 지원**: `extractDiagnosticErrorCode` 정규식을 `([1-9]\d{0,4})`로 교정해 `Error 5`(액세스 거부), `Error 2`(파일 없음), `Error 3`(경로 없음) 등 실무에서 빈번한 코드를 정상 추출하고 `Error 0`(정상)은 제외합니다.

### 2. 서버 백업 복원 무결성 및 고아 샤드 정리 강화 (`main.js`, `ServerBackupCard.tsx`)
- **인덱스 중복 제거 · 리비전 우선 병합 · 이동 샤드 정리**: `restoreReportServerBackupFromFile`에서 동일 `id` 중복 인덱스를 최고 리비전/최신 수신 시각 기준으로 병합 제거하고, `merge` 모드에서 낮은 리비전이 최신 리비전을 덮어쓰던 조건을 수정(`revision` 우선 비교)했으며, 월별 샤드가 바뀐 항목 복원 시(`replace`/`merge`) 이전 월 폴더의 고아 파일을 안전하게 정리합니다.
- **백업 카드 오류 알림 · 범위 클램핑 · 키보드 접근성**: `ServerBackupCard`의 `loadBackups()` 실패(`!res.success`)를 `useRef` 기반 콜백과 마운트 가드로 안전하게 안내해 무한 재조회 없이 오류를 표출하고, `intervalHours`/`keepCount` 저장 즉시 클램핑 값으로 동기화하며 헤더 배지에도 클램핑된 값을 표시합니다. 또한 인라인 2단계 확인 바에서 `Escape` 키 취소를 지원합니다.

### 3. 설정 모달 상태 동기화 · 접근성 및 용량 계산 정밀화 (`SettingsModal.tsx`, `ShopStampSignatureUploader.tsx`)
- **설정 모달 최신 상태 동기화 및 타이머 정리**: 모달을 다시 열거나 `initialTab`이 바뀔 때 탭·매장 정보·알림 상태를 최신으로 동기화하고, 열려 있는 동안 `SHOP_PROFILE_CHANGE_EVENT` 변경을 즉시 반영합니다. 오류 배너 아이콘을 `<AlertCircle />` 및 `role="alert"`로 교정하고, 알림 자동 해제 타이머(`noticeTimerRef`)를 언마운트 시 정리하며 `warrantyMonths` 입력값을 `0~120`으로 클램핑했습니다.
- **Base64 패딩 용량 보정**: `estimateDataUrlBytes`에서 끝자리 `=`/`==` 패딩 바이트를 정확히 차감해 표시 용량 정밀도를 높였습니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-50` (3종 추가, 총 50개 스위트 · 131종)**: 실패 근거 격리 및 단일 자리 Win32 오류 코드 추출(`TS-50-1`), 패딩 바이트 정밀도 및 `main.js` 백업 복원 중복 제거/샤드 정리(`TS-50-2`), `SettingsModal`·`ServerBackupCard` 보안/접근성 강화 및 `AutoDiagnosticsPanel.tsx` 라인 한도 유지(`TS-50-3`)를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.39.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.39.0 (Extended High-False-Positive Home/Office Auto-Filter & Corroborating Guards)
- **배포일**: 2026년 12월 23일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 오탐지율 높은 진단 항목 9종 추가 및 제외 규칙 확장 (`homeOfficeExclusionService.ts`: 35종 → 44종)
- **가정·사무 공통 고(高)오탐지 7종 추가 (`home_office` 총 40종)**: `wu_cbs_panther_errors`(정상 업데이트 후 남는 CBS/Panther 로그), `int_event_burst`(DCOM 10016·업데이트 직후 이벤트 급증), `svc_bits_errors`(`sim_wu_bits`, 일시적 BITS 전송 큐), `net_hosts_bloat`(광고 차단·사내망 Hosts), `net_winhttp_proxy`(사내망·VPN WinHTTP 프록시), `svc_nlasvc_stopped`(지연 시작·VPN NlaSvc 일시 중지), `int_msi_stuck`(Office·브라우저 무인 업데이트 유휴 msiexec)를 추가했습니다.
- **가정용 전용 2종 추가 (`home` 총 44종)**: `int_vss_disabled`(시스템 복원 미사용 가정용 PC), `int_driver_lke`(`sim_driver_lke`, **단발성 경고 1건**에 한해 제외 — 2회 이상 심각 등급은 자동 보호 유지)를 추가했습니다.

### 2. 연관 실제 오류 동반 시 자동 보호 유지(`Auto-Guard`) 엔진 신설 (`evaluateHomeOfficeIssueExclusion`)
- **거짓 음성 원천 차단**: 제외 대상 항목이라도 연관된 실제 장애가 함께 감지되면 자동으로 제외를 중단하고 `실사용 영향` 목록에 유지합니다.
  - 업데이트/네트워크 관련(`wu_cbs_panther_errors`, `svc_bits_errors`, `net_hosts_bloat`, `net_winhttp_proxy`, `svc_nlasvc_stopped`, `int_msi_stuck`) → `svc_wu_client_error_codes`, `net_dns_fail`, `svc_dhcp_stopped`, `int_pending_xml`, `int_dism_repairable` 등 동반 시 자동 유지
  - 이벤트 급증/단발성 드라이버(`int_event_burst`, `int_driver_lke`) → `bsod_code_*`, `int_kernel_power_41`, `bsod_whea_hardware_error`, `drv_gpu_controller_error`, `int_smart_warning` 또는 `critical` 등급 시 자동 유지
  - 캐시·덤프·용량 항목(`perf_temp_bloat`, `perf_crash_dumps`, `perf_wer_bloat`, `int_recycle_bloat`, `int_windows_old`, `perf_hiberfil_bloat`, `perf_dx_bloat`) → `int_c_low_space` 동반 시 자동 유지

### 3. UI 배지 및 4종 리포트 정합성 연동 (`HomeOfficeExclusionDrawer.tsx`, `DiagnosticResultsSummaryView.tsx`, `DiagnosticIssuesAuditView.tsx`, `diagnosticReportFormatter.ts`)
- **투명한 판별 안내**: 제외 관리 서랍에 **`오탐지 빈번`** · **`연관 오류 자동 보호`** 배지와 보호 유지 건수를 표시하고, 요약 스트립·상세 감사 카드(`오탐 자동 보호` 사유 문구) 및 MD/HTML/CSV(`GUARDED`)/쉬운 요약 TXT 전 포맷에 동일 규칙을 적용했습니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-44` 현행화 + `TS-49` (3종 추가, 총 49개 스위트 · 128종)**: 9종 신규 규칙 범위·보안 검증(`TS-49-1`), 단독 오탐 제외 및 연관 실제 장애·용량 부족·`critical` 등급 자동 보호(`TS-49-2`), CSV/TXT·UI 연동 및 `AutoDiagnosticsPanel.tsx` 라인 한도 유지(`TS-49-3`)를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.38.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.38.0 (Settings Modal & Reusable Shop Stamp/Signature Uploader)
- **배포일**: 2026년 12월 23일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 공용 매장 도장 · 담당자 사인 이미지 업로드/미리보기 컴포넌트 (`ShopStampSignatureUploader.tsx`)
- **드래그 앤 드롭 & 파일 선택 업로드**: PNG, JPG, WebP 형식(최대 5MB)만 엄격히 허용하고 SVG·기타 위험 형식은 즉시 차단하며, 브라우저 `<canvas>`에서 자동 리사이즈/압축(도장 `240×240px`, 사인 `320×120px`) 및 `sanitizeShopImageDataUrl`(160KB 상한·보안 검증)을 수행합니다.
- **실시간 미리보기 및 관리 편의성**: 썸네일 미리보기, 용량(KB) 표시, 확대 미리보기 모달(`Escape` 닫기 지원), 삭제/변경 버튼, 그리고 A4 출고 검수서 서명란 인쇄 미리보기(`showPrintPreview`)를 제공합니다.

### 2. 전역 설정 모달(`SettingsModal`) 신설 및 실시간 양방향 동기화 (`useModalStore.ts`, `ModalRenderer.tsx`, `QuickModalLauncher.tsx`, `EngineerMenuBar.tsx`, `DeliveryReportTab.tsx`)
- **전역 `설정` 모달 추가**: 상단 헤더 톱니바퀴 버튼 및 통합 명령 팔레트(`Ctrl+Shift+P`)에서 언제든 열 수 있는 `SettingsModal`(`매장 · 서명` / `일반` 탭)을 신설했습니다. `매장 · 서명` 탭에서 매장 기본 정보(상호명·담당자·연락처·주소·기본 무상 보증 개월)와 도장/사인 이미지를 관리하며, `일반` 탭에서 언어·테마·간단/전문가 모드를 전환합니다.
- **출고 검수서 즉시 동기화**: `DeliveryReportTab`의 중복 업로드 로직을 제거하고 공용 `<ShopStampSignatureUploader />`를 재사용하며, `ahbi:shop-profile-change` 커스텀 이벤트를 통해 설정 모달과 출고 검수서 탭 간 변경 사항을 즉시 동기화합니다.

### 3. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-48` (2종 추가, 총 48개 스위트 · 125종)**: 이미지 MIME 화이트리스트·용량 헬퍼·보안 검증 및 `Escape` 확대 미리보기(`TS-48-1`), `SETTINGS` 모달 전역 등록·`EngineerMenuBar`/`QuickModalLauncher` 진입점·`DeliveryReportTab` 공용 컴포넌트 재사용 및 이벤트 동기화(`TS-48-2`)를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.37.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.37.0 (Fix Failure Root-Cause Diagnosis & Evidence Engine)
- **배포일**: 2026년 12월 23일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 해결 실패 원인 판별 · 판단 근거 엔진 (`fixFailureDiagnosisService.ts`, `main.js`, `systemApi.ts`, `useSystem.ts`, `ExtraTab.tsx`)
- **실제 실행 근거 자동 수집**: `main.js` `executePowerShell`에 프로세스 `exitCode`를 추가하고, `useSystem.ts`(`recordRawCommandFailure`) 및 `ExtraTab.tsx`(`recordFixExecutionFailure`/`clearFixExecutionFailure`)가 오류 메시지(`stderr`)·출력(`stdout`)·종료 코드·실행 셸(`PS`/`CMD`/`Action`)·명령어·관리자 권한/오프라인 상태·반복 실패 횟수를 자동 수집합니다(성공 시 자동 초기화). 기존 182개 개별 핸들러 수정 없이도 실패 근거가 자동으로 연동됩니다.
- **4단계 명확한 판별 체계**: 수집된 근거를 분석해 **① `명령어 오류 의심(command_defect)`**(`ParserError`, `CommandNotFound`, `Error 87`/`ParameterNotFound`, 타입/매핑 누락), **② `환경·권한 차단(environment_blocked)`**(`0x80070005`/`Error 740`, GPO/백신 변조 방지, 파일·서비스 잠금, 재부팅 대기, WinPE/오프라인 제약), **③ `다른 해결 방법 권장(try_alternative)`**(`0x800f081f`/`0x80073712` 깊은 손상·원본 누락·네트워크·디스크 I/O 오류, 정상 실행 후 재검증 미해결 `still_detected`, 동일 명령 2회 이상 연속 실패), **④ `원인 미확정(indeterminate)`**(근거 부족 시 수동 확인 안내)로 분류합니다.
- **카탈로그 검증 대체 해결 방법 매핑**: `FIX_COMMAND_CATALOG`에 실존하는 대체/선행 복구 키만 선별 추천합니다(오프라인 대상 시 오프라인 지원 키만 필터링).

### 2. 실패 진단 근거 카드 및 재검증 리포트 연동 (`FixFailureDiagnosisCard.tsx`, `DiagnosticIssuesAuditView.tsx`, `DiagnosticVerificationSummary.tsx`)
- **상세 감사 실패 카드**: 실패한 항목 하단에 **`명령어 오류 가능성`**, **`다른 해결 방법 권장 여부`**, 오류 코드 배지(`0x800f081f`, `ParserError`, `Exit 87` 등), **판단 근거 체크리스트**, 원본 오류 스니펫(안전한 평문 렌더링), 원클릭 **`대체 적용`** 버튼을 표시합니다.
- **재검증 리포트 배지**: `적용 실패` 및 `추가 점검 필요(still_detected)` 항목에도 판별 결과 배지·오류 코드·다음 권장 조치를 함께 표시합니다. (`AutoDiagnosticsPanel.tsx` 라인 수는 `3248줄`로 한도 미만 유지)

### 3. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-47` (3종 추가, 총 47개 스위트 · 123종)**: 4단계 원인 분류 및 `still_detected`/반복 실패 에스컬레이션(`TS-47-1`), 원시 실패 캡처 병합·재시도 카운팅·대체 키 카탈로그 실존 검증(`TS-47-2`), `main.js`/`useSystem`/`ExtraTab`/UI 안전 연동 및 패널 라인 한도 유지(`TS-47-3`)를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.36.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.36.0 (Install-Only Report Server Backup & Restore)
- **배포일**: 2026년 12월 23일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 설치형(Install) 전용 보고서 수신 서버 백업 · 복원 엔진 (`main.js`, `preload.js`, `systemApi.ts`, `types.ts`)
- **단일 압축 무결성 번들(`.ahbibak.gz`)**: 월별 분할 `.json.gz` 보고서 파일과 인덱스·운영 정책을 SHA-256 체크섬이 포함된 단일 압축 번들(`ahbi_report_server_backup_v1`)로 원자적 생성하며, 외부 USB/NAS 보관 시 보안을 위해 서버 공유 키 해시(`keySalt`/`keyHash`)는 백업에서 제외합니다.
- **수동 · 자동 스케줄 백업 & 보관 정책**: `자동 백업 사용`(기본 켜짐), `주기(1~168시간, 기본 24시간)`, `보관 개수(1~100개, 기본 14개)`, `저장 폴더 변경/기본 경로 복원`을 지원하며, 앱 실행 중 주기적 스케줄러(`will-quit` 시 안전 해제)가 보고서가 있을 때만 자동 백업 및 오래된 스냅샷 자동 정리를 수행합니다.
- **외부 파일 내보내기 · 가져오기 & 2중 안전 복원**: 네이티브 저장/열기 대화상자로 외부 백업 파일 저장 및 가져오기를 지원합니다. 복원 전 항상 SHA-256 상수 시간 검증(`crypto.timingSafeEqual`)과 압축 해제 용량 상한(번들 250MB / 건당 10MB) 검증을 통과해야 하며, 실제 데이터 변경 직전 자동으로 `복원 전 안전 백업(pre_restore)`을 생성합니다. 복원 모드는 `안전 병합(merge, 기본)`과 `전체 교체(replace)`를 지원합니다.
- **엄격한 설치형 전용 게이팅 및 경로 검증**: 신규 7개 IPC 핸들러 모두 `detectAppEdition().isInstalledEdition`을 강제하며(포터블/WinPE 차단), `sanitizeBackupDir` 및 `resolveSafeBackupPath`로 드라이브 루트·상대 경로·경로 탐색(`..`)을 차단합니다.

### 2. 서버 수신함 백업 · 복원 관리 카드 UI (`ServerBackupCard.tsx`, `ServerInboxTab.tsx`)
- **원클릭 백업 및 스냅샷 관리**: `서버 수신함` 탭(설치형 전용 분기 내부)에 `서버 자료 보호 · 백업 및 복원` 카드를 추가해 마지막 백업 시각, 보관 스냅샷 수/용량, 저장 폴더, **`지금 백업`**, **`외부 파일로 저장`**, **`백업 파일 복원(안전 병합/전체 교체)`**, 구분 배지(`수동`/`자동`/`복원 전 안전`), 무결성 상태(`정상`/`손상`)를 한눈에 제공합니다.
- **인라인 2단계 확인 UI**: `병합 복원`, `전체 복원`, `삭제` 작업 시 `window.confirm`/`window.alert`/`window.open` 없이 인라인 확인 바에서 안전하게 재확인합니다.

### 3. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-46` (2종 추가, 총 46개 스위트 · 120종)**: `main.js` 백업 포맷·SHA-256 상수 시간 검증·압축 해제 상한·복원 전 안전 백업·공유 키 제외·스케줄러 정리·7종 IPC 설치형 게이팅(`TS-46-1`)과 `preload`/`systemApi`/`types`/`ServerBackupCard`/`ServerInboxTab` 안전 연동(`TS-46-2`)을 검증합니다.

---

# 🛠 AhBi_BaroFix v0.35.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.35.0 (Shop Stamp/Signature Images, Custom Numbering Rules & Tech USB Exclusion)
- **배포일**: 2026년 12월 23일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 출고 검수서 매장 도장 · 담당자 사인(사진) 입력 및 A4 출력 연동 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`, `reportServerService.ts`)
- **매장 도장 · 담당자 사인 이미지 등록/미리보기/삭제**: `판매점 · 담당자 정보` 카드에 도장(직인) 및 사인(서명) 사진 업로드 슬롯을 추가했습니다. 업로드 시 자동 리사이즈·WebP/PNG 압축(도장 `240×240`, 사인 `320×120`, 원본 최대 5MB) 후 매장 기본 프로필(`localStorage`)에 즉시 저장됩니다.
- **보안 검증 및 A4 PDF/HTML/요약 출력**: `sanitizeShopImageDataUrl`로 `data:image/(png|jpeg|webp);base64,...` 형식 및 용량 상한(160KB)만 허용(SVG·HTML·스크립트·외부 URL 원천 차단)하며, 저장·이력 조회·A4 HTML 생성·서버 전송 페이로드 전 구간에 검증을 적용했습니다. A4 출고 검수서 엔지니어 서명란에 사인과 도장을 `multiply` 블렌딩으로 깔끔하게 인쇄하며, 일반 텍스트 요약(`.txt`)에는 원본 Base64 대신 `(서명 등록됨, 도장 등록됨)`만 표기합니다.

### 2. 매장 맞춤 문서번호 · 주문번호 규칙 설정 (`DeliveryNumberingRulesModal.tsx`, `deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **전용 규칙 설정 모달 및 독립 규칙 저장**: `고객 · 출고 문서 정보` 카드에 `번호 규칙 설정` 버튼과 문서번호/주문번호별 `새 번호 발급` 버튼을 추가했습니다. `{PREFIX}`, `{YYYY}`, `{YY}`, `{MM}`, `{DD}`, `{HHMM}`, `{SEQ}`, `{RAND}` 토큰 조합, 일련번호 자릿수(2~6자리), 다음 일련번호 지정, 발급/저장 시 자동 증가, 매일 1번 초기화, 실시간 미리보기 및 기본 규칙 복원을 지원합니다.
- **안전한 번호 증가 동작**: 초기 진입/미리보기에서는 번호를 소모하지 않고, `번호 재발급`/`새 번호 발급` 클릭 또는 일치하는 번호로 `이력에 저장`할 때만 순번이 증가해 React 중복 마운트나 취소 시 번호 건너뜀을 방지합니다.

### 3. 저장장치 구성에서 컴퓨터 가게 담당자용 USB 장치 자동 제외 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **USB 장치 우선 판별 및 자동 제외**: `resolveStorageMediaType`에서 USB 버스(`USB`, 숫자 `7`), USB-NVMe 외장 인클로저, 플래시 드라이브 패턴을 최우선으로 분류하고, `isUsbStorageDevice`/`filterOutUsbStorageDevices`를 추가해 자동 감지·요약·A4 PDF/HTML·텍스트 요약 전 구간에서 담당자용 USB 장치가 고객 출고 검수서에 노출되지 않도록 자동 제외합니다.
- **UI 안내 및 선택지 정리**: 저장장치 카드에 `(담당자용 USB 자동 제외)` / `(담당자용 USB N개 제외됨)` 안내를 표시하고, 자동 감지/검수 스캔 알림에 제외된 USB 개수를 함께 안내하며 내장 유형 드롭다운에서 `USB`를 제거했습니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-45` (4종 추가, 총 118종)**: 도장/사인 이미지 URL 화이트리스트 보안·A4 HTML/텍스트/서버 페이로드 검증(`TS-45-1`), 문서번호/주문번호 규칙 토큰·일일 초기화·자동 증가·초기화(`TS-45-2`), 규칙 모달·업로드 UI 안전 연동(`TS-45-3`), 담당자용 USB 자동 제외(`BusType: 'USB'`/`7`/USB-NVMe/플래시 드라이브) 정합성(`TS-45-4`)을 검증합니다.

---

# 🛠 AhBi_BaroFix v0.34.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.34.0 (Home & Office Benign Error Exclusion Classification)
- **배포일**: 2026년 12월 23일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 일반 가정용 · 사무용 무영향 오류 엄선 제외 분류 (`homeOfficeExclusionService.ts`, `HomeOfficeExclusionDrawer.tsx`)
- **35종 엄선 카탈로그 및 2단계 환경 프로필**: 일반 가정·사무 PC 실사용에 지장이 없는 항목만 4개 범주(`개발·진단 로그` 8종, `캐시·임시파일 정리` 9종, `성능·전원 미세 설정` 12종, `선택 기능·비필수 환경` 6종)로 엄선했습니다.
  - **`가정 · 사무용 권장` (33종)**: 인쇄 환경(`svc_spooler_stopped`, `periph_print_admin_errors`)은 사무용 필수 기능으로 유지하고 공통 무영향 항목 33종만 제외 분류합니다.
  - **`가정용 전용` (35종)**: 프린터 미사용 가정용 PC 환경에 한해 과거 인쇄 오류 로그와 인쇄 스풀러 중지까지 포함해 총 35종을 제외 분류합니다.
  - **절대 제외 금지 안전장치**: BSOD·하드웨어 전조·디스크 SMART/용량 부족·OS 손상·보안 위험(Defender/방화벽/SMBv1/UAC)·인터넷/DNS 장애·소리·한글 입력기(IME)·업데이트 오류 코드·정품 인증·BitLocker·GPU 오류·배터리 마모·앱 충돌·시간 동기화 오류는 카탈로그에서 원천 배제했습니다.
- **프리뷰 별칭 및 정책 잠금 우선권**: `sim_temp_bloat`, `sim_icon_cache`, `sim_sleep_tdr`, `sim_dx_cache` 별칭을 함께 매핑하고, `policyLocked` 항목은 항상 실사용 영향 목록에 유지됩니다. 기본값은 하위 호환을 위해 `off`(전체 점검)입니다.
- **실시간 교차 동기화 및 관리 서랍 UI**: `ahbi:home-office-exclusion-change` 이벤트를 통해 `DiagnosticResultsSummaryView`와 `DiagnosticIssuesAuditView`가 즉시 동기화되며, `HomeOfficeExclusionDrawer`에서 프로필 선택·범주/검색 필터·개별 항목 토글·제외 근거/유지 권장 시점 확인·초기화·감지 항목 일괄 무시 이동을 지원합니다.

### 2. 요약 · 상세 감사 UI 및 4종 리포트 포맷 연동 (`DiagnosticResultsSummaryView.tsx`, `DiagnosticIssuesAuditView.tsx`, `diagnosticReportFormatter.ts`)
- **요약 뷰(`DiagnosticResultsSummaryView`)**: `가정 · 사무용 무영향 오류 분류` 퀵 스위치 스트립과 관리 버튼을 추가하고, 프로필 활성 시 실사용 영향 오류 수·제외 건수를 구분 표기하며 일괄/클러스터 복구 대상에서 무영향 항목을 자동 제외합니다.
- **상세 감사 뷰(`DiagnosticIssuesAuditView`)**: `전체 / 실사용 영향 / 무영향 제외됨(후보)` 필터, 항목별 배지(`가정·사무용 무영향`/`가정용 무영향`) 및 제외 근거 안내, 원클릭 `무영향 N건 무시로 이동` 버튼을 추가했습니다.
- **리포트 4종 표기(`diagnosticReportFormatter.ts`)**: 프로필 활성 시 Markdown(`[HOME/OFFICE BENIGN]`), HTML(`tag-benign` 배지), CSV(`가정·사무용 무영향` 열), 쉬운 요약 `.txt`(` [가정·사무용 무영향]`)에 제외 분류와 사유를 자동 반영합니다.

### 3. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-44` (3종 추가, 총 114종)**: 35종 카탈로그 안전성 감사(치명·필수 항목 0건)·프로필별 제외/유지 정합성·별칭·개별 토글·초기화·`policyLocked` 우선권, 리포트 4종 반영 및 기본 `'off'` 무변경, UI 연동·`window.open` 미사용·`AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.33.2 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.33.2 (Deep Self-Audit, Live Server Rebind, VBS WMI Guard & Docs Overhaul)
- **배포일**: 2026년 12월 22일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 심층 자가 점검 감사(Self-Audit) 기반 런타임·서버·모달 오류 수정
- **재부팅 보조 VBS 훅 프로세스 판별 및 4중 정리 보강 (`rebootResumeService.ts`, `main.js`)**:
  - Tier 3 시작프로그램 VBScript(`post_reboot_resume.vbs`)의 WMI 프로세스 중복 실행 검사에서 WQL 문자열 따옴표 결합 대신 `Win32_Process` 전체 순회 + `LCase(Trim(p.Name & ""))` 비교로 전환하고, Electron(`ahbi_barofix.exe`) 및 Tauri(`ahbi_barofix-tauri.exe`) 실행 파일명을 모두 안전하게 보호하도록 수정했습니다.
  - `--resume-after-reboot` 부팅 시 `cleanupPostRebootStartupHooksOnBoot()`가 기존 3개 경로 외에 `getTempPath()\AhBiYout\post_reboot_resume.vbs`까지 4중 정리하도록 보완했습니다.
- **수신 서버 설정 검증·포트 실시간 재바인딩 및 원자적 파일 쓰기 보강 (`main.js`)**:
  - `writeAtomicFileSync`에서 임시 파일 기록/교체 중 예외가 발생할 경우 고아 `.tmp` 파일을 즉시 삭제한 뒤 예외를 전파하도록 개선했습니다.
  - `update-report-server-config` 핸들러에 `retentionDays`(7~3650일)·`maxRecords`(50~50000건) 범위 검증 오류 응답을 추가하고, 수신 서버가 이미 실행 중인 상태에서 포트를 변경하면 즉시 새 포트로 자동 재바인딩되도록 수정했습니다.
- **모달·탭 상태 동기화, 접근성 및 재부팅 UI 시인성 개선 (`ServerSyncModal.tsx`, `ServerInboxTab.tsx`, `DeliveryReportTab.tsx`, `RebootGuidanceModal.tsx`, `RebootToast.tsx`)**:
  - `ServerSyncModal`이 열릴 때마다 저장된 서버 주소·세션 공유 키·오프라인 대기열 및 이전 알림 메시지를 최신 상태로 재동기화하도록 수정해 재오픈 시 전송 대기열 건수가 0으로 보이던 현상을 해결했습니다.
  - `ServerInboxTab`의 `refreshAll`에 `try/finally`를 적용해 IPC 실패 시 로딩 상태 고착을 방지했고, `ServerSyncModal`, `ServerInboxTab` 상세 모달, `DeliveryReportTab` A4 미리보기 모달에 `Escape` 키 닫기를 일괄 지원했습니다.
  - `RebootGuidanceModal`과 `RebootToast`가 OS 재부팅 명령 성공 직후 창을 즉시 닫지 않고 `1.1초` 대기하도록 보강해 사용자가 `[3/3]` 완료 단계를 시각적으로 확인할 수 있게 했습니다.

### 2. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`) 및 문서 현행화
- **`TS-43` (3종 추가, 총 111종)**: Tier 3 VBS WMI 순회·4중 훅 정리, 원자적 파일 정리·포트 실시간 재바인딩·서버 설정 검증, 모달 재오픈 동기화·`Escape` 접근성·재부팅 완료 단계 유예 시간을 검증합니다.
- **`docs/` 전수 업데이트 및 SemVer 동기화**: `USER_GUIDE.md`, `GOOGLE_BLOG_POST.md`, `TEST_SCENARIOS.md`, `INDEX.md`, `README.md`를 `v0.23.0`~`v0.33.2` 최신 기능에 맞춰 전면 현행화하고 `v0.33.2` 버전을 일괄 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.33.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.33.1 (Windows Update Post-Reboot Auto-Launch Hardening)
- **배포일**: 2026년 12월 22일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Windows 업데이트 재부팅 후 앱 자동 재실행 다중 안전장치 보강 (`rebootResumeService.ts`, `main.js`)
- **원인 해결 (`$args` 충돌 · MSA/Entra ID 계정 실패 · `RunOnce` UAC 차단)**:
  - PowerShell 예약 작업 등록 스크립트에서 예약 자동 변수 `$args` 대신 `$launchArgs`를 사용하고 `-WorkingDirectory`, 로그인 안정화 지연(`PT6S`), 시간 제한 해제(`ExecutionTimeLimit 0`), 불변 사용자 **SID** 기반 주체(Principal) 등록으로 Microsoft 계정/Entra ID 환경에서도 작업 스케줄러(`AhBiBaroFixPostRebootResume`)가 정상 등록되도록 수정했습니다.
  - PowerShell `ScheduledTasks` 모듈이 실패하는 환경에서는 `schtasks.exe /SC ONLOGON /RL HIGHEST /DELAY 0000:06` CLI 폴백을 추가해 최고 권한 예약 작업을 생성하도록 보강했습니다.
  - 기존 `HKCU\RunOnce`에 `requireAdministrator` 실행 파일을 직접 등록해 Windows UAC가 자동 실행을 차단하거나 Windows Update 다단계 재부팅 중 1차 재부팅에서 소비되던 문제를 제거하고, `wscript.exe`(일반 권한 호스트)로 구동되어 `reboot_resume.json`의 `'rebooting'` 상태와 중복 실행 여부를 확인한 뒤 `ShellExecute(..., "runas")`로 안전하게 재실행 후 자가 삭제되는 **UTF-16LE 시작프로그램 VBScript 보조 훅(`AhBiBaroFix_PostRebootResume.vbs`)**을 추가로 구성했습니다.
- **UAC 재상승·1190 재부팅 타이머 충돌·초기 훅 정리 (`main.js`)**:
  - `ensureAdministratorPrivileges()`가 `__COMPAT_LAYER`를 초기화하고 `--resume-after-reboot` 인자를 손실 없이 유지하며, `--resume-after-reboot` 부팅 시 `cleanupPostRebootStartupHooksOnBoot()`로 보조 시작프로그램 훅을 즉시 정리해 중복 실행을 방지합니다.
  - `system-reboot` 실행 시 기존 지연 종료 타이머(`exit code 1190`)가 남아 있으면 `shutdown.exe /a` 후 즉시 3초 재부팅을 다시 예약해 재부팅 누락을 막았습니다.

### 2. 단계별 실시간 진행 안내 UI 보강 (`RebootGuidanceModal.tsx`, `RebootToast.tsx`, `DiagnosticScanProgressPanel.tsx`, `PostRebootCollectionModal.tsx`, `ModalRenderer.tsx`)
- **재부팅 시퀀스 3단계 안내**: 재부팅 안내 모달(`reboot-step-progress-rail`)과 상단 재부팅 토스트(`reboot-toast-step-status`)에 `[1/3] 복귀 세션 저장 → [2/3] 자동 재실행 다중 훅 등록(등록 방식 표기) → [3/3] OS 재부팅 예약` 실시간 단계 표시와 실패 시 훅 롤백·오류 전달을 추가했습니다.
- **스캔·복구·재부팅 수집 파이프라인 표시**: 자동 진단/재검증/일괄 적용 패널(`diagnostic-step-progress-rail`)에 환경 프로브 → 병렬 스캔 → 보고서 집계(및 사전 백업 → 순차 복구 → 검증 준비) 3단계 레일과 단계별 설명 문구를 추가하고, 재부팅 후 오류 수집 모달 4단계 카드에 활성/완료/대기 상태 아이콘과 한국어 라벨을 보강했습니다.

### 3. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-42` (3종 추가, 총 108종)**: SID 기반 작업 스케줄러·`schtasks.exe` 폴백·UTF-16LE 시작프로그램 VBScript 보조 훅 등록/해제, `main.js` 1190 타이머 해제·인자 보존, 단계별 진행 레일 UI를 검증하고 전체 버전을 `v0.33.1`로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.33.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.33.0 (LAN Report Server, IP Settings & Sharded Gzip Storage)
- **배포일**: 2026년 12월 22일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 보고서 및 기록 서버 전송 · 서버 IP 저장 (`reportServerService.ts`, `ServerSyncModal.tsx`, `DeliveryReportTab.tsx`, `DiagnosticHeaderToolbar.tsx`, `AutoDiagnosticsPanel.tsx`)
- **서버 IP 입력·저장 및 연결 테스트**: `서버 IP` 설정 창에서 서버 IP 주소, 포트(기본 `47820`), 보내는 PC/담당자명, HTTPS 여부, 선택형 공유 키(세션 전용 메모리 보관)를 입력·저장하고 즉시 연결 테스트를 수행할 수 있습니다.
- **출고 검수서·자동 진단 원클릭 전송 및 대기열**: 각 탭 상단의 `서버 전송` 버튼으로 보고서를 전송하며, 오프라인이거나 서버 연결이 실패하면 자동으로 로컬 대기열에 보관해 추후 한 번에 재전송할 수 있습니다.

### 2. 설치형(Install) 버전 전용 서버 수신함 (`installer.nsh`, `main.js`, `preload.js`, `ServerInboxTab.tsx`, `ExtraTab.tsx`)
- **설치형 전용 활성화**: NSIS 설치 스크립트가 기록하는 `install.mode` 표식 및 언인스톨러 존재 여부를 확인해 포터블·WinPE 환경에서는 수신 서버와 `서버 수신함` 탭을 완전히 비활성화(UI·IPC 이중 차단)합니다.
- **서버 수신함 UI**: 설치형 버전에서만 `서버 수신함` 탭이 노출되며 서버 시작/중지, 앱 실행 시 자동 시작, 사내망 IPv4 원클릭 복사, 압축률·중복 차단 통계, 유형·검색어 필터, 페이지네이션, 상세 조회(JSON) 및 수식 안전 CSV 내보내기를 지원합니다.

### 3. 서버용 데이터 처리방식 개선 (`main.js`)
- **월별 분할 gzip 압축 저장 및 경량 인덱스**: 단일 파일 적재 대신 `index.json` 경량 인덱스와 `records/YYYY-MM/<id>.json.gz` 분할 압축 저장을 적용해 검색 속도와 디스크 효율을 개선했습니다.
- **중복 차단·원자적 쓰기·보안 검증**: SHA-256 내용 해시 기반 중복 수신 차단(동일 `recordKey` 개정 업데이트 지원), 임시 파일 후 교체(`writeAtomicFileSync`) 방식의 손상 방지, 보존 일수·최대 건수 자동 정리, IP별 요청 제한(60건/분), `scrypt` 기반 선택형 공유 키 인증 및 경로 이탈 차단을 적용했습니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-41` (2종 추가, 총 105종)**: 서버 IP 검증, 공유 키 비영구화, 전송 대기열 중복 정리, CSV 수식 차단, 설치형 전용 게이팅 및 서버 데이터 엔진 구성을 검증하고 전체 버전을 `v0.33.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.32.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.32.0 (Delivery Report A4 PDF Export & Preview Modal)
- **배포일**: 2026년 12월 22일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 출고 검수 보고서 A4 PDF 즉시 내보내기 및 미리보기 (`main.js`, `preload.js`, `systemApi.ts`, `deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **네이티브 A4 PDF 저장(`export-html-to-pdf`)**: Electron 데스크톱 환경에서 `printToPDF`를 통해 외부 라이브러리 추가 없이 선명한 한글 A4 PDF 파일을 즉시 저장할 수 있습니다. JavaScript가 비활성화된(`javascript: false`) 샌드박스 숨김 창으로 안전하게 렌더링한 뒤 임시 파일을 자동 정리합니다.
- **웹/Tauri 안전 인쇄 폴백**: Electron 브리지가 없는 환경에서는 `window.open` 없이 숨김 `iframe` 인쇄 창을 열어 `[PDF로 저장]` 안내 메시지와 함께 즉시 PDF 출력이 가능합니다.
- **인앱 A4 미리보기 모달 및 인쇄 CSS 고도화**: 출고 검수 탭 상단에 `A4 미리보기`·`PDF 내보내기` 버튼을 추가하고, `sandbox=""` 격리 미리보기 창에서 PDF 내보내기·A4 인쇄·HTML 저장을 바로 실행할 수 있습니다. `formatDeliveryCertificateHtml`의 A4 여백·배경색 유지(`print-color-adjust: exact`)·표 헤더 반복(`thead { display: table-header-group; }`)·섹션 분리 방지(`break-inside: avoid`)·줄바꿈 보증 문구(`white-space: pre-wrap`) 및 파일명 정제(`buildDeliveryPdfFilename`)도 함께 적용했습니다.

### 2. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-40` (2종 추가, 총 103종)**: PDF 파일명 정제, A4 인쇄/PDF CSS 규칙, Electron `export-html-to-pdf` 보안 설정, `systemApi` 폴백, `DeliveryReportTab` 미리보기 모달(`sandbox=""`) 및 `window.open` 미사용을 검증하고 전체 버전을 `v0.32.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.31.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.31.0 (Delivery Checklist Item Exclusion & Default Persistence)
- **배포일**: 2026년 12월 22일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 출고 검수 체크리스트 12개 항목 개별 제외·복원 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **항목별 제외·즉시 복원**: 각 체크리스트 항목 우측의 `제외` 버튼으로 불필요한 항목을 숨길 수 있으며, 상단 `제외된 항목` 바에서 개별 복원 또는 `모두 복원`을 지원합니다.
- **판정·일괄 처리·A4/TXT 출력 연동**: 제외된 항목은 최종 판정 집계, 일괄 상태 변경, 빈 메모 대표값 채우기, A4 HTML 확인서, 요약 TXT에서 모두 자동으로 빠져 고객 보고서에 번호가 깔끔하게 정렬됩니다.
- **기본 설정 및 프리셋 연동**: `제외 설정 기본 저장`(`ahbi_delivery_excluded_items_v1`)으로 새 검수서에서도 제외 구성을 유지할 수 있으며, 사용자 맞춤 프리셋 저장 시 제외 항목 정보도 함께 저장·복원됩니다.

### 2. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-39` (2종 추가, 총 101종)**: 제외 항목의 판정·일괄 처리·메모 채우기·A4 HTML/TXT 생략, 기본 제외 목록 저장·복원, 사용자 프리셋 `excludedIds` 연동 및 `DeliveryReportTab` UI 연동을 검증하고 전체 버전을 `v0.31.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.30.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.30.0 (Saved Default Remarks & Warranty Terms Templates)
- **배포일**: 2026년 12월 22일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 특이사항 · 고객 안내 메모 및 무상 보증/A/S 문구 저장 기능 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **기본 문구 즉시 저장**: 하단 `특이사항 · 고객 안내 메모`와 `무상 보증 및 A/S 안내 문구` 카드에 각각 `기본 문구 저장` 버튼을 추가해 새 검수서 생성 및 앱 재실행 시 자동 적용되도록 했습니다. 보증 안내 문구 최대 저장 길이도 `500자 → 1,000자`로 확장했습니다.
- **재사용 상용구 저장·적용·삭제**: 두 항목 모두 `상용구 저장`으로 여러 문구(항목별 최대 15개)를 이름 붙여 보관하고 칩 클릭으로 즉시 불러오거나 삭제할 수 있습니다. `기본값 불러오기` / `기본값 복원` 버튼도 함께 제공합니다.

### 2. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-38` (2종 추가, 총 99종)**: 기본 특이사항 저장·비우기, 640자 이상 보증 문구 저장, 상용구 중복 이름 교체·삭제 및 `DeliveryReportTab` 저장/불러오기 UI 연동을 검증하고 전체 버전을 `v0.30.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.29.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.29.0 (Per-Item Delivery Checklist Note Presets)
- **배포일**: 2026년 12월 22일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 출고 검수 체크리스트 항목별 자주 쓰는 메모 프리셋 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **12개 전 항목 한/영 메모 프리셋**: 하드웨어·저장장치·조립/BIOS·OS 설치·정품 인증·보안·드라이버·USB/사운드·네트워크·재부팅/안정성·자동 진단·인계 각 항목별 실무에서 자주 쓰는 5종 메모 문구를 사전 탑재했습니다.
- **드롭다운 선택 + 자동완성**: 각 항목의 `메모 (선택)` 입력란 옆에 `자주 쓰는 메모` 선택 박스와 HTML `<datalist>` 자동완성을 연결해 클릭 또는 타이핑으로 즉시 입력·수정할 수 있습니다.
- **빈 메모 대표값 일괄 채우기**: `빈 메모 대표값 채우기` 버튼으로 기존 수동 메모와 `불량` 항목은 보호하고, `해당없음` 항목과 빈 항목만 대표 문구로 한 번에 채웁니다.

### 2. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-37` (2종 추가, 총 97종)**: 12개 항목 한/영 메모 프리셋 정합성, `fillDefaultChecklistNotes`의 기존 메모/`fail` 보호·`na` 문구 처리 및 `DeliveryReportTab` UI 연동을 검증하고 전체 버전을 `v0.29.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.28.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.28.0 (Delivery Checklist Presets & Multi-Status Bulk Actions)
- **배포일**: 2026년 12월 22일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 출고 검수 체크리스트 프리셋 신설 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **기본 내장 프리셋 6종**: `신규 조립 표준 (전체 정상)`, `윈도우 재설치 전용`, `부품 업그레이드`, `점검 · 수리 출고`, `OS 미설치 (FreeDOS)`, `전체 대기 초기화`를 원클릭으로 적용하며 기존 메모·측정값은 안전하게 유지합니다.
- **사용자 맞춤 프리셋 저장·삭제**: 현재 체크리스트 상태를 원하는 이름으로 저장(`ahbi_delivery_custom_presets_v1`)·재사용·삭제할 수 있으며, `미확인 항목만 적용` 옵션으로 이미 판정한 항목을 보호할 수 있습니다.

### 2. 남은 항목 일괄 처리 정상 외 옵션 확장 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **빠른 버튼 및 다중 상태 일괄 적용**: 기존 `남은 항목 정상` 외에 `남은 항목 해당없음` 버튼과 상태 선택(`정상` / `해당없음` / `불량/조치필요` / `대기`) + 범위 선택(`미확인만` / `전체`) + `일괄 적용` 도구를 추가했습니다.

### 3. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-36` (2종 추가, 총 95종)**: 내장 프리셋 6종·`onlyPending` 보호·사용자 프리셋 저장/삭제·4상태×2범위 일괄 적용 및 `DeliveryReportTab` UI 연동을 검증하고 전체 버전을 `v0.28.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.27.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.27.0 (Multi-Storage Device Listing & Windows OS Boot Drive Separation)
- **배포일**: 2026년 12월 22일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 다중 저장장치 감지 및 Windows 설치 디스크 별도 구분 (`deliveryInspectionService.ts`)
- **전체 물리 디스크 수집**: Live Windows PowerShell(`Get-Disk`/`Get-PhysicalDisk`/`Get-Partition`/`Get-Volume`) 및 `getNativeDiskInfo` 폴백으로 연결된 모든 NVMe SSD, SATA SSD, HDD의 모델명·유형·파티션 스타일(GPT/MBR)·드라이브 문자·총 용량/여유 용량·건강 상태·시리얼을 수집합니다.
- **OS 설치 디스크 우선 정렬 및 구분**: `IsBoot`/`EFI` 파티션 및 대상 드라이브 문자를 기준으로 **Windows가 설치된 저장장치(`isOsDisk`)**를 최상단에 별도 분리 표시하고, `보조 / 데이터` 디스크와 명확히 구분합니다.

### 2. 출고 검수서 탭 UI 및 A4 인쇄/요약 반영 (`DeliveryReportTab.tsx`, `deliveryInspectionService.ts`)
- **전용 저장장치 구성 카드**: `저장장치 자동 감지`, `저장장치 추가`, 수동 편집·삭제, **`Windows 설치 디스크로 지정`** 전환 버튼을 제공합니다. `원클릭 검수 스캔` 실행 시 저장장치 목록도 동시에 수집합니다.
- **A4 확인서 & 요약 텍스트**: 인쇄용 A4 HTML 보고서에 전용 **저장장치 구성 및 Windows 설치 디스크** 표(`Windows 설치됨` 강조 배지 / `보조 / 데이터` 배지)를 출력하며, 요약 TXT 보고서 및 발급 이력 저장/불러오기에도 동일하게 반영됩니다.

### 3. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-35` (2종 추가, 총 93종)**: 3디스크 혼합 JSON 파싱·OS 우선 정렬·요약 라인·A4 HTML 테이블·요약 TXT 및 `DeliveryReportTab` 분리 UI 연동을 검증하고 전체 버전을 `v0.27.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.26.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.26.0 (PC Shop Assembly & OS Delivery Inspection Report Tab)
- **배포일**: 2026년 12월 22일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 신규 `출고 검수서` 탭 신설 (`DeliveryReportTab.tsx`, `ExtraTab.tsx`, `deliveryInspectionService.ts`)
- **컴퓨터 판매점 전용 출고 검수 워크플로우**: 조립·Windows 클린 설치 완료 후 매장 정보(기본값 저장·재사용), 고객·주문 정보, PC 주요 사양, 12개 검수 체크리스트(하드웨어/OS·정품·보안/드라이버/네트워크/안정성/인계)를 작성해 최종 판정(`출고 적합 · 이상 없음` / `검수 중` / `출고 보류`)을 자동 산출합니다.
- **자동 진단 원클릭 연동**: 탭 안에서 바로 빠른 검수 스캔을 실행하거나 `자동 오류 스캔` 탭의 최근 진단 결과를 불러와 사양·보안 상태·점수·오류 여부를 자동 기입합니다.

### 2. A4 인쇄용 확인서 출력 및 고객 전달용 요약 저장 (`deliveryInspectionService.ts`)
- **A4 인쇄(`iframe` 기반)**: 매장 정보, 문서번호, 최종 판정 배지, 주요 사양, 12개 체크리스트 측정값·판정, 자동 진단 요약, 무상 보증 문구, 엔지니어/고객 서명란이 포함된 인쇄용 HTML 확인서를 원클릭 인쇄(PDF 저장 포함)합니다. 모든 동적 입력값은 XSS 이스케이프 처리됩니다.
- **보관 및 전달**: HTML/요약 TXT 다운로드, 클립보드 복사, 로컬 발급 이력 저장·불러오기·삭제를 지원합니다.

### 3. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-34` (2종 추가, 총 91종)**: 스캔 결과 자동 기입·판정 계산·매장/이력 저장·A4 HTML XSS 이스케이프·요약 텍스트 및 `ExtraTab` 신규 탭 연동을 검증하고 전체 버전을 `v0.26.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.25.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.25.0 (Multi-Factor Cross-Domain PC Environment Relationship Engine)
- **배포일**: 2026년 12월 22일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. PC 환경 맞춤 교차 관계 판정 고도화 (`environmentContextService.ts`, `windowsAutoScanner.ts`)
- **12종 교차 관계 규칙 엔진 신설 (`evaluateEnvironmentRelationships`)**: 복수 타사 백신 충돌 vs 단일 백신/방화벽 정상 인계, 조직 정책(AD/MDM/Entra) + BitLocker 복구 키 주의(WinPE/관리 PC), 재부팅 대기 연쇄 영향, C: 여유 공간 부족 ↔ 업데이트/DISM/복원 지점 연쇄, 장시간 무재부팅 + 고메모리, 노트북 배터리 수명 저하, VM 게스트 환경, VPN/가상 어댑터 ↔ 네트워크/업데이트 라우팅, 임시 USB/수동 비활성 분리, 하이브리드 다중 GPU, 복원 지점 없음 안전 가드, 구형 Windows 10 보안 기준 등 복합 관계를 자동 판정합니다.
- **환경 위험 수준(`environmentRiskLevel`) 및 추가 안내 노트 병합**: Live 스캔과 미리보기 모두 `relationships` 및 `attention`/`managed`/`normal` 위험 등급을 산출합니다.

### 2. 요약 화면 및 전 리포트 포맷 반영 (`DiagnosticResultsSummaryView.tsx`, `diagnosticReportFormatter.ts`)
- **요약 뷰 UI**: `PC 환경 맞춤 판정 적용됨` 카드에 상태 배지(`주의 관계 감지`/`정책 관리`/`안정`)와 `원인 → 영향 · 권장 조치 · 연관 영역` 관계 목록을 표시합니다.
- **리포트 내보내기 연동**: Markdown, HTML(원클릭 인쇄 포함), 쉬운 요약(`.txt`) 보고서에 교차 환경 관계 판정 항목을 자동 포함합니다.

### 3. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-33` (2종 추가, 총 89종)**: 12종 교차 관계 규칙, 스캐너 연동, MD/HTML/쉬운 요약 출력 및 요약 UI 연동을 검증하고 전체 버전을 `v0.25.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.24.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.24.0 (Easy Summary Export, One-Click Print & HeaderToolbar/StabilizeCard Extractions)
- **배포일**: 2026년 12월 22일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 진단 결과 원클릭 인쇄 및 쉬운 요약 저장 (`diagnosticReportFormatter.ts`, `DiagnosticHeaderToolbar.tsx`, `AutoDiagnosticsPanel.tsx`)
- **쉬운 요약 저장 (`.txt`)**: `formatDiagnosticSummaryText`를 신설해 마크다운 기호 없이 일반 사용자가 바로 읽기 쉬운 UTF-8 텍스트 요약 보고서(종합 점수, PC 기본 정보, 이전 점검 대비 변화, 문제 설명 및 정책 해제 메모 포함) 저장을 지원합니다.
- **원클릭 인쇄**: 숨김 `iframe` 기반으로 인쇄용 HTML 리포트를 바로 인쇄/PDF 저장하도록 연동했으며, 인쇄가 제한된 환경에서는 HTML 파일 저장으로 안전하게 폴백합니다. 두 버튼 모두 **간단·전문가 모드** 양쪽에서 사용할 수 있습니다.

### 2. `AutoDiagnosticsPanel` 상단 툴바·안정화 카드 구조 분리 (`DiagnosticHeaderToolbar.tsx`, `DiagnosticStabilizeCard.tsx`)
- 기존 `v0.23.0` 간단·전문가 모드 분리 수준을 그대로 유지하면서, 상단 헤더·보조 툴바 및 재부팅 후 안정화 대기 카드를 별도 컴포넌트로 무손실 분리해 `AutoDiagnosticsPanel.tsx` 크기를 약 320줄 이상 경량화했습니다.

### 3. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-32` (2종 추가, 총 87종)**: 쉬운 요약 포매터 정합성, `DiagnosticHeaderToolbar` / `DiagnosticStabilizeCard` 분리 및 인쇄/저장 연동을 검증하고 전체 버전을 `v0.24.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.23.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.23.0 (Simple Mode Default & Expert Mode Toggle)
- **배포일**: 2026년 12월 21일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 간단 모드(기본) / 전문가 모드 토글 신설 (`useAppStore.ts`, `EngineerMenuBar.tsx`)
- 앱 상단 헤더에 **`간단` / `전문가`** 모드 전환 토글을 추가하고, 앱 최초 실행 시 **간단 모드(`simple`)**로 시작하도록 기본값을 설정했습니다. 선택한 모드는 로컬 저장소에 유지됩니다.

### 2. 모드별 화면 구성 최적화 (`App.tsx`, `AutoDiagnosticsPanel.tsx`, `ExtraTab.tsx`)
- **간단 모드**: 핵심 자동 스캔·빠른/심층 선택·요약 복사 등 필수 기능 위주로 단순화하고, 하단 명령 터미널·8대 영역 수동 선택·오프라인 하이브·BSOD 코드 조회·WinPE 복구·다중 포맷 내보내기·카탈로그 고급 도구(소스/열 전환/동기화 메타데이터)를 숨겼습니다. *(단, 오프라인 대상/WinPE 환경에서는 대상 드라이브 바 자동 표시)*
- **전문가 모드**: 8대 영역 범위 설정, 하이브 마운트 진단, BSOD 코드 조회, 백업 롤백·WinPE 복구, 정책 해제 이력, MD/JSON/HTML/CSV 내보내기, 카탈로그 고급 도구 및 하단 명령 터미널을 모두 표시합니다.

### 3. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-31` (2종 추가, 총 85종)**: `uiMode` 기본값·저장·정규화 및 헤더/셸/패널/카탈로그 모드 분기 연동을 검증하고 전체 버전을 `v0.23.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.22.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.22.0 (Hive Formatter & Scan Progress Panel Extractions, Hive Search/Status Filters & Policy Override Reason Notes)
- **배포일**: 2026년 12월 21일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 대형 모듈 구조 분리 (`offlineHiveReportFormatter.ts`, `DiagnosticScanProgressPanel.tsx`)
- **오프라인 하이브 리포트 포매터·파서 분리**: `offlineHiveDiagnostics.ts`의 Markdown/JSON/CSV/HTML 포매터, 스키마, JSON 파서(약 520줄)를 `offlineHiveReportFormatter.ts`로 분리하고 기존 경로에서 재내보내 호환성을 100% 유지했습니다.
- **병렬 스캔 진행 매트릭스·일괄 적용 바 분리**: `AutoDiagnosticsPanel.tsx`의 실시간 도메인 병렬 스캔 매트릭스와 일괄 복구 진행률 UI를 `DiagnosticScanProgressPanel.tsx`로 분리했습니다.

### 2. 오프라인 하이브 점검 결과 검색·상태 필터·이상 항목만 보기 (`OfflineHiveAuditDrawer.tsx`)
- 하이브 점검 항목 및 이상 레지스트리 키 목록에 실시간 검색어 입력, 상태 필터(`전체` / `실패/심각` / `경고` / `정상`), **`이상 항목만 보기`** 토글, 일치 건수 표기 및 **`필터 초기화`** 버튼을 추가했습니다.

### 3. 정책 잠금 수동 해제 선택형 사유 메모 (`environmentContextService.ts`, `DiagnosticIssuesAuditView.tsx`, `DiagnosticPolicyOverrideDrawer.tsx`, `diagnosticReportFormatter.ts`, `reportBundleService.ts`)
- 2단계 수동 해제 확인 단계에 선택형 **사유 메모(최대 200자)** 입력란을 추가해 감사 이력 저장·검색·CSV 내보내기 및 Markdown/HTML/CSV/JSON 리포트 전 포맷에 일괄 반영했습니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-29`, `TS-30` (4종 추가, 총 83종)**: 하이브 포매터·진행 매트릭스 분리 및 필터 UI 연동(`TS-29`), 정책 해제 사유 메모 정제·저장·전 포맷 반영(`TS-30`)을 추가하고 전체 버전을 `v0.22.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.21.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.21.0 (Diagnostic Panel Decomposition, Policy Override Audit Drawer & Imported Report Link, Offline Hive CSV/HTML Export & History Controls)
- **배포일**: 2026년 12월 21일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. `AutoDiagnosticsPanel` 대형 패널 추가 분리 (`DiagnosticPreFlightBar.tsx`, `DiagnosticVerificationSummary.tsx`)
- 사전 점검 준비 상태 및 대상 OS 드라이브 선택 바를 `DiagnosticPreFlightBar.tsx`로, 적용 후 자동 재검증 결과 요약 카드를 `DiagnosticVerificationSummary.tsx`로 무손실 분리해 `AutoDiagnosticsPanel.tsx`를 대폭 경량화했습니다. *(참고: BSOD 코드 조회 드로어 `BsodLookupDrawer.tsx`는 선행 분리 상태 유지)*

### 2. 정책 잠금 수동 해제 감사 이력 패널 및 불러온 리포트 연동 (`DiagnosticPolicyOverrideDrawer.tsx`, `reportBundleService.ts`, `DiagnosticIssuesAuditView.tsx`)
- **조회·필터·비우기 패널 신설**: 로컬 PC와 불러온 JSON 리포트의 정책 잠금 수동 해제·재잠금 기록을 통합 조회하고 작업/출처 필터, 검색, CSV 내보내기, 2단계 확인 비우기를 지원합니다.
- **불러온 리포트 연동**: `parsePortableReportBundle`이 `policyOverrides`를 보존·검증하도록 확장하고, 감사 뷰 항목 배지에서도 이전/리포트 해제 이력을 표시합니다.

### 3. 오프라인 하이브 CSV·HTML 내보내기 및 이력 개별 삭제·2단계 비우기 (`offlineHiveDiagnostics.ts`, `OfflineHiveAuditDrawer.tsx`)
- **CSV / HTML 내보내기 추가**: `formatHiveAuditReportCsv`(UTF-8 BOM·수식 인젝션 방어)와 `formatHiveAuditReportHtml`(HTML 이스케이프 인쇄용 리포트)을 추가해 MD/JSON과 함께 4종 포맷을 모두 지원합니다.
- **저장된 이력 관리 강화**: `deleteHiveAuditHistoryEntry`를 추가해 선택한 기준선 이력 개별 삭제와 전체 비우기 2단계 확인 절차를 제공합니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-27`, `TS-28` (4종 추가, 총 79종)**: 정책 해제 감사 이력 패널·불러온 번들 연동(`TS-27`), 오프라인 하이브 CSV/HTML 보안 내보내기·이력 개별 삭제·패널 분리 경량화(`TS-28`)를 추가하고 전체 버전을 `v0.21.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.20.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.20.0 (Offline Hive JSON Import & Comparison, Policy Override Audit Log in Reports & RecoveryTab/PreviewModal Extractions)
- **배포일**: 2026년 12월 21일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 오프라인 하이브 JSON 리포트 불러오기 및 기준선 비교 연동 (`offlineHiveDiagnostics.ts`, `OfflineHiveAuditDrawer.tsx`)
- **안전 파싱 및 기준선 변환 (`parseHiveAuditReportJson`, `hiveReportToHistoryEntry`)**: `ahbi-offline-hive-audit-v1` 래퍼와 레거시 원본 하이브 JSON을 모두 검증(10MB 크기 제한·스키마 검증)해 불러오고, 손상/타 스키마 파일을 차단합니다.
- **불러오기 · 비교 전환 UI**: `OfflineHiveAuditDrawer` 헤더에 **`JSON 불러오기`** 버튼을 추가해 기존 점검 결과가 있으면 즉시 기준선으로 비교(해결·신규·지속)하고 **`불러온 원본 보기` / `현재 결과와 비교` / `불러오기 해제`** 전환 배너를 제공합니다.

### 2. 정책 잠금 수동 해제 감사 이력 기록 및 리포트 전 포맷 표기 (`environmentContextService.ts`, `diagnosticReportFormatter.ts`, `reportBundleService.ts`, `DiagnosticIssuesAuditView.tsx`, `AutoDiagnosticsPanel.tsx`)
- **감사 이력 저장 (`ahbi_policy_override_log_v1`)**: `recordPolicyLockOverride`, `listPolicyLockOverrides`, `clearPolicyLockOverrides`를 추가해 정책 잠금 수동 해제 및 재잠금 시각을 자동 기록합니다.
- **UI · 리포트 전 포맷 연동**: 감사 뷰 배지에 해제 시각(`HH:mm`)을 표시하고, Markdown(`[POLICY OVERRIDDEN]` 및 감사 이력 섹션), HTML(`정책 수동 해제됨`), CSV(`OVERRIDDEN (timestamp)`), JSON 번들(`policyOverrides`)에 수동 해제 기록을 일괄 반영했습니다.

### 3. `AutoDiagnosticsPanel` 복구 도구 탭 · 명령 미리보기 모달 안전 분리 (`DiagnosticRecoveryTab.tsx`, `DiagnosticCommandPreviewModal.tsx`)
- 복구 도구 탭(롤백 관리자·WinPE 부트/드라이버 복구·오프라인 하이브 점검 카드 3종)을 `DiagnosticRecoveryTab.tsx`로, 명령 미리보기 및 레지스트리 `.reg` 자동 백업 확인 모달을 `DiagnosticCommandPreviewModal.tsx`로 무손실 분리했습니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-25`, `TS-26` (4종 추가, 총 75종)**: 오프라인 하이브 JSON 불러오기·스키마 검증·비교 연동(`TS-25`), 정책 수동 해제 감사 이력 전 포맷 표기 및 복구 탭·미리보기 모달 분리(`TS-26`)를 추가하고 전체 버전을 `v0.20.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.19.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.19.0 (Offline Hive History/Diff & MD/JSON Export, Confirmed Policy Lock Override & DiagnosticScopeConfigSection Extraction)
- **배포일**: 2026년 12월 21일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 오프라인 하이브 진단 이력·이전 점검 비교 Diff 및 Markdown/JSON 내보내기 (`offlineHiveDiagnostics.ts`, `OfflineHiveAuditDrawer.tsx`)
- **하이브 점검 이력 저장 (`ahbi_offline_hive_history_v1`)**: `recordHiveAuditHistory`, `listHiveAuditHistory`, `clearHiveAuditHistory`를 통해 드라이브별 점검 결과를 중복 제거 후 최대 20건 보관합니다.
- **이전 점검 대비 변화 자동 비교 (`computeHiveAuditDiff`)**: 같은 볼륨의 직전 점검 결과를 기준선으로 자동 선택해 이상 항목 증감·해결·신규·지속 건수를 표시하고 기준선 전환 및 이력 삭제를 지원합니다.
- **Markdown / JSON 리포트 내보내기 (`formatHiveAuditReportMarkdown`, `formatHiveAuditReportJson`)**: OS 정보, `ControlSet`, `reg unload` 검증 결과, `policyContext`, 하이브 파일 상태, 점검 결과, 감지된 이상 키 및 비교 Diff를 `.md`·`.json`으로 즉시 내려받습니다.

### 2. 조직 정책 잠금 항목 2단계 확인 기반 개별 수동 해제 (`DiagnosticIssuesAuditView.tsx`, `AutoDiagnosticsPanel.tsx`)
- **기본 안전 제외 유지**: 자동 선택, 전체 선택, 안전 선택은 계속 `policyLocked` 항목을 제외합니다.
- **현장 수동 해제 (`잠금 해제` → `현장 수동 해제 확인` / `다시 잠금`)**: 관리 환경에서도 현장 엔지니어가 2단계 확인을 거친 개별 항목만 선택·복구할 수 있으며, 새 스캔이나 리포트 전환/해제 시 수동 해제 목록을 자동 초기화합니다.

### 3. `AutoDiagnosticsPanel` 스캔 프로필·영역 선택 영역 안전 분리 (`DiagnosticScopeConfigSection.tsx`)
- 스캔 프로필 바 및 8대 점검 영역 체크박스·세부 항목 펼치기 UI(약 266줄)를 `src/components/diagnostics/DiagnosticScopeConfigSection.tsx`로 무손실 분리했습니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-23`, `TS-24` (4종 추가, 총 71종)**: 오프라인 하이브 이력·Diff·MD/JSON 내보내기(`TS-23`), 2단계 정책 잠금 개별 해제 및 `DiagnosticScopeConfigSection` 분리(`TS-24`)를 추가하고 전체 버전을 `v0.19.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.18.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.18.0 (Driver Backup History & 1-Click Restore, Managed-Policy Summary Badge, CSV Export & DiagnosticPresetsBar Extraction)
- **배포일**: 2026년 12월 21일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 백업된 타사 드라이버(`oem*.inf`) 이력 저장 및 원클릭 복원 (`winpeBootRecoveryService.ts`, `WinpeBootDriverDrawer.tsx`)
- **백업 이력 자동 기록 (`ahbi_driver_backups_v1`)**: 삭제 전 자동 백업이 성공하면 패키지 메타데이터(`originalFileName`, `provider`, `className`, `version`, `backupPath`, `targetDrive`)를 안전 저장소에 자동 보관합니다. (최대 50건)
- **원클릭 재설치 (`buildRestoreDriverScript`, `restoreDriverBackup`)**: 경로 탈출·명령 인젝션 검증(`sanitizeBackupDirPath`) 후 Live 환경은 `pnputil.exe /add-driver "<dir>\*.inf" /subdirs /install`, 오프라인 WinPE는 `dism.exe /Image:<drv>:\ /Add-Driver /Driver:"<dir>" /Recurse`로 즉시 재설치합니다.
- **복원 UI 섹션**: `WinpeBootDriverDrawer`에 **백업된 타사 드라이버 목록 · 원클릭 복원 (N건)** 섹션과 2단계 복원 확인, 이력 삭제, 복원 상태 표시(`복원 완료됨` / `최근 복원 실패`)를 추가했습니다.

### 2. 요약 뷰 조직 정책 배지 & CSV 진단 리포트 내보내기 (`DiagnosticResultsSummaryView.tsx`, `diagnosticReportFormatter.ts`, `windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`)
- **조직 정책 관리 배지 (`managed-policy-summary-badge`)**: AD/Intune/Entra ID 관리 환경이 감지되거나 정책 잠금 이슈가 있을 때 테넌트/도메인 라벨과 일괄 복구 자동 제외 건수를 요약 뷰에 명확히 표시합니다.
- **CSV 내보내기 (`formatDiagnosticReportCsv`)**: UTF-8 BOM(`\uFEFF`), RFC-4180 이스케이프, 엑셀 수식 인젝션 방지(`=`, `+`, `-`, `@` 접두 이스케이프)를 적용한 스프레드시트 호환 CSV 리포트 내보내기 버튼을 추가했습니다.

### 3. `AutoDiagnosticsPanel` 프리셋 영역 안전 분리 (`DiagnosticPresetsBar.tsx`)
- 원클릭 즉시 시작 프리셋 4종 및 동적 예상 소요 시간 표시 스트립을 `src/components/diagnostics/DiagnosticPresetsBar.tsx`로 무손실 분리했습니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-21`, `TS-22` (4종 추가, 총 67종)**: 드라이버 백업 경로 검증·이력 영속성·원클릭 복원 라이프사이클(`TS-21`), UTF-8 BOM CSV 이스케이프·수식 인젝션 차단·요약 뷰 정책 배지·프리셋 바 분리(`TS-22`)를 추가하고 전체 버전을 `v0.18.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.17.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.17.0 (Driver Pre-Removal Backup & Batch Cleanup, Intune/Entra ID & Offline Hive Policy Linkage, Catalog Extractions)
- **배포일**: 2026년 12월 21일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 타사 드라이버(`oem*.inf`) 삭제 전 자동 백업 및 의심 드라이버 일괄 제거 (`winpeBootRecoveryService.ts`, `WinpeBootDriverDrawer.tsx`)
- **삭제 전 안전 백업 (`buildBackupDriverScript`, `backupThirdPartyDriver`)**: 활성 OS는 `pnputil.exe /export-driver`, 오프라인 WinPE는 `Windows\INF\<inf>` 및 `FileRepository\<origBase>.inf_*`를 지정 로그 백업 디렉터리에 복사하며, 백업 옵션이 켜진 상태에서 백업이 실패하면 삭제를 자동 중단합니다.
- **일괄 선택 · 의심 전체 선택 · 진행률 UI**: 서랍 툴바에 **`삭제 전 자동 백업`**(기본 ON), **`의심 전체 선택 (N)`**, 테이블 체크박스 및 2단계 확인 **`선택 제거 (N)`** 일괄 실행(`removeThirdPartyDriversBatch`)과 진행률/백업 건수 요약을 추가했습니다.

### 2. Intune/MDM · Azure AD(Entra ID) 감지 및 오프라인 레지스트리 하이브 정책 연동 (`environmentContextService.ts`, `windowsAutoScanner.ts`, `offlineHiveDiagnostics.ts`, `OfflineHiveAuditDrawer.tsx`)
- **기업·학교 관리 PC 확장 감지 (`detectMdmOrEntraManagement`)**: 기존 AD 도메인 조인 외에 `HKLM\SOFTWARE\Microsoft\Enrollments\*`(Intune/MDM) 및 `HKLM\SYSTEM\CurrentControlSet\Control\CloudDomainJoin\JoinInfo\*`(Entra ID / Azure AD)를 실측 감지합니다.
- **오프라인 하이브 `policyContext` 연동**: 오프라인 `SOFTWARE` 하이브 감사에서 `WUServer`, `AllowTelemetry`, `Enrollments`를 함께 판독하여 관리 환경으로 판단되면 Windows Update/Defender 정책 잠금을 `info` 수준으로 완화하고 `OfflineHiveAuditDrawer`에 안내 배너를 표시합니다.

### 3. 대형 스캐너 카탈로그 추가 분리 (`bsodStopCodeCatalog.ts`, `previewProbeCatalog.ts`)
- **`windowsAutoScanner.ts` 약 1,406줄 경량화**: `BSOD_STOP_CODE_CATALOG` 및 조회 헬퍼를 `bsodStopCodeCatalog.ts`로, `PREVIEW_PROBE_SPECS` 및 프로브 메타 헬퍼를 `previewProbeCatalog.ts`로 무손실 분리하고 기존 경로에서 재내보내 호환성을 100% 유지했습니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-19`, `TS-20` (5종 추가, 총 63종)**: 드라이버 사전 백업·실패 시 삭제 중단·일괄 제거 UI(`TS-19`), Intune/MDM·Entra ID 판별·오프라인 하이브 정책 연동·카탈로그 분리 및 `49/92` 정합성(`TS-20`)을 추가하고 전체 버전을 `v0.17.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.16.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.16.0 (GPO/MDM Policy Auto-Lock & Repair Exclusion, Imported Report Auto-Comparison & Safe Module Extraction)
- **배포일**: 2026년 12월 20일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 도메인 · GPO/MDM 정책 판정 라이브 스캔 연동 및 일괄 복구 자동 제외 (`environmentContextService.ts`, `windowsAutoScanner.ts`, `scanIntelligence.ts`, `DiagnosticIssuesAuditView.tsx`, `DiagnosticResultsSummaryView.tsx`)
- **정책 플래그 실측 수집**: `update_store`(`NoAutoUpdate`, `WUServer`, `DisableWindowsUpdateAccess`)와 `security_shell`(`AllowTelemetry`, `DisableAntiSpyware`, `DisableRealtimeMonitoring`) 프로브에서 조직 정책 플래그를 수집하고 `buildFullScanReport`에서 `evaluatePolicyEnvironment` 및 `applyPolicyLocksToIssues`를 자동 실행합니다.
- **일괄 복구 자동 제외 & UI 잠금 표시**: 정책으로 잠긴 이슈는 `policyLocked: true`, `safeToBatch: false`로 전환되어 클러스터 `safeBatchIssueIds`·기본 선택·전체 선택·안전 선택에서 자동 제외되며, 상세 감사 목록에 **`정책 잠금 (자동 제외)`** 배지와 잠금 사유가 표시됩니다.

### 2. 불러온 JSON 진단 리포트 ↔ 현재 상태 자동 비교 (`reportBundleService.ts`, `ImportedReportBanner.tsx`, `AutoDiagnosticsPanel.tsx`)
- **자동 비교 기준선 변환 (`reportToBaselineEntry`)**: 현재 리포트가 열린 상태에서 타 PC 또는 이전 세션의 JSON 리포트를 불러오면 자동으로 현재 상태와 비교(건강도 변화·해소·신규·지속)하여 요약 뷰에 표시합니다.
- **전용 전환 배너 (`ImportedReportBanner`)**: **`불러온 리포트만 보기` ↔ `현재 상태와 비교`** 및 **`닫기`** 버튼을 제공하여 기존 진단 결과를 잃지 않고 비교·열람할 수 있습니다.

### 3. 대형 모듈 안전 분리 (`diagnosticReportFormatter.ts`, `ImportedReportBanner.tsx`)
- **`windowsAutoScanner.ts` 리포트 포매터 분리**: Markdown/HTML/JSON 리포트 생성 로직(약 390줄)을 `diagnosticReportFormatter.ts`로 추출하고 기존 경로에서 재내보내어 호환성을 100% 유지했습니다. (HTML/Markdown 내보내기에도 `[POLICY LOCKED]` 표기 추가)

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-17`, `TS-18` (4종 추가, 총 58종)**: 도메인/GPO/MDM 정책 자동 잠금·일괄 복구 제외·리포트 표기(`TS-17`), 불러온 리포트 자동 비교 Diff 및 분리 모듈 구성 검증(`TS-18`)을 추가하고 전체 버전을 `v0.16.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.15.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.15.0 (BSOD-to-Driver Suspect Matching, Portable JSON Report Bundle Import/Export & GPO/MDM Policy Evaluator)
- **배포일**: 2026년 12월 20일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. BSOD · 크래시 ↔ 타사 `oem*.inf` 드라이버 자동 매칭 및 의심 강조 (`winpeBootRecoveryService.ts`, `WinpeBootDriverDrawer.tsx`, `AutoDiagnosticsPanel.tsx`)
- **의심 드라이버 자동 상관분석 (`extractBsodSuspectKeywords`, `matchSuspectDrivers`)**: 스캔 리포트의 BSOD 이벤트(`code`/`symbol`/`source`/`parameters`/`dumpFile`) 및 드라이버·미니필터 이슈에서 직접 언급된 `*.sys`/`*.inf`와 GPU(`0x116`/`0x119`·`nvlddmkm`/`amdkmd`/`igdkmd`), 안티치트(`vgk`/`EasyAntiCheat`/`BattlEye`), 네트워크 IRQL(`0xD1`), 부팅 컨트롤러(`0x7B`), 전원 지연(`0x9F`) 시그니처를 타사 `oem*.inf` 목록과 자동 대조합니다.
- **상단 우선 정렬 · 강조 · 필터 토글**: 일치하는 의심 드라이버는 목록 최상단에 우선 정렬되고 원인 라벨과 함께 강조 표시되며, **`BSOD 의심만 (N)`** 필터 버튼으로 즉시 추려 제거할 수 있습니다.

### 2. 이동식 진단 리포트 번들(JSON) 내보내기 · 불러오기 신설 (`reportBundleService.ts`, `AutoDiagnosticsPanel.tsx`)
- **표준 스키마 번들 (`ahbi_barofix_report_v1`)**: `CURRENT_APP_VERSION`(SSoT)과 `exportedAt`, 비교 Diff를 포함한 이동식 JSON 번들로 내보내며, **리포트 불러오기** 버튼으로 다른 PC 또는 WinPE 세션에서 추출한 `.json` 리포트를 즉시 앱 내 요약·상세 뷰에 열 수 있습니다.
- **엄격한 스키마/용량 검증 (`parsePortableReportBundle`)**: 빈 파일, 10MB 초과, 잘못된 JSON, 타 스키마를 안전하게 거절하고 레거시 형식 호환·점수 클램핑(`0~100`)을 보장합니다.

### 3. 기업 도메인 · GPO/MDM 관리 정책 환경 판정기 (`environmentContextService.ts`)
- **`evaluatePolicyEnvironment`**: 도메인 조인/MDM 관리 PC에서 WSUS·Intune 정책으로 잠긴 Windows Update, `AllowTelemetry` 제한, 기업 Defender 정책을 무단 손상과 구분해 `managed_policy` 설명 노트로 안내합니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-15`, `TS-16` (4종 추가, 총 54종)**: BSOD-드라이버 직접/시그니처 매칭 및 UI 연동(`TS-15`), 이동식 JSON 번들 내보내기/불러오기 검증 및 GPO/MDM 정책 판정(`TS-16`)을 추가하고 전체 버전을 `v0.15.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.14.2 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.14.2 (Multi-Disk WinPE ESP Targeting, Rollback Integrity Verification, Drawer Safety & i18n Hardening)
- **배포일**: 2026년 12월 20일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 다중 디스크 WinPE ESP 오선택 방지 · UEFI/드라이버 오류 전파 보강 (`winpeBootRecoveryService.ts`)
- **OS 디스크 ESP 우선 매칭**: WinPE USB 부팅 등 다중 GPT 디스크 환경에서 다른 디스크(USB)의 EFI 파티션을 먼저 잡지 않도록 `Get-Partition -DriveLetter $drv`의 `DiskNumber`와 동일한 ESP를 우선 선택하고, 없을 때만 타 디스크로 폴백합니다.
- **UEFI ESP 누락 명시적 실패 & 실제 로그 전파**: `UEFI` 모드에서 ESP를 찾지 못하면 `bcdboot`를 맹목 실행하지 않고 즉시 실패를 반환하며, `rebuildEfiAndBcd`·`removeThirdPartyDriver` 실패 시 `parsed.outputLog` 원문을 그대로 표시합니다. `enumerateThirdPartyDrivers` 실패 시 빈 목록으로 은폐하지 않고 예외를 전파합니다.

### 2. 백업·원클릭 롤백 무결성 및 오작동 방어 (`rollbackService.ts`, `RollbackManagerDrawer.tsx`, `AutoDiagnosticsPanel.tsx`)
- **`.reg` 내보내기 실측 검증 & 서비스 복원 추적**: `reg.exe export`의 `$LASTEXITCODE -eq 0` 및 파일 크기(`> 0`)를 확인하고, 서비스 복원 시 `try/catch`(`-ErrorAction Stop`)로 실제 성공 건수만 집계합니다.
- **실패/메타데이터 전용 스냅샷 오표시 차단**: 복원 가능한 `.reg`/라이브 서비스가 없는 오프라인 메타데이터 전용 스냅샷은 롤백을 거부하며, 실패 시 `rolledBackAt`을 찍지 않고 `lastRollbackFailed`와 `backupError`를 정확히 표시합니다.
- **전체 삭제 2단계 확인 & 실행 중 예외 방어**: `RollbackManagerDrawer`의 **전체 삭제**에 확인/취소 2단계를 추가하고, `AutoDiagnosticsPanel`의 사전 스냅샷 호출을 `try/catch`로 감싸 백업 예외 시 적용 상태가 멈추지 않도록 보강했습니다.

### 3. WinPE 서랍 비동기 격리 · 요약 뷰 영문 현지화 (`WinpeBootDriverDrawer.tsx`, `DiagnosticResultsSummaryView.tsx`)
- **독립 결과 로딩 (`Promise.allSettled`) 및 접근성**: 드라이버 조회가 실패해도 EFI/BCD 감사 결과가 유지되도록 분리하고, 재구축 후 재검사에도 `requestIdRef` 가드를 적용했으며 작업 중 펌웨어 선택창 잠금과 검색창 `aria-label`을 추가했습니다.
- **영문 UI 문자열·키 정합화**: 요약 뷰의 `VPN/가상 어댑터`·비교 기준 `건` 표기를 영문 모드에 맞게 현지화하고 텔레메트리 항목 React 키를 안정화했습니다.

### 4. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-13-3`, `TS-14-5` 추가 (총 50종)**: `.reg` 종료코드/크기 검증, 서비스 `try/catch` 복원, 오프라인 전용 스냅샷 거부, `confirmClearAll`, 다중 디스크 ESP 매칭, UEFI ESP 누락 차단, `Promise.allSettled` 및 영문 현지화를 검증합니다.

---

# 🛠 AhBi_BaroFix v0.14.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.14.1 (PowerShell 5.1 Boot Script Syntax Fix, Drawer Safety/Theme/A11y Hardening & Accurate PnP Telemetry)
- **배포일**: 2026년 12월 20일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. WinPE EFI/BCD PowerShell 5.1 구문 오류 및 종료 코드 판별 수정 (`winpeBootRecoveryService.ts`)
- **변수-콜론 보간 구문 수정**: PowerShell 5.1에서 치명적 파서 오류를 유발하는 `"$drv:\..."`, `"$espLetter:\..."` 7개소를 `"$($drv):\..."`, `"$($espLetter):\..."` 형식으로 전수 교정했습니다.
- **독립 종료 코드 판별 (`$bcdExit`, `$bsExit`)**: `buildEfiBcdRebuildScript`에서 `bootsect.exe` 종료 코드가 `bcdboot.exe` 실패를 가리거나 `UEFI`/`ALL` 재구축 성공을 오판하지 않도록 `$bcdExit`와 `$bsExit`를 분리 검증합니다.

### 2. 롤백·WinPE 복구 서랍 안정성·테마·접근성 보강 (`RollbackManagerDrawer.tsx`, `WinpeBootDriverDrawer.tsx`, `DiagnosticIssuesAuditView.tsx`, `AutoDiagnosticsPanel.tsx`)
- **안전 저장소 조회 (`RollbackManagerDrawer`)**: 보호되지 않은 `localStorage.getItem` + `JSON.parse` 직접 호출을 `listRollbackSnapshots()`로 교체하고, 열기 시 상태 초기화·최신 스냅샷 자동 펼침을 추가했습니다.
- **명시적 `isLight` 테마 & 모달 접근성**: 두 서랍 컴포넌트와 `DiagnosticIssuesAuditView` 경계선에 명시적 `isLight` 스타일 분기를 적용하고 `role="dialog"`, `aria-modal="true"`, `z-[99980]`, 배경 클릭 닫기(작업 중 차단), `Escape` 키 닫기를 추가했습니다.
- **비동기 경합 방어 (`WinpeBootDriverDrawer`)**: `loadAuditAndDrivers()`에 `requestIdRef` 오래된 응답 차단과 예외 안내를 추가하고, 작업 진행 중(`isMutating`) 재확인/닫기/제거 버튼 중복 실행을 차단했습니다.

### 3. 임시 USB · 수동 사용중지 PnP 집계 정교화 (`windowsAutoScanner.ts`)
- **실제 장치별 집계 전파**: `buildFullScanReport`에서 `disabledPnpCount`를 `0`으로 고정하거나 요약 노트 수로 세던 문제를 수정해 `DomainScanResult`의 `envTransientPnpCount`·`envDisabledPnpCount` 실제 장치 개수를 합산하도록 개선했습니다.

### 4. 회귀 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-14-4` 추가 및 `TS-12-4` 확장 (총 48종)**: PS 5.1 변수-콜론 안전 보간·독립 `$bcdExit`/`$bsExit` 검증, 서랍 안전 저장소·`isLight`·`role="dialog"`·`requestIdRef` 검증 및 `transientPnpCount`/`disabledPnpCount` 동시 집계를 단위 테스트로 고정했습니다.

---

# 🛠 AhBi_BaroFix v0.14.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.14.0 (Environment-Aware Diagnostics, Pre-Batch Rollback, WinPE EFI/BCD & Driver Removal, Summary-First Modular UI)
- **배포일**: 2026년 12월 19일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 사용자 PC 환경 맞춤 진단 & 오진 방지 필터 (`environmentContextService.ts`, `windowsAutoScanner.ts`)
- **타사 백신·방화벽 자동 인지 (`detectKnownThirdPartyAvFromList`, `detectKnownThirdPartyFwFromList`, `evaluateSecurityEnvironment`)**: `root\SecurityCenter2`(`AntiVirusProduct`, `FirewallProduct`) 및 실행 중인 보안 서비스를 조회해 `AhnLab V3`, `ALYac`, `Kaspersky`, `Bitdefender`, `ESET`, `Norton`, `Avast`, `AVG`, `McAfee`, `Trend Micro`, `Malwarebytes`, `Sophos`, `CrowdStrike`, `SentinelOne` 등이 활성화된 경우 `WinDefend`/`mpssvc` 중지·대기 및 방화벽 프로필 비활성 경고를 치명 오류로 오진하지 않고 정상 환경으로 설명·제외합니다.
- **임시 USB · 사용자 사용중지 · 가상 어댑터 분리 (`classifyPnpFaultDevices`, `filterVirtualVpnAdapterNames`)**: `Code 45`(미연결)·`!Present`·`Code 21/47`(안전 제거/인식 중)·외장 USB/블루투스 주변장치, 사용자 수동 비활성화(`Code 22`), VPN/가상화 어댑터를 시스템 핵심 하드웨어 드라이버 오류와 분리 집계해 불필요한 PnP 복구를 방지합니다.
- **환경 컨텍스트 요약 및 리포트 반영**: 스캔 결과(`report.environmentContext`)와 Markdown/HTML 리포트에 **PC 환경 맞춤 판정 적용됨** 항목 및 오진 방지 사유(`suppressedNotes`)를 자동 수록합니다.

### 2. 일괄 복구 전 자동 백업 & 앱 내 원클릭 롤백 (`rollbackService.ts`, `RollbackManagerDrawer.tsx`)
- **사전 자동 스냅샷 (`capturePreBatchRollbackSnapshot`)**: 일괄 복구 또는 레지스트리 변경 항목 실행 전 영향받는 정적 레지스트리 키(`.reg export`)와 관련 서비스의 시작 유형(`StartMode`)·상태(`Status`)를 자동 백업해 로컬 스냅샷 이력에 저장합니다.
- **앱 내 원클릭 롤백 및 시스템 복원 연동 (`executeOneClickRollback`, `launchWindowsSystemRestoreUi`)**: `RollbackManagerDrawer` 서랍 UI에서 백업된 레지스트리·서비스 내역을 확인하고 확인 절차 후 **원클릭 롤백**(`reg import` + `Set-Service`)·스냅샷 삭제·`rstrui.exe` 실행을 바로 수행합니다. 모든 경로/키/서비스명에는 경로 탈출(`..`) 및 인젝션 차단 검증(`sanitizeRegFilePath`, `sanitizeRegKeyPath`, `sanitizeServiceName`)을 적용했습니다.

### 3. WinPE · 오프라인 EFI/BCD 부트로더 자동 재구축 & 타사 드라이버 제거 (`winpeBootRecoveryService.ts`, `WinpeBootDriverDrawer.tsx`)
- **EFI ESP · BCD 감사 및 자동 재구축 (`auditEfiAndBcd`, `rebuildEfiAndBcd`)**: GPT EFI 시스템 파티션(`{c12a7328-f81f-11d2-ba4b-00a0c93bc93b}`)을 임시 마운트(`try/finally` 안전 해제)해 `BCD` 백업 후 `UEFI` / `BIOS` / `ALL` 모드로 `bcdboot`, `bootsect`, `recoveryenabled Yes` 복구를 자동 실행합니다.
- **타사 `oem*.inf` 드라이버 열거·안전 제거 (`enumerateThirdPartyDrivers`, `removeThirdPartyDriver`)**: 다국어(한글/영문) `dism /Image:<drive>:\ /Get-Drivers`(오프라인) 및 `pnputil /enum-drivers`(실시간) 출력을 파싱해 검색·제거 UI를 제공하며, 엄격한 정규식(`/^oem\d+\.inf$/i`) 검증으로 OS 기본 드라이버·악성 인자를 차단합니다.

### 4. 요약 우선 뷰 전환 & 대형 진단 패널 모듈 분리 (`AutoDiagnosticsPanel.tsx`, `src/components/diagnostics/*`)
- **3단 결과 뷰 전환(`summary` / `details` / `recovery`)**: 스캔 완료 시 기본으로 **`요약 (기본)`** 뷰(`DiagnosticResultsSummaryView`)를 표시해 핵심 점수·PC 환경 맞춤 필터·근본 원인 클러스터·일괄 복구 CTA를 우선 제시하고, 필요 시 **`상세 문제 · 8대 영역`**(`DiagnosticIssuesAuditView`)과 **`백업 롤백 · WinPE 복구`** 서랍으로 즉시 전환할 수 있게 개편했습니다.
- **대형 모듈 구조 분리**: `AutoDiagnosticsPanel.tsx`에서 `DiagnosticResultsSummaryView.tsx`, `DiagnosticIssuesAuditView.tsx`, `ScanHistoryDrawer.tsx`, `BsodLookupDrawer.tsx`, `RollbackManagerDrawer.tsx`, `WinpeBootDriverDrawer.tsx` 6개 전용 컴포넌트를 분리해 유지보수성과 가독성을 개선했습니다.

### 5. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-12`~`TS-14` (9종 단위 테스트, 총 47종) 추가**: 환경 맞춤 타사 백신/방화벽·임시 USB 분류(`TS-12`), 일괄 복구 전 자동 백업·원클릭 롤백·인젝션 차단(`TS-13`), WinPE EFI/BCD 감사·재구축·`oem*.inf` 드라이버 검증·다국어 파싱 및 요약 우선 모듈화 회귀(`TS-14`)를 추가하고 전체 문서를 `v0.14.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.13.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.13.0 (Post-Reboot Startup Error Collection Popup & Live Telemetry Tracking)
- **배포일**: 2026년 12월 17일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 재부팅 직후 시작 시 "앱 오류 수집 중" 전용 팝업 창 신설 (`PostRebootCollectionModal.tsx`, `ModalRenderer.tsx`, `App.tsx`, `useAppStore.ts`, `useModalStore.ts`)
- **부팅 즉시 팝업 노출 (`getStartupPostRebootCandidate`)**: 오류 처리 후 자동 재부팅(`--resume-after-reboot` / `?resumeReboot=1` / `__TAURI_RESUME_REBOOT__` 또는 `rebooting` 상태)으로 앱이 시작될 때 `bootstrapSystemEnv()` 완료를 기다리지 않고 첫 부팅 단계부터 **`POST_REBOOT_COLLECTION` 전용 팝업 창**을 즉시 띄워 앱이 Windows 오류 데이터를 준비·수집 중임을 사용자에게 명확히 알립니다.
- **디스크 복귀 세션 유실 방어 (`createFallbackPostRebootResumeSession`)**: `--resume-after-reboot` 인자로 자동 실행되었으나 `reboot_resume.json`이 누락·손상된 경우에도 폴백 복귀 세션을 즉시 구성해 수집 팝업과 사후 자동 검증이 멈추지 않고 이어지도록 보강했습니다.
- **실시간 4단계 진행률 · 8대 영역 수집 현황 · 백그라운드 숨기기 (`ExtraTab.tsx`, `AutoDiagnosticsPanel.tsx`)**:
  - `부팅 복귀` ➔ `안정화·후속 복구`(부팅 안정화 카운트다운 + **대기 건너뛰고 바로 오류 수집** 버튼, `ahbi-skip-stabilize-wait` 이벤트 연동) ➔ `앱 오류 수집`(8대 영역별 `대기/수집 중/완료` 상태 및 실시간 발견 이슈 수) ➔ `결과 확정`(재부팅 전·후 이슈/해소 건수/과거 노이즈 제외/건강 점수 비교 요약)까지 라이브 텔레메트리를 표시합니다.
  - 수집 진행 중에는 **창 숨기기 (백그라운드 계속)** 버튼으로 창을 닫아도 백그라운드 수집을 중단하지 않으며, 상단 복귀 카드의 **오류 수집 현황 창 보기** 버튼으로 언제든 팝업을 다시 열 수 있습니다.

### 2. 단위 테스트 확장 (`tests/core.unit.test.ts`, `docs/TEST_SCENARIOS.md`)
- **`TS-10` (2종 단위 테스트, 총 36종) 추가**: 재부팅 직후 부팅 동기 감지·폴백 세션 생성(`TS-10-1`)과 `PostRebootCollectionModal` 정적 번들링·수집 단계 상태 전이(`TS-10-2`)를 검증하며 전체 문서(`USER_GUIDE.md`, `INDEX.md`, `GOOGLE_BLOG_POST.md`)를 `v0.13.0`으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.12.6 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.12.6 (REBOOT_GUIDANCE Static Modal Bundling & RebootResumeSession Normalization Fix)
- **배포일**: 2026년 12월 17일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. `모달 모듈 로딩 중 오류 발생: REBOOT_GUIDANCE` 해결 (`ModalRenderer.tsx`, `RebootGuidanceModal.tsx`, `rebootResumeService.ts`, `RebootToast.tsx`)
- **핵심 셸 모달 정적 번들링 전환 (`ModalRenderer.tsx`)**: 재부팅 안내(`RebootGuidanceModal`), 도움말 상세(`HelpDetailModal`), 업데이트(`GitHubUpdateModal`), 위저드 가이드(`WizardGuideModal`)를 `React.lazy` 비동기 청크 대신 정적 import로 전환해, 빌드·리로드 간 청크 해시 불일치 또는 오프라인/WinPE WebView 환경에서 발생하던 동적 모듈 로드 실패를 원천 차단했습니다.
- **재부팅 복귀 세션 방어 정규화 (`rebootResumeService.ts`, `RebootGuidanceModal.tsx`, `RebootToast.tsx`)**: `normalizeRebootResumeSession()`을 도입해 `localStorage`·디스크(`reboot_resume.json`)·매개변수 세션에서 `completedFixes`, `remainingIssues`, `beforeIssues`, `selectedDomains`, `targetDrive`가 누락된 경우에도 `TypeError` 없이 안전하게 복원되며, `TS-09-7` 회귀 단위 테스트(총 34종)를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.12.5 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.12.5 (WinPE Native CMD Offline Auto-Scan Engine, Writable Temp Probing & Probe Failure Guard)
- **배포일**: 2026년 12월 17일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. WinPE 환경 자동 스캔 즉시 종료 및 거짓 "모두 정상" 표시 결함 수정 (`main.js`, `lib.rs`, `systemApi.ts`, `systemBootstrapper.ts`, `windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`)
- **Electron 쓰기 가능 Temp 디렉터리 실측 검증 (`main.js`)**: `isWritableDir()` 실측 쓰기/삭제 테스트를 도입해 읽기 전용 부팅 매체(`cdrom`·보호된 경로)에서 `getTempPath()`가 즉시 실패하던 문제를 해소하고 `X:\Windows\Temp`·`X:\Temp`·`B:\Temp` 등 쓰기 가능한 RAMDisk Temp를 자동 생성/선택하도록 보강했습니다.
- **Tauri 네이티브 `run_cmd` 커맨드 신설 (`src-tauri/src/lib.rs`, `systemApi.ts`)**: `systemApi.runCmd()`가 내부적으로 `run_powershell`에 의존하던 구조를 분리해 Rust 측에서 `cmd.exe /d /s /c "chcp 65001 >nul & ..."`를 직접 실행하는 `run_cmd` 네이티브 커맨드를 구현했습니다.
- **WinPE 무(無)-PowerShell CMD 다중 드라이브 탐색 (`systemBootstrapper.ts`)**: `detectWinDrivesViaCmd()`를 추가해 `C:`–`Z:` 파티션에서 `\Windows\System32` 및 `config\SYSTEM`·`SOFTWARE` 하이브를 직접 검색하고, `reg.exe load/query/unload`로 실제 OS 볼륨(`D:`, `E:` 등)과 `ProductName`/`DisplayVersion`/`CurrentBuild`를 자동 식별하도록 수정했습니다.
- **WinPE CMD 네이티브 8대 영역 오프라인 스캔 엔진 (`windowsAutoScanner.ts`)**: PowerShell 미탑재 WinPE(`hasPowerShell=false`) 또는 PowerShell 실패 시 빈 결과를 반환하던 대신, CMD 네이티브 오프라인 진단(`fetchSystemTelemetryOfflineWinPECmd`, `scanDomainOfflineWinPECmd`)으로 `pending.xml`, `SoftwareDistribution`, `CBS.log`/`Panther`, `SYSTEM`/`SOFTWARE` 하이브 마운트 점검, `wevtutil` BSOD Stop 코드, `setupapi.dev.log`, `DISM /Image:`, `bcdedit /store`, `manage-bde`, `ProfileList\*.bak`, `Defender`/`UAC`/`Winlogon`을 실제 진단합니다.
- **조기 클릭 부트스트랩 대기 & 프로브 실패 명시 경고 (`windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`)**: 앱 부팅 직후 부트스트랩 완료 전 **윈도우 자동 스캔 시작**을 클릭해도 Live 모드로 오진입하지 않도록 `bootstrapSystemEnv()` 완료를 선대기하고, Live 8개 도메인 실패 시 `chk_live_probe_status` 및 오선택 드라이브(`WIN_EXISTS=NO`) 시 `chk_winpe_target_missing`·`winpe_no_os_on_drive_*`를 기록하며, `summarizeProbeFailures()` 기반으로 전 영역/일부 프로브 실패 시 UI 배너·결과 카드에 빨간 오류/주의 경고를 명확히 표출합니다.

### 2. WinPE 회귀 단위 테스트 시나리오 확장 (`docs/TEST_SCENARIOS.md`, `tests/core.unit.test.ts`)
- **`TS-09` (6종 단위 테스트, 총 33종) 추가**: `hasPowerShell=false` WinPE CMD 스캔, PowerShell `ENOENT`→CMD 자동 폴백, 오선택 대상 드라이브 감지, PS+CMD 전면 실패 시 `allProbesFailed` 가드, CMD 다중 드라이브 탐색(`detectWinDrivesViaCmd`), `main.js`/`lib.rs` 브리지 회귀를 `npm test`로 검증합니다.

---

# 🛠 AhBi_BaroFix v0.12.4 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.12.4 (Deep Self-Audit Runtime/Security Hardening, Scanner Probe Parity & Automated Unit Test Suite)
- **배포일**: 2026년 12월 17일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 심층 자가 점검(Self-Reflection Audit) 코드·보안·런타임 오류 7종 수정
- **Electron / PowerShell IPC 입력 검증·인젝션 방어 (`main.js`, `powerShellCommands.ts`)**: `save-file` 핸들러에 `path.basename` 및 `.`/`..` 경로 탈출 차단 가드를 추가하고, `execute-system-action`·`getPowerShellCommandForAction` 내 미보호 `payload.*` 참조 전수 제거(`safePayload`), GUID·`HH:mm`·ISO 날짜·정수 범위 클램핑 및 PowerShell 문자열 이스케이프(`escapePsString`)를 전수 적용했습니다.
- **Tauri 데스크톱 파일·경로 처리 보강 (`src-tauri/src/lib.rs`)**: `get_path("exe")` 반환 시 Windows Verbatim 접두사(`\\?\`)를 `clean_win_path`로 정화하고, `save_file` 파일명 순수 이름 추출·경로 탈출 차단 및 문서 폴더 미탐지 시 `C:\AhBiYout_Data` 폴백을 추가했습니다.
- **부트스트래퍼 · WinPE 대화상자 결함 수정 (`systemBootstrapper.ts`, `winpeDialog.ts`)**: CMD 폴백 `EditionID` 정규식의 이중 이스케이프(`\s+` 복원) 결함을 수정하고, WinPE 파일 탐색기의 잘못된 `focus` 속성을 `autofocus`로 교정하며 파일 필터 명칭/확장자에 `escapeHtml`을 적용했습니다.
- **기준선 디스크 병합 & 도메인 격리 (`remediationBaselineService.ts`)**: `hydrateRemediationBaselineFromDisk()`에서 `fixCutoffs` 키가 `maxIso`로 병합되도록 보완하고, `getEffectiveDomainEventCutoff()`가 전역 `lastRebootResumedAt`을 섞어 무관한 도메인 이벤트를 가리던 문제를 도메인별 컷오프로 격리했습니다.
- **자동 스캔 빠른/심층 게이트 및 동적 `$sysDrv` 정합화 (`windowsAutoScanner.ts`)**: `LiveKernelReports`(`chk_livekernel_dumps`)와 `NTFS Dirty`(`chk_ntfs_dirty_bit`)를 `depth === 'deep'` 전용으로 정렬해 빠른(49)·심층(92) 명세와 100% 일치시키고, 하드코딩된 `C:\hiberfil.sys` 경로를 동적 `$sysDrv` 기반으로 교정했습니다.

### 2. 테스트 시나리오 작성 및 자동 단위 테스트 스위트 구축 (`docs/TEST_SCENARIOS.md`, `tests/core.unit.test.ts`, `npm test`)
- **테스트 시나리오 8대 스위트(`TS-01`~`TS-08`, 27개 단위 테스트) 신설**: `powerShellCommands`, `remediationBaselineService`, `windowsAutoScanner`, `scanIntelligence`, `gitHubUpdaterService`, `fixCommandCatalog`, `systemBootstrapper` 및 Electron/Tauri/WinPE 회귀 보안 항목을 `esbuild` + Node.js `node:test` 기반 `npm test`로 자동 검증합니다.

---

# 🛠 AhBi_BaroFix v0.12.3 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.12.3 (Adaptive Post-Reboot Windows Boot Stabilization Wait, Immediate Skip UI & Non-Reboot Settle Delay)
- **배포일**: 2026년 12월 17일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 재부팅 후 부팅 경과 시간 · `TrustedInstaller` 기반 가변 안정화 대기 (`rebootResumeService.ts`, `AutoDiagnosticsPanel.tsx`)
- **`probePostRebootStabilizationNeed()` 도입**: 재부팅 복귀 직후 무조건 고정 시간을 기다리지 않고, `Win32_OperatingSystem.LastBootUpTime` 기준 Windows 부팅 경과 시간과 `TrustedInstaller` 서비스 활성 여부를 실시간 조회해 필요한 시간만 가변 대기합니다(부팅 `35초` 미만 시 `5~18초` 자동 산출, `TrustedInstaller` 실행 중이면 최소 `10~18초` 확보, 이미 충분히 부팅 완료 시 `0초` 즉시 진행).
- **실시간 카운트다운 및 `바로 재검증 시작` 건너뛰기 UI**: 안정화 대기 중 부팅 경과 시간, `TrustedInstaller` 상태, 다음 단계와 진행 바를 표시하며 사용자가 원할 때 언제든 **대기 건너뛰고 바로 시작 / 바로 재검증 시작** 버튼으로 즉시 이어서 실행할 수 있습니다(전역 클릭 차단 없이 즉시 응답).
- **기준선 재계산 및 즉시 재검증 2초 안정화 반영**: 재부팅 안정화 대기 및 잔여 복구 완료 직후 `recordPostRebootBaselineCutoff()`을 최신 시각으로 갱신해 부팅 안정화 과정의 일시적 서비스 로그 노이즈를 차단(사전 `bsod_driver` 기준선 보존)하고, 비재부팅 즉시 재검증 전에도 `2초` 서비스·레지스트리 반영 대기 후 스캔을 시작합니다.

---

# 🛠 AhBi_BaroFix v0.12.2 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.12.2 (8-Domain Scope Description Refresh, Expandable Per-Domain Probe Viewer & Fast DISM/WMI Skip Toggle)
- **배포일**: 2026년 12월 16일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 점검 대상 8대 영역 설명 최신화 · 세부 항목 펼치기 UI (`windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`)
- **영역 카드 설명(`SCAN_DOMAINS_META`) 전면 동기화**: `v0.11.0~v0.12.0`에 추가된 `CBS/Panther`, 최근 KB, EFI 공간, `TCP` 자동 튜닝, `fltMC` 미니필터, GPU·SetupAPI, 임시 프로필(`.bak`), `SSD` 수명/온도·`NTFS Dirty`, `BCD/WinRE`·복원지점, `powercfg` 절전 방해, `PrintService` 오류 로그, `Defender` 위험 예외·방화벽 프로필·`SecureBoot/TPM/VBS`·예약 작업 항목을 8개 영역 요약 설명에 반영했습니다.
- **영역별 세부 항목 아코디언(`getDomainProbeSpecs`) 추가**: 8대 영역을 무리하게 쪼개지 않고도 각 영역 카드의 **항목 보기 / 접기** 버튼 및 상단의 **세부 항목 펼치기 / 접기** 일괄 토글을 통해 현재 깊이(`빠른 점검`/`심층`)에서 실제 수행될 세부 점검 목록과 개수를 바로 확인할 수 있습니다.

### 2. 심층 스캔 고속 옵션 — `DISM·WMI 고속 제외` 토글 (`windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`)
- **`skipHeavyChecks` 실행 분기 및 시간 예측 연동**: 심층 스캔 시 소요 시간이 큰 `DISM /CheckHealth` 및 `winmgmt /verifyrepository` 검사를 선택적으로 건너뛰어(`DISM·WMI 고속 제외`), 나머지 90개 심층 프로브(BSOD·EFI/BCD·드라이버·로그·보안 등)만 빠르게 점검할 수 있도록 Live·오프라인(WinPE)·예상 소요 시간 산출(`estimateScanDurationRange`)과 항목 수 집계를 연동했습니다.

---

# 🛠 AhBi_BaroFix v0.12.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.12.1 (Self-Audit Regex Hardening, WinPE Offline Catalog Parity 27종, Clustering & Hive Unload Fix)
- **배포일**: 2026년 12월 16일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. PowerShell 5.1 정규식 백슬래시 이스케이프 전수 감사·수정 (`windowsAutoScanner.ts`, `powerShellCommands.ts`)
- **JS 템플릿 리터럴 내 단일 이스케이프 누락 43개소 일괄 복원**: `windowsAutoScanner.ts`의 Live/오프라인 스캔 스크립트 전반에서 JS 문자열 단계에 소실되던 `\s`, `\d`, `\S`, `\.`, `\(`, `\)`, `\[`, `\r`, `\n` 토큰을 `\\`로 정상화했습니다.
  - `Win32_Processor.Name` 공백 정리(`-replace '\s+'`가 CPU 모델명 영문 `'s'`를 삭제하던 오류), `manage-bde` BitLocker 보호/잠금 상태, `WindowsUpdateClient`/`w32tm`/`CBS.log`, `netsh int tcp show global` Auto-Tuning, `BugCheck 1001`/`.dmp`/`LiveKernelEvent`, `bcdedit` 플래그·`setupapi.dev.log`·`fltMC` 미니필터, `Application` 충돌 이벤트 파싱을 모두 정상화했습니다.
  - `powercfg /lastwake`·`/requests`의 잘못된 미완성 정규식(`^\["`)과 Defender `ExclusionPath` 광범위 경로 정규식(`\?`, `\u`, `\w`, `\a`, `\t` 구문 예외로 탐지 실패)을 수정했으며, 오프라인 `BCD` ESP 탐색 시 `[System.IO.File]::Exists`로 `\\?\Volume{...}\` 경로 호환성을 보강하고, 오프라인 `Winlogon\Shell` 빈 값·누락 탐지를 추가했습니다.
- **전원 관리 옵션 파싱 정확도 개선 (`powerShellCommands.ts`)**: `get-power-plans`의 `powercfg /l` GUID·플랜명 정규식(`\\s+\\((.*?)\\)`)과 `get-startup-apps`의 `StartupApproved\\Run` 경로 이스케이프를 수정했습니다.

### 2. WinPE 오프라인 복구 27종 완비 · 클러스터링 · 하이브 언로드 보강 (`fixCommandCatalog.ts`, `scanIntelligence.ts`, `offlineHiveDiagnostics.ts`)
- **오프라인 복구 지원 카탈로그 확장 (`OFFLINE_SUPPORTED_FIX_KEYS` 24종 → 27종)**: `fixWinRE`(오프라인 BCD 또는 EFI ESP 스토어 `recoveryenabled Yes` 복구), `fixPnP`(오프라인 `SYSTEM` 하이브 `PlugPlay` `Start=2` 활성화 및 `INFCACHE.1` 캐시 정리), `defenderScan`(오프라인 `SOFTWARE` 하이브 위험 예외 경로·비활성 정책 정리 및 `MpCmdRun.exe` 오프라인 검사)을 WinPE/멀티부팅 오프라인 경로에 정식 추가했습니다.
- **근본 원인 클러스터 오분류 해소 (`scanIntelligence.ts`)**: 광범위하던 `profile` 매칭을 `net_profile` 기준으로 좁혀 방화벽 프로필 비활성(`sec_firewall_profile_disabled`)·임시 프로필(`.bak`) 오류가 `network_dns` 그룹으로 오분류되던 현상을 수정하고, GPU/덤프 정리 키(`fixDisplayCache`, `clearCrashDumps`)의 클러스터 소속을 정합화했습니다.
- **하이브 안전 언로드 & 동적 `ControlSet` 보강 (`offlineHiveDiagnostics.ts`)**: `SAM` 파일 점검 시 단발성 `reg.exe unload` 대신 `[gc]::Collect()`·3회 재시도 검증 `Invoke-VerifiedHiveUnload`를 적용하고, Live 환경 `repairSystemSelect`가 `1` 고정 대신 실제 존재하는 `ControlSet001..003` 번호를 동적으로 선택하도록 보강했습니다.

### 3. 공식 문서·프로브 집계·버전 체계 정합성 일원화 (`docs/*`, `README.md`)
- `README.md`, `docs/INDEX.md`, `docs/USER_GUIDE.md`, `docs/GOOGLE_BLOG_POST.md`, `docs/PATCH_NOTES.md` 전반의 점검 프로브 수(심층 92개 / 빠른 점검 49개), 오프라인 복구 지원 수(27종), 확장 텔레메트리 및 `v0.10.1`~`v0.12.1` 패치 이력을 최신 코드 기준으로 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.12.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.12.0 (CPU/GPU/KB/UBR Telemetry, BCD/EFI/Profile/Minifilter/Firewall Deep Probes & WinPE Offline Extensions)
- **배포일**: 2026년 12월 16일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. CPU · GPU · OS DisplayVersion/UBR · KB · 복원 지점 텔레메트리 확장 (`windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`)
- **Live 및 WinPE/오프라인 텔레메트리 보강**: `Win32_Processor`(CPU 모델), `Win32_VideoController`(GPU 모델), `DisplayVersion`/`UBR`(예: `23H2`, `Build 22631.4460`), 최근 `Get-HotFix` KB 3건, `Win32_ShadowCopy` 시스템 복원 지점 개수를 수집하여 상단 요약 스트립 및 Markdown/HTML 내보내기 리포트에 표시합니다.

### 2. 부팅(BCD/ESP) · 프로필(.bak) · 보안(예외/방화벽) · 전원/인쇄 심층 프로브 확대 (`windowsAutoScanner.ts`)
- **업데이트·부팅·복원 안전망 (총 92개 심층 / 49개 빠른 점검)**: EFI 시스템 파티션(ESP) 여유 용량(`15MB` 미만 `0x800f0922` 경고), `bcdedit /enum {current}`(`testsigning`/`nointegritychecks`/`recoveryenabled No`), `Win32_ShadowCopy` 복원 지점 부재를 정밀 탐지합니다.
- **프로필·드라이버·네트워크·전원·인쇄·보안 심층 점검**: `ProfileList\*.bak` 및 Event `1511/1515` 임시 프로필 오류, `fltMC` 미니필터 드라이버 수, `Win32_VideoController` GPU 상태 이상, 활성 DNS 서버 및 `netsh int tcp show global` Auto-Tuning 비활성, `powercfg /lastwake`·`/requests` 절전 방해 요청, `PrintService/Admin` 인쇄 오류 로그, `Get-MpPreference` 광범위 위험 예외 경로 및 `Get-NetFirewallProfile` 비활성 프로필을 검사합니다.
- **WinPE/오프라인 하이브·부팅 스토어 확장**: 오프라인 `SOFTWARE` 하이브에서 `ProductName`/`DisplayVersion`/`UBR`, `ProfileList\*.bak`, `Defender\Exclusions\Paths`, `Run`/`RunOnce` 스크립트를 검사하고, 오프라인 `BCD` 스토어 플래그 및 EFI ESP 여유 공간을 함께 진단합니다.

---

# 🛠 AhBi_BaroFix v0.11.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.11.0 (Extended Hardware/Security Telemetry, Deep Log Parsers & Offline BitLocker/NVMe Probes)
- **배포일**: 2026년 12월 16일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 하드웨어·펌웨어·보안 자세·신뢰성 텔레메트리 확장 (`windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`)
- **시스템 요약 스트립 & 리포트 보강**: Live 및 WinPE/오프라인 스캔에서 메인보드(`Win32_BaseBoard`), BIOS 버전·릴리즈 날짜(`Win32_BIOS`), RAM DIMM 구성·클럭(`Win32_PhysicalMemory`), Secure Boot(`Confirm-SecureBootUEFI`), TPM 2.0(`Get-Tpm`), BitLocker 보호/잠금 상태(`manage-bde -status`), VBS 메모리 무결성(`Win32_DeviceGuard`), Windows 안정성 모니터 지수(`Win32_ReliabilityStabilityMetrics`), 노트북 배터리 잔여 수명(`BatteryStaticData`/`BatteryFullChargedCapacity`)을 수집하여 진단 상단 언박스 스트립 및 Markdown/HTML 내보내기 리포트에 표시합니다.

### 2. 8대 영역 심층 진단 프로브·오프라인 WinPE 로그/잠금 탐지 확대 (`windowsAutoScanner.ts`)
- **업데이트·네트워크·BSOD 심층 로그/시간 점검**: `w32tm /query /status` 시간 비동기화(`TLS 0x80072F8F` 예방), `CBS.log`·`Panther\setuperr.log` 테일 오류 파싱, 사용자 WinInet 프록시(`HKCU\...\Internet Settings\ProxyEnable`), `LiveKernelReports\*.dmp` 커널 워치독 덤프, `setupapi.dev.log` 장치 드라이버 설치 실패, `Win32_PageFileUsage` 덤프 생성 가능 여부를 추가했습니다(총 81개 심층 / 49개 빠른 점검).
- **디스크·성능·보안 & WinPE 오프라인 탐지 강화**: `fsutil dirty query` NTFS Dirty 비트, `Get-StorageReliabilityCounter` SSD/NVMe 수명(Wear)·온도·I/O 오류, `Ntfs`/`disk`/`stornvme`/`storahci` 컨트롤러 이벤트, 비표준 스크립트 예약 작업(`ScheduledTask`/오프라인 `Tasks` XML), WinPE 환경 BitLocker 볼륨 잠금 경고를 Live 및 오프라인 스캔 전반에 통합했습니다.

---

# 🛠 AhBi_BaroFix v0.10.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.10.1 (Offline Registry Hive Corruption Diagnostics, Safety Backup & Bulk Key Repair Hardening)
- **배포일**: 2026년 12월 15일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 손상 레지스트리 키 정밀 진단·복구 확장 및 안전 언로드 고도화 (`offlineHiveDiagnostics.ts`)
- **`SYSTEM`·`SOFTWARE` 손상 레지스트리 키 진단·복구 6종 추가**: `SYSTEM\Select`(`Current`/`Default`/`LastKnownGood`) 및 활성 `ControlSet` 구조 손상(`repairSystemSelect`), `Session Manager\BootExecute`·`KnownDlls` 누락/손상(`repairBootExecute`), `Classes\.exe`·`exefile\shell\open\command` 실행 연결 손상(`repairExeAssoc`), `Image File Execution Options(IFEO)` 주요 시스템 실행 파일 `Debugger` 하이재킹(`clearIfeoHijacks`), `AppInit_DLLs` 전역 DLL 주입 키(`clearAppInitDlls`), 하이브 본체 마운트 실패 시 `RegBack` 백업 복원(`restoreHiveFromRegBack`)을 추가했습니다.
- **`Winlogon` 키 누락 미탐 버그 수정 및 고아 키·재시도 언로드 보강**: `Winlogon\Shell` 또는 `Userinit` 값이 비어 있거나 삭제된 경우 정상으로 통과하던 조건식을 수정하여 누락·변조 모두 탐지하고 키 재생성까지 복구하도록 개선했으며, 마운트 전 잔여 고아 키(`AhBiDiag_*`/`AhBiFix_*`) 자동 정리 및 `[gc]::Collect()`·3회 재시도 검증 `reg.exe unload`(`Invoke-VerifiedHiveUnload`)를 적용했습니다.

### 2. 하이브 안전 스냅샷 백업 및 이상 키 일괄 복구 UI (`OfflineHiveAuditDrawer.tsx`, `AutoDiagnosticsPanel.tsx`)
- **수정 전 하이브 안전 백업 (`backupOfflineHives`) 및 일괄 복구**: 진단 패널 상단의 **하이브 안전 백업** 버튼으로 `AhBiBackup_<timestamp>` 폴더에 `SYSTEM`·`SOFTWARE`·`SAM`(및 로그 파일) 스냅샷을 생성하고, **백업 후 이상 키 일괄 복구** 버튼으로 감지된 복구 가능 키를 백업과 함께 순차 복구한 뒤 재검증하도록 구현했습니다.

---

# 🛠 AhBi_BaroFix v0.10.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.10.0 (Offline Windows Drive Selector & Registry Hive Mount Diagnostics Suite)
- **배포일**: 2026년 12월 15일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 오프라인 Windows 드라이브 선택 고도화 (`systemBootstrapper.ts`, `useAppStore.ts`, `pathManager.ts`)
- **볼륨 메타데이터·외장/이동식 볼륨 탐지 확장**: `Fixed`뿐 아니라 외장 USB/VHD(`Removable`) Windows 설치 볼륨까지 자동 스캔하고, 볼륨 레이블·버스 유형·여유/전체 용량·하이브 준비 상태(`SYSTEM`·`SOFTWARE` 존재 여부)를 수집하며 `PathManager.setTargetOSDrive`와 Zustand `targetDrive`를 동기화했습니다.
- **부팅 OS 하이브 잠금 충돌 회피 & 수동 드라이브 지정(`probeManualWindowsDrive`)**: 실행 중인 부팅 드라이브(`$env:SystemDrive`)는 `HKLM` 직접 조회로 불필요한 `reg load` 충돌을 방지하고, 오프라인 드라이브만 `[gc]::Collect()`·`WaitForPendingFinalizers()` 후 `reg.exe unload`를 보장하며, 미탐지 드라이브 문자(`A:`–`Z:`)도 수동 지정·검증할 수 있도록 확장했습니다.

### 2. 오프라인 레지스트리 하이브 마운트 정밀 진단 및 복구 엔진 신설 (`offlineHiveDiagnostics.ts`, `windowsAutoScanner.ts`, `fixCommandCatalog.ts`, `OfflineHiveAuditDrawer.tsx`, `AutoDiagnosticsPanel.tsx`)
- **임시 하이브 마운트 정밀 감사 (`runOfflineHiveMountDiagnostics`)**: 선택한 대상 드라이브의 `Windows\System32\config\{SYSTEM, SOFTWARE, SAM, SECURITY, DEFAULT}` 파일·트랜잭션 로그(`.LOG1/.LOG2`)·`RegBack` 상태를 검증하고 `SYSTEM`/`SOFTWARE`를 임시 마운트(`reg load` -> `[Microsoft.Win32.RegistryKey]` 조회/즉시 `.Dispose()` -> `reg unload`)하여 Active `ControlSet`, 부팅 저장소 드라이버(`storahci`·`stornvme` `Start=4` `0x0000007B` 위험), `SafeBoot` 강제 부팅 잠금, 핵심 서비스 13종 비활성(`Start=4`), `CBS\RebootPending`, `CrashControl`, `Winlogon` 셸/Userinit 변조, WU/Defender/UAC 정책 잠금, `TdrDelay`를 정밀 진단합니다.
- **WinPE/멀티부팅 자동 스캔 & 오프라인 복구 24종 확장**: 8대 영역 오프라인 스캔(`update_store`, `network_dns`, `bsod_driver`, `integrity_disk`, `peripherals_audio`, `security_shell`)에 영역별 병렬 안전 하이브 마운트 프로브를 통합하고, `enableMinidump`·`fixWUPolicies`·`fixDefender`·`fixWindowsUpdate`·`repairServices` 오프라인 하이브 복구 및 전용 UI 서랍(`오프라인 하이브 마운트 진단`)의 1클릭 복구(`fixBootStorageDrivers`, `fixSafeBootLock`, `fixWinlogonShell`, `enableOfflineUac`, `enableDisabledCoreServices`)를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.9.7 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.9.7 (Tauri Portable Win32 Admin Token Check & Native `ShellExecuteW` UAC Elevation Fix)
- **배포일**: 2026년 12월 15일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Tauri 포터블 관리자 권한 판정 오탐 및 UAC 승격 실패 전수 수정 (`main.rs`, `lib.rs`, `systemApi.ts`, `Footer.tsx`, `main.js`)
- **Win32 네이티브 관리자 토큰/SID 검증 전환 (`main.rs`, `lib.rs`)**: 기존 `cmd /c net session` 호출이 Windows `LanmanServer`("Server") 서비스가 중지·비활성화된 환경에서 실제 관리자 권한인데도 실패(비관리자)로 오탐하던 문제를 해결하기 위해 `AllocateAndInitializeSid(S-1-5-32-544)` + `CheckTokenMembership`, `OpenProcessToken`/`GetTokenInformation(TokenElevation)`, `fltmc.exe` 3단계 Win32 검증으로 교체하고 `X:\Windows\System32\winpe.bmp` 기반 WinPE 감지 보강을 추가했습니다.
- **네이티브 Win32 `ShellExecuteW("runas")` 승격 및 `__COMPAT_LAYER` 정리 (`main.rs`, `lib.rs`, `main.js`)**: 포터블 실행 시 부모 프로세스로부터 상속될 수 있는 `__COMPAT_LAYER=RunAsInvoker` 환경 변수를 제거하고, `\\?\` Verbatim 경로 접두사를 정리한 뒤 포그라운드 창 핸들(`GetForegroundWindow()`)에 연결된 네이티브 `ShellExecuteW("runas")`로 직접 UAC 승격을 요청하도록 전면 개편했습니다.
- **비종료(Non-Terminating) PowerShell 폴백·오류 전파 차단 (`lib.rs`, `systemApi.ts`, `Footer.tsx`)**: Tauri `restart_as_admin` 호출이 거절/실패(`{ success: false }`)했을 때 `systemApi.ts`가 잘못된 PowerShell 폴백으로 흘러 창을 닫아버리던 분기 결함을 제거하고, 폴백 경로에도 `-ErrorAction Stop`·`ELEVATED_OK` 검증을 적용했으며, 푸터 `일반 권한 (승격)` 버튼에서도 실패/취소 시 안내 대화상자를 표시하도록 보완했습니다.

---

# 🛠 AhBi_BaroFix v0.9.6 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.9.6 (Deep Self-Audit Hardening — Concurrent Execution Lock Counter, Unified ActiveTaskLock & Inert Isolation, Electron Caption Layer Accessibility, Live Progress Bar & Scan Cancel, Safe ESC & Dismissed Update Handling, Online Recovery Update Check)
- **배포일**: 2026년 12월 15일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 작업 실행 잠금·동시성 레이스 및 백그라운드 단축키 우회 전수 수정 (`useSystem.ts`, `useAppStore.ts`, `AutoDiagnosticsPanel.tsx`, `App.tsx`, `EngineerMenuBar.tsx`, `ModalRenderer.tsx`, `ExtraTab.tsx`)
- **동시 실행 카운터(`activeExecCountRef`) 도입 (`useSystem.ts`)**: `runOnSystem`과 `runSystemAction`이 중첩 호출될 때 선행 호출 종료 시 `isExecuting`과 잠금이 조기 해제되던 불리언 덮어쓰기 결함을 카운터 기반으로 해결했습니다.
- **통합 작업 잠금(`activeTaskLock`) 및 배경 DOM `inert` 격리 (`useAppStore.ts`, `AutoDiagnosticsPanel.tsx`, `App.tsx`)**: 자동 스캔(`scanning` · `verifying`), 일괄 복구 루프(`applying`), 단일 영역 재스캔 중에도 작업 잠금이 끊기지 않도록 일원화하고, 작업 중 `<main>`·`<Footer>` 영역에 `inert` 속성과 전역 백드롭을 함께 적용해 `Tab`·`Enter`·`Space`·`Ctrl+Shift+P`·`/`·`?` 단축키 우회를 차단했습니다.
- **Electron 창 제어 보존 및 플로팅 진행 바·스캔 중지 제어 (`EngineerMenuBar.tsx`, `App.tsx`, `AutoDiagnosticsPanel.tsx`)**: 상단 바를 `z-[195]`로 배치해 작업 잠금 중에도 최소화·최대화·닫기 창 제어는 그대로 동작하게 유지했으며, 플로팅 진행 카드(`top-14 right-6`, `role="status"`)에 실시간 작업명·상세 메시지·확정/불확정 프로그레스 바 및 스캔 중 취소 버튼(`ahbi-cancel-active-scan`)을 추가했습니다.

### 2. 모달 ESC 강제 종료 차단 및 자동 업데이트 아이콘·오프라인 복구 점검 보강 (`useModalStore.ts`, `GitHubUpdateModal.tsx`, `EngineerMenuBar.tsx`, `App.tsx`)
- **다운로드/재부팅 모달 ESC 보호 (`useModalStore.ts`, `GitHubUpdateModal.tsx`, `App.tsx`)**: `modalCloseLocked` 상태를 추가해 인앱 업데이트 바이너리 다운로드·설치 실행 중이거나 `REBOOT_GUIDANCE` 모달이 활성화된 상태에서 `Escape` 키로 강제 닫히지 않도록 보호했습니다.
- **업데이트 버튼 무시 버전 존중 및 오프라인 복구 재조회 (`EngineerMenuBar.tsx`, `App.tsx`)**: 상단 우측 업데이트 아이콘이 `isDismissed`가 아닌 새 버전이 있을 때만 깜빡이도록 수정해 *"이 버전 알림 다시 보지 않기"* 설정을 존중하며, 미사용 `autoNotifiedVersionsRef`를 정리하고 실행 직후 오프라인이었다가 온라인으로 복구되면(`online`) 미조회 상태일 때 1회 자동 업데이트 확인을 수행하도록 보강했습니다.

---

# 🛠 AhBi_BaroFix v0.9.5 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.9.5 (Auto-Update Popup Trigger Refinement, Global Action Lock & Enhanced Task Progress Animations)
- **배포일**: 2026년 12월 14일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 자동 업데이트 팝업 트리거 개편 · 상단 우측 깜빡이는 아이콘 클릭 연동 (`App.tsx`, `EngineerMenuBar.tsx`)
- **자동 팝업 해제 및 상단 우측 깜빡임 아이콘 도입**: 앱 실행 시 팝업이 자동으로 뜨지 않도록 개편하고, 최신 릴리즈가 감지되면 상단 우측의 **업데이트** 버튼 아이콘이 깜빡이며(Glow & Pulsing Badge), 사용자가 직접 클릭할 때만 업데이트 모달(`GITHUB_UPDATE`)이 열리도록 UX를 개선했습니다.

### 2. 전역 작업 실행 잠금(Action Lock) 및 강화된 진행 애니메이션 (`App.tsx`, `App.css`)
- **동시 작업 방지 전역 백드롭 오버레이**: 시스템 복구 또는 커널 명령 실행 중(`isExecuting === true`)에는 투명 백드롭 오버레이가 활성화되어 다른 중복 클릭이나 충돌 작업을 원천 방지합니다.
- **다중 링 회전 및 Shimmer 진행 애니메이션 강화**: 우측 상단 플로팅 진행 지표에 이중 링 회전 스피너, 웨이브 핑 이펙트, 은은한 Shimmer 그라데이션 및 명확한 상태 안내 문구를 적용해 작업 진행 상태 시인성을 극대화했습니다.

---

# 🛠 AhBi_BaroFix v0.9.4 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.9.4 (Windows Fix Wizard Knowledge Sync Hardening & Deferred Offline Auto-Retry — Multi-Mirror Fallback, ID Deduplication, Delta Tracking, Network Recovery Listeners & Post-Fix Sync)
- **배포일**: 2026년 12월 14일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Windows Fix Wizard 지식베이스 다중 미러 폴백 · 중복 제거 및 변경분(Delta) 추적 (`wizardKnowledgeService.ts`)
- **다중 원격 미러 폴백(`WIZARD_ISSUE_MIRRORS` · `WIZARD_FEED_MIRRORS`)**: `raw.githubusercontent.com` 장애·차단·타임아웃 시 `ahbiyout-all.github.io/windows-fix-wizard/data/` GitHub Pages 미러로 자동 페일오버하며, `navigator.onLine === false` 오프라인 상태에서는 타임아웃 대기 없이 즉시 `OFFLINE`으로 판별해 불필요한 지연을 제거했습니다.
- **이슈 정규화 ID 중복 제거 & 메타데이터 안전 검증**: `dedupeWizardIssues`로 동일 ID 항목을 최신 `updatedAt` 또는 상세도 기준으로 단일화하고, `normalizeFeedMeta`로 피드 메타데이터 스키마를 검증하며, 이전 목록 대비 신규·갱신·사용 미러 정보를 산출하는 `computeWizardSyncDelta`를 도입했습니다.

### 2. 실행 직후 오프라인 지연 재동기화 스케줄러 및 네트워크 복구 연동 (`useKnowledgeStore.ts`, `App.tsx`, `ExtraTab.tsx`)
- **백그라운드 지연 재시도(`pendingDeferredSync` · 지수 백오프)**: 앱 실행 직후 Wi-Fi·DHCP·WinPE 네트워크가 아직 준비되지 않았더라도 내장 시드 또는 로컬 캐시 가이드를 즉시 로드한 뒤 `offline_cache` 상태로 전환하고, `15초 → 30초 → 60초 → 2분 → 5분` 지수 백오프 및 10분 주기 체크로 백그라운드 자동 재동기화를 예약합니다.
- **OS 네트워크 복구 · 창 활성화 · 네트워크 복구 실행 후 즉시 재시도**: `window 'online'`, `visibilitychange`/`focus`, 도구 탭 진입 시 지연 동기화 대기(`pendingDeferredSync`) 상태를 자동 해소하며, `flushDNS`·`resetNetwork`·`restartNetAdapters` 등 네트워크 복구 도구가 성공하면 `ahbi-network-restored` 이벤트를 발행해 2.5초 후 지식베이스를 자동 재동기화합니다.
- **상태 UI & 활동 로그 보강 (`ExtraTab.tsx`, `App.tsx`)**: 카탈로그 상단 바와 `수집된 오류 해결 가이드 · Windows Fix Wizard` 섹션 헤더에 `오프라인 · 연결 시 자동 재시도` / 다음 재시도 시각 / 미러·신규 건수(`+N`) 배지 및 **연결 확인 및 재동기화 / 지금 동기화** 버튼을 직접 배치하고, `App.tsx` 활동 로그에 오프라인 대기 및 복구 완료 알림을 1회씩 기록하도록 개선했습니다.

---

# 🛠 AhBi_BaroFix v0.9.3 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.9.3 (WinPE & Standard PowerShell 5.1 Syntax Safety & Exception-Handling Audit — Offline Hive Unload Guarantees, Universal SIDs, Dynamic SystemDrive, PS 5.1 Compatibility & Escaping Hardening)
- **배포일**: 2026년 12월 14일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. WinPE 관리자 권한 판별 · 환경 부트스트랩 및 오프라인 레지스트리 하이브 안전 해제 (`main.js`, `src-tauri/src/lib.rs`, `systemBootstrapper.ts`, `powerShellCommands.ts`)
- **WinPE 관리자 권한 오판 수정 (`main.js`, `src-tauri/src/lib.rs`, `systemBootstrapper.ts`)**: `LanmanServer`(`net session`)가 비활성화된 WinPE 환경(`X:\Windows\System32\winpe.bmp` 또는 `Control\MiniNT`)에서 일반 사용자로 오판되던 문제를 수정하고, 부트스트랩(`IS_PE=YES`/`NO` 분기, 괄호 그룹화, `[int]::TryParse` 빌드 비교)과 연동해 WinPE 즉시 관리자 상태를 보장했습니다.
- **오프라인 레지스트리 하이브(`reg load`) `finally` 언로드 보장 (`main.js`, `systemBootstrapper.ts`, `powerShellCommands.ts`)**: `TempOffline_*`, `OFFLINE_SAM`, `OFFLINE_SOFTWARE`, `OFFLINE_SYSTEM` 마운트 시 사전 언로드, 파일 존재·`$LASTEXITCODE -eq 0` 검증, 배열 경계 검사(`0x38`) 및 예외 발생 여부와 무관하게 실행되는 `try { ... } finally { & reg.exe unload ... 2>&1 | Out-Null }`를 전수 적용했습니다.

### 2. PowerShell 5.1 구문 호환 · 예외 처리 · 다국어 SID 및 오프라인 WinPE/Live 가드 (`main.js`, `powerShellCommands.ts`, `themeCommands.ts`, `fixCommandCatalog.ts`, `ExtraTab.tsx`, `windowsAutoScanner.ts`)
- **PowerShell 5.1 비호환·구문 오류 수정 (`main.js`, `themeCommands.ts`, `powerShellCommands.ts`)**: PS7 전용 삼항 연산자(`? :`) 제거, 잘못된 `reg add/delete "$($k.PSPath)"`를 `Set-ItemProperty`/`Remove-ItemProperty -Path $k.PSPath`로 교정, 배터리 진단 `DesignCapacity -gt 0` 0나눗셈 방어, `toPsArr` 헬퍼 도입으로 빈 서비스 배열 시 구문 오류(`$svcs = ;`)를 차단했습니다.
- **미존재 경로·서비스·다국어 SID·ASCII Hosts 예외 보강 (`fixCommandCatalog.ts`, `ExtraTab.tsx`, `powerShellCommands.ts`, `main.js`)**: `$_.InstallLocation\AppXManifest.xml`·`pending.xml`·`Ngc`·`wuauserv`·`ScheduledTask.Triggers` 널/경로 검증, `icacls` 영문 그룹명(`administrators`/`Everyone`)을 로케일 독립 표준 SID(`*S-1-5-32-544`, `*S-1-1-0`, `*S-1-5-32-545`)로 통일, UTF-8 BOM 없는 ASCII `hosts` 쓰기, `%SystemDrive%` 동적 드라이브 해석 및 WinPE 환경 복원 지점(`Checkpoint-Computer`) 차단 가드를 추가했습니다.
- **WinPE 오프라인 스캔 실패 은폐 차단 및 DISM `/ScratchDir` 격리 (`windowsAutoScanner.ts`, `fixCommandCatalog.ts`)**: WinPE 오프라인 프로브 실행 실패/JSON 파싱 오류 시 빈 객체로 폴백해 `'passed'`로 오진하던 문제를 `chk_winpe_probe_status` 경고 체크로 수정하고, 오프라인 DISM 실행·검사에 `Test-Path "$drv\Windows"`, `/ScratchDir:"$drv\Windows\Temp"` 및 종료 코드 검증을 추가했습니다.

### 3. 인용 이스케이프 · `$env:LOCALAPPDATA` 폴백 · WinPE RAM & CMD·업데이터 안전 실행 (`main.js`, `systemApi.ts`, `rebootResumeService.ts`, `remediationBaselineService.ts`, `Footer.tsx`, `useSystem.ts`)
- **동적 입력 `escPs` 이스케이프 & 임시 파일 UTF-16LE 정리 (`main.js`, `powerShellCommands.ts`)**: 계정·공유·네트워크 어댑터·설치일 페이로드에 일관된 `escPs`/`escapePsString`을 적용하고 `secedit` 임시 `.inf`/`.sdb` 파일에 `-Encoding Unicode` 및 `finally` 삭제를 보장했습니다.
- **WinPE/SYSTEM 세션 `$env:LOCALAPPDATA` 가드 · RAM 복사 & CMD/업데이터 폴백 (`rebootResumeService.ts`, `remediationBaselineService.ts`, `Footer.tsx`, `useSystem.ts`, `systemApi.ts`, `main.js`)**: `LOCALAPPDATA` 미정의 시 `ProgramData`/`TEMP` 폴백 가드를 추가하고, RAM 가속 시 중첩 `AhBiYout_RAM` 복사 제외 및 WinPE `-Verb RunAs` 우회, `useSystem.ts` CMD 폴백의 Base64 임시 `.cmd` + `finally` 정리, Electron/Tauri 업데이터 `Start-Process -Verb RunAs -ErrorAction Stop` 폴백을 보강했습니다.

---

# 🛠 AhBi_BaroFix v0.9.2 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.9.2 (Auto-Scan & Precision Remediation Pipeline Audit — PowerShell 5.1 Compatibility, WinPE/Multi-Boot Offline Command Routing, Registry Backup Regex & Handler Parity, Verification & Reboot Flag Alignment)
- **배포일**: 2026년 12월 14일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Windows 자동 오류 스캔 PowerShell 5.1 구문 및 재부팅·카탈로그 정합성 수정 (`windowsAutoScanner.ts`, `scanIntelligence.ts`, `ExtraTab.tsx`)
- **네트워크 게이트웨이 지연 측정 PowerShell 5.1 구문 오류 수정 (`windowsAutoScanner.ts`)**: Windows 10/11 기본 PowerShell 5.1 환경에서 `ParserError`를 일으키던 PS7 전용 null 병합 연산자(`??`)를 호환 `if ($null -ne ...)` 분기로 교체해 실시간 네트워크·DNS 스캔(`scanNetworkAndDnsLive`)이 끊김 없이 완료되도록 수정했습니다.
- **재부팅 권장(`needsReboot`) · 클러스터 단계 정합성 일원화 (`windowsAutoScanner.ts`, `scanIntelligence.ts`, `AutoDiagnosticsPanel.tsx`)**: 스캐너의 8개 진단 항목(`resetNetworkProfiles`, `sfc`, `resetWMI`, `fixWinRE`, `fixActivation`, `disableHibernation`, `disableFastStartup`, `fixDefender`)과 클러스터 우선순위(`computeStageForIssue`), 단일/일괄/사후 복귀 UI가 모두 `REBOOT_REQUIRED_FIX_KEYS`(`doesFixRequireReboot`)를 단일 기준으로 참조하도록 통일했습니다.
- **미니덤프 활성화(`enableMinidump`) 핸들러 연결 (`ExtraTab.tsx`, `QuickModalLauncher.tsx`)**: `FIX_COMMAND_CATALOG`(182개)에 등록되어 있던 `enableMinidump`의 전용 핸들러(`handleEnableMinidump`)를 `ExtraTab`에 연결해 전체 카탈로그와 182/182 완전 일치를 달성했습니다.

### 2. PowerShell 인용부호 이스케이프·레지스트리 `.reg` 백업 및 WinPE/멀티부팅 오프라인 실행 가드 (`fixCommandCatalog.ts`, `ExtraTab.tsx`, `AutoDiagnosticsPanel.tsx`)
- **`fixNightLight` · `fixRecycleBin` 변수 확장 결함 및 `.reg` 백업 스크립트 수정 (`fixCommandCatalog.ts`, `ExtraTab.tsx`)**: 큰따옴표 내부에서 `$windows` 및 `\$Recycle`이 빈 문자열로 치환되던 문제를 단일 인용부호(`'HKCU:\...'`)와 백틱 이스케이프(`` "`$Recycle.bin" ``)로 수정했으며, `extractRegistryKeysFromCommand`와 `buildRegistryBackupScript`가 단일 인용부호 경로의 `$` 문자를 훼손하지 않고 `.reg`로 백업하도록 보강했습니다.
- **WinPE · 멀티부팅 오프라인 대상 드라이브 전용 복구 라우팅 (`fixCommandCatalog.ts`, `ExtraTab.tsx`, `AutoDiagnosticsPanel.tsx`)**: `getContextualFixCommandSpec` 및 `OFFLINE_SUPPORTED_FIX_KEYS`(19종: `dism /Image:D:\`, `sfc /OFFBOOTDIR=D:\ /OFFWINDIR=D:\Windows`, `deletePendingXml`, `clearWUCache`, `resetHosts`, `clearCrashDumps`, `clearTemp`, `clearWER`, `fixPrintSpooler` 등)를 도입해 오프라인 대상 드라이브(`D:` 등) 경로를 정확히 겨냥하며, 실행 중 서비스/레지스트리 변경 항목은 오프라인 대상에서 안전하게 차단하고 복원 지점/`.reg` 백업도 호스트 보호를 위해 자동 생략합니다.

### 3. 진단 UI 개별 영역 재스캔 상태 정리 및 일괄 실패 재검증 가드 (`AutoDiagnosticsPanel.tsx`)
- **개별 영역 재스캔(`handleRescanSingleDomain`) 선택·상태 동기화**: 단일 영역 재스캔 시 이미 해결된 이슈 ID가 선택 목록(`selectedIssueIds`) 및 이전 상태(`applied`/`failed` 배지)에 잔류하지 않도록 정리하고 신규 발견된 안전 항목만 정갈히 반영합니다.
- **전체 일괄 복구 실패 시 허위 재검증 생략**: 선택한 복구 항목이 0건 적용·전부 실패(`appliedCount === 0 && failedCount > 0`)했을 때 불필요한 전체 재스캔과 `"재검증 완료"` 배너 대신 명확한 오류 배너 및 실패 원인 안내 카드가 유지되도록 개선했습니다.

---

# 🛠 AhBi_BaroFix v0.9.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.9.1 (Auto-Updater Audit & Desktop In-App Installer Handoff — Manual Check Fix, Top-Bar Trigger, SemVer 2.0.0 & HTTPS Allowlist, Tauri Portable Probe, Electron/Tauri `.exe` Download & Handoff)
- **배포일**: 2026년 12월 13일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. GitHub 자동 업데이트 검사 정밀도·보안·세션 안정화 (`gitHubUpdaterService.ts`, `App.tsx`)
- **SemVer 2.0.0 완전 비교 및 캐시 우회·중복 요청 병합 (`gitHubUpdaterService.ts`)**: 프리릴리즈(`-alpha`/`-beta` vs 정식 버전) 및 `+build` 메타데이터를 포함한 SemVer 2.0.0 규격 비교를 적용하고, `cache: 'no-store'` 지정 및 `inFlightCheck` 병합으로 수동 재확인 시 구형 HTTP 캐시 응답이나 동시 중복 요청이 발생하지 않도록 수정했습니다.
- **릴리즈 스키마·HTTPS 호스트 검증 및 Rate-Limit 안내 (`gitHubUpdaterService.ts`)**: `draft`·`prerelease`·비정상 `tag_name` 페이로드를 차단하고, GitHub 공식 릴리즈/CDN 호스트 및 `AhBiYout-all/AhBi_BaroFix` 경로만 신뢰하는 `isTrustedGitHubUrl`을 적용했으며 `403`/`429` API 한도 초과 시 전용 오류 메시지를 제공합니다.
- **백그라운드 자동 확인 타이머·모달 충돌 방지 (`App.tsx`)**: 언어 전환(`KO`/`EN`) 시 1시간 주기가 재시작되지 않도록 `langRef`로 분리하고, 실행 중에도 `isAutoCheckEnabled()` 토글을 실시간 반영하며, 다른 활성 모달(`activeModal !== null`)이 열려 있을 때 업데이트 모달이 덮어쓰지 않도록 보호하고 `"나중에 하기"` 선택 버전의 세션 내 재알림을 방지했습니다.

### 2. 수동 업데이트 창 빈 상태 결함 수정 · 상단 바 버튼 및 자동 확인 토글 (`GitHubUpdateModal.tsx`, `EngineerMenuBar.tsx`)
- **수동 열기 시 자동 조회 및 상태 판정 보강 (`GitHubUpdateModal.tsx`)**: `Ctrl+Shift+P` 등에서 `releaseInfo` 없이 모달을 열어도 즉시 `checkForUpdates(true)`를 수행하도록 수정해, 이미 최신 버전인 상태에서 빈 내용과 함께 `"새 업데이트 발견"` 배지가 잘못 표시되던 결함을 제거했습니다.
- **상단 메뉴 바 업데이트 버튼 & 설정 토글 (`EngineerMenuBar.tsx`, `GitHubUpdateModal.tsx`)**: 상단 바에 현재 버전(`v0.9.1`) 및 업데이트 가용 상태 배지를 표시하는 **업데이트** 버튼을 추가하고, 모달 내 **다시 확인** 버튼, 배포 파일 카드 직접 선택, **시작 시 자동 업데이트 확인** 토글 및 즉시 영구 저장되는 **"이 버전 무시"** 토글(ESC/배경 닫기 시에도 유지)을 구현했습니다.

### 3. Electron · Tauri 데스크톱 인앱 다운로드/설치 핸드오프 & 포터블 판별 수정 (`main.js`, `preload.js`, `lib.rs`, `systemApi.ts`, `types.ts`)
- **Tauri 포터블 런타임 오인 수정 (`systemApi.ts`, `src-tauri/src/lib.rs`)**: `get_path("portable-file")`가 빈 문자열을 반환할 때 이름이 변경된 Tauri 포터블 EXE가 `Setup`으로 오인되던 문제를 실행 경로 패턴 및 동반 `uninstall*.exe` 빠른 프로브(`detectUpdateRuntime`)로 해결했으며, `run_powershell` 블로킹 실행을 `spawn_blocking`으로 감싸 대용량 다운로드 시 Tokio 워커 정체를 방지했습니다.
- **데스크톱 자동 다운로드 · MZ PE 헤더 검증 · 종료 후 교체 실행 (`main.js`, `preload.js`, `systemApi.ts`)**: Electron 전용 스트리밍 IPC(`download-and-launch-update`, HTTPS 리다이렉트 5단계 재검증, 실시간 진행률) 및 Tauri 비큐(180초) `HttpClient` 다운로드를 구현하고, `.exe` 확장자 · 최소 크기(100KB) · `'MZ'`(`0x4D 0x5A`) PE 시그니처 검증 후 Setup 자동 실행 또는 Portable 백그라운드 파일 교체 후 앱 재실행(브라우저 다운로드 폴백 포함)을 지원합니다.

---

# 🛠 AhBi_BaroFix v0.9.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.9.0 (BSOD Stop-Code Inspection Expansion — 40-Code Catalog, Direct Minidump Header Parser, CrashControl & WHEA Probes, Dedicated Preset & Lookup Drawer)
- **배포일**: 2026년 12월 13일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 블루스크린(BSOD) 코드 점검 스캔 확장 및 다중 파싱 엔진 (`windowsAutoScanner.ts`, `scanIntelligence.ts`, `remediationBaselineService.ts`)
- **심층/빠른 점검 프로브 확장 (심층 69개 / 빠른 점검 48개)**: `bsod_driver` 영역(`블루스크린(BSOD) 코드 · 커널 · 드라이버`)에 **블루스크린(BSOD) 코드·미니덤프 자동 기록 설정(`chk_bsod_dump_config`)** 및 **하드웨어 오류 경고(`chk_whea_hardware`, WHEA-Logger Event 17/18/19/20/47 — `0x124` 전조)** 프로브를 신설했습니다.
- **BSOD 스톱 코드 카탈로그 40종 확장 및 직접 조회(`lookupBsodStopCodes`)**: Windows 10/11 주요 BugCheck 코드 16종(`0x00000001`, `0x00000019`, `0x0000002E`, `0x0000004E`, `0x0000007B`, `0x000000D8`, `0x000000EA`, `0x000000F7`, `0x0000010D`, `0x0000010E`, `0x00000117`, `0x0000013A`, `0x0000014A`, `0x0000019C`, `0xC000021A`, `0xC0000221`)을 추가해 총 **40종**으로 확장했습니다.
- **Live & WinPE 오프라인 BSOD 추출 다중 폴백**: `BugCheck 1001` XML `<EventData>` 및 무접두사 Hex fallback 파싱, `Kernel-Power 41` XML `BugcheckCode` 추출, 그리고 `$WINDIR\Minidump\*.dmp` 96바이트 바이너리 헤더(`PAGEDU64` / `PAGEDUMP`) 직접 스캔(시간대 중복 제거 및 수정 기준선 반영)을 Live/WinPE 양쪽에 모두 구현해, 이벤트 로그가 소실된 오프라인 볼륨에서도 BSOD 코드를 빠짐없이 식별합니다.
- **미니덤프 기록 자동 복구 도구 `enableMinidump` 추가 (`fixCommandCatalog.ts`, `helpData.ts`, `scanIntelligence.ts`)**: `CrashControl`(`CrashDumpEnabled=3`, `LogEvent=1`, `MinidumpDir=%SystemRoot%\Minidump`) 설정을 즉시 활성화하는 원클릭 복구 도구(`enableMinidump`, 총 182개 도구)와 도메인 기준선·클러스터 분류를 연동했습니다.

### 2. 블루스크린 코드 점검 프리셋 · 원클릭 시작 및 스톱 코드 조회 서랍 (`AutoDiagnosticsPanel.tsx`, `symptomWizardData.ts`)
- **전용 스캔 프리셋·즉시 시작 버튼 및 증상 마법사 추가**: 자동 진단 프리셋(`블루스크린 코드 점검`)과 원클릭 즉시 시작 버튼, 그리고 시스템 복구 증상 마법사 항목(`bsod_stop_code`)을 추가해 한 번의 클릭으로 BSOD 코드 정밀 스캔을 시작할 수 있습니다.
- **인라인 블루스크린 코드 조회 서랍 (`블루스크린 코드 조회` / `코드 직접 조회`)**: 스캔 없이도 `0x116`, `MEMORY_MANAGEMENT`, `CRITICAL_PROCESS_DIED` 등 스톱 코드·이름·원인 키워드로 40종 카탈로그(미등록 Hex 코드 포함)를 즉시 검색하고 추천 원클릭 복구 실행 및 도움말을 확인할 수 있습니다.

---

# 🛠 AhBi_BaroFix v0.8.4 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.8.4 (Deep Audit Pass 4 — Electron/Tauri UAC Cancellation & WinPE Path Hardening, Safe CMD Bridge, RAM WinPE Detection, Trailing Log Flush & UI Guard)
- **배포일**: 2026년 12월 13일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Electron·Tauri PowerShell 종료 코드 및 UAC 관리자 승격·WinPE 경로 보강 (`main.js`, `src-tauri/src/lib.rs`, `systemApi.ts`)
- **Electron `executePowerShell` 비정상 종료 판별 통일 (`main.js`)**: `stderr`가 비어 있고 `stdout`만 출력된 채 `code !== 0`으로 종료된 프로세스를 성공으로 오인하던 결함을 수정해 Tauri(`!status.success()`)와 동일하게 비정상 종료를 실패로 판정합니다.
- **UAC 승격 취소 시 앱 강제 종료 방지 및 `error` 이벤트 가드 (`main.js`, `src-tauri/src/lib.rs`, `systemApi.ts`)**: `ensureAdministratorPrivileges`, Electron `restart-as-admin`, Tauri `restart_as_admin` 및 Tauri PowerShell 폴백 승격에서 UAC 프롬프트 거절·취소 시 현재 프로세스가 종료되던 문제를 수정하고(`status` / `close` 코드 검증), `WinPE(X:\...)` 절대 경로 PowerShell 탐색 및 `--elevated` 루프 방지 플래그, `open_external_url` WinPE PowerShell 탐색을 추가했습니다.
- **Tauri `runCmd` 인용부호·`$` 확장 안전화 (`systemApi.ts`)**: `cmd.exe /c "..."` 문자열 보간 대신 UTF-8 Base64 전달과 `ProcessStartInfo(/d /s /c "...")` 실행을 적용해 경로 공백·따옴표·`$` 기호가 깨지거나 조기 확장되지 않도록 개선했습니다.

### 2. WinPE RAM 가속 경로 감지·로그 플러시 유실 방지·셸 경로 정제·UI 가드 (`Footer.tsx`, `logService.ts`, `useSystem.ts`, `AutoDiagnosticsPanel.tsx`)
- **WinPE RAM 가속 임시 폴더 판별 및 PowerShell 실행기 추적 (`Footer.tsx`)**: `useAppStore().isWinPE` 상태를 연동해 WinPE 환경에서 RAM 복사 시 `$env:TEMP` 대신 `X:\Temp\AhBiYout_RAM` 경로를 정확히 사용하며, 백그라운드 정리 프로세스 실행 시 현재 프로세스의 실제 `powershell.exe` 경로(`$PID`)를 우선 사용합니다.
- **로그 디스크 플러시 후속 저장 큐 및 비데스크톱 단락 (`logService.ts`, `useSystem.ts`, `AutoDiagnosticsPanel.tsx`)**: `logService` 저장 중 새 로그가 유입될 때 누락 없이 후속 플러시를 예약하고 브라우저 미리보기에서 불필요한 5중 파일 저장 IPC 호출을 생략하도록 개선했으며, `useSystem.ts`의 로그/레지스트리 경로를 단일 인용부호 이스케이프(`escapePsString`)로 보호하고 명령 미리보기 실행 버튼에 `isBusy || isExecuting` 중복 실행 가드를 추가했습니다.

---

# 🛠 AhBi_BaroFix v0.8.3 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.8.3 (Deep Audit Pass 3 — Reboot Failure Rollback, Tauri/PowerShell Error & UAC Hardening, RAM Exit Sync, Installer Parity)
- **배포일**: 2026년 12월 13일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 재부팅 실패 시 복귀 세션 롤백 및 Tauri/PowerShell 오류·UAC 승격 안정화 (`RebootGuidanceModal.tsx`, `RebootToast.tsx`, `src-tauri/src/lib.rs`, `useSystem.ts`)
- **재부팅 실패 시 세션 오인 방지 (`RebootGuidanceModal.tsx`, `RebootToast.tsx`)**: OS 재부팅(`shutdown /r`) 실행이 실패했을 때 디스크에 기록된 `reboot_resume.json`의 상태를 `pending_reboot`로 즉시 복원하고 UI 알림 상태를 유지하도록 수정해, 재부팅되지 않은 상태의 후속 일반 실행에서 사후 복귀 검증이 오작동하지 않도록 보강했습니다. 또한 카운트다운 타이머 `setInterval`이 매 초 재등록되던 비효율을 제거했습니다.
- **Tauri `run_powershell` 종료 코드 판별 및 UAC 승격 경로 보강 (`src-tauri/src/lib.rs`, `useSystem.ts`)**: `run_powershell`이 `stderr`가 비어 있고 `stdout`에 오류 문자열이 출력된 비정상 종료(`!output.status.success()`)를 성공으로 간주하던 사각지대를 제거하고, `runOnSystem(..., true)` 무음 호출에서도 `!result.success` 시 실패(`false`)를 정확히 반환하도록 수정했습니다.
- **`restart_as_admin` 승격 검증 및 `--tab` 인자 정제 (`src-tauri/src/lib.rs`)**: WinPE(`X:\...`) 및 다중 Windows PowerShell 경로를 순차 탐색하고 UAC 승격 프로세스 생성(`.spawn()`) 성공 여부를 확인한 뒤에만 현재 프로세스를 종료하도록 수정했으며, `--tab=` CLI 인자에 영숫자/언더스코어(`_`) 화이트리스트를 적용했습니다.

### 2. 앱 종료 RAM 정리 동기화·UI 안정성·외부 링크 방어·인스톨러 정합성 보완 (`App.tsx`, `ExtraTab.tsx`, `ModalRenderer.tsx`, `install.bat`)
- **RAM 가속 모드 종료 시 임시 폴더 정리 레이스 해소 (`App.tsx`)**: 종료 직전 `AhBiYout_RAM` 임시 디렉터리 삭제 PowerShell 스폰을 `800ms` 제한으로 대기한 뒤 `quitApp()`을 호출하도록 변경해 IPC 종료로 인한 정리 누락을 방지하고, 일반 `Temp` 상위 경로 실행 시 RAM 모드로 오인하던 조건을 제거했습니다.
- **UI 배율 상한·외부 링크 클릭·핸들러 반환값·모달 프롭 안정화 (`App.tsx`, `ExtraTab.tsx`, `ModalRenderer.tsx`)**: `Ctrl+Wheel` 배율 상한을 `useAppStore`(`125%`)와 일치시키고, 전역 외부 링크 클릭 핸들러에서 `e.target instanceof Element` 검증을 추가했으며, `ExtraTab` 실행 핸들러가 단순 `boolean`(`false`)을 반환해도 성공으로 처리되던 결함과 `ModalRenderer`가 `WizardGuideModal`에 매 렌더 새 `[]` 참조를 전달하던 문제를 수정했습니다.
- **`install.bat` 업그레이드 및 Core 방화벽 규칙 패리티 (`install.bat`)**: 기존 Unpacked 설치가 아닌 구버전 본체 EXE 덮어쓰기 업데이트를 허용하고, `bin\ahbiyout_core.exe` 존재 시 `installer.nsh`·`hooks.nsh`와 동일하게 `AhBi_BaroFix Core` 방화벽 규칙을 자동 등록하도록 보완했습니다.

---

# 🛠 AhBi_BaroFix v0.8.2 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.8.2 (Deep Audit Pass 2 — RAM Accelerator/Electron Diskpart/Launcher/Wizard Bug Fixes & Script Cleanup)
- **배포일**: 2026년 12월 13일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 삭제된 레거시 GitHub 동기화 스크립트 참조 전수 제거 및 빌드 파이프라인 정합성 복구 (`build.bat`, `build.ps1`, `scripts/sync_version.js`, `tsconfig.json`, `.gitignore`, `docs/GITHUB_GUIDE.md`)
- 워크스페이스에서 제거된 `github_sync.bat`, `github_release.bat`, `prepare_github_core.bat`, `scripts/export_github_core.js`, `github_core/`에 대한 잔존 참조를 `build.bat` 검증 루틴(`RUN_VERIFY_CHECKS`), `sync_version.js`, `tsconfig.json`, `.gitignore`, `docs/GITHUB_GUIDE.md`에서 모두 정리했습니다.
- `build.ps1`의 오래된 폴백 버전(`0.6.10`)을 최신 SSoT 버전으로 갱신하고, `scripts/sync_version.js` 실행 시 `build.ps1` 폴백 버전도 함께 자동 동기화되도록 확장했습니다.

### 2. 심층 코드 감사 2차 런타임·UI 버그 수정 (`Footer.tsx`, `main.js`, `QuickModalLauncher.tsx`, `WizardGuideModal.tsx`, `useAppStore.ts`)
- **RAM 가속 복사 원본 프로세스 안전 종료 (`Footer.tsx`)**: PowerShell `$killerScript`의 이중 인용부호 내 `$PID`·`$_.Path` 변수 조기 확장 및 경로 인용 오류를 UTF-16LE `-EncodedCommand`와 UTF-8 Base64 대상 경로 전달 방식으로 수정하고, 구형 `AhBiYout*.exe` `taskkill` 폴백을 제거해 새로 실행된 `AhBiYout_RAM` 복사본을 건드리지 않고 원본 앱만 안전하게 종료하도록 개선했습니다.
- **Electron `diskpart` 디스크/볼륨 폴백 파서 정규식 수정 (`main.js`)**: `get-native-disk-info`의 WMIC 실패 시 동작하는 `diskpart` 폴백에서 이중 이스케이프(`\\n`, `\\d+`)로 인해 줄바꿈 분할 및 디스크·볼륨 번호 매칭이 실패하던 버그를 정상 정규식(`/\\r?\\n/`, `\\d+`)으로 수정했습니다.
- **통합 명령 팔레트 키보드 포커스·`ESC` 전파 차단 (`QuickModalLauncher.tsx`)**: 카테고리 탭 전환 등으로 검색창 포커스가 이동해도 `↑`/`↓`/`Enter`/`ESC` 단축키가 동작하도록 `window` 캡처 리스너로 전환하고, `ESC` 입력 시 하단 모달까지 연쇄 종료되던 문제를 차단했습니다.
- **UI 배율 하한선 및 마법사 모달 재렌더 초기화 수정 (`useAppStore.ts`, `WizardGuideModal.tsx`)**: `setUiScale` 하한을 `App.tsx`·초기 로더(`80%`)와 일치시켰으며, `WizardGuideModal`의 `relatedIssues` 기본 빈 배열 참조 변경으로 인해 부모 재렌더링 시 선택된 가이드와 스크립트 복사 상태가 초기화되던 문제를 수정했습니다.

---

# 🛠 AhBi_BaroFix v0.8.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.8.1 (Deep Audit Fixes, PowerShell/Shell Hardening & Documentation Sync)
- **배포일**: 2026년 12월 13일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 수정 기준선 도메인 매핑 전수 보완 및 미리보기 기준선 연동 (`remediationBaselineService.ts`, `windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`)
- 자동 오류 스캔 63개 `recommendedFixKey` 중 기존 매핑에서 누락되거나 별칭으로만 등록되어 있던 30개 키(`clearBitsQueue`, `clearCrashDumps`, `clearDeliveryOptCache`, `clearThumbnails`, `fixIconCache`, `fixShellExp`, `fixStartMenu`, `fixPrintSpooler`, `fixTimeSync`, `fixWLANAutoConfig`, `fixWUPolicies`, `killMsiExec`, `resetHosts`, `resetWinHTTPProxy`, `fixPnP`, `fixIME`, `fixTaskManager`, `fixRecycleBin`, `winPurify` 등)를 포함한 181개 복구 도구의 도메인 매핑(`FIX_TO_DOMAINS`)을 전면 보완해, 전체 목록·증상 마법사·재부팅 검증 감사에서 대상 영역이 정확히 연동되도록 개선했습니다.
- 웹 미리보기 스캔(`scanDomainPreview`)도 영구 기준선(`fixCutoffs`)을 함께 참조하고, **기준선 초기화** 클릭 시 미리보기 해결 캐시(`resolvedPreviewKeysRef`)까지 즉시 초기화되도록 수정했습니다.

### 2. PowerShell 종료 코드·재부팅 오류 판별 및 Tauri 외부 링크 실행 보강 (`lib.rs`, `main.js`, `powerShellCommands.ts`, `RebootToast.tsx`)
- Tauri(`run_powershell`)와 Electron(`executePowerShell`)의 성공/실패 판정식에서 `status == 0 || !contains("::ERROR::")`로 인해 실패한 프로세스(비정상 종료 코드 및 stderr)가 성공으로 오인되던 결함을 수정했습니다.
- `system-reboot` 명령이 `shutdown.exe /r /t <delay> /f`의 종료 코드(`$LASTEXITCODE`, 1190 제외)를 명시적으로 검사해 실패 시 즉시 `::ERROR::`를 반환하도록 보강하고, 상단 `RebootToast` 즉시 재부팅 실패 시에도 세션 상태를 지우지 않고 `REBOOT_GUIDANCE` 모달로 안전 전환하도록 수정했습니다.
- Tauri `open_external_url`에서 `cmd /c start` 사용 시 URL 쿼리의 `&` 문자가 셸 구분자로 해석되던 문제를 제거하고, 제어/공백 문자 검증 후 `Start-Process`(단일 인용부호 이스케이프) 및 `rundll32` 폴백으로 안전하게 기본 브라우저를 실행하도록 개선했습니다.

### 3. 전체 프로젝트 문서 최신화 (`docs/INDEX.md`, `docs/USER_GUIDE.md`, `docs/GOOGLE_BLOG_POST.md`, `README.md`)
- `v0.7.0`~`v0.8.1`에 추가된 가이드 자동 재부팅, Windows 1회성 `--resume-after-reboot` 복귀, 사후 해결 검증 감사, 과거 이벤트 오진 방지 기준선(`remediation_baseline.json`) 및 Tauri 외부 브라우저 연동 내용을 사용자 가이드·인덱스·구글 블로거(Markdown/HTML)·README에 반영하고 전체 버전을 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.8.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.8.0 (Post-Reboot Verification & Historical Event Baseline Cutoff)
- **배포일**: 2026년 12월 13일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 수정 기준선 서비스 신설 및 과거 이벤트 오진 방지 (`remediationBaselineService.ts`, `windowsAutoScanner.ts`)
- 오류 수정이 적용된 시각 및 재부팅 복귀 시각을 도메인·복구 키별로 영구 저장(`localStorage` + `%LOCALAPPDATA%\AhBiYout\remediation_baseline.json`)하는 `remediationBaselineService`를 신설했습니다.
- Windows 업데이트(`WindowsUpdateClient`), 네트워크(`NDIS`/`Tcpip`/`WLAN`), BSOD(`BugCheck 1001`, `Kernel-Power 41`, `Minidump`, `LiveKernelEvent`, 24시간 `System` 오류), 앱/셸 충돌(`1000`/`1002`/`1026`), 부팅 성능(`Diagnostics-Performance` 100/101-103) 및 WinPE 오프라인 `System.evtx` 스캔에서 수정 기준 시각 이전의 과거 이벤트를 자동 제외하고, 제외 건수(`historicalExcludedCount`)를 투명하게 집계합니다.
- BSOD 크래시 기준선은 수정 직후 시점에 고정해 재부팅 과정이나 이후 새로 발생한 오류는 즉시 포착하면서 기존 오래된 로그에 의한 오진만 차단합니다.

### 2. 재부팅 후 작업 결과·해결 여부 항목별 정밀 감사 UI (`App.tsx`, `rebootResumeService.ts`, `ExtraTab.tsx`, `AutoDiagnosticsPanel.tsx`)
- 자동 오류 스캔뿐 아니라 전체 오류 해결·증상별 마법사에서 재부팅이 필요한 수정을 적용할 때도 대상 영역과 수정 전 항목(`beforeIssues`)을 세션에 기록해, 재부팅 직후 자동으로 검증 스캔을 수행합니다.
- 검증 리포트에 **해결 확인 / 추가 점검 필요 / 적용 실패** 항목별 판정 체크리스트와 과거 이벤트 제외 건수 배지를 표시하며, 필요 시 원클릭 **기준선 초기화** 버튼으로 원본 전체 이력 재점검 모드로 복귀할 수 있습니다.

---

# 🛠 AhBi_BaroFix v0.7.2 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.7.2 (Fix Tauri External Web Link Navigation & Default Browser Launch)
- **배포일**: 2026년 12월 12일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 타우리 앱 내 바로가기 및 외부 웹 링크 기본 브라우저 연동 보완 (`lib.rs`, `main.js`, `preload.js`, `systemApi.ts`, `App.tsx`)
- 타우리(`Tauri`) 및 일렉트론(`Electron`) 데스크톱 환경에서 푸터(CISNET, 구글 블로그, GitHub 저장소), 모달 및 마크다운 가이드 내 외부 웹 링크(`http://`, `https://`, `mailto:`) 클릭 시 운영체제 기본 웹 브라우저로 정상 오픈되도록 네이티브 `open_external_url` 명령, 일렉트론 `shell.openExternal` 및 전역 클릭 가로채기(Global Click Interceptor)를 구현했습니다.

---

# 🛠 AhBi_BaroFix v0.7.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.7.1 (Fix Reboot Guidance Modal Triggering, Missing Handlers & Persistent Reboot Re-entry)
- **배포일**: 2026년 12월 12일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 재부팅 필요 항목 누락 핸들러 보완 및 감지 기준 통일 (`rebootResumeService.ts`, `windowsAutoScanner.ts`, `ExtraTab.tsx`)
- `ExtraTab.tsx` 실행 맵에 누락되어 있던 `disableFastStartup` 및 `fixWinRE` 복구 핸들러를 정식 구현·등록하고, `executeHandler`가 미등록 키에 대해서도 `FIX_COMMAND_CATALOG` 명령을 폴백 실행하도록 보강했습니다.
- `REBOOT_REQUIRED_FIX_KEYS` 및 `windowsAutoScanner.ts`의 BSOD·절전 복귀(`fixSleepWakeBug`)·디스플레이 캐시(`fixDisplayCache`)·네트워크/WMI/디펜더 등 재부팅 권장 복구 항목의 `needsReboot` 판정 기준을 통일했습니다.

### 2. 재부팅 안내 모달·상단 바·배너 재열기 경로 전면 복구 (`App.tsx`, `AutoDiagnosticsPanel.tsx`, `RebootGuidanceModal.tsx`, `RebootToast.tsx`, `AccessibleStatusBanner.tsx`, `ModalWrapper.tsx`)
- 자동 오류 스캔(`AutoDiagnosticsPanel`)의 일괄 적용 및 개별 원클릭 실행 직후 `onRebootRequired` 콜백과 `pendingRebootNotice` 상태가 연동되어 재부팅 안내 모달이 즉시 표시되도록 수정했습니다.
- 모달을 닫거나 나중에 재부팅으로 보류한 경우에도 상단 `RebootToast`, 상태 배너(`AccessibleStatusBanner`), 자동 진단 패널 내 전용 재부팅 안내 배너에서 언제든 **재부팅 안내 · 자동 재부팅** 모달을 다시 열 수 있도록 보완하고, `RebootToast`의 즉시 재부팅 버튼도 1회성 자동 복귀 등록 및 세션 저장을 거치도록 개선했습니다.
- `RebootGuidanceModal`의 세션 폴백 및 `ModalWrapper` 최상위 레이어(`z-[9990]`)·라이트 테마 가독성을 확보하고, GitHub 업데이트 자동 알림이 재부팅 안내 모달을 덮어쓰지 않도록 보호했습니다.

---

# 🛠 AhBi_BaroFix v0.7.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.7.0 (Guided Auto-Reboot & Post-Reboot Automated Continuation System)
- **배포일**: 2026년 12월 12일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 재부팅 필요 오류 자동 감지 · 사용자 안내 모달 · 카운트다운 자동 재부팅 (`RebootGuidanceModal.tsx`, `rebootResumeService.ts`)
- 자동 오류 스캔, 증상별 마법사, 전체 원클릭 해결 목록에서 시스템 재부팅이 필요한 복구 항목(`netReset`, `dism`, `sfc`, `deletePendingXml`, `disableSmb1`, `resetSecPol` 등)이 적용되면 전용 **재부팅 및 자동 복귀 안내 창**이 즉시 실행됩니다.
- 완료된 복구 내역, 재부팅 후 이어서 실행할 대기 작업 및 자동 재검증 계획을 한눈에 안내하며, 15초 자동 재부팅 카운트다운(일시정지·15초 연장·지금 바로 재부팅·나중에 재부팅·웹 미리보기 시뮬레이션 전환)을 지원합니다.

### 2. Windows 1회성 자동 복귀 실행 및 재부팅 후 이어서 작업 완료 (`main.js`, `lib.rs`, `App.tsx`, `AutoDiagnosticsPanel.tsx`, `ExtraTab.tsx`)
- 재부팅 직전 작업 세션(적용 완료 내역, 보류된 후속 복구 큐, 자동 스캔 대상 드라이브 및 직전 건강도 기준선)을 `%LOCALAPPDATA%\AhBiYout\reboot_resume.json`과 로컬 저장소에 이중 기록하고, Windows 작업 스케줄러(`AhBiBaroFixPostRebootResume` 최고 권한) 또는 `RunOnce` 레지스트리에 `--resume-after-reboot` 1회성 자동 실행을 등록합니다.
- 일괄 복구 중 `deletePendingXml` 실행 후 `DISM`/`SFC` 작업이 남은 경우 안전하게 체크포인트로 중단하여 재부팅 후 잠금이 해제된 상태에서 후속 복구 및 전후 비교 검증 스캔(`before → after`)을 자동으로 완료하며, 복귀 즉시 시작 작업 등록을 깔끔하게 제거합니다.

---

# 🛠 AhBi_BaroFix v0.6.10 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.6.10 (Dead Code & Docs Cleanup + Local Build Script Hardening & Verification)
- **배포일**: 2026년 12월 12일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 미사용 레거시 코드·모달·문서 참조 정리 (`src/`, `main.js`, `package.json`, `public/`, `docs/`)
- 미사용 풀카드 스피너 오버레이(`SyncOverlay.tsx`), 도달 불가능한 최소화 도크(`ModalMinimizedDock.tsx`), 구형 레거시 모달(`StartupChoiceModal.tsx`, `LicenseAgreementModal.tsx`) 및 관련 미사용 타입·번역·npm 스크립트·Electron 다중 모듈 분기 코드를 제거했습니다.
- `public/config.json`, `public/module-manifest.json`, `src/services/ahbiyout_core.rc`, `docs/GITHUB_GUIDE.md`에 남아 있던 구형 모듈(`AhBiYout_AllInOne.exe` 등) 및 오래된 버전 문자열을 현재 구조(`AhBi_BaroFix`)에 맞게 정리했습니다.

### 2. 로컬 자동 빌드 · 설치 스크립트 정비 및 정적 검증 (`build.bat`, `build.ps1`, `build_release.bat`, `build_web.bat`, `install.bat`, `scripts/`)
- `build.bat`에서 존재하지 않던 배치 파일 호출(`build_installer.bat`, `build_cpp.bat`, `build_all.bat`)과 구형 스테이징 경로를 제거하고 실제 동작하는 `build_release.bat /AUTO`, `build_tauri.bat /AUTO`, `build_web.bat /AUTO`, C++ 네이티브 컴파일, 통합 검증 루틴으로 재구성했습니다.
- `build.ps1`의 구버전(`v0.6.1`) 하드코딩, 미존재 스크립트(`build_tauri_modules.ps1`) 호출, 잘못된 Tauri 사이드카 경로(`ahbiyout_core_x86_64-pc-windows-msvc.exe` → `src-tauri\bin\ahbiyout_core.exe`)를 수정하고 `package.json` 기반 동적 버전 감지로 전환했습니다.
- `build_release.bat` 및 `build_web.bat`에 `/AUTO` 비대화형 지원과 종료 코드 검증을 추가하고, `install.bat`의 방화벽 등록 `netsh` 호출을 안전한 네이티브 PowerShell 호출로 개선했습니다.
- `scripts/sync_version.js`가 `ahbiyout_core.rc`와 문서 HTML 태그까지 일괄 동기화하되, `GOOGLE_BLOG_POST.md`의 이전 업데이트 히스토리 버전명은 훼손하지 않도록 보완하고 전체 로컬 스크립트 구문·경로·인라인 Node 검증을 완료했습니다.

---

# 🛠 AhBi_BaroFix v0.6.9 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.6.9 (Fix Auto-Diagnostics Header Layout Compression & Desktop Spacing Cleanup)
- **배포일**: 2026년 12월 12일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 자동 진단 상단 헤더 텍스트 세로 찌그러짐 현상 해결 (`AutoDiagnosticsPanel.tsx`)
- 데스크톱(`xl`) 뷰포트에서 우측 버튼 묶음(`shrink-0`)과 좌측 제목 영역이 한 줄을 공유하며 제목·설명이 2~3글자씩 세로로 찌그러지던 Flexbox 레이아웃 결함을 수정했습니다.
- 상단 영역을 **제목·요약 + 기본 스캔 버튼 행**과 **스캔 깊이(빠른 점검/심층)·스캔 기록·내보내기(복사/MD/JSON/HTML) 보조 툴바 행**으로 명확히 분리하고 `flex-1 min-w-0` 및 `break-keep`를 적용해 한글 가독성을 확보했습니다.

### 2. 전체 작업 영역 레이아웃 및 여백 균형 정리 (`App.tsx`, `ExtraTab.tsx`, `SymptomWizardPanel.tsx`, `Footer.tsx`)
- 사전 점검·대상 드라이브 선택 바, 원클릭 즉시 시작 프리셋 바, 증상 질문 마법사 헤더, 상단 기능 탭 바에 유연한 줄바꿈(`flex-wrap`)과 `min-w-0`를 보강해 확대(`120%`) 환경에서도 요소 겹침이나 텍스트 압착이 발생하지 않도록 정리했습니다.
- 메인 스크롤 컨테이너와 하단 터미널 사이의 과도한 상하 여백(`space-y-12` → `space-y-6`)을 축소하고, 하단 푸터가 좁은 창에서도 자연스럽게 감싸지도록(`min-h-11 flex-wrap`) 개선했습니다.

---

# 🛠 AhBi_BaroFix v0.6.8 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.6.8 (Fix Tauri TaskDialogIndirect Entry Point Error on Windows)
- **배포일**: 2026년 12월 12일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Tauri v2 실행 시 `TaskDialogIndirect` 시작 지점 오류 해결 (`src-tauri/admin.manifest`)
- 관리자 권한(`requireAdministrator`) 사용자 지정 매니페스트 적용 시 누락되어 있던 `Microsoft.Windows.Common-Controls` (`version="6.0.0.0"`) 어셈블리 의존성 선언을 추가해 `comctl32.dll` v6가 정상 로드되도록 수정했습니다.
- `AhBi_BaroFix-Tauri-Portable` 및 `AhBi_BaroFix-Tauri-Setup` 실행 파일의 시작 시 발생하던 `프로시저 시작 지점 TaskDialogIndirect을(를) 찾을 수 없습니다` 오류를 해소하고, 고해상도 디스플레이를 위한 `PerMonitorV2` DPI 인식 설정을 함께 반영했습니다.

---

# 🛠 AhBi_BaroFix v0.6.7 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.6.7 (Electron & Tauri v2 Portable Single-File EXE Release Support)
- **배포일**: 2026년 12월 11일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Electron & Tauri v2 단일 포터블 실행 파일(`Portable.exe`) 생성 및 자동 릴리즈 연동 (`package.json`, `build_tauri.bat`, `build_release.bat`, `release.yml`, `GitHubUpdateModal.tsx`)
- `package.json`에 `electron:portable`·`electron:all` 스크립트와 관리자 권한(`admin`) 기반 `portable` 타깃(`AhBi_BaroFix-Portable-vX.Y.Z.exe`)을 추가했습니다(기존 Unpacked Multi-File 설치 폴더 내부에는 포터블 파일을 넣지 않고 독립 아티팩트로 분리 생성).
- `build_tauri.bat`에서 C++ 네이티브 코어와 관리자 매니페스트가 내장된 단일 실행 파일 `src-tauri\target\release\AhBi_BaroFix.exe`를 `AhBi_BaroFix-Tauri-Portable-vX.Y.Z.exe`로 함께 출력하도록 확장했습니다.
- GitHub Actions(`.github/workflows/release.yml`)와 `build_release.bat`가 **Setup 2종(`AhBi_BaroFix-Setup`, `AhBi_BaroFix-Tauri-Setup`) + Portable 2종(`AhBi_BaroFix-Portable`, `AhBi_BaroFix-Tauri-Portable`)** 총 4개 Windows 실행 파일을 생성·업로드하며, 자동 업데이트 모달이 현재 실행 환경(Electron/Tauri · 설치판/포터블)에 맞는 파일을 우선 추천합니다.

---

# 🛠 AhBi_BaroFix v0.6.6 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.6.6 (Electron Top-Right Window Controls & Tauri v2 NSIS Build Support)
- **배포일**: 2026년 12월 11일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Electron 앱 상단 우측 창 제어 버튼(최소화·최대화/복원·닫기) 복구 (`main.js`, `preload.js`, `types.ts`, `EngineerMenuBar.tsx`)
- `titleBarStyle: 'hidden'` 환경에서 상단 우측에 **최소화(`Minus`) · 최대화/이전 크기로 복원(`Square`/`Copy`) · 닫기(`X`)** 버튼을 추가하고, 헤더 빈 영역 드래그 이동(`.drag`) 및 더블클릭 최대화 전환을 지원했습니다.
- Electron 메인 프로세스의 `maximize`/`unmaximize` 상태 변경 이벤트와 `isMaximized` IPC를 연결해 창 상태 아이콘이 실시간 동기화되도록 개선했습니다.

### 2. Tauri v2 데스크톱 빌드 · Windows NSIS 인스톨러 · CI/CD 듀얼 릴리즈 연동 (`src-tauri/*`, `build_tauri.bat`, `release.yml`, `GitHubUpdateModal.tsx`, `sync_version.js`)
- `src-tauri/tauri.conf.json`, `Cargo.toml`, `build.rs`(관리자 매니페스트 임베드), `capabilities/default.json`(Tauri v2 창·대화상자·로그 권한), `windows/hooks.nsh`(설치/제거 시 기본·버전별 방화벽 규칙 자동 등록·정리)를 완비하고 WinPE WebView2 환경 변수 검증을 보강했습니다.
- `build_tauri.bat` 및 GitHub Actions(`.github/workflows/release.yml`)가 Electron Setup(`AhBi_BaroFix-Setup-vX.Y.Z.exe`)과 Tauri Setup(`AhBi_BaroFix-Tauri-Setup-vX.Y.Z.exe`) 두 설치 파일을 모두 생성·업로드하며, 자동 업데이트 모달이 현재 실행 환경(Tauri/Electron)에 맞는 설치 파일을 우선 선택하도록 개선했습니다.

---

# 🛠 AhBi_BaroFix v0.6.5 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.6.5 (Legacy Left Slider Menu Removal & Clean Layout Alignment)
- **배포일**: 2026년 12월 11일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 구 메뉴 왼쪽 슬라이더 트리(`EngineerTreeView`) 및 전환 토글 완전 제거 (`App.tsx`, `EngineerMenuBar.tsx`, `useAppStore.ts`, `ExtraTab.tsx`)
- 구 메뉴 구조에 남아 있던 왼쪽 슬라이더 메뉴(`EngineerTreeView`) 컴포넌트와 메인 레이아웃 좌측 사이드바 렌더링을 완전히 제거했습니다.
- 상단 메뉴 바(`EngineerMenuBar.tsx`)의 구식 `트리 보기 / 기본 보기` 전환 버튼과 `useAppStore`의 미사용 `navigationStyle` 상태, `ExtraTab.tsx`의 구 트리 연동 이벤트 리스너를 함께 정리해 깔끔한 단일 메인 레이아웃으로 일원화했습니다.

---

# 🛠 AhBi_BaroFix v0.6.4 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.6.4 (CI Release Check Exit Code & NSIS Macro Hardening)
- **배포일**: 2026년 12월 11일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. GitHub Actions 릴리즈 존재 여부 확인 오류(`exit code 1`) 및 NSIS 매크로 수정 (`.github/workflows/release.yml`, `installer.nsh`)
- `ci-verify` 단계에서 미생성 태그에 대한 `gh release view` 종료 코드(`1`)가 PowerShell `$LASTEXITCODE`에 남아 단계가 실패하던 문제를 Node REST API 조회 방식으로 교체해 해결했습니다.
- `Publish GitHub Release` 단계와 Visual Studio C++ 컴파일 단계(`vswhere.exe`)의 `$LASTEXITCODE` 초기화 및 `--repo` 인자를 보강했습니다.
- `installer.nsh`의 `customInit`(.onInit 함수 컨텍스트) 내부에서 섹션 전용 명령(`DetailPrint`)을 제거해 NSIS 컴파일 오류를 방지했습니다.

---

# 🛠 AhBi_BaroFix v0.6.3 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.6.3 (GitHub Actions Node 24 Native Runtime & Auto-Release Trigger Fix)
- **배포일**: 2026년 12월 11일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. GitHub Actions Node.js 20 경고 완전 제거 및 `main` 푸시 자동 릴리즈 연동 (`.github/workflows/release.yml`, `scripts/sync_version.js`)
- `actions/checkout@v4`·`actions/setup-node@v4` 및 Node 20 기반 서드파티 액션을 Node.js 24 네이티브 공식 액션(`actions/checkout@v5`, `actions/setup-node@v5`)과 Windows 러너 내장 도구(`vswhere.exe` + `gh` CLI)로 교체해 `Node.js 20 is deprecated` 경고를 제거했습니다.
- `v*` 태그 푸시 또는 수동 실행뿐 아니라 `main` 브랜치 푸시 시에도 현재 버전 릴리즈가 아직 없으면 자동으로 Windows 인스톨러(`AhBi_BaroFix-Setup-vX.Y.Z.exe`)를 빌드해 GitHub Releases에 게시하도록 개선했습니다.
- CI 환경에서 `.gitignore`로 제외된 로컬 푸시 스크립트(`github_sync.bat`, `github_release.bat`)의 불필요한 `[SKIP]` 경고를 숨기도록 `sync_version.js`를 다듬었습니다.

---

# 🛠 AhBi_BaroFix v0.6.2 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.6.2 (Documentation Suite: Blogger, GitHub Guide & SSoT Sync Expansion)
- **배포일**: 2026년 12월 11일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 구글 블로거 · 깃허브 공식 문서 생성 및 기존 문서 일괄 최신화 (`docs/GOOGLE_BLOG_POST.md`, `docs/GITHUB_GUIDE.md`, `docs/INDEX.md`, `docs/USER_GUIDE.md`)
- `docs/GOOGLE_BLOG_POST.md`를 신설해 **[작성 모드]** 및 **[HTML 편집 모드]** 양식으로 제목·본문·업데이트·앱 그림·다운로드·버전정보·시스템 요구 사항·제작자 및 공식 채널 안내·전체 업데이트(v0.0.0~v0.6.2 기능 개선 전체 기록)·추천 태그(한/영 18개, 200자 이내)를 구성했습니다.
- `docs/GITHUB_GUIDE.md`를 신설해 **[작성 모드]** 및 **[HTML 편집 모드]**로 `AhBiYout-all/AhBi_BaroFix` 저장소 규칙, Node 22/24 CI/CD, Windows 단일 인스톨러 릴리즈, `.gitignore` 보안 위생, Unpacked·무인(`/S`)·방화벽 설치 사양을 문서화했습니다.
- `docs/INDEX.md`, `docs/USER_GUIDE.md`, `scripts/sync_version.js`를 최신 기능과 `v0.6.2` 버전에 맞춰 일괄 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.6.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.6.1 (GitHub CI/CD, Unpacked Multi-File Installer & Auto-Updater Alignment)
- **배포일**: 2026년 12월 11일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. GitHub 저장소 위생 · 자동 푸시 스크립트 · CI/CD 워크플로 정비 (`.gitignore`, `release.yml`, `github_sync.bat`)
- 개발자 `AhBiYout` / GitHub 계정 `AhBiYout-all` 및 앱 이름 기본 저장소(`AhBiYout-all/AhBi_BaroFix`) 체계로 일괄 통일하고 공식 채널(`https://ahbiyoutvibe.blogspot.com/`, `(주)청운정보시스템` `https://www.cisnet.co.kr`)을 반영했습니다.
- `.gitignore`에서 로컬 전용 푸시·스테이징 스크립트(`github_sync.bat`, `github_release.bat`, `prepare_github_core.bat`, `scripts/export_github_core.js`)와 빌드 산출물, 개인정보/비밀키 파일이 업로드되지 않도록 엄격히 차단했습니다.
- GitHub Actions(`.github/workflows/release.yml`)에서 미지원 모바일(APK/iOS) 타깃을 제거하고 Node.js 22 LTS + Node.js 24 액션 런타임 전환을 적용했으며, 릴리즈 자산으로 Windows 설치 파일(`AhBi_BaroFix-Setup-vX.Y.Z.exe`)만 생성·업로드하도록 정비했습니다.

### 2. GitHub Releases 실시간 자동 업데이트 모달 및 Unpacked Multi-File 인스톨러 고도화 (`gitHubUpdaterService.ts`, `GitHubUpdateModal.tsx`, `package.json`, `installer.nsh`, `install.bat`)
- 앱 실행 시 중복 업데이트 확인을 제거하고 새 릴리즈 감지 시 업데이트 실행 버튼·GitHub 경로·현재/최신 버전 비교 정보를 표시하는 알림 팝업이 깔끔하게 동작하도록 정비했습니다.
- 인스톨러 패키징을 ASAR 단일 파일 대신 폴더 풀림(`"asar": false`, Unpacked Multi-File) 개별 파일 설치 구조로 전환하고 불필요한 문서·포터블 파일 포함을 제거했습니다.
- 설치 시 기존 설치 여부를 감지해 삭제 후 재설치/덮어쓰기/취소를 선택하도록 안내하며, 무인 설치(`/S`) 옵션 및 Windows 방화벽 규칙(기본 앱 이름 `AhBi_BaroFix` 및 버전 포함 앱 이름 `AhBi_BaroFix v0.6.1`)의 조용한 사전 등록·제거를 구현했습니다.

---

# 🛠 AhBi_BaroFix v0.6.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.6.0 (Pre-Flight Readiness, Multi-Boot Drive Selector & Live Parallel Progress)
- **배포일**: 2026년 12월 11일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 스캔 시작 전 사전 점검 스트립 · 대상 OS 드라이브 선택기 · 자동 빠른 점검 (`AutoDiagnosticsPanel.tsx`, `systemBootstrapper.ts`, `useAppStore.ts`)
- 진단 시작 전 **실행 환경(실시간 Windows / WinPE 오프라인 / 멀티부팅 보조 OS / 미리보기), 관리자 권한 준비 여부, PowerShell/DISM 엔진 상태**를 한눈에 보여주는 인라인 사전 점검(Pre-flight) 스트립을 추가했습니다.
- WinPE 및 멀티부팅 환경에서 감지된 Windows 볼륨 목록(`C:`, `D:` 등)을 직접 전환하고 **볼륨 재탐색**으로 연결 드라이브를 새로 검색할 수 있으며, 부팅된 OS와 다른 드라이브 선택 시 오프라인 이미지 점검(`scanDomainOfflineWinPE`)으로 안전하게 분기합니다.
- 초기 환경 감지 직후 8개 영역 빠른 점검을 자동 실행하는 **앱 실행 시 빠른 점검 자동 시작** 옵션(로컬 설정 영구 저장)을 추가했습니다.

### 2. 동적 예상 소요 시간 · 원클릭 즉시 시작 프리셋 · 병렬 실시간 진행 모니터 (`windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`)
- 선택한 영역 수·스캔 깊이(빠름/심층)·런타임에 맞춰 예상 소요 시간 범위(`~N초`)와 점검 항목 수를 실시간 산출하며, 클릭 한 번으로 프리셋 적용과 스캔 실행을 동시에 처리하는 **원클릭 즉시 시작 버튼 3종(지금 빠른 점검 / 전체 심층 정밀 / 업데이트·BSOD·부팅 긴급)**을 제공합니다.
- 병렬 워커가 동시에 실행 중인 모든 영역(`대기 · 점검 중 · 완료`)과 실시간 경과 시간(`00:00.0` tabular-nums)을 진행 모니터 그리드에서 즉시 확인할 수 있습니다.

---

# 🛠 AhBi_BaroFix v0.5.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.5.0 (Precision Diagnostics Expansion, WinPE Offline Audit & Unified Command Palette)
- **배포일**: 2026년 12월 11일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 정밀 진단 프로브 확장 (심층 67개 / 빠른 점검 47개), 병렬 스캔 및 WinPE 오프라인 OS 자동 분기 (`windowsAutoScanner.ts`, `fixCommandCatalog.ts`)
- 네트워크(게이트웨이 지연/손실 `clearARP`, 공용/사설 네트워크 프로필 충돌 `resetNetworkProfiles`), 무결성/디스크(휴지통 누적 `fixRecycleBin`, WinRE 복구 환경 `fixWinRE`, 정품 인증 상태 `fixActivation`), 성능/전원(빠른 시작 Hiberboot 커널 누적 충돌 `disableFastStartup`) 프로브 6종을 추가해 8개 영역 **심층 67개 / 빠른 점검 47개** 체계를 완성했습니다.
- 선택된 8개 영역을 제한된 동시성 워커 풀(라이브 2 / 미리보기 3)로 **병렬 스캔**하여 전체 점검 속도를 크게 높였으며, WinPE 환경 감지 시 대상 OS 드라이브(`${targetDrive}`)를 겨냥한 **오프라인 DISM / WinSxS pending.xml / System.evtx BSOD / 덤프 / 휴지통 스캔**으로 자동 분기합니다.
- 181개 원클릭 복구 스크립트를 `fixCommandCatalog.ts`로 단일 원천 통합하여 중복 코드를 대폭 절감했습니다.

### 2. 실행 전 명령 미리보기 · 레지스트리 자동 백업(.reg) · 실패 대처 가이드 · HTML 인쇄 리포트 (`AutoDiagnosticsPanel.tsx`)
- 재부팅 필요 또는 주의 항목 실행 전 **PowerShell 명령 미리보기, 원클릭 복사, 변경 대상 레지스트리 키 자동 `.reg` 백업 확인 모달**을 제공합니다.
- 자동 복구 실패 시 권한 부족(`!isAdmin`)·WinPE 제약·서비스/파일 잠금 원인별 대처 안내와 **매칭 가이드 마법사 열기 / PowerShell 스크립트 복사** fallback을 카드 하단에 즉시 표시합니다.
- 브라우저 인쇄 및 PDF 변환이 가능한 독립형 **HTML 진단 리포트 내보내기**를 추가했습니다.

### 3. 통합 명령 팔레트 고도화 (`QuickModalLauncher.tsx`)
- `Ctrl+Shift+P` 단축키로 셸 모달 4종뿐 아니라 **181개 내장 원클릭 복구**와 **217+개 Fix Wizard 가이드**를 점수 기반 실시간 검색·필터링하고 키보드만으로 즉시 실행하거나 도움말을 열 수 있습니다.

---

# 🛠 AhBi_BaroFix v0.4.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.4.0 (8-Domain Precision Scan Scope & Granular Targeting)
- **배포일**: 2026년 12월 10일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 점검 대상 영역 4개 → 8개 세분화 및 IME 프로브 추가 (`windowsAutoScanner.ts`)
- 기존 4개 포괄 영역을 **① Windows 업데이트·스토어·설치, ② 네트워크·인터넷·DNS, ③ BSOD·커널·드라이버, ④ 응용프로그램·런타임·셸 충돌, ⑤ 시스템 무결성·디스크·복원, ⑥ 성능·부팅·캐시·전원, ⑦ 오디오·블루투스·프린터·시간, ⑧ 보안(Defender)·정책·탐색기** 8개 영역(심층 61개 / 빠른 점검 44개)으로 재구성했습니다.
- 주변장치 영역에 한글/터치 입력기 서비스(`TabletInputService` IME) 점검과 `fixIME` 연동을 추가하고, 기존 저장된 스캔 기록·커스텀 프로필의 구형 영역 ID를 자동 마이그레이션하도록 지원합니다.

### 2. 전체 선택/해제 제어 · 스캔 프로필 · 근본 원인 클러스터 연동 (`AutoDiagnosticsPanel.tsx`, `scanIntelligence.ts`)
- 영역 선택 헤더에 **전체 선택 / 전체 해제** 토글 버튼을 추가하고, 내장 프리셋 5종(`업데이트·네트워크 집중`, `BSOD·드라이버·앱 충돌`, `성능·전원·주변장치` 등)과 **주변장치·입력기 서비스(`peripherals_services`)** 근본 원인 클러스터 및 지식베이스 카테고리 매핑을 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.3.1 (PATCH) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.3.1 (Codebase Cleanup & Documentation Consolidation)
- **배포일**: 2026년 12월 10일
- **구분**: 패치(PATCH)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 미사용 코드·모듈 및 레거시 모달 정리
- 참조되지 않던 구버전 서비스(`diskService.ts`, `dllIntegrityManager.ts`, `sensorService.ts`), 유틸리티/로더(`DynamicModuleLoader.ts`, `PluginPackageManager.ts`, `serviceNameResolver.ts`, `systemInfoParser.ts`, `accountObserver.ts`, `security.ts` 등), 구형 컴포넌트(`SystemLogView.tsx`, `Logo.tsx`), 구형 데이터(`src/data.ts`)를 제거했습니다.
- 실제 UI 진입점이 없던 구형 `AiAssistantModal` 및 관련 모달 도크/런처/중복 최소화 트레이(`App.tsx`)와 `src/i18n.ts` 내 미사용 레거시 다국어 키(1,300여 줄)를 정리했습니다.

### 2. 미사용 패키지·임시 이미지 및 중복 문서 정비
- 코드베이스에서 전혀 사용되지 않던 `@google/genai`, `qrcode.react` 의존성과 임시/미참조 이미지 에셋(`public/assets/aistudio/*`, `src/assets/images/*`, 미사용 루트 아이콘/로고 PNG)을 삭제했습니다.
- 구버전(v18.x) 기준의 중복·노후 문서 6종을 제거하고 `README.md`, `docs/INDEX.md`, `docs/USER_GUIDE.md`를 현행 `AhBi_BaroFix` 구조에 맞게 재정비했으며, `sync_version.js` 및 `export_github_core.js`의 파일 대상 목록을 최신화했습니다.

---

# 🛠 AhBi_BaroFix v0.3.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.3.0 (Intelligent Auto-Diagnostics & Root-Cause Engine)
- **배포일**: 2026년 12월 10일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 정밀 진단 프로브 확장 (52개 → 60개 심층 / 43개 빠른 점검, `windowsAutoScanner.ts`)
- Windows Update 실패 오류 코드(`WindowsUpdateClient` `0x800...`), 응용프로그램 충돌/응답 없음(`Application Error 1000`, `AppHang 1002`, `.NET Runtime 1026`), 커널 드라이버 라이브 오류(`LiveKernelEvent 141/117/144`), 네트워크 어댑터(NDIS) 오류, 부팅 지연 이벤트(`Diagnostics-Performance`), 시작/메모리 점유, 커널 드라이버 서명(`TestSigning`), 탐색기·셸 충돌 빈도 프로브를 추가했습니다.
- 추출된 업데이트·앱·드라이버 오류 코드는 기존 `Windows Fix Wizard` 지식베이스 가이드 및 내장 원클릭 복구 키와 즉시 연결됩니다.

### 2. 근본 원인 묶음 분석 & 우선순위 안전 일괄 복구 (`scanIntelligence.ts`)
- 연관된 오류, BSOD 스톱 코드, 이벤트 오류 코드를 근본 원인 클러스터(업데이트 스택, GPU/절전/전원, OS/드라이버/앱 충돌, 네트워크/DNS, 셸/캐시/병목, 보안/정책)로 자동 상관분석해 **1단계 안전 즉시 → 2단계 심층·드라이버 → 3단계 수동·재부팅** 권장 복구 순서를 제안합니다.
- 각 원인 그룹에서 **이 원인 순서대로 안전 복구** 버튼으로 안전한 항목만 권장 순서대로 일괄 적용하고 자동 재검증할 수 있습니다.

### 3. 이전 스캔 대비 상태 변화 추적(Diff), 스캔 프로필 & 고도화 리포트 (`AutoDiagnosticsPanel.tsx`)
- 최근 스캔 이력에 경량 이슈 스냅샷을 저장해 직전 또는 선택한 과거 스캔 대비 **건강도 변화량, 해소됨, 신규 발생, 지속/재발** 상태를 비교·표시합니다.
- 내장 프리셋 4종과 사용자 지정 커스텀 스캔 프로필 저장·전환·삭제 기능을 추가했으며, Markdown(`.md`)·JSON·요약 복사 리포트에 근본 원인 로드맵, 추출 이벤트 코드, 변화 비교 내역을 포함했습니다.

---

# 🛠 AhBi_BaroFix v0.2.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.2.0 (Windows Fix Wizard Knowledge Base Sync & Unified Integration)
- **배포일**: 2026년 12월 10일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. Windows Fix Wizard 공개 지식베이스 실시간 자동 동기화 및 오프라인 캐시 (`wizardKnowledgeService.ts`, `useKnowledgeStore.ts`)
- 앱 실행 시 `ahbiyout-all/windows-fix-wizard`의 구조화된 오류 해결 데이터베이스(`issues.json` 217+건, `github-feed.json`)를 비차단 백그라운드로 자동 동기화합니다.
- 동기화된 데이터는 로컬 스토리지 오프라인 캐시와 내장 시드 폴백의 3계층 구조로 보관되어 오프라인·WinPE 환경에서도 안정적으로 조회됩니다.

### 2. 안전한 해결 상세 모달 및 내장 복구 매핑 (`WizardGuideModal.tsx`)
- 원격 PowerShell 스크립트를 자동 실행하지 않고 읽기 전용 미리보기 및 원클릭 클립보드 복사로 제공하며, 오류 코드·증상·카테고리에 따라 검증된 `AhBi_BaroFix` 내장 원클릭 복구 핸들러에 자동 매핑합니다.

### 3. 자동 스캔 · 증상별 마법사 · 전체 검색 뷰 통합 연동 (`AutoDiagnosticsPanel.tsx`, `SymptomWizardPanel.tsx`, `ExtraTab.tsx`)
- 자동 스캔의 블루스크린(BSOD) 스톱 코드 및 감지된 문제 카드에서 연관된 수집 해결 가이드를 즉시 열람할 수 있습니다.
- 증상별 질문 마법사 4단계 추천 결과와 전체 오류 해결 검색 뷰(`/`)에서 내장 170+ 도구와 외부 수집 가이드를 통합 검색·필터링할 수 있습니다.

---

# 🛠 AhBi_BaroFix v0.1.0 (MINOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.1.0 (BSOD BugCheck Stop Code Auto-Diagnostics)
- **배포일**: 2026년 12월 10일
- **구분**: 마이너(MINOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. 윈도우 자동 스캔 시 블루스크린(BSOD) 스톱 코드 정밀 분석 추가 (`windowsAutoScanner.ts`)
- Windows 시스템 이벤트 로그(`BugCheck 1001`, `Kernel-Power 41` XML `BugcheckCode`/파라미터) 및 `Minidump` 경로를 빠른 점검(14일)과 정밀 심층 스캔(30일) 모두에서 자동 추출하도록 확장했습니다(총 52개 점검 프로브).
- `0x0000000A`(`IRQL_NOT_LESS_OR_EQUAL`), `0x0000001A`(`MEMORY_MANAGEMENT`), `0x0000003B`, `0x0000009F`, `0x000000D1`, `0x000000EF`(`CRITICAL_PROCESS_DIED`), `0x00000116`(`VIDEO_TDR_FAILURE`), `0x00000124`(`WHEA_UNCORRECTABLE_ERROR`), `0x00000133`(`DPC_WATCHDOG_VIOLATION`) 등 주요 BugCheck 코드 카탈로그를 내장해 원인 진단과 원클릭 해결 도구를 자동 매핑합니다.

### 2. BSOD 코드 전용 진단 뷰 및 리포트 내보내기 (`AutoDiagnosticsPanel.tsx`)
- 스캔 결과 상단에 **블루스크린(BSOD) 스톱 코드 점검** 패널을 추가해 감지된 스톱 코드·심볼명·발생 시각·인수·덤프 경로를 표시하고 즉시 원클릭 해결을 실행할 수 있도록 구현했습니다.
- Markdown(`.md`) 및 클립보드 요약 리포트에도 BSOD 스톱 코드 분석 섹션을 포함했습니다.

### 3. 전체 프로젝트 SemVer 2.0.0 버전 일괄 동기화 (v0.1.0)
- `AGENTS.md` 규칙에 따라 전체 구성 파일, 매니페스트, UI 푸터 및 빌드 스크립트 버전을 `v0.1.0`으로 일괄 동기화했습니다.

---

# 🛠 AhBi_BaroFix v0.0.0 (MAJOR) 노트 (Patch Notes)

## 📅 패치 개요
- **버전**: v0.0.0 (Clean Initial Release & SSoT Reset)
- **배포일**: 2026년 12월 9일
- **구분**: 메이저(MAJOR)

## 🔍 핵심 변경 사항 (Key Changes)
### 1. AhBi_BaroFix v0.0.0 초기 클린 릴리즈
- 프로젝트 버전을 v0.0.0으로 초기화하고 문서 및 빌드 체계를 정비했습니다.
- 상단 헤더 간소화, 51개 프로브 Windows 자동 진단 및 원클릭 복구 스위트 구성을 정돈했습니다.

---
