# 📘 AhBi_BaroFix v0.14.0 사용자 가이드 (User Guide)
**문서 식별자**: `DOC-AHBI-USER-GUIDE-v0.14.0`  
**기준 버전**: AhBi_BaroFix v0.14.0  
**저작권**: Copyright © 1998-2026 AhBiYout. All Rights Reserved. ((주)청운정보시스템 / [cisnet.co.kr](https://www.cisnet.co.kr))  

---

## 📌 1. 개요

**AhBi_BaroFix**는 Windows 10/11 및 WinPE 오프라인 환경에서 블루스크린(BSOD) 코드, 업데이트 오류, 응용프로그램/드라이버 충돌, 네트워크 및 셸 오류를 **8대 영역(심층 92개 / 빠른 점검 49개 프로브)**으로 자동 스캔해 근본 원인을 분석하고 **182개 원클릭 복구 도구**로 수리하는 통합 진단·수리 스위트입니다.

---

## 🔍 2. 주요 사용 흐름

1. **자동 오류 스캔 (`AutoDiagnosticsPanel`)**:
   - 상단 **사전 점검 스트립**에서 실행 환경·관리자 권한·엔진 준비 상태를 확인하고, 스캔 완료 시 OS 에디션·`DisplayVersion`·`UBR` 빌드와 함께 **CPU·GPU·메인보드·BIOS·RAM 구성·최근 KB·복원 지점 수·Secure Boot·TPM·BitLocker·VBS·안정성 지수·배터리 잔여 수명** 텔레메트리를 한눈에 확인할 수 있으며, WinPE·멀티부팅·외장 USB 연결 환경에서는 **대상 OS 드라이브 선택기(`볼륨 재탐색` · 수동 드라이브 지정 지원)**로 점검할 Windows 볼륨을 지정하거나 **오프라인 하이브 마운트 진단** 서랍을 열어 `SYSTEM`·`SOFTWARE`·`SAM` 하이브 파일 상태와 레지스트리 설정을 바로 검증할 수 있습니다.
   - **오프라인 레지스트리 하이브 마운트 진단 (`OfflineHiveAuditDrawer`)**: 선택한 드라이브의 `Windows\System32\config` 하이브를 임시 마운트(`reg load` -> 점검/복구 -> 3회 검증 `reg unload`)하여 `SYSTEM\Select`·`ControlSet`, `BootExecute`, 부팅 저장소 드라이버(`storahci`/`stornvme`), `SafeBoot` 잠금, 핵심 OS 서비스 13종 비활성(`Start=4`), `CBS\RebootPending`, `CrashControl` 덤프, `Winlogon` 셸 누락/변조, `.exe` 실행 연결 손상, `IFEO` 디버거 하이재킹, `AppInit_DLLs`, WU/Defender/UAC 정책을 정밀 진단하며, **하이브 안전 백업**·**RegBack 복원**·**백업 후 이상 키 일괄 복구**를 지원합니다.
   - 선택한 영역과 깊이에 따른 **예상 소요 시간**을 확인하고 **원클릭 즉시 시작 프리셋(지금 빠른 점검 / 전체 심층 정밀 / 업데이트·BSOD·부팅 긴급 / 블루스크린 코드 점검)**이나 **앱 실행 시 빠른 점검 자동 시작** 토글을 활용할 수 있으며, **8대 점검 대상 영역 선택** 카드에서 각 영역의 **항목 보기(세부 항목 펼치기)**로 실제 검사 목록을 확인하거나 심층 스캔 시 **`DISM·WMI 고속 제외`** 토글로 무거운 저장소 검사를 건너뛰고 빠르게 정밀 점검할 수 있습니다.
   - **블루스크린(BSOD) · 심층 로그 · 부팅·보안 정밀 점검**: `BugCheck 1001`·`Kernel-Power 41` 이벤트 로그, `Minidump(*.dmp)` 바이너리 헤더, `LiveKernelReports` 덤프(심층 전용), `setupapi.dev.log`, `fltMC` 미니필터·GPU 컨트롤러 상태, `WHEA-Logger` 전조, `CBS.log`·`Panther\setuperr.log`, 최근 KB·EFI ESP 여유 공간·`bcdedit` 부트 플래그·VSS 복원 지점 수, `ProfileList\*.bak` 임시 프로필 오류, DNS/TCP Auto-Tuning, `powercfg /lastwake`·`/requests` 절전 방해 요청, `PrintService/Admin` 인쇄 오류, NTFS Dirty 비트(`fsutil`, 심층 전용), 동적 `$sysDrv` 기반 `hiberfil.sys` 점유, SSD/NVMe `StorageReliabilityCounter`(Wear/온도), `Defender` 위험 예외 경로·방화벽 프로필 및 비표준 예약 작업을 통합 점검하며 **블루스크린 코드 조회**로 40종 BSOD 스톱 코드를 즉시 검색·수리할 수 있습니다.
   - 스캔 진행 중에는 **경과 시간 타이머**와 함께 병렬 실행 중인 모든 영역의 상태(`대기 · 점검 중 · 완료`)가 실시간으로 표시되며, 스캔·일괄 복구·커널 명령 실행 중에는 **전역 작업 잠금 및 진행률 카드(우측 상단)**가 표시되어 다른 중복 조작·단축키 실행을 방지합니다(자동 스캔 진행 중에는 카드의 **중지** 버튼으로 언제든 안전 취소 가능).
   - 스캔 결과는 근본 원인 그룹별로 정리되며 **1단계 안전 즉시 → 2단계 심층·드라이버 → 3단계 수동·재부팅** 순서의 권장 복구 로드맵과 **안전 일괄 복구**를 제공합니다.
   - WinPE 또는 멀티부팅 오프라인 볼륨 선택 시 `DISM /Image: /ScratchDir:`, `SFC /OFFBOOTDIR=/OFFWINDIR=`, `pending.xml`, 캐시·덤프 정리에 더해 오프라인 하이브 마운트·부트 복구(`enableMinidump`, `fixWUPolicies`, `fixDefender`, `fixWindowsUpdate`, `repairServices`, `fixWinRE`, `fixPnP`, `defenderScan`) 등 **27종 오프라인 지원 복구 명령**이 대상 드라이브 경로로 자동 전환 실행되며(PowerShell 미탑재 WinPE에서도 **CMD 네이티브 오프라인 진단/드라이브 탐색 엔진** 및 쓰기 가능 `X:\Windows\Temp` RAMDisk 자동 전환 지원 · 프로브 실패/대상 OS 미존재 시 거짓 정상 대신 빨간 오류 경고 표출 · 하이브 `try/finally` 안전 언로드 · 다국어 표준 SID · PowerShell 5.1 정규식 무결성 적용), 실행 중 서비스 제어·스토어 명령은 호스트 OS 보호를 위해 차단 안내합니다.
   - **PC 환경 맞춤 판정 및 오진 방지 (`environmentContextService.ts`)**: `SecurityCenter2`에 등록된 타사 백신/방화벽(`AhnLab V3`, `ALYac`, `Kaspersky`, `Bitdefender`, `ESET` 등)이 활성화된 경우 `WinDefend`/`mpssvc` 대기 상태를 정상 환경으로 판정해 제외하며, 임시 분리된 USB/주변장치(`Code 45`, `!Present`, `Code 21/47`), 수동 사용중지(`Code 22`), VPN/가상 어댑터 오류를 핵심 하드웨어 드라이버 결함과 분리해 요약 카드와 리포트에 **PC 환경 맞춤 판정 적용됨** 항목으로 투명하게 표시합니다.
   - **요약 우선 3단 뷰 전환 (`요약 (기본)` / `상세 문제 · 8대 영역` / `백업 롤백 · WinPE 복구`)**: 스캔 완료 시 핵심 건강 점수, 환경 맞춤 필터 요약, 근본 원인 클러스터와 안전 일괄 복구 버튼이 있는 요약 화면을 기본 노출하고, 상세 문제 감사/개별 영역 재스캔 및 복구·롤백 도구로 즉시 전환할 수 있습니다.
   - **일괄 복구 전 자동 백업 & 앱 내 원클릭 롤백 (`RollbackManagerDrawer`)**: 일괄 복구 및 레지스트리 변경 항목 실행 전 영향받는 `.reg` 키와 서비스 시작 유형(`StartMode`)·상태(`Status`) 스냅샷을 자동 생성하며, 상단 롤백 관리자에서 스냅샷 조회·**원클릭 롤백**(`reg import` + `Set-Service`)·삭제·Windows 시스템 복원(`rstrui.exe`) 실행을 지원합니다.
   - **WinPE · 오프라인 EFI/BCD 부트로더 자동 재구축 & 타사 드라이버 제거 (`WinpeBootDriverDrawer`)**: GPT EFI 시스템 파티션(ESP)을 안전하게 임시 마운트(`try/finally` 해제)하여 `BCD` 백업 후 `UEFI`/`BIOS`/`ALL` 모드로 `bcdboot`·`bootsect` 재구축을 수행하며, 한/영 `dism /Image:`·`pnputil` 기반 타사 `oem*.inf` 드라이버 열거·검색·안전 제거(엄격한 `oem*.inf` 검증)를 제공합니다.
   - 주의가 필요한 복구 항목 실행 전 **명령 미리보기, 복사 및 변경 레지스트리 자동 `.reg` 백업 확인 창**이 표시되며, 실행 실패 시 원인별 대처 안내와 **가이드 마법사/스크립트 복사** 도구가 제공됩니다.
   - 스캔 프로필을 저장/전환하거나, 이전 스캔 결과와 비교해 **해소됨·신규·재발** 상태를 추적하고 **Markdown / JSON / 인쇄용 HTML** 리포트로 내보낼 수 있습니다.
2. **가이드 자동 재부팅 · 1회성 자동 복귀 · 사후 해결 검증**:
   - `netReset`, `dism`, `sfc`, `deletePendingXml`, `disableSmb1`, `resetSecPol`, `fixSleepWakeBug` 등 재부팅이 필요한 복구가 완료되면 **재부팅 및 자동 복귀 안내 창**(`REBOOT_GUIDANCE`)이 자동으로 표시됩니다(닫거나 보류한 경우 상단 노란 재부팅 바 및 배너에서 언제든 다시 열기 가능).
   - 15초 자동 카운트다운(일시정지·15초 연장·나중에 재부팅 지원)과 함께 Windows 작업 스케줄러(`AhBiBaroFixPostRebootResume`) 또는 `RunOnce`에 `--resume-after-reboot` 1회성 실행을 등록하며, `deletePendingXml` 적용 후 `DISM`/`SFC`가 남아 있는 경우 안전 체크포인트로 중단해 재부팅 뒤 잠금 해제 상태에서 이어서 실행합니다.
   - 재부팅 직후 컴퓨터가 시작되면서 `--resume-after-reboot`로 자동 실행되면 시작과 동시에 **앱 오류 수집 중 팝업 창**(`POST_REBOOT_COLLECTION`)이 즉시 열려 초기화·부팅 안정화 대기(`LastBootUpTime` `35초` 미만 및 `TrustedInstaller` 활성 시 `5~18초` 가변 대기, **대기 건너뛰고 바로 오류 수집** 지원)·후속 복구·8대 영역 실시간 오류 수집 현황과 경과 시간을 표시합니다(수집 중 **창 숨기기**로 백그라운드 전환 및 상단 복귀 카드 **오류 수집 현황 창 보기**로 재열기 가능, 완료 시 재부팅 전·후 이슈/해소 건수/건강 점수 비교 요약 제공).
   - **도메인 격리 · 과거 이벤트 오진 방지 기준선**: 수정 적용 시각·재부팅 안정화 완료 시점 기준선(`%LOCALAPPDATA%\AhBiYout\remediation_baseline.json`)은 참여한 도메인별로 격리 적용되어 타 도메인의 최신 이벤트를 가리지 않으며, 기준선 이전의 과거 `WindowsUpdateClient`, `BugCheck`, `Kernel-Power 41`, `Minidump`, `NDIS/Tcpip`, 앱 충돌 및 `Diagnostics-Performance` 로그는 자동 제외됩니다(필요 시 상단 기준선 바의 **기준선 초기화** 버튼으로 전체 원본 이력 점검 가능 · 상세 검증 규격은 [`TEST_SCENARIOS.md`](./TEST_SCENARIOS.md) 및 `npm test` 참고).
3. **증상 해결 마법사 (`SymptomWizardPanel`) & Windows Fix Wizard 지식베이스 동기화**:
   - 증상 카테고리를 선택하면 `Windows Fix Wizard` 지식베이스와 연결된 해결 절차, 명령어 미리보기·복사, 내장 원클릭 복구 실행을 바로 수행할 수 있습니다.
   - 지식베이스는 GitHub Raw 및 GitHub Pages **이중 미러 폴백**, ID 중복 제거, 변경 건수(`+신규`) 추적을 지원하며, **실행 직후 인터넷이 연결되지 않은 상태(오프라인/Wi-Fi 초기화 지연/WinPE)**에서는 내장 시드·로컬 캐시로 우선 동작한 뒤 네트워크 복구(`online` 이벤트·지수 백오프·네트워크 복구 도구 실행 후) 시 백그라운드에서 자동으로 최신 가이드를 재동기화합니다.
4. **통합 명령 팔레트 (`Ctrl+Shift+P`) & 182개 원클릭 해결 (`ExtraTab`)**:
   - `Ctrl+Shift+P`로 182개 원클릭 복구, 217+개 Fix Wizard 가이드, 셸 도구를 즉시 검색·실행하거나, 전체 뷰에서 10대 카테고리의 항목을 실행하고 `수집된 오류 해결 가이드 · Windows Fix Wizard` 헤더의 **지금 동기화 / 연결 확인 및 재동기화** 버튼으로 즉시 수동 동기화할 수도 있습니다(다른 작업이 실행 중일 때는 충돌 방지를 위해 잠금 처리됨).
5. **GitHub Releases 실시간 자동 업데이트 & 인앱 설치 · 기본 브라우저 연동**:
   - 앱 실행 시(오프라인 시작 후 온라인 복구 시 자동 재확인 포함) 백그라운드에서 [AhBiYout-all/AhBi_BaroFix](https://github.com/AhBiYout-all/AhBi_BaroFix/releases)의 최신 릴리즈를 확인하며, 무시하지 않은 새 버전이 있으면 **상단 우측 업데이트 아이콘이 깜빡이며** 클릭 시 업데이트 팝업을 엽니다(`Ctrl+Shift+P` 팔레트·다시 확인·자동 확인 토글·버전 무시 설정 지원).
   - Electron 및 Tauri v2 데스크톱 앱에서는 **자동 다운로드 및 설치**로 `.exe` 파일 무결성(`MZ` PE 헤더)을 검증한 뒤(다운로드/실행 중 ESC 조기 닫기 차단) Setup 실행 또는 Portable 백그라운드 교체·재실행을 바로 수행할 수 있으며, 브라우저 다운로드 폴백 및 OS 기본 웹 브라우저 외부 링크 안전 연동도 지원합니다.

---

## 📦 3. 설치, 포터블, 창 제어 및 배포 안내 (Unpacked Multi-File · Tauri v2 · Portable · 방화벽)

- **상단 우측 창 제어**: Electron 데스크톱 앱과 Tauri v2 데스크톱 앱 모두 상단 우측에서 **최소화 · 최대화/복원 · 닫기**를 바로 사용할 수 있습니다.
- **설치판 및 포터블(무설치) 지원**: 표준 Electron 설치판(`AhBi_BaroFix-Setup-v0.14.0.exe`) · 포터블(`AhBi_BaroFix-Portable-v0.14.0.exe`)과 WebView2 기반 Tauri v2 설치판(`AhBi_BaroFix-Tauri-Setup-v0.14.0.exe`) · 포터블(`AhBi_BaroFix-Tauri-Portable-v0.14.0.exe`) 중 환경에 맞는 버전을 선택해 실행할 수 있으며, Win32 토큰 기반 관리자 판별과 네이티브 UAC 승격(`ShellExecuteW`)을 지원합니다.
- **기존 설치 감지**: 설치판 실행 시 이미 설치된 버전이 발견되면 **기존 버전 삭제 후 새로 설치 / 덮어쓰기 / 설치 중단** 중 선택해 진행할 수 있습니다.
- **무인 설치(Silent Install)**: `AhBi_BaroFix-Setup-v0.14.0.exe /S` (또는 `AhBi_BaroFix-Tauri-Setup-v0.14.0.exe /S`, `install.bat /S`) 실행 시 확인 창 없이 자동으로 설치됩니다.
- **방화벽 사전 등록**: 설치 중 Windows 방화벽에 **기본 이름(`AhBi_BaroFix`)**과 **버전 포함 이름(`AhBi_BaroFix v0.14.0`)** 규칙을 조용히 등록하며, 프로그램 제거 시 자동으로 정리됩니다.
