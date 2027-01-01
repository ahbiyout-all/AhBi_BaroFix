# 🛠️ AhBi_BaroFix (v0.72.11)

**AhBi_BaroFix**는 Windows 10/11 및 WinPE 오프라인 환경에서 발생하는 시스템 오류, 블루스크린(BSOD) 코드, 업데이트 실패, 네트워크 장애를 자동 진단하고 **182개 검증된 원클릭 복구 도구**로 즉시 해결하는 경량 통합 복구 스위트입니다.

## 🚀 주요 기능 (Key Features)

- **Windows 자동 오류 스캔 & 정밀 진단 (간단/전문가 모드 · 8개 영역 · 110개 심층 / 49개 빠른 점검 · 병렬 + WinPE/멀티부팅 오프라인)**:
  - 상단 **`간단` / `전문가`** 모드 토글(최초 실행 간단 모드 기본)로 핵심 스캔·원클릭 인쇄·쉬운 요약(`.txt`) 저장과 고급 엔지니어링 도구(8대 영역 선택·오프라인 하이브 마운트·WinPE 부트/드라이버 복구·정책 해제 이력·182종 원클릭 복구 도구)를 손쉽게 전환합니다.
  - 스캔 전 **권한·실행 환경·엔진 사전 점검 스트립**, **WinPE/멀티부팅 대상 OS 드라이브 선택기(외장·이동식 볼륨 재탐색 및 수동 지정)**, **오프라인 레지스트리 하이브(`SYSTEM`·`SOFTWARE`·`SAM`) 마운트 진단·안전 백업·일괄 복구 서랍**, **예상 소요 시간 산출 · 8대 영역 세부 항목 펼치기 · 심층 스캔용 `DISM·WMI 고속 제외` 토글 · 원클릭 즉시 시작 프리셋 4종**, **앱 실행 시 빠른 점검 자동 시작 옵션**, **병렬 진행 실시간 영역 상태·단계 레일·경과 시간 모니터**를 제공합니다.
  - 상단 요약 스트립과 리포트에 **OS `DisplayVersion`/`UBR`·CPU·GPU·메인보드·BIOS·RAM DIMM·최근 KB·VSS 복원 지점·Secure Boot·TPM 2.0·BitLocker·VBS·안정성 지수·배터리 잔여 수명** 텔레메트리를 수집·표시하며, 타사 백신/방화벽·임시 USB(`Code 45`)·GPO/MDM/Intune 정책 오진 억제 및 **12종 교차 PC 환경 관계 판정**, **일반 가정·사무용 무영향/고오탐지 오류 자동 필터링·자동 등록·2탭 수동 예외 조회/추가/삭제 관리 대화상자 및 `Auto-Guard` 자동 보호(50종)**, **블루스크린(BSOD) 40종 카탈로그·`.dmp` 파싱·블루스크린 코드 조회**를 지원합니다.
  - WinPE 또는 보조 Windows 드라이브 선택 시 대상 OS 드라이브(`${targetDrive}`)를 겨냥한 오프라인 `DISM /Image: /ScratchDir:`·`SFC /OFFWINDIR=`·`pending.xml`·`System.evtx`·`.dmp`·오프라인 하이브/EFI·BCD 재구축·타사 `oem*.inf` 백업/제거/복원 및 **27종 오프라인 지원 복구 분기**를 수행합니다.
  - 연관 오류를 근본 원인 클러스터로 자동 묶어 **단계별 권장 복구 순서 및 일괄 복구 전 자동 `.reg`/서비스 백업 · 원클릭 롤백**을 지원하며, 자동 복구 및 DISM·WMI·최적화 작업 실패나 권한 오류(`0x80070005`·`Error 740`) 발생 시 하단 **전역 원클릭 대체 복구 알림 패널**·실패 카드·재검증 요약에서 **관리자 권한 즉시 재실행 · 1순위/단계별 대체 복구 실행 · CLI 복구 명령 복사**를 제공합니다. 이전 스캔 대비 **Diff 추적**, **쉬운 요약(`.txt`) / 원클릭 인쇄 / Markdown / JSON / CSV / 인쇄용 HTML** 내보내기를 제공합니다.
  - **Windows Update 다중 재부팅 자동 복귀 · 단계별 진행 안내 · 사후 해결 검증**: 재부팅 필요 복구 시 `[1/3] 세션 저장 → [2/3] 다중 훅 등록 → [3/3] OS 재부팅` 진행 표시와 함께 불변 사용자 SID 작업 스케줄러(`PT6S`)·`schtasks.exe` 폴백·UTF-16LE 시작프로그램 **VBScript 보조 훅**(UAC 차단 회피)·1190 타이머 자동 해제로 Windows 업데이트 재부팅 후에도 안전하게 복귀해 가변 안정화 대기 후 과거·부팅 노이즈를 제외한 **해결 확인 / 추가 점검 필요 / 적용 실패** 판정을 제공합니다.
- **PC 판매점 출고 검수서 · 커스텀 인쇄 템플릿 (`DeliveryReportTab` / `CustomPrintTemplateModal`) & PDF 내보내기**:
  - 자동 스캔 사양·진단 점수 원클릭 연동, **Windows CIM/WMI 기반 CPU·메인보드·BIOS·RAM·비USB SSD/NVMe·GPU 부품 시리얼(S/N) 자동 추출(OEM 더미 필터링)**, **다중 저장장치 및 Windows OS 설치 디스크 별도 구분(담당자용 USB 장치 자동 제외)**, **전역 설정·출고 검수서·커스텀 인쇄 템플릿 간 매장 정보/도장·사인 양방향 실시간 동기화**, **문서/주문번호 및 생성 파일 이름 규칙(`{PREFIX}`, `{DATE}`, `{CUSTOMER}`, `{CERT}`, `{TAG}` 등 5종 프리셋) 설정**, **출고 검수서 · 수리 내역 영수증(공임·부품 단가 프리셋 8종 · 커스텀 프리셋 관리 · 공급가/부가세 10% 토글 · 자동 합계 · A4/80mm 감열지) 커스텀 템플릿 모달 및 샌드박스 실시간 미리보기/즉시 인쇄/PDF 내보내기**를 지원합니다.
- **경량 HTTP 보고서 전송 · `수신함 · 인쇄` (`ServerSyncModal` / `ServerInboxTab`)**:
  - 서버 IP·포트 설정·세션 전용 공유 키 및 오프라인 재전송 대기열을 통해 출고 검수서·자동 진단 보고서를 사장님 PC 수신함으로 전송하며, **설치형(Install) 버전 전용** 단일 포트 HTTP 수신 서버(`/api/health`, `/api/reports`)가 수신된 보고서를 5초마다 자동 갱신해 **바로 인쇄**, **편집 후 인쇄**(`report_edit` 세션), 샌드박스 미리보기 및 PDF 저장을 지원합니다.
- **통합 명령 팔레트 (`Ctrl+Shift+P`) & Fix Wizard 지식베이스**:
  - `Ctrl+Shift+P`로 182개 내장 복구 명령, `Windows Fix Wizard` 217+ 수집 가이드(GitHub Raw/Pages 이중 미러 폴백 · ID 중복 제거 · 오프라인/지연 부팅 시 로컬 우선 로드 후 네트워크 연결·복구 직후 자동 재동기화), 셸 도구를 한 곳에서 즉시 검색·실행할 수 있습니다.
- **10대 카테고리 182개 원클릭 복구 도구**:
  - OS 복구(DISM/SFC/WinRE), 네트워크/공유, 전원/절전·빠른 시작, 캐시 정제, 시스템·셸, 디스플레이/테마, Windows Update, 계정/UAC, 디스크/부팅 영역을 `evaluateFixPreflight` 통합 사전 점검(WinPE·오프라인·**Windows Home(`Core` 계열) 호환 분기** 포함)과 함께 원클릭으로 제어합니다.
- **하이브리드 런타임 · 인앱 자동 업데이트 & C++ 네이티브 사이드카**:
  - React 19 + TypeScript 기반 프론트엔드와 Electron/Tauri v2(상단 우측 깜빡임 업데이트 아이콘 클릭 팝업 · `MZ` PE 검증 기반 Setup/Portable 인앱 자동 다운로드 및 교체 설치 · 작업 중 전역 실행 잠금/실시간 진행 바 · 기본 브라우저 외부 링크 연동 · 창 제어 포함)·C++17 네이티브 코어(`ahbiyout_core.exe`) 연동을 지원합니다.

## 📚 문서 (Docs)

- [문서 인덱스](docs/INDEX.md)
- [사용자 가이드](docs/USER_GUIDE.md)
- [단위 테스트 시나리오](docs/TEST_SCENARIOS.md) (`TS-01`~`TS-102`, 269종)
- [패치 노트](docs/PATCH_NOTES.md)
- [깃허브 운영·릴리즈 가이드](docs/GITHUB_GUIDE.md)

## 🌐 공식 채널 (Official Channels)

- **개발자**: AhBiYout
- **저작권**: AhBiYout
- **소속회사**: (주)청운정보시스템 ([https://www.cisnet.co.kr](https://www.cisnet.co.kr))
- **GitHub**: [https://github.com/AhBiYout-all/AhBi_BaroFix](https://github.com/AhBiYout-all/AhBi_BaroFix)
- **공식 구글 블로그**: [https://ahbiyoutvibe.blogspot.com/](https://ahbiyoutvibe.blogspot.com/)

---
Copyright © 1998-2027 AhBiYout. All Rights Reserved.
