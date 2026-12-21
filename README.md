# 🛠️ AhBi_BaroFix (v0.21.0)

**AhBi_BaroFix**는 Windows 10/11 및 WinPE 오프라인 환경에서 발생하는 시스템 오류, 블루스크린(BSOD) 코드, 업데이트 실패, 네트워크 장애를 자동 진단하고 **182개 검증된 원클릭 복구 도구**로 즉시 해결하는 경량 통합 복구 스위트입니다.

## 🚀 주요 기능 (Key Features)

- **Windows 자동 오류 스캔 & 정밀 진단 (8개 영역 · 92개 심층 / 49개 빠른 점검 · 병렬 + WinPE/멀티부팅 오프라인)**:
  - 스캔 전 **권한·실행 환경·엔진 사전 점검 스트립**, **WinPE/멀티부팅 대상 OS 드라이브 선택기(외장·이동식 볼륨 재탐색 및 수동 지정)**, **오프라인 레지스트리 하이브(`SYSTEM`·`SOFTWARE`·`SAM`) 마운트 진단·안전 백업·일괄 복구 서랍**, **예상 소요 시간 산출 · 8대 영역 세부 항목 펼치기 · 심층 스캔용 `DISM·WMI 고속 제외` 토글 · 원클릭 즉시 시작 프리셋(지금 빠른 점검 / 전체 심층 정밀 / 업데이트·BSOD·부팅 긴급 / 블루스크린 코드 점검)**, **앱 실행 시 빠른 점검 자동 시작 옵션**, **병렬 진행 실시간 영역 상태·경과 시간 모니터**를 제공합니다.
  - 상단 요약 스트립과 리포트에 **OS `DisplayVersion`/`UBR`·CPU·GPU·메인보드·BIOS·RAM DIMM·최근 KB·VSS 복원 지점·Secure Boot·TPM 2.0·BitLocker·VBS·안정성 지수·배터리 잔여 수명** 텔레메트리를 수집·표시하며, 업데이트·네트워크·BSOD·앱 충돌·무결성·성능·주변장치·보안 8개 선택 영역에서 **블루스크린(BSOD) 스톱 코드 40종 카탈로그 · `.dmp`/`LiveKernelReports` 헤더 파싱 · `CrashControl`(`enableMinidump`) · `WHEA-Logger`**, `CBS.log`/`Panther\setuperr.log`/`setupapi.dev.log`, EFI ESP 여유 공간·`bcdedit` 플래그, `ProfileList\*.bak`, `fltMC` 미니필터, NTFS Dirty 비트·SSD/NVMe Wear/온도, `powercfg`/인쇄/Defender 예외·방화벽 프로필 및 비표준 예약 작업을 심층 분석하며 **블루스크린 코드 조회** 서랍에서 즉시 스톱 코드를 검색·조치할 수 있습니다.
  - WinPE 또는 보조 Windows 드라이브 선택 시 대상 OS 드라이브(`${targetDrive}`)를 겨냥한 오프라인 `DISM /Image: /ScratchDir:`·`SFC /OFFWINDIR=`·`pending.xml`·`System.evtx`·`.dmp`·오프라인 하이브/BCD 진단 및 **27종 오프라인 지원 복구 분기**(`fixWinRE`·`fixPnP`·`defenderScan`·`RegBack` 복원 포함, `[gc]::Collect()` 3회 검증 하이브 언로드 · 다국어 표준 SID · 실시간 호스트 보호 가드 적용)를 수행합니다.
  - 연관 오류를 근본 원인 클러스터로 자동 묶어 **단계별 권장 복구 순서 및 안전 일괄 복구**를 지원하며, 주의 항목 실행 전 **명령어 미리보기·복사 및 레지스트리 자동 `.reg` 백업**, 실패 시 **원인 안내 + 가이드 마법사 fallback**을 제공합니다.
  - 사용자 지정 스캔 프로필 저장, 이전 스캔 대비 **개선·신규·재발 상태 추적(Diff)**, **Markdown / JSON / 인쇄용 HTML** 상세 진단 리포트 내보내기를 지원합니다.
  - **가이드 자동 재부팅 · 1회성 복귀 · 부팅 안정화 대기 · 과거 이벤트 오진 방지**: 재부팅 필요 복구 시 15초 카운트다운 안내 후 작업 스케줄러/`RunOnce` 1회성 복귀로 잔여 `DISM`/`SFC` 및 재검증 스캔을 자동 완주합니다. 복귀 직후에는 부팅 경과 시간과 `TrustedInstaller` 활성 여부에 따라 `5~18초` 가변 안정화 대기(**바로 시작** 건너뛰기 지원, 비재부팅 즉시 재검증 `2초` 반영 대기) 후 기준선(`remediation_baseline.json`)을 갱신해 과거·부팅 노이즈를 제외한 **해결 확인 / 추가 점검 필요 / 적용 실패** 판정을 제공합니다.
- **통합 명령 팔레트 (`Ctrl+Shift+P`) & Fix Wizard 지식베이스**:
  - `Ctrl+Shift+P`로 182개 내장 복구 명령, `Windows Fix Wizard` 217+ 수집 가이드(GitHub Raw/Pages 이중 미러 폴백 · ID 중복 제거 · 오프라인/지연 부팅 시 로컬 우선 로드 후 네트워크 연결·복구 직후 자동 재동기화), 셸 도구를 한 곳에서 즉시 검색·실행할 수 있습니다.
- **10대 카테고리 182개 원클릭 복구 도구**:
  - OS 복구(DISM/SFC/WinRE), 네트워크/공유, 전원/절전·빠른 시작, 캐시 정제, 시스템·셸, 디스플레이/테마, Windows Update, 계정/UAC, 디스크/부팅 영역을 원클릭으로 제어합니다.
- **하이브리드 런타임 · 인앱 자동 업데이트 & C++ 네이티브 사이드카**:
  - React 19 + TypeScript 기반 프론트엔드와 Electron/Tauri v2(상단 우측 깜빡임 업데이트 아이콘 클릭 팝업 · `MZ` PE 검증 기반 Setup/Portable 인앱 자동 다운로드 및 교체 설치 · 작업 중 전역 실행 잠금/실시간 진행 바 · 기본 브라우저 외부 링크 연동 · 창 제어 포함)·C++17 네이티브 코어(`ahbiyout_core.exe`) 연동을 지원합니다.

## 📚 문서 (Docs)

- [문서 인덱스](docs/INDEX.md)
- [사용자 가이드](docs/USER_GUIDE.md)
- [단위 테스트 시나리오](docs/TEST_SCENARIOS.md)
- [패치 노트](docs/PATCH_NOTES.md)

## 🌐 공식 채널 (Official Channels)

- **개발자**: AhBiYout
- **저작권**: AhBiYout
- **소속회사**: (주)청운정보시스템 ([https://www.cisnet.co.kr](https://www.cisnet.co.kr))
- **GitHub**: [https://github.com/AhBiYout-all/AhBi_BaroFix](https://github.com/AhBiYout-all/AhBi_BaroFix)
- **공식 구글 블로그**: [https://ahbiyoutvibe.blogspot.com/](https://ahbiyoutvibe.blogspot.com/)

---
Copyright © 1998-2026 AhBiYout. All Rights Reserved.
