# 📘 AhBi_BaroFix v0.9.5 사용자 가이드 (User Guide)
**문서 식별자**: `DOC-AHBI-USER-GUIDE-v0.9.5`  
**기준 버전**: AhBi_BaroFix v0.9.5  
**저작권**: Copyright © 1998-2026 AhBiYout. All Rights Reserved. ((주)청운정보시스템 / [cisnet.co.kr](https://www.cisnet.co.kr))  

---

## 📌 1. 개요

**AhBi_BaroFix**는 Windows 10/11 및 WinPE 오프라인 환경에서 블루스크린(BSOD) 코드, 업데이트 오류, 응용프로그램/드라이버 충돌, 네트워크 및 셸 오류를 **8대 영역(심층 69개 / 빠른 점검 48개 프로브)**으로 자동 스캔해 근본 원인을 분석하고 **182개 원클릭 복구 도구**로 수리하는 통합 진단·수리 스위트입니다.

---

## 🔍 2. 주요 사용 흐름

1. **자동 오류 스캔 (`AutoDiagnosticsPanel`)**:
   - 상단 **사전 점검 스트립**에서 실행 환경·관리자 권한·엔진 준비 상태를 확인하고, WinPE 또는 멀티부팅 환경에서는 **대상 OS 드라이브 선택기(`볼륨 재탐색` 지원)**로 점검할 Windows 볼륨을 지정할 수 있습니다.
   - 선택한 영역과 깊이에 따른 **예상 소요 시간**을 확인하고 **원클릭 즉시 시작 프리셋(지금 빠른 점검 / 전체 심층 정밀 / 업데이트·BSOD·부팅 긴급 / 블루스크린 코드 점검)**이나 **앱 실행 시 빠른 점검 자동 시작** 토글을 활용할 수 있습니다.
   - **블루스크린(BSOD) 코드 정밀 점검 & 직접 조회**: `BugCheck 1001`·`Kernel-Power 41` 이벤트 로그, `Minidump(*.dmp)` 바이너리 헤더 직접 파싱, `CrashControl` 덤프 기록 설정(`enableMinidump`) 및 `WHEA-Logger` 하드웨어 전조를 함께 점검하며, **블루스크린 코드 조회** 버튼으로 40종 BSOD 스톱 코드를 즉시 검색해 원클릭 해결을 실행할 수 있습니다.
   - 스캔 진행 중에는 **경과 시간 타이머**와 함께 병렬 실행 중인 모든 영역의 상태(`대기 · 점검 중 · 완료`)가 실시간으로 표시됩니다.
   - 스캔 결과는 근본 원인 그룹별로 정리되며 **1단계 안전 즉시 → 2단계 심층·드라이버 → 3단계 수동·재부팅** 순서의 권장 복구 로드맵과 **안전 일괄 복구**를 제공합니다.
   - WinPE 또는 멀티부팅 오프라인 볼륨 선택 시 `DISM /Image: /ScratchDir:`, `SFC /OFFBOOTDIR=/OFFWINDIR=`, `pending.xml`, 캐시·덤프 정리 등 **19종 오프라인 지원 복구 명령**이 대상 드라이브 경로로 자동 전환 실행되며(하이브 `try/finally` 자동 언로드 · 다국어 표준 SID · 오프라인 프로브 실패 시 경고 표출 적용), 실행 중 서비스·레지스트리 변경 항목은 호스트 OS 보호를 위해 차단 안내합니다.
   - 주의가 필요한 복구 항목 실행 전 **명령 미리보기, 복사 및 변경 레지스트리 자동 `.reg` 백업 확인 창**이 표시되며, 실행 실패 시 원인별 대처 안내와 **가이드 마법사/스크립트 복사** 도구가 제공됩니다.
   - 스캔 프로필을 저장/전환하거나, 이전 스캔 결과와 비교해 **해소됨·신규·재발** 상태를 추적하고 **Markdown / JSON / 인쇄용 HTML** 리포트로 내보낼 수 있습니다.
2. **가이드 자동 재부팅 · 1회성 자동 복귀 · 사후 해결 검증**:
   - `netReset`, `dism`, `sfc`, `deletePendingXml`, `disableSmb1`, `resetSecPol`, `fixSleepWakeBug` 등 재부팅이 필요한 복구가 완료되면 **재부팅 및 자동 복귀 안내 창**(`REBOOT_GUIDANCE`)이 자동으로 표시됩니다(닫거나 보류한 경우 상단 노란 재부팅 바 및 배너에서 언제든 다시 열기 가능).
   - 15초 자동 카운트다운(일시정지·15초 연장·나중에 재부팅 지원)과 함께 Windows 작업 스케줄러(`AhBiBaroFixPostRebootResume`) 또는 `RunOnce`에 `--resume-after-reboot` 1회성 실행을 등록하며, `deletePendingXml` 적용 후 `DISM`/`SFC`가 남아 있는 경우 안전 체크포인트로 중단해 재부팅 뒤 잠금 해제 상태에서 이어서 실행합니다.
   - 재부팅 직후 복귀 시 시작 작업 등록을 즉시 정리하고 자동 검증 스캔을 수행하여 **해결 확인 · 추가 점검 필요 · 적용 실패** 항목별 판정 체크리스트를 표시합니다.
   - **과거 이벤트 오진 방지 기준선**: 수정 적용 시각 및 재부팅 복귀 시각(`%LOCALAPPDATA%\AhBiYout\remediation_baseline.json`) 이전의 과거 `WindowsUpdateClient`, `BugCheck`, `Kernel-Power 41`, `Minidump`, `NDIS/Tcpip`, 앱 충돌 및 `Diagnostics-Performance` 로그는 자동 제외되며, 필요 시 상단 기준선 바의 **기준선 초기화** 버튼으로 전체 원본 이력 점검으로 되돌릴 수 있습니다.
3. **증상 해결 마법사 (`SymptomWizardPanel`) & Windows Fix Wizard 지식베이스 동기화**:
   - 증상 카테고리를 선택하면 `Windows Fix Wizard` 지식베이스와 연결된 해결 절차, 명령어 미리보기·복사, 내장 원클릭 복구 실행을 바로 수행할 수 있습니다.
   - 지식베이스는 GitHub Raw 및 GitHub Pages **이중 미러 폴백**, ID 중복 제거, 변경 건수(`+신규`) 추적을 지원하며, **실행 직후 인터넷이 연결되지 않은 상태(오프라인/Wi-Fi 초기화 지연/WinPE)**에서는 내장 시드·로컬 캐시로 우선 동작한 뒤 네트워크 복구(`online` 이벤트·지수 백오프·네트워크 복구 도구 실행 후) 시 백그라운드에서 자동으로 최신 가이드를 재동기화합니다.
4. **통합 명령 팔레트 (`Ctrl+Shift+P`) & 182개 원클릭 해결 (`ExtraTab`)**:
   - `Ctrl+Shift+P`로 182개 원클릭 복구, 217+개 Fix Wizard 가이드, 셸 도구를 즉시 검색·실행하거나, 전체 뷰에서 10대 카테고리의 항목을 실행하고 `수집된 오류 해결 가이드 · Windows Fix Wizard` 헤더의 **지금 동기화 / 연결 확인 및 재동기화** 버튼으로 즉시 수동 동기화할 수도 있습니다.
5. **GitHub Releases 실시간 자동 업데이트 & 인앱 설치 · 기본 브라우저 연동**:
   - 앱 실행 시 및 상단 메뉴 바의 **업데이트(`v0.9.4`)** 버튼·`Ctrl+Shift+P` 팔레트를 통해 [AhBiYout-all/AhBi_BaroFix](https://github.com/AhBiYout-all/AhBi_BaroFix/releases)의 최신 릴리즈를 실시간 확인하며(다시 확인·시작 시 자동 확인 토글·버전 무시 설정 지원), 새 버전이 있으면 현재/최신 버전 비교와 실행 환경(Electron/Tauri · Setup/Portable)에 맞는 추천 배포 파일을 표시합니다.
   - Electron 및 Tauri v2 데스크톱 앱에서는 **자동 다운로드 및 설치**로 `.exe` 파일 무결성(`MZ` PE 헤더)을 검증한 뒤 Setup 실행 또는 Portable 백그라운드 교체·재실행을 바로 수행할 수 있으며, 브라우저 다운로드 폴백 및 OS 기본 웹 브라우저 외부 링크 안전 연동도 지원합니다.

---

## 📦 3. 설치, 포터블, 창 제어 및 배포 안내 (Unpacked Multi-File · Tauri v2 · Portable · 방화벽)

- **상단 우측 창 제어**: Electron 데스크톱 앱과 Tauri v2 데스크톱 앱 모두 상단 우측에서 **최소화 · 최대화/복원 · 닫기**를 바로 사용할 수 있습니다.
- **설치판 및 포터블(무설치) 지원**: 표준 Electron 설치판(`AhBi_BaroFix-Setup-v0.9.5.exe`) · 포터블(`AhBi_BaroFix-Portable-v0.9.5.exe`)과 WebView2 기반 Tauri v2 설치판(`AhBi_BaroFix-Tauri-Setup-v0.9.5.exe`) · 포터블(`AhBi_BaroFix-Tauri-Portable-v0.9.5.exe`) 중 환경에 맞는 버전을 선택해 실행할 수 있습니다.
- **기존 설치 감지**: 설치판 실행 시 이미 설치된 버전이 발견되면 **기존 버전 삭제 후 새로 설치 / 덮어쓰기 / 설치 중단** 중 선택해 진행할 수 있습니다.
- **무인 설치(Silent Install)**: `AhBi_BaroFix-Setup-v0.9.5.exe /S` (또는 `AhBi_BaroFix-Tauri-Setup-v0.9.5.exe /S`, `install.bat /S`) 실행 시 확인 창 없이 자동으로 설치됩니다.
- **방화벽 사전 등록**: 설치 중 Windows 방화벽에 **기본 이름(`AhBi_BaroFix`)**과 **버전 포함 이름(`AhBi_BaroFix v0.9.5`)** 규칙을 조용히 등록하며, 프로그램 제거 시 자동으로 정리됩니다.
