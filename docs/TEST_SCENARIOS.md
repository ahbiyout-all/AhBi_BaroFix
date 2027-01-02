# 🧪 AhBi_BaroFix 단위 테스트 시나리오 (Unit Test Scenarios)

**문서 식별자**: `DOC-AHBI-TEST-SCENARIOS-v0.61.0`  
**기준 버전**: AhBi_BaroFix v0.61.0 (총 71개 스위트 · 182종 단위 테스트)  
**테스트 러너**: `npm test` (`scripts/run_unit_tests.mjs` ➔ `esbuild` TS 번들 + Node.js `node:test` / `node:assert/strict`)  
**테스트 스위트 경로**: `tests/core.unit.test.ts`

---

## 📋 테스트 시나리오 총괄표

| 시나리오 ID | 대상 모듈 / 계층 | 검증 범위 및 회귀 방지 목적 | 케이스 수 |
| :--- | :--- | :--- | :---: |
| **TS-01** | `powerShellCommands.ts` | Null/비정상 `payload` 크래시 방어, `escapePsString` 인젝션 차단, GUID/`HH:mm`/ISO/정수 클램핑 | 5 |
| **TS-02** | `remediationBaselineService.ts` | `maxIso` 기반 디스크 `fixCutoffs` 병합, 도메인별 재부팅 컷오프 격리, `bsod_driver` 사전 기준선 보존 | 3 |
| **TS-03** | `windowsAutoScanner.ts` | 빠른 49 / 심층 110 / `skipHeavy` 108 프로브 정합성, `deepOnly` 게이트, 동적 `$sysDrv`, 레거시 도메인 확장 | 5 |
| **TS-04** | `scanIntelligence.ts` | 방화벽/프로필 클러스터 오분류 방지, 3단계 로드맵 정렬, 이전 스캔 Diff 판정, 프로필 저장/삭제 | 4 |
| **TS-05** | `gitHubUpdaterService.ts` | GitHub HTTPS 화이트리스트 URL 검증, Electron/Tauri Setup·Portable `.exe` 선택, SemVer 2.0.0 비교 | 3 |
| **TS-06** | `fixCommandCatalog.ts` | WinPE 오프라인 복구 27종 정합성 및 대상 드라이브 경로 전환, `.reg` 백업 키 추출·인용부호 이스케이프 | 3 |
| **TS-07** | `systemBootstrapper.ts` | WinPE CMD 폴백 `EditionID`/`IS_PE`/`USER`/`IS_ADMIN` 파싱 및 정규식 검증 | 2 |
| **TS-08** | `main.js`, `lib.rs`, `winpeDialog.ts` | Electron/Tauri `save-file` 경로 탈출 차단, `clean_win_path`, `winpeDialog` XSS 이스케이프 및 `autofocus` 회귀 검증 | 3 |
| **TS-09** | `windowsAutoScanner.ts`, `systemBootstrapper.ts`, `ModalRenderer.tsx`, `rebootResumeService.ts` | WinPE 무-PowerShell CMD 폴백 스캔, 오선택 드라이브 검출, 프로브 실패 은폐 차단, CMD 다중 드라이브 탐색, `run_cmd`/쓰기 가능 Temp, `REBOOT_GUIDANCE` 정적 번들·세션 정규화 검증 | 7 |
| **TS-10** | `rebootResumeService.ts`, `PostRebootCollectionModal.tsx`, `ModalRenderer.tsx`, `useAppStore.ts` | 재부팅 직후 부팅 동기 감지(`?resumeReboot=1`/Tauri/`rebooting`), 폴백 세션 생성, `POST_REBOOT_COLLECTION` 정적 번들·진행 상태 전이 검증 | 2 |
| **TS-11** | `PostRebootCollectionModal.tsx`, `useAppStore.ts` | 재부팅 후 오류 수집 모달 백그라운드 숨기기·계속 실행 안내 및 에러 상태 관리 견고성 검증 | 2 |
| **TS-12** | `environmentContextService.ts`, `windowsAutoScanner.ts` | 타사 백신/방화벽 감지·Defender/방화벽 오진 억제, 임시 USB(`Code 45`)·사용중지(`Code 22`)·가상 어댑터 분리 및 Live 스캔 `environmentContext` 검증 | 4 |
| **TS-13** | `rollbackService.ts`, `RollbackManagerDrawer.tsx` | 롤백 `.reg`/키/서비스명 보안 검증, 내보내기 크기·서비스 복원 검증, 오프라인 빈 롤백 거부, 2단계 전체 삭제 확인 및 원클릭 롤백 라이프사이클 검증 | 3 |
| **TS-14** | `winpeBootRecoveryService.ts`, `AutoDiagnosticsPanel.tsx`, `RollbackManagerDrawer.tsx`, `WinpeBootDriverDrawer.tsx`, `DiagnosticResultsSummaryView.tsx` | 드라이브/`oem*.inf` 인젝션 방어, 다중 디스크 ESP 우선 매칭·EFI/BCD 재구축·PS 5.1 안전 구문, 한/영 DISM·pnputil 파싱·제거, 요약 우선 모듈 및 서랍 안전성/접근성/다국어 검증 | 5 |
| **TS-15** | `winpeBootRecoveryService.ts`, `WinpeBootDriverDrawer.tsx`, `AutoDiagnosticsPanel.tsx` | BSOD/크래시 로그 ↔ `oem*.inf` 타사 드라이버 직접·시그니처 매칭, 의심 드라이버 상단 강조 및 `BSOD 의심만` 필터 연동 검증 | 2 |
| **TS-16** | `reportBundleService.ts`, `environmentContextService.ts` | 이동식 진단 리포트 JSON 번들(`ahbi_barofix_report_v1`) 내보내기/불러오기 검증·레거시 호환·오류 차단 및 도메인/GPO/MDM 관리 정책 판정 검증 | 2 |
| **TS-17** | `environmentContextService.ts`, `windowsAutoScanner.ts`, `diagnosticReportFormatter.ts`, `DiagnosticIssuesAuditView.tsx` | 도메인/GPO/MDM 정책 플래그 연동, 정책 잠금 이슈 자동 일괄 복구 제외, 클러스터 제외 및 Markdown/UI `[POLICY LOCKED]` 표기 검증 | 2 |
| **TS-18** | `reportBundleService.ts`, `ImportedReportBanner.tsx`, `AutoDiagnosticsPanel.tsx` | 불러온 JSON 리포트 기준선 변환(`reportToBaselineEntry`) 및 현재 상태 자동 비교 Diff, 리포트 포매터·배너 모듈 분리 검증 | 2 |
| **TS-19** | `winpeBootRecoveryService.ts`, `WinpeBootDriverDrawer.tsx` | `oem*.inf` 삭제 전 자동 백업(Live/WinPE PS 5.1 안전 구문), 백업 실패 시 삭제 중단, 의심 전체 선택 및 일괄 제거 UI 검증 | 2 |
| **TS-20** | `environmentContextService.ts`, `windowsAutoScanner.ts`, `offlineHiveDiagnostics.ts`, `bsodStopCodeCatalog.ts`, `previewProbeCatalog.ts` | AD/Intune/MDM/Entra ID 감지, 오프라인 하이브 `policyContext` 연동·안내 배너, BSOD/프리뷰 카탈로그 분리 및 `49/92` 정합성 검증 | 3 |
| **TS-21** | `winpeBootRecoveryService.ts`, `WinpeBootDriverDrawer.tsx` | 백업 경로 보안 검증, 백업 이력 저장(`ahbi_driver_backups_v1`), Live/WinPE 원클릭 재설치·복원 UI 검증 | 2 |
| **TS-22** | `diagnosticReportFormatter.ts`, `DiagnosticResultsSummaryView.tsx`, `DiagnosticPresetsBar.tsx`, `AutoDiagnosticsPanel.tsx` | UTF-8 BOM CSV 내보내기·수식 인젝션 방어, 요약 뷰 조직 정책 배지, 프리셋 바 안전 분리 검증 | 2 |
| **TS-23** | `offlineHiveDiagnostics.ts`, `OfflineHiveAuditDrawer.tsx` | 오프라인 하이브 진단 이력 저장(`ahbi_offline_hive_history_v1`), 비교 Diff 계산, Markdown/JSON 리포트 내보내기 및 UI 연동 검증 | 2 |
| **TS-24** | `DiagnosticIssuesAuditView.tsx`, `DiagnosticScopeConfigSection.tsx`, `AutoDiagnosticsPanel.tsx` | 2단계 확인 기반 정책 잠금 개별 해제(기본 제외 유지) 및 스캔 프로필·영역 선택 모듈 분리 검증 | 2 |
| **TS-25** | `offlineHiveDiagnostics.ts`, `OfflineHiveAuditDrawer.tsx` | 오프라인 하이브 JSON 불러오기 검증(래퍼/레거시/차단), 기준선 변환 및 비교/원본 전환 UI 연동 검증 | 2 |
| **TS-26** | `environmentContextService.ts`, `diagnosticReportFormatter.ts`, `reportBundleService.ts`, `DiagnosticRecoveryTab.tsx`, `DiagnosticCommandPreviewModal.tsx` | 정책 수동 해제 감사 이력 저장·MD/HTML/CSV/JSON 리포트 표기 및 복구 탭·미리보기 모달 분리 검증 | 2 |
| **TS-27** | `reportBundleService.ts`, `DiagnosticPolicyOverrideDrawer.tsx`, `DiagnosticIssuesAuditView.tsx`, `AutoDiagnosticsPanel.tsx` | 불러온 JSON 리포트 `policyOverrides` 보존·검증, 정책 해제 감사 이력 조회·필터·CSV·비우기 패널 및 UI 배지 연동 검증 | 2 |
| **TS-28** | `offlineHiveDiagnostics.ts`, `OfflineHiveAuditDrawer.tsx`, `DiagnosticPreFlightBar.tsx`, `DiagnosticVerificationSummary.tsx`, `AutoDiagnosticsPanel.tsx` | 오프라인 하이브 CSV/HTML 보안 내보내기, 기준선 이력 개별 삭제·2단계 비우기 및 사전 준비 바·재검증 요약 분리 경량화 검증 | 2 |
| **TS-29** | `offlineHiveReportFormatter.ts`, `offlineHiveDiagnostics.ts`, `OfflineHiveAuditDrawer.tsx`, `DiagnosticScanProgressPanel.tsx`, `AutoDiagnosticsPanel.tsx` | 하이브 포매터·파서 모듈 분리(재내보내기 호환), 하이브 검색/상태/이상 항목만 필터 및 스캔 진행 매트릭스 분리 경량화 검증 | 2 |
| **TS-30** | `environmentContextService.ts`, `DiagnosticIssuesAuditView.tsx`, `DiagnosticPolicyOverrideDrawer.tsx`, `diagnosticReportFormatter.ts`, `reportBundleService.ts` | 정책 잠금 수동 해제 선택형 사유 메모(200자 정제·저장), UI 입력·검색·CSV 및 MD/HTML/CSV/JSON 리포트 반영 검증 | 2 |
| **TS-31** | `useAppStore.ts`, `EngineerMenuBar.tsx`, `App.tsx`, `AutoDiagnosticsPanel.tsx`, `ExtraTab.tsx`, `DiagnosticHeaderToolbar.tsx` | 간단 모드 기본 시작·`uiMode` 저장/정규화 및 상단 토글 기반 전문가 도구·범위·터미널·카탈로그 고급 옵션 분기 검증 | 2 |
| **TS-32** | `diagnosticReportFormatter.ts`, `DiagnosticHeaderToolbar.tsx`, `DiagnosticStabilizeCard.tsx`, `AutoDiagnosticsPanel.tsx` | 쉬운 요약 텍스트 포매터(`formatDiagnosticSummaryText`), 원클릭 인쇄/저장 연동 및 상단 툴바·안정화 카드 분리 경량화 검증 | 2 |
| **TS-33** | `environmentContextService.ts`, `windowsAutoScanner.ts`, `diagnosticReportFormatter.ts`, `DiagnosticResultsSummaryView.tsx` | 12종 다중 교차 PC 환경 관계 판정(충돌·암호화·연쇄·폼팩터·가상화), 스캐너 연동 및 MD/HTML/쉬운 요약/UI 반영 검증 | 2 |
| **TS-34** | `deliveryInspectionService.ts`, `DeliveryReportTab.tsx`, `ExtraTab.tsx`, `AutoDiagnosticsPanel.tsx` | 판매점 출고 검수서 자동 사양/판정 연동, 매장·이력 저장, A4 인쇄용 HTML XSS 이스케이프 및 신규 탭 등록 검증 | 2 |
| **TS-35** | `deliveryInspectionService.ts`, `DeliveryReportTab.tsx` | 다중 저장장치(NVMe/SATA/HDD) 파싱·Windows 설치 디스크 별도 표시·우선 정렬 및 A4 HTML/TXT/UI 반영 검증 | 2 |
| **TS-36** | `deliveryInspectionService.ts`, `DeliveryReportTab.tsx` | 출고 검수 체크리스트 프리셋(내장 6종·사용자 저장/삭제) 및 정상 외 일괄 상태 변경(4상태×2범위) 검증 | 2 |
| **TS-37** | `deliveryInspectionService.ts`, `DeliveryReportTab.tsx` | 체크리스트 항목별 자주 쓰는 메모 프리셋(12개×5종 한/영), 자동완성 및 빈 메모 대표값 채우기 검증 | 2 |
| **TS-38** | `deliveryInspectionService.ts`, `DeliveryReportTab.tsx` | 특이사항 · 무상 보증/A/S 안내 문구 기본 저장(1,000자 확장) 및 재사용 상용구 저장/적용/삭제 검증 | 2 |
| **TS-39** | `deliveryInspectionService.ts`, `DeliveryReportTab.tsx` | 출고 검수 체크리스트 12개 항목 개별 제외·복원, 판정/A4·TXT 생략 및 기본 제외·프리셋 저장 검증 | 2 |
| **TS-40** | `main.js`, `preload.js`, `systemApi.ts`, `deliveryInspectionService.ts`, `DeliveryReportTab.tsx` | 출고 검수 보고서 파일명 정제·A4 PDF CSS, 보안 `printToPDF`(`javascript: false`), 폴백 및 `sandbox=""` 미리보기 검증 | 2 |
| **TS-41** | `reportServerService.ts`, `ServerSyncModal.tsx`, `ServerInboxTab.tsx`, `installer.nsh`, `main.js` | 서버 IP 검증·세션 키 비영구화·대기열·CSV·설치형 전용 게이팅 및 월별 분할 gzip/SHA-256 중복 차단·`scrypt` 인증 검증 | 2 |
| **TS-42** | `rebootResumeService.ts`, `main.js`, `RebootGuidanceModal.tsx`, `RebootToast.tsx`, `DiagnosticScanProgressPanel.tsx`, `PostRebootCollectionModal.tsx` | Windows 업데이트 재부팅 후 SID 작업 스케줄러·`schtasks.exe`·UTF-16LE 시작프로그램 VBS 보조 훅·1190 타이머 해제·부팅 정리 및 단계별 진행 알림 검증 | 3 |
| **TS-43** | `rebootResumeService.ts`, `main.js`, `ServerSyncModal.tsx`, `ServerInboxTab.tsx`, `DeliveryReportTab.tsx`, `RebootGuidanceModal.tsx`, `RebootToast.tsx` | 심층 감사 회귀 검증(VBS WMI 순회, 4중 훅 정리, 원자적 임시 파일 삭제, 서버 포트 실시간 재바인딩, 모달 재오픈 동기화·`finally`·`Escape`·재부팅 완료 유예) | 3 |
| **TS-44** | `homeOfficeExclusionService.ts`, `HomeOfficeExclusionDrawer.tsx`, `DiagnosticResultsSummaryView.tsx`, `DiagnosticIssuesAuditView.tsx`, `diagnosticReportFormatter.ts` | 가정·사무용 무영향 오류 35종 엄선 카탈로그 안전성, 프로필/별칭/개별 토글/`policyLocked` 우선권, 4종 리포트 반영 및 UI 연동 검증 | 3 |
| **TS-45** | `deliveryInspectionService.ts`, `DeliveryNumberingRulesModal.tsx`, `DeliveryReportTab.tsx`, `reportServerService.ts` | 출고 검수서 매장 도장·사인 사진 보안 검증, 문서·주문번호 규칙 설정 모달 및 담당자용 USB 저장장치 자동 제외 검증 | 4 |
| **TS-46** | `main.js`, `preload.js`, `systemApi.ts`, `types.ts`, `ServerBackupCard.tsx`, `ServerInboxTab.tsx` | 설치형 전용 보고서 서버 백업·복원 엔진(SHA-256 검증·압축 상한·복원 전 안전 백업·공유 키 제외·7종 IPC 게이팅) 및 UI 안전 연동 검증 | 2 |
| **TS-47** | `fixFailureDiagnosisService.ts`, `FixFailureDiagnosisCard.tsx`, `main.js`, `useSystem.ts`, `ExtraTab.tsx`, `DiagnosticIssuesAuditView.tsx`, `DiagnosticVerificationSummary.tsx` | 해결 실패 원인 판별(명령어 오류 vs 환경 차단 vs 대체 방법 권장 vs 미확정), `exitCode`/원시 오류 캡처, 대체 키 검증 및 UI 연동 | 3 |
| **TS-48** | `ShopStampSignatureUploader.tsx`, `SettingsModal.tsx`, `useModalStore.ts`, `ModalRenderer.tsx`, `QuickModalLauncher.tsx`, `EngineerMenuBar.tsx`, `DeliveryReportTab.tsx` | 공용 매장 도장·사인 이미지 업로드/미리보기(MIME·용량·보안·확대 `Escape`), 전역 설정 모달 등록 및 `DeliveryReportTab` 실시간 동기화 검증 | 2 |
| **TS-49** | `homeOfficeExclusionService.ts`, `HomeOfficeExclusionDrawer.tsx`, `DiagnosticResultsSummaryView.tsx`, `DiagnosticIssuesAuditView.tsx`, `diagnosticReportFormatter.ts` | 고오탐지 9종 규칙 확장(총 44종: 40/44), 연관 실제 오류·용량 부족·`critical` 등급 자동 보호(`Auto-Guard`) 및 4종 리포트/UI 연동 검증 | 3 |
| **TS-50** | `fixFailureDiagnosisService.ts`, `ShopStampSignatureUploader.tsx`, `SettingsModal.tsx`, `ServerBackupCard.tsx`, `main.js` | `v0.39.1` 심층 감사 회귀 검증(실패 근거 격리·단일 자리 Win32 코드, Base64 패딩, 백업 복원 중복 제거·리비전 병합·샤드 정리, 설정/백업 모달 접근성·클램핑) | 3 |
| **TS-51** | `homeOfficeExclusionService.ts`, `HomeOfficeExclusionDrawer.tsx`, `DiagnosticResultsSummaryView.tsx` | 추가 고오탐지 6종 규칙(총 50종: 44/50), `RealTime=false` 근거 기반 `Auto-Guard`, 안전한 고오탐지 자동 등록 엔진 및 UI 연동 검증 | 3 |
| **TS-52** | `homeOfficeExclusionService.ts`, `FalsePositiveExceptionManagerModal.tsx`, `DiagnosticResultsSummaryView.tsx`, `HomeOfficeExclusionDrawer.tsx`, `DiagnosticIssuesAuditView.tsx`, `SettingsModal.tsx` | 수동 오탐지 예외 CRUD·중복/핵심 오류 보호 차단, 자동 등록 단건 해제 opt-out, `off` 프로필 적용/리포트 표기 및 다중 진입점 UI 보안 검증 | 3 |
| **TS-53** | `homeOfficeExclusionService.ts`, `ExceptionCategoryStatsChart.tsx`, `FalsePositiveExceptionManagerModal.tsx`, `DiagnosticResultsSummaryView.tsx`, `HomeOfficeExclusionDrawer.tsx` | 카테고리별 누적 필터링 통계 기록(`MAX_FILTER_STATS_HISTORY = 30`), `scanId` 중복 차단, 출처/추이 차트 데이터 빌더 및 Recharts 안전 연동 검증 | 3 |
| **TS-54** | `fixFailureDiagnosisService.ts`, `FixFailureDiagnosisCard.tsx`, `DiagnosticVerificationSummary.tsx`, `homeOfficeExclusionService.ts`, `ExceptionCategoryStatsChart.tsx`, `FalsePositiveExceptionManagerModal.tsx`, `reportServerService.ts`, `main.js`, `preload.js`, `ServerInboxTab.tsx` | 원클릭 관리자 재실행/우선순위 대체 복구, `Auto-Guard`·항목별 TOP 10·기간 필터·CSV/PNG·막대 클릭 드릴다운 및 `/api/exceptions` 중앙 동기화 검증 | 3 |
| **TS-55** | `FalsePositiveExceptionManagerModal.tsx`, `ExceptionCategoryStatsChart.tsx` | 관리 대화상자 실시간 자동 보호(`Auto-Guard`) 차단 건수 요약 카드·펼침 사유·바로가기 및 통계 패널 상시 표시 TOP 10 차트 검증 | 2 |
| **TS-56** | `windowsAutoScanner.ts`, `DiagnosticScopeConfigSection.tsx`, `DiagnosticScanProgressPanel.tsx` | `DISM·WMI 고속 제외` 시간 단축 계산기, 범위 예상 시간 배너 및 진행 중 실시간 상태·남은 예상 시간 표시 검증 | 2 |
| **TS-57** | `reportServerService.ts`, `ExceptionServerSyncPanel.tsx`, `FalsePositiveExceptionManagerModal.tsx` | 오탐지 예외 중앙 서버 동기화 설정·연결 테스트·비비밀 상태 기록·안전 교체 확인 및 안전 API 연동 검증 | 2 |
| **TS-58** | `fixFailureDiagnosisService.ts`, `RecoveryGuidanceAlertPanel.tsx`, `AccessibleStatusBanner.tsx`, `ExtraTab.tsx` | `ALTERNATIVE_FIX_MAP` 카탈로그 실존 전수 검증, 권한/DISM/WMI 실패 가이드·격리 및 전역 원클릭 복구 알림 UI 연동 검증 | 2 |
| **TS-59** | `fixFailureDiagnosisService.ts`, `reportServerService.ts`, `systemApi.ts`, `main.js`, `AccessibleStatusBanner.tsx`, `RecoveryGuidanceAlertPanel.tsx`, `FalsePositiveExceptionManagerModal.tsx`, `DiagnosticScanProgressPanel.tsx` | `v0.47.1` 심층 감사 회귀 검증(최적화 CLI 명령 정확도·드라이브 정규화, 외부 URL/호스트/`autoRegisteredMeta` 검증, 멀티부팅 오프라인 배너·복사 오류 안내·동기화 가드) | 3 |
| **TS-60** | `windowsLogDiagnosticsService.ts`, `previewProbeCatalog.ts`, `windowsAutoScanner.ts` | `v0.48.0` 확장 Windows 기록 18종 통합(11개 순수 파서, 카탈로그 키·드라이브 검증, `Security.evtx` 건수 전용 비식별 및 WinPE CMD 폴백) | 3 |

| **TS-61** | `EngineerMenuBar.tsx`, `powerShellCommands.ts`, `package-lock.json` | `v0.49.0` 상단 바 Windows 시스템 복원 지점 버튼, 안전 가드, 실패 정직 반환 및 CI Lockfile 동기화 검증 | 2 |
| **TS-62** | `vite.config.ts`, `windowsAutoScanner.ts`, `diagnosticReportFormatter.ts`, `DiagnosticScanProgressPanel.tsx`, `DiagnosticResultsSummaryView.tsx` | `v0.50.0` 프리뷰 호스트 허용·순환 청크 해소, 스캔 예외 격리, 실시간 진행/오류 스트림 및 상세 오류 리포트 복사 검증 | 3 |
| **TS-63** | `remediationBaselineService.ts`, `windowsAutoScanner.ts`, `windowsLogDiagnosticsService.ts`, `ExtraTab.tsx`, `AutoDiagnosticsPanel.tsx`, `DiagnosticVerificationSummary.tsx`, `rebootResumeService.ts` | `v0.51.0` 사후 검증 강화(미필터 이벤트/파일 로그 컷오프, 비동기 기준선 영속성, `auto_scan` 명시적 성공 판정, 4상태 검증 감사 및 UI 분포) 검증 | 3 |
| **TS-64** | `remediationBaselineService.ts`, `windowsAutoScanner.ts`, `AutoDiagnosticsPanel.tsx`, `DiagnosticVerificationSummary.tsx` | `v0.52.0` 레지스트리·파일 시스템 상태 캐시(Remediation Baseline) 대조, 단일 배치 프로브, 회귀·정책·비재부팅 실패 은폐 차단 및 UI 요약 검증 | 3 |
| **TS-65** | `remediationBaselineService.ts`, `SettingsModal.tsx`, `ExtraTab.tsx`, `AutoDiagnosticsPanel.tsx` | `v0.53.0` 수정 항목 베이스라인 캐시 수동 초기화(2단계 확인), `activeTaskLock` 가드, `auto_scan` 전환 및 전체 재검사 이벤트 동기화 검증 | 2 |
| **TS-66** | `App.tsx`, `useSystem.ts`, `mockDataStore.ts`, `systemApi.ts` | `v0.54.0`~`v0.55.0` `CommandTerminal` 및 `lastCommands` 완전 제거·허위 데몬 시작 항목 정리 검증 | 2 |
| **TS-67** | `FalsePositiveExceptionManagerModal.tsx`, `package.json` | `v0.56.0` 오탐지 통계 차트(`recharts`)·중앙 서버 동기화 패널 제거 및 핵심 예외 CRUD 보존 검증 | 1 |
| **TS-68** | `ServerInboxTab.tsx`, `ExtraTab.tsx` | `v0.58.0` 경량 HTTP 수신·바로 인쇄 전용 `ServerInboxTab` 복구 및 백업/예외동기화 UI 제거 유지 검증 | 1 |
| **TS-69** | `printTemplateService.ts`, `CustomPrintTemplateModal.tsx`, `ServerInboxTab.tsx`, `DeliveryReportTab.tsx` | `v0.59.0` 커스텀 출고 검수서/수리 영수증 템플릿 모달, 금액 합산, HTML 이스케이프 및 A4/80mm 출력 검증 | 2 |
| **TS-70** | `deliveryInspectionService.ts`, `DeliveryNumberingRulesModal.tsx`, `DeliveryReportTab.tsx`, `printTemplateService.ts` | `v0.60.0` 출고 검수서 생성 파일 이름 규칙 프리셋, 빈 토큰 축약 및 Windows 예약어/경로탈출 방어 검증 | 2 |
| **TS-71** | `fixFailureDiagnosisService.ts`, `fixCommandCatalog.ts`, `ExtraTab.tsx`, `deliveryInspectionService.ts`, `printTemplateService.ts`, `ServerInboxTab.tsx`, `main.js` | `v0.61.0` 복구 성공 판정 정확도, Windows 부품 시리얼(S/N) 자동 추출, 수신함 편집 후 인쇄, 매장·템플릿 통합 및 미사용 백업/예외동기화 백엔드 정리 검증 | 4 |

---

## 📝 상세 테스트 시나리오 명세

### TS-01. PowerShell 명령 생성기 입력 검증 및 인젝션 방어 (`powerShellCommands.ts`)
- **TS-01-1 (`escapePsString` 특수문자 이스케이프)**: 백틱(`` ` ``), 큰따옴표(`"`), 달러 기호(`$`)가 포함된 입력이 PowerShell 큰따옴표 리터럴 안전 시퀀스(`` `` ``, `` `" ``, `` `$ ``)로 변환되는지 검증한다.
- **TS-01-2 (`undefined`/`null`/원시값 `payload` 방어)**: `payload` 없이 호출하거나 `null`, 문자열을 전달해도 `TypeError` 없이 안전하게 처리(`null` 또는 기본 명령 반환)되는지 검증한다.
- **TS-01-3 (전원·타이머·CPU·스케줄러 경계 클램핑 및 형식 검증)**:
  - `set-power-timeouts`: 음수 및 `99999` 초과 분 입력 시 `[0, 99999]` 범위로 클램핑된다.
  - `set-cpu-power-policy`: `-10`, `250` 입력 시 `[0, 100]` 범위로 클램핑된다.
  - `set-active-power-plan`: 유효한 GUID(`xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`)만 허용하고 악성 문자열 주입 시 오류 메시지를 반환한다.
  - `register-daily-shutdown`: `HH:mm` 형식(`23:45`)만 허용하고 인용부호·메타문자 포함 시 거부(`throw`)한다.
  - `shutdown-timer-start`: 음수/`1e12` 초 입력 시 `[0, 315360000]`으로 제한한다.
- **TS-01-4 (날짜 입력 검증)**: `update-pause-toggle`에 비정규 문자열이 들어와도 기본 ISO 날짜(`2099-12-31T00:00:00Z`)로 안전 폴백되고, `update-os-install-date`에 잘못된 날짜가 들어와도 `Invalid Date` 예외 없이 유효한 ISO 타임스탬프로 대체된다.
- **TS-01-5 (서비스·Defender 제외 경로 이스케이프)**: `defender-add-exclusion` 및 `service-control`에 `$env:TEMP`·`"` 포함 시 이스케이프된 안전 인자가 생성된다.

### TS-02. 재부팅/복구 기준선 격리 및 디스크 병합 (`remediationBaselineService.ts`)
- **TS-02-1 (도메인 간 `lastRebootResumedAt` 오염 방지)**: `network_dns` 도메인에 대해 `recordPostRebootBaselineCutoff(..., ['network_dns'], t2)`를 호출한 뒤, 복구에 참여하지 않은 `perf_power` 및 `update_store`의 `getEffectiveDomainEventCutoff`가 `null`을 유지하여 타 도메인 최신 장애가 숨겨지지 않는지 검증한다.
- **TS-02-2 (`bsod_driver` 사전 기준선 보존)**: `t1`에 `enableMinidump` 적용 후 재부팅 완료 시점 `t2 > t1`에 `recordPostRebootBaselineCutoff(['enableMinidump'], ['bsod_driver'], t2)`가 호출되면 `bsodCutoffIso`는 `t1`(재부팅 도중 발생한 BSOD 포착용)을 유지하고 `runtimeEventCutoffIso`는 `t2`를 반환하는지 검증한다.
- **TS-02-3 (디스크 ↔ 로컬 스토리지 `fixCutoffs` `maxIso` 병합)**: `hydrateRemediationBaselineFromDisk()` 실행 시 디스크 측의 더 최신 `fixCutoffs['sfc']`와 로컬 측의 더 최신 `fixCutoffs['dism']`가 손실 없이 모두 최신 타임스탬프로 병합되는지 검증한다.

### TS-03. 자동 스캔 프로브 정합성 및 도메인 관리 (`windowsAutoScanner.ts`)
- **TS-03-1 (프로브 카운트 정합성)**: `getProbeCountSummary(false)`가 `{ quick: 49, deep: 110 }`, `getProbeCountSummary(true)`가 `{ quick: 49, deep: 108 }`을 정확히 반환하는지 검증한다.
- **TS-03-2 (`deepOnly` 게이트 일치 검증)**: `chk_livekernel_dumps`와 `chk_ntfs_dirty_bit`가 프로브 스펙상 `deepOnly: true`로 표기되어 빠른 점검(49개)에서 제외되고 심층 점검(110개)에만 포함되는지, 또한 Live 스캔 코드도 동일하게 `depth === 'deep'` 분기 내부에 위치하고 `C:\hiberfil.sys` 하드코딩 없이 동적 `$sysDrv`를 사용하는지 검증한다.
- **TS-03-3 (레거시 도메인 ID 확장)**: `normalizeScanDomainList(['service_net', 'integrity_boot', 'update_store', 'invalid_domain'])` 호출 시 중복 없이 5개 현대 도메인(`update_store`, `network_dns`, `peripherals_audio`, `bsod_driver`, `integrity_disk`)으로 정규화되는지 검증한다.
- **TS-03-4 (예상 스캔 시간 산출)**: 빈 배열은 `{ minSec: 0, maxSec: 0, probeCount: 0 }`, Live 심층 전체 선택은 `quick` 및 `skipHeavyChecks=true`보다 높은 예상 시간과 `probeCount`를 반환하는지 검증한다.
- **TS-03-5 (전체 프리뷰 자동 스캔 End-to-End 실행)**: `runWindowsAutoScan(ALL_SCAN_DOMAIN_IDS, ...)`을 `quick`/`deep`으로 각각 실행해 49개 / 110개 프로브가 누락 없이 수행되고 `resolvedPreviewKeys`가 정상 제외되는지 검증한다.

### TS-04. 근본 원인 클러스터링 · Diff 비교 · 프로필 관리 (`scanIntelligence.ts`)
- **TS-04-1 (방화벽/임시 프로필 오분류 차단)**: `sec_firewall_profile_disabled`와 `app_temp_profile`이 `network_dns`가 아닌 각각 `security_policy`, `os_driver_crash`(또는 비네트워크 그룹)으로 분류되고, `chk_net_profile`만 `network_dns`로 분류되는지 검증한다.
- **TS-04-2 (3단계 복구 우선순위 정렬)**: `safeToBatch: true, estimatedSec: 3` 항목이 `stage: 1`, `estimatedSec: 12`가 `stage: 2`, `needsReboot: true` 항목이 `stage: 3` 순서로 정렬되는지 검증한다.
- **TS-04-3 (이전 스캔 대비 Diff 계산)**: 동일 도메인 교집합 내에서만 `resolvedIssues`, `newIssueIds`, `recurringIssueIds`를 정확히 산출하고 점수 변화(`scoreDelta`)를 계산하는지 검증한다.
- **TS-04-4 (사용자 프로필 저장·삭제)**: 공백 이름 거절, 유효 프로필 저장 및 삭제 후 내장 프리셋 보존을 검증한다.

### TS-05. GitHub Releases 자동 업데이트 검증 (`gitHubUpdaterService.ts`)
- **TS-05-1 (URL 화이트리스트 보안 검증)**: 공식 `AhBiYout-all/AhBi_BaroFix` HTTPS URL과 신뢰 호스트만 `true`를 반환하고, `http://`, 타인 저장소(`github.com/other/repo`), 공백·제어문자 포함 URL은 `false`를 반환하는지 검증한다.
- **TS-05-2 (런타임별 최적 `.exe` 자산 선택)**: `{ isTauri: false, isPortable: false }`, `{ isTauri: false, isPortable: true }`, `{ isTauri: true, isPortable: false }`, `{ isTauri: true, isPortable: true }` 4조합에 대해 비신뢰 호스트 URL을 걸러내고 정확한 에셋을 선택하는지 검증한다.
- **TS-05-3 (SemVer 2.0.0 버전 비교)**: `compareVersions`가 `v0.12.4 > 0.12.3`, `1.0.0 > 1.0.0-rc.2 > 1.0.0-rc.1 > 1.0.0-1`, 빌드 메타데이터 무시 규칙을 준수하는지 검증한다.

### TS-06. 복구 명령 카탈로그 · 오프라인 27종 정합성 (`fixCommandCatalog.ts`)
- **TS-06-1 (오프라인 지원 27종 완비 검증)**: `OFFLINE_SUPPORTED_FIX_KEYS.size === 27`이며 모든 키가 `FIX_COMMAND_CATALOG`에 존재하고 비어 있지 않은 오프라인 명령(대상 `D:\` 반영)을 반환하는지 검증한다.
- **TS-06-2 (미지원 키 오프라인 폴백)**: 오프라인 미지원 키(`netReset` 등)에 대해 `getContextualFixCommandSpec(..., { isOfflineTarget: true, targetDrive: 'D' })`가 `offlineSupported: false`를 반환하는지 검증한다.
- **TS-06-3 (레지스트리 키 추출 및 백업 스크립트 이스케이프)**: 동적 변수(`"$var"`)는 무시하고 정적 `HKLM\...` 경로만 추출하며 백업 경로의 작은따옴표(`'`)를 `''`로 이스케이프하는지 검증한다.

### TS-07. 시스템 부트스트래퍼 CMD 폴백 파싱 (`systemBootstrapper.ts`)
- **TS-07-1 (WinPE CMD 폴백 `EditionID`·권한 파싱)**: `windows.electron` 목업으로 CMD 폴백 응답(`IS_PE=YES`, `EditionID REG_SZ Enterprise`, `USER=SYSTEM`, `IS_ADMIN=NO`)을 주입했을 때 `bootstrapSystemEnv()`가 `editionId: 'Enterprise'`, `isWinPE: true`, `isAdmin: true`, `bootDrive: 'X:'`를 정확히 파싱하는지 검증한다. (정규식 `\s+` 이중 이스케이프 결함 회귀 방지)

### TS-08. 런타임 브리지·경로·다이얼로그 회귀 보안 검증 (`main.js`, `src-tauri/src/lib.rs`, `src/lib/winpeDialog.ts`)
- **TS-08-1 (`main.js` 방어 회귀)**: `save-file` 핸들러에 `path.basename` 및 `..`/`.` 거절 가드가 존재하고, `execute-system-action` 내에 미보호 `payload.` 참조가 남아 있지 않은지 검증한다.
- **TS-08-2 (`src-tauri/src/lib.rs` 경로 정화 회귀)**: `get_path`의 `"exe"` 분기가 `clean_win_path`를 호출하고 `save_file`이 `file_name()` 정화 및 `C:\AhBiYout_Data` 폴백을 갖추었는지 검증한다.
- **TS-08-3 (`winpeDialog.ts` HTML 안전성 회귀)**: 파일 탐색기 필터 렌더링에 `escapeHtml(options.filters[0].name)`와 유효한 `autofocus` 속성이 적용되어 있는지 검증한다.

### TS-09. WinPE CMD 폴백 스캔 · 프로브 실패 가드 · 다중 드라이브 탐색 (`windowsAutoScanner.ts`, `systemBootstrapper.ts`, `main.js`, `lib.rs`)
- **TS-09-1 (`hasPowerShell=false` WinPE CMD 네이티브 스캔)**: PowerShell 호출 없이 `runCmd`만으로 `D:` 오프라인 `pending.xml`, `SYSTEM` 하이브 `wuauserv Start=4`, `System.evtx` Stop 코드(`0x0000007b`)를 정밀 탐지하고 `totalChecks >= 9` 및 복구 이슈를 생성하는지 검증한다.
- **TS-09-2 (PowerShell 실패 시 CMD 자동 폴백)**: `hasPowerShell=true` 상태에서 `runPowerShell`이 `ENOENT` 등으로 실패할 때 0건 정상 오탐 없이 `scanDomainOfflineWinPECmd`로 자동 전환해 오프라인 OS 텔레메트리와 프로브를 완주하는지 검증한다.
- **TS-09-3 (오선택 WinPE 대상 드라이브 경고)**: `\Windows\System32`가 없는 드라이브 선택 시 `chk_winpe_target_missing` 및 `winpe_no_os_on_drive_*` 치명 이슈와 `summarizeProbeFailures().allProbesFailed === true`를 반환하는지 검증한다.
- **TS-09-4 (PS+CMD 전면 실패 시 정상 오탐 차단)**: PS와 CMD 모두 실패하면 모든 영역에 `chk_winpe_probe_status`를 기록하고 `summarizeProbeFailures()`가 `allProbesFailed: true`와 오류 사유를 반환해 UI가 "모두 정상"으로 오인 표시하지 않도록 보장한다.
- **TS-09-5 (CMD 다중 드라이브 탐색)**: `refreshDetectedWindowsDrives()`가 PowerShell 미사용 환경에서 `WINDRV=D|1` 및 `reg load` `CurrentBuild=22631+`를 파싱해 `D:` Windows 11 볼륨을 식별하는지 검증한다.
- **TS-09-6 (Electron 쓰기 가능 Temp 탐색 & Tauri 네이티브 `run_cmd`)**: `main.js` `isWritableDir` 및 `X:\Windows\Temp` 폴백, `src-tauri/src/lib.rs`의 `run_cmd` Tauri 커맨드 등록, `systemApi.ts`의 직접 호출 브리지 회귀를 검증한다.
- **TS-09-7 (`REBOOT_GUIDANCE` 정적 번들 & 재부팅 세션 정규화)**: `ModalRenderer.tsx`가 `RebootGuidanceModal` 등 핵심 셸 모달을 동적 청크 실패 위험 없는 정적 import로 포함하고, `normalizeRebootResumeSession`·`readLocalResumeSession`이 `completedFixes`/`remainingIssues`/`selectedDomains` 누락 레거시 JSON을 안전하게 기본값으로 정규화하는지 검증한다.

### TS-10. 재부팅 직후 앱 오류 수집 팝업 · 동기 부팅 감지 및 상태 전이 (`rebootResumeService.ts`, `ModalRenderer.tsx`, `useAppStore.ts`)
- **TS-10-1 (재부팅 직후 부팅 동기 트리거 감지 & 폴백 세션 생성)**: `getStartupPostRebootCandidate()`가 부트스트랩 비동기 대기 전에도 `?resumeReboot=1` URL 파라미터, `window.__TAURI_RESUME_REBOOT__`, `localStorage`의 `status: 'rebooting'` 세션을 즉시 판별해 팝업 표시를 지시하고, `createFallbackPostRebootResumeSession('d:')`가 디스크 파일 누락 시에도 `shouldVerifyRescan: true`와 정규화된 `'D'` 드라이브 세션을 생성하는지 검증한다.
- **TS-10-2 (`POST_REBOOT_COLLECTION` 정적 번들 & 수집 단계 상태 전이)**: `ModalRenderer.tsx`가 `PostRebootCollectionModal`을 정적 import(`React.lazy` 미사용)하고 `useModalStore`가 `'POST_REBOOT_COLLECTION'`을 정상 오픈하며, `useAppStore.postRebootCollection`이 `initializing` → `stabilizing` → `collecting`(8개 영역 상태·실시간 수집 건수) → `completed`(사전/사후 비교 점수 및 해소 건수)로 손실 없이 전이되는지 검증한다.

### TS-11. 재부팅 후 수집 모달 백그라운드 숨기기 및 에러 상태 관리 (`PostRebootCollectionModal.tsx`, `useAppStore.ts`)
- **TS-11-1 (백그라운드 계속 실행 안내 텍스트 검증)**: `PostRebootCollectionModal` 컴포넌트 소스에 사용자가 팝업을 숨겨도 백그라운드에서 수집이 계속 진행된다는 안내 문구(`창 숨기기 (백그라운드 계속)`)와 재열기 컨트롤이 포함되어 있는지 검증한다.
- **TS-11-2 (수집 중 에러 상태 및 메시지 격리)**: `useAppStore`의 `postRebootCollection` 상태 관리에서 `stage: 'error'`와 `errorMessage`가 발생할 때 크래시 없이 안전하게 에러 배너와 메시지가 렌더링되도록 상태 전이가 이루어지는지 검증한다.

### TS-12. PC 환경 맞춤 진단: 타사 백신·방화벽 및 임시 USB/주변장치 분리 (`environmentContextService.ts`, `windowsAutoScanner.ts`)
- **TS-12-1 (타사 백신·방화벽 및 가상/VPN 어댑터 감지)**: `AhnLab V3`, `ALYac`, `Kaspersky`, `Bitdefender`, `glasswire` 등 타사 보안 제품과 `WireGuard`/`Tailscale`/`vEthernet` 가상 어댑터를 식별하고 기본 `Windows Defender`/`Windows Firewall`은 제외하는지 검증한다.
- **TS-12-2 (타사 보안 활성 시 Defender/방화벽 오진 억제)**: 타사 백신/방화벽이 활성 상태일 때 `defenderStopSuppressed`·`defenderStaleSuppressed`·`firewallStopSuppressed`·`firewallProfileSuppressed` 및 `notes`가 정확히 생성되고, 타사 보안 부재 시에는 정상적으로 경고하는지 검증한다.
- **TS-12-3 (PnP 장치 오류 환경 분류)**: `Code 45`(미연결 USB), `Code 22`(사용자 수동 비활성), 가상 어댑터 노드를 핵심 하드웨어 드라이버 오류(`PCI\VEN_*`)와 분리하는지 검증한다.
- **TS-12-4 (Live 스캔 통합 오진 방지)**: 타사 백신(`AhnLab V3`), 미연결 USB(`Code 45`), 사용자 비활성 카메라(`Code 22`) 환경 목업으로 `runWindowsAutoScan`을 실행할 때 `sec_defender_stopped`, `sec_firewall_stopped`, `int_pnp_errors`가 억제되고 `report.environmentContext`에 `transientPnpCount: 1`, `disabledPnpCount: 1`이 정확히 기록되는지 검증한다.

### TS-13. 일괄 복구 전 자동 백업 및 앱 내 원클릭 롤백 (`rollbackService.ts`)
- **TS-13-1 (경로/키/서비스 인젝션 차단 및 대상 추출)**: `sanitizeRegFilePath`·`sanitizeRegKeyPath`·`sanitizeServiceName`이 `..` 경로 탈출·비`.reg` 확장자·명령 구분자(`;`, `"`)를 차단하고, 이슈 목록에서 `wuauserv`/`bits` 및 `CrashControl` 레지스트리 백업 대상과 스크립트를 정확히 생성하는지 검증한다.
- **TS-13-2 (스냅샷 생성·복원 스크립트·원클릭 롤백 라이프사이클)**: `capturePreBatchRollbackSnapshot` → `buildRollbackRestoreScript`(`reg.exe import`, `Set-Service`) → `executeOneClickRollback` → `deleteRollbackSnapshot` 흐름이 상태 유실 없이 완료되는지 검증한다.
- **TS-13-3 (내보내기 검증 · 실패 추적 · 빈 오프라인 스냅샷 거부 · 전체 삭제 확인)**: `buildPreBatchBackupScript`가 `$LASTEXITCODE -eq 0` 및 `.Length -gt 0`을 확인하고, `buildRollbackRestoreScript`가 `try/catch`(`-ErrorAction Stop`)로 성공 건수만 집계하며, 오프라인 메타데이터 전용 스냅샷 롤백 시 `rolledBackAt` 없이 `lastRollbackFailed: true`를 반환하는지 검증한다.

### TS-14. WinPE EFI/BCD 부트로더 재구축 · 타사 드라이버 제거 · 요약 우선 모듈화 (`winpeBootRecoveryService.ts`, `AutoDiagnosticsPanel.tsx`)
- **TS-14-1 (드라이브/`oem*.inf` 검증 및 스크립트 안전성)**: `sanitizeDriverInfName`이 `oem14.inf`만 허용하고 `acpi.inf` 및 `oem1.inf & whoami`를 거부하며, `buildEfiBcdAuditScript`/`buildEfiBcdRebuildScript`가 GPT ESP GUID, `bcdedit /export`, `bcdboot`, `bootsect`, `finally { Remove-PartitionAccessPath }`를 포함하는지 검증한다.
- **TS-14-2 (한/영 DISM·pnputil 파싱 및 프리뷰 드라이버 제거)**: 한글 DISM 출력 및 영문 `pnputil` 출력에서 `oem*.inf`만 파싱하고, `removeThirdPartyDriver`가 비정상 INF를 거부하며 정상 타사 드라이버 제거를 반영하는지 검증한다.
- **TS-14-3 (요약 우선 뷰 기본값 및 분리 모듈 구성)**: `AutoDiagnosticsPanel.tsx`가 기본 `resultsViewTab`을 `'summary'`로 초기화하고 `DiagnosticResultsSummaryView`, `DiagnosticIssuesAuditView`, `RollbackManagerDrawer`, `WinpeBootDriverDrawer`를 정적 조합하는지 검증한다.
- **TS-14-4 (PS 5.1 안전 구문 · 독립 종료 코드 · 서랍 안전성/테마/접근성)**: `buildEfiBcdAuditScript`/`buildEfiBcdRebuildScript`에 치명적 `$drv:\`/`$espLetter:\` 구문이 없고 `$($drv):\` 및 `$bcdExit`/`$bsExit`가 적용되었는지, `RollbackManagerDrawer`가 `listRollbackSnapshots()`·`isLight`·`role="dialog"`를 사용하고 직접 `localStorage.getItem`/`JSON.parse`를 호출하지 않는지, `WinpeBootDriverDrawer`가 `isLight`·`role="dialog"`·`requestIdRef`를 갖추었는지 검증한다.
- **TS-14-5 (다중 디스크 ESP 우선 매칭 · UEFI ESP 누락 차단 · `Promise.allSettled` · 영문 현지화)**: 대상 드라이브와 동일한 `DiskNumber`의 ESP를 우선 선택하고, `UEFI` 모드 ESP 누락 시 명시적으로 실패하며, `WinpeBootDriverDrawer`의 `Promise.allSettled`/검색창 `aria-label` 및 `DiagnosticResultsSummaryView`의 영문 현지화를 검증한다.

### TS-15. BSOD/크래시 ↔ 타사 `oem*.inf` 드라이버 자동 매칭 (`winpeBootRecoveryService.ts`, `WinpeBootDriverDrawer.tsx`)
- **TS-15-1 (직접 `.sys` 일치 및 시그니처 매칭)**: `extractBsodSuspectKeywords`·`matchSuspectDrivers`가 `nvlddmkm.sys`/`0x00000116`, `vgk.sys`, `customaudio.sys`를 타사 `oem*.inf`와 정확히 매칭하고 빈 힌트 시 오탐 없이 빈 객체를 반환하는지 검증한다.
- **TS-15-2 (서랍 연동 및 의심 필터 UI)**: `AutoDiagnosticsPanel`이 `suspectHints`를 `WinpeBootDriverDrawer`에 전달하고 서랍이 `matchSuspectDrivers`·`suspectOnly`(`BSOD 의심만`) 필터를 제공하는지 검증한다.

### TS-16. 이동식 진단 리포트 JSON 번들 · GPO/MDM 정책 판정 (`reportBundleService.ts`, `environmentContextService.ts`)
- **TS-16-1 (JSON 번들 내보내기/불러오기 스키마 검증)**: `buildPortableReportBundle`과 `parsePortableReportBundle`이 표준 번들(`ahbi_barofix_report_v1`)·레거시 리포트(점수 클램핑 포함)를 안전하게 파싱하고 빈 문자열·손상 JSON·타 스키마를 거부하는지 검증한다.
- **TS-16-2 (기업 도메인/GPO/MDM 관리 정책 판정)**: `evaluatePolicyEnvironment`가 비관리 PC에서는 오진 억제 없이 통과시키고, 도메인/MDM 관리 PC에서는 Windows Update·텔레메트리·Defender 정책을 `managed_policy` 설명 노트로 분류하는지 검증한다.

### TS-17. GPO/MDM 정책 잠금 라이브 연동 및 일괄 복구 자동 제외 (`environmentContextService.ts`, `windowsAutoScanner.ts`)
- **TS-17-1 (정책 잠금 및 클러스터 일괄 제외)**: 도메인 조인 PC에서 `envPolicyFlags`(`wuPolicyDisabled`, `defenderPolicyManaged`)가 집계되면 `buildFullScanReport`가 `svc_wu_policy_blocked`·`sec_defender_stopped`를 `policyLocked: true`, `safeToBatch: false`로 잠그고 클러스터 `safeBatchIssueIds`에서 제외하는지 검증한다.
- **TS-17-2 (리포트 및 감사 UI 표기)**: `formatDiagnosticReportMarkdown`과 `DiagnosticIssuesAuditView.tsx`가 정책 잠금 항목에 `[POLICY LOCKED]` 및 `정책 잠금 (자동 제외)` 배지를 표시하는지 검증한다.

### TS-18. 불러온 리포트 ↔ 현재 상태 자동 비교 및 모듈 분리 (`reportBundleService.ts`, `ImportedReportBanner.tsx`, `diagnosticReportFormatter.ts`)
- **TS-18-1 (자동 비교 Diff 정합성)**: `reportToBaselineEntry`가 불러온 JSON 리포트를 상세 기준선으로 변환하고 `computeScanComparisonDiff`가 건강도 변화량·해소·신규·지속/재발 이슈를 정확히 계산하는지 검증한다.
- **TS-18-2 (안전 분리 모듈 정적 검증)**: `diagnosticReportFormatter.ts` 및 `ImportedReportBanner.tsx` 파일 존재, `windowsAutoScanner.ts` 재내보내기, `AutoDiagnosticsPanel.tsx` 배너 연동 및 `!i.policyLocked` 선택 가드를 검증한다.

### TS-19. 타사 드라이버 삭제 전 자동 백업 및 일괄 제거 (`winpeBootRecoveryService.ts`, `WinpeBootDriverDrawer.tsx`)
- **TS-19-1 (백업 스크립트 안전성 · 백업 실패 시 중단 · 일괄 제거)**: `buildBackupDriverScript`가 비정상 INF를 차단하고 PS 5.1 안전 구문(`$($drv):\`)을 사용하는지, 프리뷰 일괄 제거(`removeThirdPartyDriversBatch`)가 진행률·백업 건수를 정확히 반환하는지, 그리고 Live 환경에서 백업 실패 시 드라이버 삭제를 중단하는지 검증한다.
- **TS-19-2 (드라이버 서랍 UI 연동)**: `WinpeBootDriverDrawer.tsx`가 `backupBeforeRemove`, `removeThirdPartyDriversBatch`, `handleSelectAllSuspects`, `selectedInfs`, 체크박스 열을 제공하는지 검증한다.

### TS-20. Intune/MDM · Entra ID 감지, 오프라인 하이브 정책 연동 및 카탈로그 분리 (`environmentContextService.ts`, `offlineHiveDiagnostics.ts`, `bsodStopCodeCatalog.ts`, `previewProbeCatalog.ts`)
- **TS-20-1 (관리 환경 판별)**: `detectMdmOrEntraManagement`가 `WORKGROUP`을 비관리로, AD 도메인·Intune/MDM·Entra ID(Azure AD)를 각각의 소스와 라벨로 정확히 식별하는지 검증한다.
- **TS-20-2 (Live/오프라인 하이브 연동)**: `windowsAutoScanner.ts`와 `offlineHiveDiagnostics.ts`가 `Enrollments`/`CloudDomainJoin`/`WUServer`/`AllowTelemetry`를 검사하고 `OfflineHiveAuditDrawer.tsx`가 `policyContext` 안내 배너를 렌더링하는지 검증한다.
- **TS-20-3 (카탈로그 분리 및 재내보내기)**: `bsodStopCodeCatalog.ts`와 `previewProbeCatalog.ts` 파일 존재, `windowsAutoScanner.ts` 재내보내기, 빠른 49 / 심층 92 프로브 정합성을 검증한다.

### TS-21. 백업된 타사 드라이버 이력 및 원클릭 복원 (`winpeBootRecoveryService.ts`, `WinpeBootDriverDrawer.tsx`)
- **TS-21-1 (백업 경로 보안 · 이력 영속성 · 복원 라이프사이클)**: `sanitizeBackupDirPath`와 `buildRestoreDriverScript`가 비정상 경로를 차단하고 Live(`pnputil /add-driver`)/WinPE(`dism /Add-Driver`) 안전 스크립트를 생성하며, `removeThirdPartyDriver` → `listDriverBackups` → `restoreDriverBackup` → `deleteDriverBackup` 전체 흐름이 정상 동작하는지 검증한다.
- **TS-21-2 (복원 서랍 UI 연동)**: `WinpeBootDriverDrawer.tsx`가 백업 목록 조회·원클릭 복원·이력 삭제 컨트롤을 연동하는지 검증한다.

### TS-22. CSV 리포트 내보내기 · 요약 뷰 정책 배지 · 프리셋 바 분리 (`diagnosticReportFormatter.ts`, `DiagnosticResultsSummaryView.tsx`, `DiagnosticPresetsBar.tsx`)
- **TS-22-1 (UTF-8 BOM CSV 및 수식 인젝션 차단)**: `formatDiagnosticReportCsv`가 UTF-8 BOM으로 시작하고 `=`/`+`/`-`/`@` 시작 셀을 안전하게 이스케이프하며 `policyLocked` 열과 `CHECK`/`ISSUE` 행을 정확히 출력하는지 검증한다.
- **TS-22-2 (정책 배지 및 프리셋 바 분리)**: `DiagnosticResultsSummaryView.tsx`의 `managed-policy-summary-badge`, `DiagnosticPresetsBar.tsx` 존재 여부 및 `AutoDiagnosticsPanel.tsx`의 `handleExportCsv` 연동을 검증한다.

### TS-23. 오프라인 하이브 진단 이력 · 비교 Diff · Markdown/JSON 내보내기 (`offlineHiveDiagnostics.ts`, `OfflineHiveAuditDrawer.tsx`)
- **TS-23-1 (이력 중복 제거 · Diff · 내보내기 포매터)**: `recordHiveAuditHistory`가 동일 `targetDrive`+`timestamp`를 중복 저장하지 않고 이력을 보관하며, `computeHiveAuditDiff`가 증감·해결·신규·지속 ID를 정확히 계산하고, `formatHiveAuditReportMarkdown`과 `formatHiveAuditReportJson`이 OS·`policyContext`·비교 Diff를 포함해 출력하는지 검증한다.
- **TS-23-2 (하이브 서랍 UI 연동)**: `OfflineHiveAuditDrawer.tsx`가 이력 기록, Diff 비교, Markdown/JSON 내보내기 버튼 핸들러를 연동하는지 검증한다.

### TS-24. 정책 잠금 2단계 개별 해제 및 `DiagnosticScopeConfigSection` 분리 (`DiagnosticIssuesAuditView.tsx`, `DiagnosticScopeConfigSection.tsx`, `AutoDiagnosticsPanel.tsx`)
- **TS-24-1 (2단계 개별 해제 및 기본 제외 유지)**: `DiagnosticIssuesAuditView.tsx`의 `confirmUnlockIssueId`/`isEffectivelyLocked`/`현장 수동 해제 확인` 흐름과 `AutoDiagnosticsPanel.tsx`의 기본 일괄 선택(`!i.policyLocked`) 유지를 검증한다.
- **TS-24-2 (스캔 프로필·영역 선택 분리)**: `DiagnosticScopeConfigSection.tsx` 존재 및 `AutoDiagnosticsPanel.tsx` 경량화·렌더링 연동을 검증한다.

### TS-25. 오프라인 하이브 JSON 불러오기 및 기준선 비교 (`offlineHiveDiagnostics.ts`, `OfflineHiveAuditDrawer.tsx`)
- **TS-25-1 (파싱·스키마 검증·기준선 변환)**: `parseHiveAuditReportJson`이 래퍼/레거시 형식을 허용하고 손상·타 스키마 파일을 거부하며, `hiveReportToHistoryEntry`와 `computeHiveAuditDiff`가 비교 변화를 정확히 산출하는지 검증한다.
- **TS-25-2 (하이브 서랍 불러오기 UI 연동)**: `OfflineHiveAuditDrawer.tsx`의 `JSON 불러오기`, `handleImportHiveJsonFile`, `displayedReport` 전환 배너 연동을 검증한다.

### TS-26. 정책 수동 해제 감사 이력 리포트 표기 및 복구 탭/미리보기 모달 분리 (`environmentContextService.ts`, `diagnosticReportFormatter.ts`, `reportBundleService.ts`, `DiagnosticRecoveryTab.tsx`, `DiagnosticCommandPreviewModal.tsx`)
- **TS-26-1 (감사 이력 저장 및 전 포맷 표기)**: `recordPolicyLockOverride` 기록이 Markdown(`[POLICY OVERRIDDEN]`), HTML(`정책 수동 해제됨`), CSV(`OVERRIDDEN`), JSON 번들(`policyOverrides`)에 정확히 반영되는지 검증한다.
- **TS-26-2 (복구 탭·미리보기 모달 분리)**: `DiagnosticRecoveryTab.tsx`, `DiagnosticCommandPreviewModal.tsx` 파일 존재 및 `AutoDiagnosticsPanel.tsx` 경량화·연동을 검증한다.

### TS-27. 정책 잠금 수동 해제 감사 이력 패널 및 불러온 리포트 연동 (`reportBundleService.ts`, `DiagnosticPolicyOverrideDrawer.tsx`, `DiagnosticIssuesAuditView.tsx`, `AutoDiagnosticsPanel.tsx`)
- **TS-27-1 (번들 `policyOverrides` 보존·필터링)**: `parsePortableReportBundle`이 유효한 `policyOverrides` 항목을 보존하고 비정상 항목을 필터링하는지 검증한다.
- **TS-27-2 (감사 이력 패널 및 UI 연동)**: `DiagnosticPolicyOverrideDrawer.tsx` 필터·검색·CSV 내보내기·2단계 비우기 및 감사 뷰의 `이전/리포트 해제 이력` 배지 연동을 검증한다.

### TS-28. 오프라인 하이브 CSV·HTML 내보내기, 이력 관리 및 대형 패널 분리 (`offlineHiveDiagnostics.ts`, `OfflineHiveAuditDrawer.tsx`, `DiagnosticPreFlightBar.tsx`, `DiagnosticVerificationSummary.tsx`)
- **TS-28-1 (CSV/HTML 보안 내보내기 및 개별 이력 삭제)**: `formatHiveAuditReportCsv`(UTF-8 BOM·수식 인젝션 방어), `formatHiveAuditReportHtml`(XSS 이스케이프), `deleteHiveAuditHistoryEntry` 동작을 검증한다.
- **TS-28-2 (UI 연동 및 패널 경량화)**: `OfflineHiveAuditDrawer.tsx` 내 CSV/HTML 버튼·선택 삭제·2단계 비우기와 `DiagnosticPreFlightBar.tsx`/`DiagnosticVerificationSummary.tsx` 분리 후 `AutoDiagnosticsPanel.tsx` 경량화를 검증한다.

### TS-29. 하이브 리포트 포매터 분리, 필터 UI 및 스캔 진행 매트릭스 분리 (`offlineHiveReportFormatter.ts`, `OfflineHiveAuditDrawer.tsx`, `DiagnosticScanProgressPanel.tsx`)
- **TS-29-1 (포매터 분리·재내보내기 호환)**: `offlineHiveReportFormatter.ts` 존재 및 `offlineHiveDiagnostics.ts` 경량화·재내보내기 함수 호환을 검증한다.
- **TS-29-2 (필터 UI 및 진행 매트릭스 분리)**: `OfflineHiveAuditDrawer.tsx`의 검색어·상태 필터·이상 항목만 보기 토글과 `DiagnosticScanProgressPanel.tsx` 분리 후 `AutoDiagnosticsPanel.tsx` 경량화를 검증한다.

### TS-30. 정책 잠금 수동 해제 선택형 사유 메모 (`environmentContextService.ts`, `DiagnosticIssuesAuditView.tsx`, `DiagnosticPolicyOverrideDrawer.tsx`, `diagnosticReportFormatter.ts`, `reportBundleService.ts`)
- **TS-30-1 (사유 메모 정제·저장·전 포맷 반영)**: `recordPolicyLockOverride`의 `reasonNote` 공백 제거/200자 제한 및 MD/HTML/CSV/JSON 번들 전 포맷 표기를 검증한다.
- **TS-30-2 (UI 입력·감사 드로어 연동)**: `DiagnosticIssuesAuditView.tsx`의 `사유 메모 (선택)` 입력과 `DiagnosticPolicyOverrideDrawer.tsx`의 `점검자 메모` 검색·CSV 열 연동을 검증한다.

### TS-33. PC 환경 맞춤 다중 교차 관계 판정 고도화 (`environmentContextService.ts`, `windowsAutoScanner.ts`, `diagnosticReportFormatter.ts`, `DiagnosticResultsSummaryView.tsx`)
- **TS-33-1 (12종 교차 관계 규칙 및 위험 등급)**: 복수 타사 백신 충돌/단일 백신 인계, 관리 PC/WinPE + BitLocker 복구 키 주의, 재부팅/디스크 부족/장시간 무재부팅 연쇄, 노트북 배터리 저하, VM 게스트, VPN+네트워크 오류, 임시 USB 분리, 하이브리드 GPU, 복원 지점 없음 가드, 구형 Win10 보안 기준 및 `environmentRiskLevel` 산출을 검증한다.
- **TS-33-2 (스캐너·리포트·요약 UI 연동)**: Live `buildFullScanReport` 산출 결과의 `relationships`, Markdown/HTML/쉬운 요약(`.txt`) 출력, `DiagnosticResultsSummaryView.tsx`의 `environment-relationships-list` 및 위험 수준 배지 연동을 검증한다.

### TS-34. PC 판매점 출고 검수서 탭 및 A4 확인서 출력 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`, `ExtraTab.tsx`, `AutoDiagnosticsPanel.tsx`)
- **TS-34-1 (자동 기입·판정·저장·A4 HTML 보안 포맷)**: `applyScanReportToDeliveryDraft`, `computeDeliveryVerdict`, 매장 정보/발급 이력 저장·삭제, A4 인쇄용 HTML XSS 이스케이프 및 요약 텍스트 출력 정합성을 검증한다.
- **TS-34-2 (신규 탭 등록 및 안전 인쇄)**: `ExtraTab.tsx`의 `delivery` 탭·`onReportChange` 연동 및 `DeliveryReportTab.tsx` 내 `window.open` 미사용을 검증한다.

### TS-35. 출고 검수서 다중 저장장치 및 Windows 설치 디스크 별도 표시 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **TS-35-1 (다중 디스크 파싱·정렬·HTML/TXT 분리 출력)**: `parseStorageDevicesPayload`의 `NVMe SSD`/`HDD` 유형 판별, `EFI`/`IsBoot` 기반 OS 디스크 우선 정렬, 요약 라인(`추가 저장장치 N개`) 및 A4 HTML/TXT `Windows 설치됨`·`보조 / 데이터` 분리 표기를 검증한다.
- **TS-35-2 (전용 저장장치 카드 UI 연동)**: `DeliveryReportTab.tsx`의 OS 섹션·추가 저장장치 섹션, 자동 감지 및 OS 지정 전환 버튼 연동을 검증한다.

### TS-36. 출고 검수 체크리스트 프리셋 및 정상 외 일괄 처리 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **TS-36-1 (내장·사용자 프리셋 및 다중 상태 일괄 변경)**: 6종 내장 프리셋, `onlyPending` 옵션, 메모/측정값 보존, 사용자 프리셋 저장·조회·삭제 및 `applyBulkChecklistStatus`(`pass`/`na`/`fail`/`pending` × `pending`/`all`) 동작을 검증한다.
- **TS-36-2 (UI 컨트롤 연동)**: `DeliveryReportTab.tsx`의 프리셋 바, 저장 폼 및 일괄 상태/범위 선택·적용 도구 연동을 검증한다.

### TS-37. 출고 검수 체크리스트 항목별 메모 프리셋 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **TS-37-1 (12개 항목 한/영 프리셋 및 스마트 기본값 채우기)**: 모든 체크리스트 항목에 한/영 4종 이상 프리셋이 제공되는지, `fillDefaultChecklistNotes`가 수동 메모와 `fail` 항목을 보호하고 `na`·빈 항목만 채우는지 검증한다.
- **TS-37-2 (UI 선택·자동완성·일괄 채우기 연동)**: `DeliveryReportTab.tsx`의 `note-preset-select-*`, `<datalist>`, `delivery-fill-default-notes-btn` 연동을 검증한다.

### TS-38. 특이사항 및 무상 보증/A/S 문구 저장·상용구 관리 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **TS-38-1 (기본값 저장·1,000자 확장·상용구 CRUD)**: `saveDefaultRemarks`/`loadDefaultRemarks`, `saveShopProfile`의 1,000자 보증 문구 보존, `saveDeliveryTextTemplate`/`listDeliveryTextTemplates`/`deleteDeliveryTextTemplate` 동작을 검증한다.
- **TS-38-2 (UI 저장·적용·복원 연동)**: `DeliveryReportTab.tsx`의 `기본 문구 저장`, `상용구 저장`, 새 검수서 기본값 자동 적용 연동을 검증한다.

### TS-39. 출고 검수 체크리스트 항목 개별 제외·복원 (`deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **TS-39-1 (판정·일괄 처리·출력 생략 및 저장)**: 제외 항목이 `computeDeliveryVerdict`, 일괄 상태 변경, `fillDefaultChecklistNotes`, A4 HTML/TXT에서 생략되고 기본 제외 목록·사용자 프리셋 `excludedIds`에 보존되는지 검증한다.
- **TS-39-2 (UI 제외·복원 바 연동)**: `DeliveryReportTab.tsx`의 `exclude-item-btn-*`, `delivery-excluded-items-bar`, 개별/전체 복원 및 기본 저장 연동을 검증한다.

### TS-40. 출고 검수 보고서 A4 PDF 내보내기 및 미리보기 모달 (`main.js`, `preload.js`, `systemApi.ts`, `deliveryInspectionService.ts`, `DeliveryReportTab.tsx`)
- **TS-40-1 (파일명 정제 및 A4 PDF/인쇄 CSS)**: `buildDeliveryPdfFilename`의 특수문자 제거·확장자 보장과 `formatDeliveryCertificateHtml`의 `@page A4 portrait`, `print-color-adjust: exact`, `break-inside: avoid`, `thead` 반복 및 보증 문구 줄바꿈 유지를 검증한다.
- **TS-40-2 (보안 PDF IPC·폴백·미리보기 UI 연동)**: `main.js` `export-html-to-pdf`(`javascript: false`, `printToPDF`), `preload.js` 브리지, `systemApi.ts` `fallbackToPrint`, `DeliveryReportTab.tsx`의 `delivery-preview-button`, `delivery-export-pdf-button`, `delivery-preview-modal`(`sandbox=""`) 및 `window.open` 미사용을 검증한다.

### TS-41. 보고서 서버 전송·IP 저장 및 설치형(Install) 전용 수신 서버·분할 gzip 저장 (`reportServerService.ts`, `ServerSyncModal.tsx`, `ServerInboxTab.tsx`, `installer.nsh`, `main.js`)
- **TS-41-1 (IP 검증·세션 키·대기열·CSV)**: `validateServerHost`, `saveServerEndpoint`(공유 키 `localStorage` 미저장), 대기열 중복 제거 및 수식 안전 CSV 내보내기를 검증한다.
- **TS-41-2 (설치형 전용 차단 및 서버 데이터 엔진)**: `detectAppEdition`·`install.mode`, `ExtraTab`의 조건부 `server_inbox` 탭, `DeliveryReportTab`/`DiagnosticHeaderToolbar` 전송 버튼, `zlib.gzipSync` 분할 저장, SHA-256 중복 차단, 원자적 파일 기록, `scrypt` 인증 및 경로 이탈 방지를 검증한다.

### TS-42. Windows 업데이트 재부팅 후 앱 자동 재실행 다중 안전장치 (`rebootResumeService.ts`, `main.js`, `RebootGuidanceModal.tsx`, `RebootToast.tsx`)
- **TS-42-1 (SID 작업 스케줄러·`schtasks.exe`·UTF-16LE 시작프로그램 VBS 보조 훅)**: PowerShell 예약 변수 `$args` 미사용, `-WorkingDirectory`, `PT6S` 지연, SID 주체 등록, `schtasks.exe /RL HIGHEST` 폴백, UAC 차단 없는 `wscript.exe`+`runas` 자가 삭제 시작프로그램 VBS 훅 등록 및 4중 정리를 검증한다.
- **TS-42-2 (커널 인자 보존·1190 타이머 해제·디스크 선기록 순서)**: `main.js` UAC 재실행 시 `--resume-after-reboot` 보존 및 `1190` 충돌 시 `shutdown.exe /a` 재예약, UI 재부팅 전 `persistResumeSessionToDisk` 선기록과 실패 시 훅 롤백 및 오류 전달을 검증한다.
- **TS-42-3 (단계별 실시간 진행 알림 UI 보강)**: `RebootGuidanceModal`(`reboot-step-progress-rail`), `RebootToast`(`[1/3]`~`[3/3]`), `DiagnosticScanProgressPanel`(`diagnostic-step-progress-rail` 및 `scanStageHint`), `PostRebootCollectionModal`(`post-reboot-step-rail`)의 단계별 상태 표시를 검증한다.

### TS-43. 심층 감사 회귀 검증 — VBS WMI 보호, 서버 실시간 재바인딩 및 모달 UX/접근성 (`rebootResumeService.ts`, `main.js`, `ServerSyncModal.tsx`, `ServerInboxTab.tsx`, `DeliveryReportTab.tsx`, `RebootGuidanceModal.tsx`, `RebootToast.tsx`)
- **TS-43-1 (따옴표 안전 VBS WMI 순회 및 4중 훅 부팅 정리)**: Tier 3 시작프로그램 VBScript가 WQL 따옴표 결합 대신 `SELECT Name FROM Win32_Process` 전체 순회로 Electron/Tauri 프로세스 중복 실행을 차단하고, `main.js`가 `getTempPath()\AhBiYout\post_reboot_resume.vbs`까지 4중 정리하는지 검증한다.
- **TS-43-2 (원자적 임시 파일 정리 · 서버 설정 검증 · 포트 실시간 재바인딩)**: `writeAtomicFileSync` 예외 시 `.tmp` 잔여 파일을 삭제하는지, `update-report-server-config`가 `retentionDays`/`maxRecords` 범위를 검증하고 실행 중 서버 포트 변경 시 `startReportServerInstance`로 즉시 재바인딩하는지 검증한다.
- **TS-43-3 (모달 재오픈 동기화 · `finally` 로딩 해제 · `Escape` · 재부팅 완료 유예)**: `ServerSyncModal` 재오픈 시 대기열/주소 동기화 및 `Escape` 닫기, `ServerInboxTab` `try/finally` 및 상세 모달 `Escape`, `DeliveryReportTab` 미리보기 모달 `Escape`, `RebootGuidanceModal`·`RebootToast`의 `[3/3]` 완료 `1100ms` 유예를 검증한다.

### TS-44. 가정·사무용 무영향 오류 엄선 제외 분류 (`homeOfficeExclusionService.ts`, `HomeOfficeExclusionDrawer.tsx`, `DiagnosticResultsSummaryView.tsx`, `DiagnosticIssuesAuditView.tsx`, `diagnosticReportFormatter.ts`)
- **TS-44-1 (카탈로그 안전성 · 프로필 구분 · 별칭 · `policyLocked` 우선권)**: 35종 카탈로그 중복 없음 및 치명·보안·BSOD·디스크·OS 손상·인터넷·소리·한글 IME·업데이트 오류·정품 인증·BitLocker·GPU·배터리·앱 충돌·시간 동기화 ID 0건 보장, `home_office`(33종, 인쇄 2종 유지)/`home`(35종, `sim_*` 별칭 포함) 분류, 개별 토글·초기화 및 `policyLocked` 비제외 우선권을 검증한다.
- **TS-44-2 (4종 리포트 포맷 반영 및 기본 `'off'` 무변경)**: `formatDiagnosticReportMarkdown`, `formatDiagnosticReportHtml`, `formatDiagnosticReportCsv`, `formatDiagnosticSummaryText`가 기본 `'off'`에서는 기존 출력을 유지하고 `home_office` 활성 시 무영향 제외 배지·열·사유를 정확히 표기하는지 검증한다.
- **TS-44-3 (서랍/요약/상세 UI 연동 및 패널 라인 한도 유지)**: `HomeOfficeExclusionDrawer.tsx`, `DiagnosticResultsSummaryView.tsx`, `DiagnosticIssuesAuditView.tsx` 연동, `window.open` 미사용 및 `AutoDiagnosticsPanel.tsx` 라인 수(`< 3250`) 유지를 검증한다.

### TS-45. 출고 검수서 매장 도장·사인 사진, 문서·주문번호 규칙 설정 및 담당자용 USB 자동 제외 (`deliveryInspectionService.ts`, `DeliveryNumberingRulesModal.tsx`, `DeliveryReportTab.tsx`, `reportServerService.ts`)
- **TS-45-1 (도장/사인 이미지 보안 검증 · A4 출력 · 텍스트/서버 페이로드 정제)**: `sanitizeShopImageDataUrl`의 PNG/JPEG/WebP Base64 화이트리스트 및 160KB 상한(SVG·JS·외부 URL 차단), `saveShopProfile`/`loadShopProfile` 보존, A4 HTML 서명란 렌더링, 일반 텍스트 요약 원본 Base64 미노출 및 서버 페이로드 정제를 검증한다.
- **TS-45-2 (문서번호 · 주문번호 규칙 토큰 · 일일 초기화 · 자동 증가)**: `{PREFIX}`, `{YYYY}`, `{YY}`, `{MM}`, `{DD}`, `{HHMM}`, `{SEQ}`, `{RAND}` 치환, 미리보기 비소모, `issueNextNumber` 증가, 날짜 변경 시 1번 초기화, `advanceNumberIfMatches` 일치 증가 및 기본값 복원을 검증한다.
- **TS-45-3 (번호 규칙 모달 · 업로드 UI 안전 연동)**: `DeliveryNumberingRulesModal.tsx`(`role="dialog"`, `Escape` 닫기), `DeliveryReportTab.tsx`(공용 `ShopStampSignatureUploader` 재사용·규칙 설정 버튼·이미지 정제·`window.open` 미사용), `ShopStampSignatureUploader.tsx`(도장/사인 입력·`window.open` 미사용) 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.
- **TS-45-4 (담당자용 USB 저장장치 자동 제외)**: `BusType: 'USB'`, 숫자 `BusType: 7`, USB-NVMe 외장 인클로저, 플래시 드라이브 패턴이 `parseStorageDevicesPayload`, `formatStorageSummaryLine`, `formatDeliveryCertificateHtml`, `formatDeliverySummaryText`에서 자동 제외되고 고객 내장 디스크(OS `C:` 포함)만 남는지 검증한다.

### TS-46. 설치형 전용 보고서 서버 백업 · 복원 엔진 (`main.js`, `preload.js`, `systemApi.ts`, `types.ts`, `ServerBackupCard.tsx`, `ServerInboxTab.tsx`)
- **TS-46-1 (백업 번들 보안 · 무결성 · 복원 안전 백업 · 설치형 IPC 게이팅)**: `REPORT_BACKUP_FORMAT`, `REPORT_BACKUP_FILE_REGEX`, 압축 해제 용량 상한, `crypto.timingSafeEqual` SHA-256 검증, `pre_restore` 안전 백업 자동 생성, `keySalt`/`keyHash` 제외, 경로 정제 및 7종 백업 IPC의 `isInstalledEdition` 강제와 `will-quit` 스케줄러 정리를 검증한다.
- **TS-46-2 (브리지 · 타입 · 백업 카드 UI 안전 연동)**: `preload.js`/`systemApi.ts`/`types.ts` 7종 메서드 동기화, `ServerBackupCard.tsx`(`merge`/`replace` 및 인라인 확인 바), `ServerInboxTab.tsx` 마운트, `window.confirm`/`window.alert`/`window.open` 미사용 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-47. 해결 실패 원인 판별 · 판단 근거 엔진 (`fixFailureDiagnosisService.ts`, `FixFailureDiagnosisCard.tsx`, `main.js`, `useSystem.ts`, `ExtraTab.tsx`, `DiagnosticIssuesAuditView.tsx`, `DiagnosticVerificationSummary.tsx`)
- **TS-47-1 (4단계 판별 정확도 · `still_detected` · 반복 실패 에스컬레이션)**: `ParserError`/`Error 87` → `command_defect`, `0x80070005`/`0x80070bc2` → `environment_blocked`, `0x800f081f`/`still_detected`/2회 연속 실패 → `try_alternative`, 근거 미수집 → `indeterminate` 분류 및 오류 코드 추출을 검증한다.
- **TS-47-2 (실제 오류 캡처 병합 · 재시도 카운트 · 대체 키 카탈로그 검증)**: `recordRawCommandFailure` → `recordFixExecutionFailure` 병합, 실패 횟수 증가/성공 시 초기화 및 추천 대체 키의 `FIX_COMMAND_CATALOG` 실존 여부를 검증한다.
- **TS-47-3 (전 계층 안전 연동 및 패널 라인 한도 유지)**: `main.js` `exitCode`, `useSystem`/`ExtraTab` 캡처, `DiagnosticIssuesAuditView` 카드 및 `DiagnosticVerificationSummary` 배지 연동, 안전 렌더링 및 `AutoDiagnosticsPanel.tsx` 라인 수(`< 3250`) 유지를 검증한다.

### TS-48. 전역 설정 모달 및 공용 매장 도장·사인 이미지 업로더 (`ShopStampSignatureUploader.tsx`, `SettingsModal.tsx`, `useModalStore.ts`, `ModalRenderer.tsx`, `QuickModalLauncher.tsx`, `EngineerMenuBar.tsx`, `DeliveryReportTab.tsx`)
- **TS-48-1 (이미지 허용 형식 · 용량 헬퍼 · 보안 및 확대 미리보기)**: `ALLOWED_SHOP_IMAGE_MIMES`(PNG/JPEG/WebP 허용, SVG 차단), `MAX_UPLOAD_IMAGE_BYTES`(5MB), `estimateDataUrlBytes`/`formatImageSizeKb`, `sanitizeShopImageDataUrl` 연동, 확대 미리보기 `Escape` 닫기 및 `dangerouslySetInnerHTML`/`window.open`/`window.alert`/`window.confirm` 미사용을 검증한다.
- **TS-48-2 (설정 모달 전역 등록 및 출고 검수서 양방향 동기화)**: `SettingsModal`의 공용 업로더·A4 인쇄 미리보기·저장/이벤트 발행, `useModalStore`/`ModalRenderer`/`QuickModalLauncher`/`EngineerMenuBar` 등록, `DeliveryReportTab` 공용 업로더 재사용 및 `SHOP_PROFILE_CHANGE_EVENT` 동기화와 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-49. 가정·사무용 고(高)오탐지 자동 필터링 확장 및 연관 오류 자동 보호 (`homeOfficeExclusionService.ts`, `HomeOfficeExclusionDrawer.tsx`, `DiagnosticResultsSummaryView.tsx`, `DiagnosticIssuesAuditView.tsx`, `diagnosticReportFormatter.ts`)
- **TS-49-1 (신규 9종 고오탐지 규칙 범위 · 보안 검증)**: `wu_cbs_panther_errors`, `int_event_burst`, `svc_bits_errors`(`sim_wu_bits`), `net_hosts_bloat`, `net_winhttp_proxy`, `svc_nlasvc_stopped`, `int_msi_stuck`(`scope: 'both'`)와 `int_vss_disabled`, `int_driver_lke`(`sim_driver_lke`, `scope: 'home'`, `maxSeverity: 'warning'`)의 중복 없음 및 보호 규칙 구성을 검증한다.
- **TS-49-2 (단독 오탐 제외 vs 연관 실제 오류 동반 자동 유지)**: 단독 발생 시 8종이 cleanly 제외되고, `svc_wu_client_error_codes`·`bsod_code_*`·`int_c_low_space`·`drv_gpu_controller_error`·`critical` 등급 동반 시 자동으로 제외가 중단(`blockedByGuard: true`)되는지 검증한다.
- **TS-49-3 (리포트 CSV `GUARDED` · UI 배지 연동 및 라인 한도 유지)**: `formatDiagnosticReportCsv`(`"GUARDED"`), `formatDiagnosticSummaryText`, `HomeOfficeExclusionDrawer`, `DiagnosticIssuesAuditView` 연동 및 `AutoDiagnosticsPanel.tsx` 라인 수(`< 3250`) 유지를 검증한다.

### TS-50. `v0.39.1` 심층 감사 회귀 검증 (`fixFailureDiagnosisService.ts`, `ShopStampSignatureUploader.tsx`, `SettingsModal.tsx`, `ServerBackupCard.tsx`, `main.js`)
- **TS-50-1 (실패 근거 격리 및 단일 자리 Win32 오류 코드 추출)**: `clearFixExecutionFailure` 호출 시 `lastRawCommandFailure`가 초기화되어 후속 실패 항목으로 오래된 오류가 혼입되지 않는지, `extractDiagnosticErrorCode`가 `Error 5`/`Error 2`/`오류: 3`을 추출하고 `Error 0`을 무시하는지 검증한다.
- **TS-50-2 (Base64 패딩 용량 보정 및 백업 복원 중복·샤드 무결성)**: `estimateDataUrlBytes`의 `=`/`==` 패딩 차감 정밀도 및 `main.js` `restoreReportServerBackupFromFile`의 `dedupIncomingMap`·`incomingShardById`·리비전 우선 병합(`incomingRev > existingRev`)·이동 샤드 파일 정리를 검증한다.
- **TS-50-3 (`SettingsModal`·`ServerBackupCard` 안전성/접근성 및 라인 한도 유지)**: `SettingsModal`의 재오픈/이벤트 동기화·`noticeTimerRef` 정리·`AlertCircle` 오류 배너(`role="alert"`)·보증 기간 클램핑(`0~120`), `ServerBackupCard`의 `onNoticeRef`/`mountedRef` 오류 안내·클램핑 배지/저장 동기화·`Escape` 확인 바 취소 및 `AutoDiagnosticsPanel.tsx` 라인 수(`< 3250`) 유지를 검증한다.

### TS-51. 추가 고오탐지 예외 자동 등록 및 근거 기반 `Auto-Guard` (`homeOfficeExclusionService.ts`, `HomeOfficeExclusionDrawer.tsx`, `DiagnosticResultsSummaryView.tsx`)
- **TS-51-1 (신규 6종 고오탐지 규칙 범위 · 보안 검증)**: `sec_defender_stale`, `net_adapter_driver_errors`, `hive_crashcontrol_disabled`, `hive_tdr_delay`(`scope: 'both'`)와 `sec_wscsvc_stopped`, `sim_dns_stale`(`scope: 'home'`)의 중복 없음 및 `sec_defender_stopped`/`sec_suspicious_scheduled_tasks`/`int_bcd_security_relaxed` 비포함을 검증한다.
- **TS-51-2 (`keepWhenEvidenceIncludes` 근거 보호 및 연관 실제 오류 유지)**: `sec_defender_stale`가 `RealTime=true` 단독에서는 제외되고 `RealTime=false`에서는 자동 보호(`blockedByGuard: true`)되는지, `net_adapter_driver_errors`/`hive_crashcontrol_disabled`/`hive_tdr_delay`/`sec_wscsvc_stopped`가 연관 실제 장애·등급 초과 시 유지되는지 검증한다.
- **TS-51-3 (자동 등록 · opt-out · 비우기 · UI 연동 및 라인 한도 유지)**: `autoRegisterFalsePositiveExceptions`가 `'off'`에서는 등록하지 않고, 활성 프로필에서 안전한 항목만 등록하며 보호/수동 해제/`policyLocked`/타 스코프 항목을 건너뛰는지, `setAutoRegisterHighFp(false)`·`clearAutoRegisteredExceptions()`·서랍/요약 UI 연동 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-52. 수동 오탐지 예외 관리 대화상자 및 CRUD 서비스 (`homeOfficeExclusionService.ts`, `FalsePositiveExceptionManagerModal.tsx`, `DiagnosticResultsSummaryView.tsx`, `HomeOfficeExclusionDrawer.tsx`, `DiagnosticIssuesAuditView.tsx`, `SettingsModal.tsx`)
- **TS-52-1 (수동 CRUD · ID 검증 · 중복 차단 · 핵심 오류 보호)**: `addCustomExclusionEntry`의 ID 형식/제목 필수 검증, 핵심 안전 ID(`int_smart_warning`, `sec_defender_stopped`, `bsod_code_*`) 차단, 기본 카탈로그/대소문자 중복 차단, `getHomeOfficeExclusionDisplayMeta` 메타 조회 및 단건 삭제/전체 비우기를 검증한다.
- **TS-52-2 (자동 등록 단건 해제 opt-out · `off` 프로필 적용 · 리포트 표기)**: `removeAutoRegisteredException`이 자동 등록 항목을 제거하고 `disabledIds`에 추가해 재등록을 방지하는지, 수동 추가 항목이 `'off'` 프로필에서도 적용되되 `policyLocked`는 보호하는지, MD/HTML/CSV 리포트에 사용자 입력 사유/상태가 반영되는지 검증한다.
- **TS-52-3 (다중 진입점 안전 연동 및 라인 한도 유지)**: `FalsePositiveExceptionManagerModal`의 `Escape` 처리·네이티브 팝업(`window.open/alert/confirm`)·`dangerouslySetInnerHTML` 미사용, 요약/서랍/감사 뷰/설정 모달 연동 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-53. 카테고리별 누적 오탐지 필터링 통계 및 Recharts 시각화 (`homeOfficeExclusionService.ts`, `ExceptionCategoryStatsChart.tsx`, `FalsePositiveExceptionManagerModal.tsx`, `DiagnosticResultsSummaryView.tsx`, `HomeOfficeExclusionDrawer.tsx`)
- **TS-53-1 (누적 스냅샷 기록 · 중복 방지 · 상한 · 초기화)**: `recordFilteredExclusionStats`가 제외된 항목(`decision.excluded === true`)만 카테고리별로 집계하고 `scanId` 중복과 0건 회차를 무시하며, `MAX_FILTER_STATS_HISTORY`(30회차) 상한 유지·영속성 및 `clearFilteredExclusionStats` 초기화를 검증한다.
- **TS-53-2 (규칙 출처 분포 및 누적 추이 데이터 빌더)**: `buildCategoryRuleBreakdownChartData`의 `builtin`/`auto`/`manual`/`filteredNow`/`cumulativeFiltered` 집계 정합성과 `buildCumulativeFilterTrendChartData`의 회차별 누적 합계 계산을 검증한다.
- **TS-53-3 (Recharts 차트 · 이중 집계 방지 · 안전 연동 및 라인 한도 유지)**: `ExceptionCategoryStatsChart`의 `BarChart`/`AreaChart`/`ResponsiveContainer` 사용·`priorFiltered` 중복 방지·안전 API 준수, `FalsePositiveExceptionManagerModal`의 `fp-manager-tab-stats` 탭 및 `reportScanId` 전달 경로, `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-54. 자동 복구 안정성 · 통계 시각화 고도화 · 보고서 서버 중앙 동기화 (`fixFailureDiagnosisService.ts`, `homeOfficeExclusionService.ts`, `ExceptionCategoryStatsChart.tsx`, `reportServerService.ts`, `main.js`, `preload.js`, `FalsePositiveExceptionManagerModal.tsx`, `ServerInboxTab.tsx`)
- **TS-54-1 (권한 재실행 추천 · 우선순위 대체 계획 · 원클릭 UI)**: 비관리자 `0x80070005`/`Error 740` 실패 시 `elevationRecommended === true` 및 `recommendedNextFixKey` 반환, `getAlternativeFixPlan`의 우선순위·카탈로그 라벨·`offlineSupported` 정합성, `FixFailureDiagnosisCard`/`DiagnosticVerificationSummary` 원클릭 버튼 및 안전 API 준수를 검증한다.
- **TS-54-2 (`Auto-Guard`/항목별 누적 · 기간 필터 · TOP 10 · CSV/PNG · 드릴다운)**: `recordFilteredExclusionStats`의 `totalGuarded`/`itemCounts` 기록, `filterStatsByRange`(`7`/`15`/`all`) 슬라이싱, `buildTopFilteredItemsChartData` 랭킹, `formatExceptionStatsCsv` UTF-8 BOM 및 수식 이스케이프, `ExceptionCategoryStatsChart`의 기간/CSV/PNG/TOP 10/`onSelectCategory` 연동을 검증한다.
- **TS-54-3 (예외 동기화 번들 병합 · 서버 중앙 API 연동 및 라인 한도 유지)**: `exportHomeOfficeSyncBundle` 및 `mergeSyncedHomeOfficePayload`(`merge`/`replace` 중복 제거), `main.js` `/api/exceptions`·`exception_sync.json`·3종 IPC, `preload.js` 브리지, `FalsePositiveExceptionManagerModal` 필터/동기화 버튼, `ServerInboxTab` 공유 요약 카드 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-55. 관리 대화상자 실시간 자동 보호 요약 카드 및 상시 표시 TOP 10 차트 (`FalsePositiveExceptionManagerModal.tsx`, `ExceptionCategoryStatsChart.tsx`)
- **TS-55-1 (실시간 자동 보호 요약 카드 · 펼침 사유 · 바로가기)**: `FalsePositiveExceptionManagerModal`의 `fp-manager-auto-guard-card`·실시간/누적 건수·펼침 차단 내역·`TOP 10 차트` 이동 버튼 및 안전 API 준수를 검증한다.
- **TS-55-2 (상시 표시 TOP 10 수평 막대 차트 · 순위 목록 · 라인 한도 유지)**: `ExceptionCategoryStatsChart`의 `fp-stats-top10-section`·`fp-stats-top10-inline-chart`·`scrollIntoView`·안전 API 준수 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-56. `DISM·WMI 고속 제외` 실시간 진행 상태 및 예상 시간 안내 (`windowsAutoScanner.ts`, `DiagnosticScopeConfigSection.tsx`, `DiagnosticScanProgressPanel.tsx`)
- **TS-56-1 (`estimateHeavyCheckTimeImpact` 정합성)**: 전체 영역(`integrity_disk` 포함) 선택 시 제외 항목 수(`skippedProbeCount > 0`)와 정밀/고속 예상 시간 비교 및 단축 시간 계산을 검증하고, 미선택 시 차이가 0임을 검증한다.
- **TS-56-2 (진행 페이로드 및 UI 연동 · 라인 한도 유지)**: `ScanProgressPayload`의 `skipHeavyChecks`/`estimatedMinSec`/`estimatedMaxSec` 전달, `DiagnosticScopeConfigSection` 예상 시간 배너, `DiagnosticScanProgressPanel` 실시간 남은 시간/배너 연동 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-57. 오탐지 예외 중앙 서버 동기화 설정 · 상태 표시 UI (`reportServerService.ts`, `ExceptionServerSyncPanel.tsx`, `FalsePositiveExceptionManagerModal.tsx`)
- **TS-57-1 (비비밀 동기화 상태 영속성 및 공유 키 비저장)**: `loadExceptionSyncStatus`/`saveExceptionSyncStatus`/`clearExceptionSyncStatus`의 동작을 검증하고, 세션 메모리 공유 키가 `localStorage`(`ahbi_exception_sync_status_v1`)에 절대 기록되지 않는지 확인한다.
- **TS-57-2 (`ExceptionServerSyncPanel` 및 관리 대화상자 탭·하단 상태 연동 · 안전 API 준수)**: 서버 설정 입력폼·연결 테스트·`병합`/`전체 교체`(2단계 확인)·`fp-manager-tab-sync`·하단 상태 표시 연동, 네이티브 팝업/`dangerouslySetInnerHTML`/직접 `localStorage.setItem` 미사용 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-58. 자동 복구 · DISM/WMI 권한 오류 및 실패 원클릭 대체 복구 알림 UI (`fixFailureDiagnosisService.ts`, `RecoveryGuidanceAlertPanel.tsx`, `AccessibleStatusBanner.tsx`)
- **TS-58-1 (`ALTERNATIVE_FIX_MAP` 전수 카탈로그 검증 · 권한/DISM/WMI/일괄 실패 가이드 및 근거 격리)**: 확장된 DISM/WMI/최적화 포함 모든 `ALTERNATIVE_FIX_MAP` 키가 `FIX_COMMAND_CATALOG`에 실존하는지 확인하고, `buildOneClickRecoveryGuide`의 `0x80070005`/비관리자 권한 오류, DISM `0x800f081f`, `resetWMI` 복구 안내 및 `getLatestFixExecutionFailure` 일괄 실패 폴백·명시적 `fixKey` 격리를 검증한다.
- **TS-58-2 (`RecoveryGuidanceAlertPanel` · `AccessibleStatusBanner` 안전 연동 및 라인 한도 유지)**: 전역 알림 바·확장 가이드 패널의 `관리자 재실행`·`1순위 대안 실행`·CLI 복사·`ahbi-run-builtin-fix` 디스패치·`Escape` 접기, 네이티브 팝업/`dangerouslySetInnerHTML`/`border-l-4` 미사용 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-59. `v0.47.1` 심층 감사 회귀 검증 (URL/호스트/메타데이터 검증 · 복구 명령 정확도 · 멀티부팅 감지 · 비동기 가드)
- **TS-59-1 (최적화 CLI 명령 정확도 및 오프라인 드라이브 정규화)**: `enableUltimatePerformance`(`powercfg`), `winPurify`(`cleanmgr /sagerun:1`), `repairServices`(`LanmanServer`)가 정확한 복구 명령을 생성하는지, 오프라인 `DISM /Image:`가 이중 백슬래시 없이 `D:\`로 정규화되고 비정상 드라이브 문자열 혼입을 차단하는지 검증한다.
- **TS-59-2 (외부 URL · 서버 호스트 · `autoRegisteredMeta` 보안 검증)**: `validateServerHost` 및 `main.js` `validateOutboundServerTarget`의 링크-로컬(`169.254.*`), 지정되지 않은 주소(`::`), IPv4 매핑 메타데이터(`::ffff:169.254.*`), `fe80:*` 차단 및 사내 LAN/로컬호스트 허용을 검증하며, `openExternalUrl`/`open-external-url`의 `URL` 파싱 기반 스킴 허용 목록과 `sanitizeServerAutoRegisteredMeta` 프로토타입 예약 키 방어를 검증한다.
- **TS-59-3 (멀티부팅 오프라인 배너 · 복사 실패 안내 · 동기화 가드 및 라인 한도 유지)**: `AccessibleStatusBanner` 및 `DiagnosticScanProgressPanel`의 `getRuntimeScanContext(targetDrive)` 연동, `elevateSeqRef`/`mountedRef`/비연관 오류 자동 확장 제한, `RecoveryGuidanceAlertPanel` `recovery-alert-copy-error` 노출, `FalsePositiveExceptionManagerModal`의 `syncBusyRef`/`mountedRef` 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-60. `v0.48.0` 확장 Windows 기록·문서 18종 통합 진단 (`windowsLogDiagnosticsService.ts`, `previewProbeCatalog.ts`, `windowsAutoScanner.ts`)
- **TS-60-1 (11개 순수 로그 파서 정합성)**: `SrtTrail.txt`, `ntbtlog.txt`, `dism.log`, `CompatData*.xml`, `setupact.log`, `BlueBox.log`, `Report.wer`, `NetSetup.LOG`, `powercfg` HTML(`energy`/`battery`/`sleepstudy`) 파서가 오류 코드·차단 항목·결함 모듈·배터리 효율·절전 과소모 세션을 정확히 추출하는지 검증한다.
- **TS-60-2 (카탈로그 실존·드라이브 정규화·`Security.evtx` 비식별 처리)**: 확장 18종 프로브의 ID 중복 없음 및 `FIX_COMMAND_CATALOG` 키 실존, `sanitizeWinDrivePrefix` 정규화 및 `Security.evtx` 건수 요약 전용 표기(계정명 미수집)를 검증한다.
- **TS-60-3 (WinPE CMD 폴백 · 런타임 정확도 회귀 및 라인 한도 유지)**: PowerShell 없는 WinPE 환경의 파일형 로그 CMD 폴백(`SrtTrail.txt` `0x0` 제외, `ntbtlog.txt` UTF-16LE `type` 파이프, `$WINDOWS.~BT` `setupact.log`, `.evtx` 거짓 정상 배제), 한국어 `powercfg` 배터리 리포트 파싱, PowerShell 실패 경고 표출, `chk_winpe_target_missing` 가드 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-61. `v0.49.0` 상단 바 Windows 시스템 복원 지점 버튼 및 CI Lockfile 동기화 (`EngineerMenuBar.tsx`, `powerShellCommands.ts`, `package-lock.json`)
- **TS-61-1 (상단 바 복원 지점 버튼 안전 연동 및 상태 표시)**: `header-create-restore-point-btn` 렌더링, `createRestorePoint(false)` 호출, `getRuntimeScanContext(targetDrive)` 오프라인 비활성화, `activeTaskLock`/`setStatusBanner`(`fixKey: 'createRestorePoint'`) 연동, 중복 클릭/언마운트 가드 및 네이티브 팝업 미사용·`AutoDiagnosticsPanel.tsx` 라인 한도 유지를 검증한다.
- **TS-61-2 (실패 정직 반환 및 `package-lock.json` 정합성)**: `repair-create-custom-restore-point`의 `-ErrorAction Stop`/`success = $false`/`exit 1` 반환과 `package.json`·`package-lock.json` 버전 일치 및 `recharts` Lockfile 등재를 검증한다.

### TS-62. `v0.50.0` 프리뷰 실행/순환 청크 수정 · 자동 진단 예외 격리 · 실시간 진행/상세 오류 리포트 (`vite.config.ts`, `windowsAutoScanner.ts`, `diagnosticReportFormatter.ts`, `DiagnosticScanProgressPanel.tsx`, `DiagnosticResultsSummaryView.tsx`)
- **TS-62-1 (텔레메트리 예외 격리 및 `chk_domain_exception_*` 실패 판정)**: Live 스캔 중 `runPowerShell` 텔레메트리 오류가 발생해도 `runWindowsAutoScan`이 중단되지 않고 `telemetry_fetch_fallback` 노트를 기록하며 완료되는지, 그리고 `summarizeProbeFailures`가 `chk_domain_exception_*`를 실패 프로브로 정확히 집계하는지 검증한다.
- **TS-62-2 (`buildDetailedErrorSummaryText` 정합성)**: 무오류 스캔과 치명/안내 혼합 오류·실패 프로브 스캔 각각에 대해 심각도 정렬(`[CRITICAL]` 우선), 프로브/상세 이슈 섹션, 근거·영향·권장 조치 키 및 재부팅 필요 표시가 정확히 포맷되는지 검증한다.
- **TS-62-3 (프리뷰 호스트·순환 청크 해소 · 실시간 스트림 · 요약 복사 버튼 및 라인 한도 유지)**: `vite.config.ts`의 `allowedHosts: true` 및 정확한 `react|react-dom|scheduler` 청크 분리, `DiagnosticScanProgressPanel` 라이브 지표/오류 피드, `DiagnosticResultsSummaryView` 심각도 분포·원클릭 복사 버튼·`mountedRef`·안전 API 준수 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-63. `v0.51.0` 사후 검증 강화 (컷오프 필터링 · 비동기 기준선 영속성 · 4상태 검증 감사)
- **TS-63-1 (정확 ID 매칭 4상태 검증 감사 및 디스크 기준선 영속성 대기)**: `buildVerificationAudit`가 동일 `recommendedFixKey` 공유 무관 과거 로그를 오탐하지 않고 `resolved` / `pending_reboot` / `historical_log_only` / `still_detected` / `failed` 5개 결과를 정확히 분류하는지, 그리고 `recordFixAppliedBaselineAndPersist` / `recordPostRebootBaselineCutoffAndPersist`가 디스크 저장을 `await` 완료하는지 검증한다.
- **TS-63-2 (Live/오프라인 이벤트·파일 로그 컷오프 필터링)**: `windowsAutoScanner.ts`(`CBS.log`, `Panther\setuperr.log`, `profileEvtCount`, `diskExcludedCount`, `printExcludedCount`, `ext.historicalExcludedCount`) 및 `windowsLogDiagnosticsService.ts`(`$extExcluded`, `LastWriteTime`, `opts.baselineCutoffIso`)의 기준선 컷오프 필터 연동을 검증한다.
- **TS-63-3 (`auto_scan` 명시적 성공 판정 · 검증 분포 UI 및 라인 한도 유지)**: `ExtraTab.tsx`의 `sourceOverride === 'auto_scan'` 명시적 성공 판정·`await` 저장, `DiagnosticVerificationSummary.tsx`의 `verify-audit-breakdown`·`verify-item-outcome-*`·안전 API 준수, `rebootResumeService.ts` 비동기 영속성 및 `AutoDiagnosticsPanel.tsx` 라인 한도(`< 3250`) 유지를 검증한다.

### TS-64. `v0.52.0` 레지스트리·파일 시스템 상태 캐시(Remediation Baseline) 대조 강화
- **TS-64-1 (안정 지문 해시 · 상태 캐시 저장 · 디스크 병합)**: `computeStableStateHash` 결정론적 해시, `buildIssueEvidenceFingerprint` 정규화, 실제 체크 ID 매핑 정합성(`STATE_CACHE_TARGETS`), `recordIssueStateAfterFixAndPersist` 저장 및 `hydrateRemediationBaselineFromDisk` 최신 `capturedAt` 기준 병합을 검증한다.
- **TS-64-2 (대조 중복 제거 및 안전 가드 검증)**: 동일 파일 아티팩트 중복 제거(핵심 `int_smart_warning` 보존), 파일 변경/신규 쓰기·TTL 만료·다른 드라이브·`policyLocked`·비재부팅 레지스트리 미변경 실패의 은폐 차단, 그리고 재부팅 대기 레지스트리 상태의 안전한 캐시 일치를 검증한다.
- **TS-64-3 (스캐너·UI 연동 및 안전 한도 유지)**: `windowsAutoScanner.ts` 단일 배치 프로브 및 리포트 집계, `AutoDiagnosticsPanel.tsx` 사후 상태 저장·캐시 건수 표시·라인 한도(`< 3250`), `DiagnosticVerificationSummary.tsx` 중복 제외 안내 배너 및 안전 API 준수를 검증한다.

### TS-65. `v0.53.0` 수정 항목 베이스라인 캐시 수동 초기화 및 전체 재검사 동기화
- **TS-65-1 (요약 집계 · 초기화 · 이벤트 디스패치)**: `getRemediationBaselineSummary`가 빈 상태/저장 상태를 정확히 집계하는지, `emitRemediationBaselineReset({ rescanFull })`이 `REMEDIATION_BASELINE_RESET_EVENT` 커스텀 이벤트를 안전하게 발행하는지, `clearRemediationBaseline` 후 요약이 비워지는지 검증한다.
- **TS-65-2 (설정 모달 · 탭 전환 · 진단 패널 UI 안전 연동)**: `SettingsModal.tsx`의 2단계 확인 UI(`settings-baseline-reset-section`, `settings-confirm-reset-and-rescan-btn`, `settings-confirm-reset-baseline-btn`, `settings-cancel-reset-baseline-btn`), `activeTaskLock`/`mountedRef` 가드, 네이티브 팝업/`dangerouslySetInnerHTML`/`border-l-4` 미사용, `ExtraTab.tsx` `auto_scan` 전환 및 `AutoDiagnosticsPanel.tsx` `baseline-reset-and-rescan-btn`·라인 한도(`< 3250`) 유지를 검증한다.

### TS-66. `v0.54.0`~`v0.55.0` `CommandTerminal` 완전 제거 및 허위 데몬 모의 항목 정리
- **TS-66-1 (`CommandTerminal` · `lastCommands` 완전 제거)**: `src/components/CommandTerminal.tsx` 파일 삭제와 `App.tsx`/`useSystem.ts` 내 `CommandTerminal`·`lastCommands`·`setLastCommands` 미참조를 검증한다.
- **TS-66-2 (허위 데몬 모의 항목 제거)**: `mockDataStore.ts` 및 `systemApi.ts`에서 존재하지 않는 `AhBiYout Helper Daemon`/`ahbiyout_core.exe --daemon`/`HKLM_Run_AhBiYout` 항목이 삭제되었는지 검증한다.

### TS-67. `v0.56.0` 오탐지 통계 차트 · 중앙 동기화 패널 · `recharts` 제거
- **TS-67-1 (경량화 및 핵심 CRUD 보존)**: `ExceptionCategoryStatsChart.tsx`, `ExceptionServerSyncPanel.tsx` 삭제 및 `FalsePositiveExceptionManagerModal.tsx`의 `list`/`add` 2탭 유지·`stats`/`sync`/`recharts` 미포함을 검증한다.

### TS-68. `v0.58.0` 경량 HTTP 수신·바로 인쇄 전용 `ServerInboxTab` 복구 및 백업/동기화 배제
- **TS-68-1 (단일 포트 수신·바로 인쇄 UI 및 부가 블로트 제거)**: `ServerInboxTab.tsx`의 `startReportServer`/`printHtmlViaHiddenIframe`/`sandbox=""` 연동과 `ServerBackupCard`/`createServerBackup`/`pullExceptionsFromServer` 미참조를 검증한다.

### TS-69. `v0.59.0` 커스텀 출고 검수서/수리 영수증 템플릿 모달 및 A4/80mm 미리보기
- **TS-69-1 (템플릿 저장·금액 합산·HTML 이스케이프·A4/80mm 렌더링)**: `saveCustomPrintTemplate`, `calculateRepairTotal`, `formatCustomRepairReceiptHtml`, `formatCustomDeliveryCertificateHtml`, `buildCustomPrintPdfFilename` 검증.
- **TS-69-2 (모달 및 탭 안전 연동)**: `CustomPrintTemplateModal.tsx`의 `sandbox=""`/`Escape`/안전 API 준수와 `ServerInboxTab.tsx`/`DeliveryReportTab.tsx` 연동을 검증한다.

### TS-70. `v0.60.0` 출고 검수서 생성 파일 이름 규칙 미리 설정
- **TS-70-1 (패턴 포맷팅·빈 토큰 정리·예약어/경로 탈출 방어)**: `saveDeliveryNumberingRules`, `formatDeliveryFilenameByRule`, `buildDeliveryExportFilename`, `previewDeliveryFilename`의 토큰 치환과 Windows 예약어(`CON`)·경로 탈출(`..`) 정제를 검증한다.
- **TS-70-2 (모달·내보내기 경로 연동)**: `DeliveryNumberingRulesModal.tsx`, `DeliveryReportTab.tsx`, `printTemplateService.ts` 연동을 검증한다.

### TS-71. `v0.61.0` 복구 정확도 · 부품 시리얼(S/N) 자동 추출 · 수신함 편집 후 인쇄 · 템플릿/백엔드 정리
- **TS-71-1 (허위 성공 방지 및 하드닝된 복구 명령)**: `resolveFixExecutionResult`의 `::ERROR::` 마커·비정상 종료 코드·치명적 native 출력 차단(`3010` 허용), `FIX_COMMAND_CATALOG` 및 `ExtraTab.tsx`/`main.js` 연동을 검증한다.
- **TS-71-2 (OEM 더미 시리얼 정제 및 CIM/WMI 하드웨어 사양·S/N 추출)**: `sanitizeHardwareSerial`, `parseHardwarePartSerialsPayload`(CPU/메인보드/BIOS 폴백/RAM/비USB 스토리지/GPU), `buildPreviewHardwarePartSerials`, `buildPartSerialRowsFromDeliveryData`를 검증한다.
- **TS-71-3 (매장·커스텀 템플릿 양방향 동기화 및 수신함 `편집 후 인쇄`)**: `saveCustomPrintTemplate` ↔ `loadShopProfile`, `syncShopFieldsToCustomTemplateStorage`, `buildTemplateDraftFromReceivedReport`(출고/진단 보고서), `ServerInboxTab`/`CustomPrintTemplateModal`(`report_edit`)/`DeliveryReportTab`/`SettingsModal` 연동을 검증한다.
- **TS-71-4 (미사용 서버 백업·예외동기화 백엔드 완전 제거 및 라인 한도 유지)**: `main.js`, `preload.js`, `systemApi.ts`, `types.ts`, `reportServerService.ts`에서 `.ahbibak.gz` 및 `/api/exceptions` 제거 여부와 `/api/reports` 수신 유지, `AutoDiagnosticsPanel.tsx < 3250`줄 준수를 검증한다.

### TS-72. `v0.61.1` 심층 감사 회귀 검증 (인쇄 보안 · 모달/파일명 격리 · S/N 영속성 · PS 하드닝)
- **TS-72-1 (인쇄 HTML 속성 이스케이프 및 `seedOverrides` 파일명 적용)**: `buildCustomPrintPdfFilename`의 `overrides`(고객명·문서번호·일자·태그) 토큰 치환 및 `printTemplateService.ts` 직인·서명 이미지 URL의 `escapePrintHtml` 정제를 검증한다.
- **TS-72-2 (`CustomPrintTemplateModal` · `ServerInboxTab` 세션 격리 및 언마운트 가드)**: `report_edit` 모드 초기화 시 원본 시드 복원·`#tpl-save-btn` 비노출·`template` 복귀 시 `'shop'` 탭 재설정·`seedOverrides` PDF 파일명 전달과 `ServerInboxTab`의 `editReportSession` 초기화·`localShop` 직인/서명 폴백·`mountedRef` 가드를 검증한다.
- **TS-72-3 (`boardSerial` 영속화 및 `DeliveryReportTab` 상태·타이머 정리)**: `parseHardwarePartSerialsPayload`/`buildPreviewHardwarePartSerials`의 `specsPatch.boardSerial` 반환 및 `DeliveryReportTab.tsx`의 `noticeTimerRef` 정리·초안 초기화/이력 불러오기 시 `extractedPartSerials`/`boardSerial`/`excludedUsbCount` 동기화를 검증한다.
- **TS-72-4 (`fixCommandCatalog` Defender/서비스 복구 명령 하드닝)**: `resetDefenderSigs`의 `Platform\*\MpCmdRun.exe` 우선 탐색·미존재 예외·`$LASTEXITCODE` 검사와 `repairServices`의 `Get-Service` 상태 점검·기존 `net start` 실패 차단 제거를 검증한다.

### TS-73. `v0.61.2` 심층 감사 회귀 검증 (서비스 복구 통합 · 모달 파일명/언마운트 가드 · `boardSerial` 보존 · 수신 경계 검증)
- **TS-73-1 (`ExtraTab` 서비스 복구 카탈로그 통합)**: `handleRepairServices`가 raw `net start` 인라인 명령을 제거하고 `FIX_COMMAND_CATALOG.repairServices.cmd`를 실행하도록 연결되었는지 검증한다.
- **TS-73-2 (`CustomPrintTemplateModal` 실시간 고객/태그 파일명 반영 및 언마운트 가드)**: `mountedRef` 마운트·해제 생명주기 가드와 함께 PDF 저장 시 모달에서 편집 중인 `customerName`/`customerPhone`/`pcTag`가 `buildCustomPrintPdfFilename`에 즉시 반영되는지 검증한다.
- **TS-73-3 (`DeliveryReportTab` 진단 불러오기 시 `boardSerial` 보존)**: `applyReport`가 최근 진단 사양을 적용할 때 추출 또는 입력된 `boardSerial || prev.boardSerial`을 유실 없이 유지하는지 검증한다.
- **TS-73-4 (`ServerInboxTab` 이미지 폴백 정제 및 `main.js` 보고서 페이로드 객체 검증)**: `ServerInboxTab`이 원격 직인·서명 URL을 `sanitizeShopImageDataUrl`로 정제한 뒤 로컬 매장 이미지를 폴백으로 사용하는지와 `main.js` `ingestServerReport`가 비객체·배열·누락 `body.payload`를 HTTP `400`으로 거부하는지 검증한다.

### TS-74. `v0.62.0` 대형 파일 모듈화 · 사전 점검 통일 · 공임/부품 단가 프리셋 및 자동 합계
- **TS-74-1 (카탈로그 안전 가드 통합 · `evaluateFixPreflight` · `ExtraTab` 경량화)**: `fixSpotlight`/`msaClean`/`generateBatteryReport`/`takeOwnership`/`createRestorePoint` 카탈로그 하드닝, `evaluateFixPreflight`의 미등록 키·WinPE 복원 지점·오프라인 제한 판정, 그리고 `ExtraTab.tsx`(`< 1050`줄) 내 중복 인라인 `handle*` 제거 및 `FixCatalogPanel`/`FavoritesRecentPanel` 분리를 검증한다.
- **TS-74-2 (단가 프리셋 CRUD · 자동 합계 · 부가세 토글 · 하위 호환 정규화)**: `DEFAULT_REPAIR_PRICE_PRESETS`(8종), `applyRepairPricePresetToItems`(신규 추가 및 동일 품목 수량 자동 합산), `createPricePresetFromRepairItem`(빈 이름 거부·음수 단가 클램핑), `summarizeRepairTotals`(품목 수·총 수량·공급가·부가세·합계), A4/80mm HTML 내 `includeVatBreakdown` 토글 및 레거시 JSON 정규화를 검증한다.
- **TS-74-3 (분리 컴포넌트 존재 · 라인 한도 · 금지 API 미사용)**: 신설 5개 모듈(`FixCatalogPanel`, `FavoritesRecentPanel`, `DeliveryStorageSection`, `DeliveryChecklistSection`, `ReceiptPricingTab`) 존재, `DeliveryReportTab.tsx < 2400`줄, `AutoDiagnosticsPanel.tsx < 3250`줄 및 `window.(open|alert|confirm)`/`dangerouslySetInnerHTML`/`border-l-4` 미사용을 검증한다.

### TS-75. `v0.63.0` Windows Home(`Core` 계열) 호환 대비책 · 폴백 복구 · 장치 암호화 안내
- **TS-75-1 (에디션 ID/캡션 정확 판별)**: `isWindowsHomeEditionId`가 `Core`/`CoreN`/`CoreSingleLanguage`/`CoreCountrySpecific`/`Home`/`HomeN`/`HomeSingleLanguage`를 정확히 판별하고 `Professional`/`Enterprise`/`Education`/서버 에디션을 오탐하지 않으며, `isWindowsHomeFromCaption` 캡션 폴백도 검증한다.
- **TS-75-2 (사전 점검 차단·경고 및 카탈로그 하드닝)**: Windows Home에서 `evaluateFixPreflight('fixHyperV')`가 `home_edition_unsupported`로 차단되고 `resetSecPol`/`resetGPO`/`gpedit`이 적응형 경고(`warningKo`)를 반환하는지, 그리고 `fixHyperV`/`resetGPO`/`resetSecPol`(`EnableLUA=1` 직접 복원)/`gpedit`(`.mum` 미존재 예외·DISM 종료코드) 스크립트 하드닝을 검증한다.
- **TS-75-3 (장치 암호화 관계 분석 및 UI 안전 연동)**: `evaluateEnvironmentRelationships`의 `rel-windows-home-compat` 및 Device Encryption(`장치 암호화`) 안내, `DiagnosticPreFlightBar`의 `preflight-windows-home-notice`, `ExtraTab`의 `preflight.warningKo` 표시 및 `windowsAutoScanner` UAC 안내 문구를 검증한다.

### TS-76. `v0.63.1` SFC & DISM 타임아웃 · `Sysnative` 경로 · UTF-16LE 디코딩 · 스크립트 하드닝
- **TS-76-1 (온라인/오프라인 `sfc`·`dism`·`masterRepair`·`scrub_cache` 스크립트 하드닝)**: `buildHardenedSfcScript`·`buildHardenedDismScript`의 `Sysnative` 우선 탐색, `Start-Process` + `.Handle`/`.WaitForExit()` 기반 정확한 `ExitCode` 수집, UTF-16LE 자동 디코딩, `CBS.log` 안내, 진행률 필터링, 오프라인 `/OFFBOOTDIR`/`/OFFWINDIR`/`/ScratchDir:$scratch` 인자 정합성 및 `scrub_cache` 통합을 검증한다.
- **TS-76-2 (30분/60분/90분 단계별 타임아웃 · `actionName` 전달 · Electron/Tauri 런타임 보강)**: `systemApi.ts`의 `LONG_RUNNING_PS_TIMEOUT_MS = 1_800_000`(30분: `sfc`/`chkdsk`/`wim`)·`DISM_PS_TIMEOUT_MS = 3_600_000`(60분: `dism`/`scrub_cache`)·`MASTER_REPAIR_PS_TIMEOUT_MS = 5_400_000`(90분: `master-repair`)·`formatTimeoutLabel`·대소문자 무관 감지·C++ 사이드카 우회·웹 모의 문구, `useSystem.ts` `actionName` 전달, `main.js` `Sysnative`·`stdin` 닫기·`run-cmd` 16MB 버퍼/UTF-16LE 디코딩, `src-tauri/src/lib.rs` `decode_windows_output`·`Sysnative`·`Stdio::null()`·`::ERROR::` 추출을 검증한다.
- **TS-76-3 (한국어/영문 SFC·DISM 오류 판별 및 `0`/`3010` 정상 허용)**: `resolveFixExecutionResult`가 한국어 리소스 보호 실패·복구 불가·관리자 권한 요구·`Error: 11`을 차단하면서 종료 코드 `0` 및 재부팅 대기 `3010`은 정상 성공으로 판별하는지 검증한다.

### TS-77. `v0.64.0` Windows Home 누락 도구 자동 감지 · 대체 레지스트리 우회 방어 로직
- **TS-77-1 (폴백 카탈로그 및 사전 점검 경고 연동)**: `HOME_TOOL_FALLBACK_CATALOG`(6종)·`detectHomeToolFallback`이 Windows Home에서 5종 레지스트리 우회 도구(`resetSecPol`, `resetGPO`, `gpedit`, `clearBranchCache`, `resetWinRM`) 경고와 `[HOME_REG_FALLBACK]` 마커를 제공하고 `fixHyperV`를 차단하며, Pro 환경에서는 `null`을 반환하는지 검증한다.
- **TS-77-2 (직접 레지스트리 우회 스크립트 및 `Sysnative` 탐색)**: `gpedit`(`Sysnative\gpedit.msc`·`dism.exe`·정책 루트), `resetGPO`(`NoAutoUpdate`/`DisableCMD`/`DisableTaskMgr`/`EnableLUA`), `resetSecPol`(`Sysnative\secedit.exe`·`LimitBlankPasswordUse`/`EveryoneIncludesAnonymous`), `clearBranchCache`(`DeliveryOptimization\Cache`), `resetWinRM`(`WSMAN\Service\AllowAutoConfig`) 구문을 검증한다.
- **TS-77-3 (오분류 방지 및 UI 우회 배너)**: `diagnoseFixFailure`가 Home 누락 도구 오류 5종을 `command_defect`가 아닌 `environment_blocked`로 판별하고, `ExtraTab`이 `[HOME_REG_FALLBACK]` 우회 완료 안내 배너를 표시하는지 검증한다.

### TS-78. `v0.65.0` 장기 복구 실시간 진행률·중단, 이력 통합 검색·재인쇄, 핵심 모듈 분할
- **TS-78-1 (실시간 진행률 파싱 · 단계 마커 · 경과 시간 · 로그 병합 · 스트리밍 스크립트)**: `isLongStreamingFixKey`, `formatElapsedDuration`, `extractProgressPercent`(DISM 바 / SFC 영문·한국어 / 마스터 복구 가중 스케일), `detectStepMarker`, `appendLiveLogLines` 노이즈 병합 및 `buildStreamingSfcScript`/`buildStreamingDismScript`/`buildStreamingMasterRepairScript`의 `Sysnative`·`FileShare.ReadWrite`·`Flush()`·오프라인 인자 정합성을 검증한다.
- **TS-78-2 (Electron/Preload/Tauri/UI 스트리밍 IPC 및 안전 중단)**: `main.js`·`preload.js`·`src-tauri/src/lib.rs`의 시작/중단/`long-ps-event`/`taskkill` 계약과 `ExtraTab`·`LongTaskProgressCard`의 2단계 인라인 중단 버튼 및 금지 API 미사용을 검증한다.
- **TS-78-3 (고객명/정규화 전화번호/문서번호 검색 및 원클릭 재인쇄)**: `normalizeSearchDigits`, `filterDeliveryHistory`, `filterInboxReports` 매칭 정확도와 `DeliveryReportTab`(`delivery-history-search-input`, `delivery-history-reprint-btn`, `printHtmlViaHiddenIframe`) 및 `ServerInboxTab`(`inbox-search-clear-btn`) 연동을 검증한다.
- **TS-78-4 (핵심 모듈 분할 및 재내보내기 호환성)**: `scanDurationEstimator.ts` 재내보내기 동일성, `DiagnosticStatusStrips.tsx` 분리 존재 및 `AutoDiagnosticsPanel.tsx < 3150`줄 유지를 검증한다.

### TS-79. `v0.65.1` 점검 결함 수정 (수신함 전화번호 검색, 스트리밍 인코딩, 전역 잠금·취소 레이스)
- **TS-79-1 (수신함 `customerPhone` 서버 검색 · 디바운스 · 건수 정합성)**: `buildDeliveryServerPayload` 및 `main.js`(`ingestServerReport`, `queryReportIndex`)의 `customerPhone` 저장·숫자 정규화 검색, `filterInboxReports`, `ServerInboxTab`의 `debouncedSearchQuery`/`loadSeqRef`/`displayTotal`을 검증한다.
- **TS-79-2 (Tauri/Electron/PowerShell 스트리밍 인코딩 및 IPC 누수 방지)**: `src-tauri/src/lib.rs` `stream_child_pipe`, `main.js` `StringDecoder`/짝수 바이트 정렬, `longTaskProgressService.ts` 엄격 UTF-8→ANSI(CP949) 폴백, `systemApi.ts` `startLongPowerShell` `try/catch` 정리 경로를 검증한다.
- **TS-79-3 (장기 복구 전역 잠금 · 진행률 단조 증가 · 취소 레이스 방지)**: `useLongTaskRunner.ts`의 `activeTaskLock` 획득/해제, `nextPercent` 기반 단조 증가 및 `cancelRequestedRef`/`jobDoneRef` 보호를 검증한다.

### TS-80. `v0.66.0` 상단 헤더 외부 SFC · DISM CMD 실행기 버튼
- **TS-80-1 (온라인/오프라인 `Sysnative\cmd.exe` 실행 스펙 및 드라이브 검증)**: `normalizeOfflineDrive` 검증과 `buildExternalToolLaunchSpec`이 온라인(`sfc /scannow`, `dism /Online /Cleanup-Image /RestoreHealth`) 및 오프라인 드라이브(`/OFFBOOTDIR`·`/Image:`·`ScratchDir`) 스크립트를 정확히 생성하는지 검증한다.
- **TS-80-2 (`systemApi.launchExternalCommand` 및 `EngineerMenuBar` 버튼 연동)**: `header-external-sfc-btn`·`header-external-dism-btn`, 타이머 정리(`externalResetTimerRef`), 그리고 `window.(open|alert|confirm)` 미사용을 검증한다.

### TS-81. `v0.66.1` 전체 원클릭 오류 해결 목록(182종) 정밀 점검 및 결함 패치
- **TS-81-1 (PS 5.1 비호환 `Reset-AppxPackage`·잘못된 `msiexec /unreg` 전수 제거 및 Windows 11 서비스 호환)**: 카탈로그 182종 전체에서 `Reset-AppxPackage`와 `msiexec /unreg`가 완전히 제거되었는지, 7종 UWP 복구(`MicrosoftWindows.Client.CBS*` 포함)·`fixTouchpad`(`TextInputManagementService`)·`fixMsiExecReg`/`fixInstaller`(`/unregister`)가 정상 구성되었는지 검증한다.
- **TS-81-2 (역전·스텁 13종 기능 복원)**: `fastStartup`, `pathProtection`, `advancedSharing`, `driverUpdate`, `tcpPing`, `accountPreset`, `logonFix`, `energyRec`, `smartAppControl`, `pingIpScan`, `winPurify`, `uwpPurge`, `appRepair`의 실제 동작 명령 일치 여부를 검증한다.
- **TS-81-3 (`Sysnative`·서비스/레지스트리 실패 전파·타임아웃·WinPE 배지 정합성)**: `lodctr`/`vssadmin`/`reagentc`/`winmgmt`/`msiexec`의 `Sysnative\` 탐색, 서비스/레지스트리 키 보장·오류 전파, `reRegisterApps`/`appRepair` 10분 타임아웃 및 `HELP_DATA.winpeReady`와 `OFFLINE_SUPPORTED_FIX_KEYS` 일치를 검증한다.

### TS-82. `v0.67.0` 장기 복구 타임아웃 연장·지식베이스 수집 이력·일괄 복구 순서 고정 및 모듈 분할
- **TS-82-1 (SFC 2시간 / DISM 3시간 / 마스터 복구 4시간 타임아웃)**: `LONG_RUNNING_PS_TIMEOUT_MS`, `DISM_PS_TIMEOUT_MS`, `MASTER_REPAIR_PS_TIMEOUT_MS` 상향 및 `getPowerShellTimeoutMs` 라우팅을 검증한다(`APPX_REPAIR_PS_TIMEOUT_MS` 10분 유지).
- **TS-82-2 (Windows Fix Wizard 매 실행 수집 이력 저장 및 UI 조회 모달)**: `loadWizardSyncHistory`/`appendWizardSyncHistory`/`clearWizardSyncHistory`(50건 상한), `useKnowledgeStore`의 강제 실행·실패/성공 이력 적재, `App.tsx`의 전 출처(`[지식베이스·...]`) 로깅, `FixCatalogPanel` 및 `WizardSyncHistoryModal` 연동을 검증한다.
- **TS-82-3 (일괄 복구 순서 고정 및 핵심 모듈 분할)**: `orderBatchIssuesForRemediation`이 일반 → 재부팅 일반 → 잠금 해제 → `DISM` → `SFC` → `masterRepair` 순(동일 티어 내 심각도 우선)으로 정렬하는지, `shouldCheckpointBeforeServicing` 동작 및 `systemApiMockHelpers.ts`·`scanHistoryStorage.ts`·`batchRemediationOrder.ts` 분리를 검증한다.

### TS-83. `v0.67.1` 기능 점검 결함 수정 (프로세스 정리, Tauri 안전성, 증분 폴링, 수집 로그 정합성)
- **TS-83-1 (Electron PowerShell 프로세스·임시 파일 정리)**: `main.js`의 `activeSyncPsJobs` 추적, `will-quit` 시 `taskkill /T /F` 정리, `windowsHide: true`, `spawnErr` 임시 파일 삭제를 검증한다.
- **TS-83-2 (Tauri 리스너 예외 방어 및 증분 바이트 폴링)**: `systemApi.ts`의 Tauri `listen` `try/catch` 및 `finishOnce` 호출, `longTaskProgressService.ts`의 `Read-IncrementalChunk`·`$fs.Seek`·`BytePos`/`IsUtf16` 오프셋 관리를 검증한다.
- **TS-83-3 (지식베이스 로그 중복/스팸 억제 및 기본 모드 이력 버튼)**: `App.tsx`의 `deferred` 오류 로그 억제와 초기 오프라인 중복 로그 차단, `FixCatalogPanel.tsx`의 `'manual'` 출처 전달 및 전문가 모드 외부 `wizard-sync-history-inline-btn` 배치를 검증한다.

### TS-84. `v0.68.0` 지식베이스 활용도 고도화 · 장기 작업 절전 방지/자동 재검사 · 스캐너 분할 · 고객 안내 요약
- **TS-84-1 (수집 이력 필터·CSV/JSON 내보내기·연동 통계)**: `filterWizardSyncHistory`, `exportWizardSyncHistoryCsv`(수식 주입 방어 포함), `exportWizardSyncHistoryJson`, `getWizardKnowledgeStats`, `matchWizardIssuesForFixKey`와 `WizardSyncHistoryModal`/`FixCatalogPanel` UI 연동을 검증한다.
- **TS-84-2 (장기 복구 절전 방지 및 완료 후 자동 재검사)**: `powerSaveBlocker` IPC·`preload.js`·`systemApi.setPowerSaveBlocker`·`useLongTaskRunner` 해제 보장 및 `AUTO_RESCAN_AFTER_LONG_TASK_KEY` 영속화, `LongTaskProgressCard` 배지·토글·재검사 버튼을 검증한다.
- **TS-84-3 (`windowsAutoScanner.ts` 모듈 분할)**: `windowsScannerUtils.ts` 및 `winpeOfflineScanner.ts` 분리 존재와 `windowsAutoScanner.ts < 6500`줄 유지 및 재연결 임포트를 검증한다.
- **TS-84-4 (수리 전후 고객 안내 요약 및 추천 프리셋)**: `buildCustomerRepairSummary`의 점수 변화·안내 문구 생성과 `DiagnosticResultsSummaryView` 복사 버튼, `DeliveryReportTab` 프리셋 4종 연동을 검증한다.

### TS-85. `v0.68.1` 기능 점검 결함 수정 (절전 방지 레이스·Tauri 네이티브 지원·필터 복사 정합성·남은 항목 정확도·연동 카운트 일치)
- **TS-85-1 (절전 방지 순차 가드 및 Tauri 네이티브 명령)**: `systemApi.setPowerSaveBlocker`의 `__ahbiPowerSaveSeq` 가드, `useLongTaskRunner`의 지연 활성화 즉시 해제, `src-tauri/src/lib.rs`의 `SetThreadExecutionState` 명령 및 `RunEvent::Exit` 정리를 검증한다.
- **TS-85-2 (필터 복사 건수·폴백·타이머 정리 및 `safeStorage` 통일)**: `WizardSyncHistoryModal`의 `filteredSuccessCount`/`filteredErrorCount`·`copyTimerRef`·`복사 실패` 표시·폴백과 `longTaskProgressService`의 `safeStorage` 전환을 검증한다.
- **TS-85-3 (`remainingCountOverride`·연동 개수 일치·검색 연관 가이드 연결)**: `buildCustomerRepairSummary`의 무시/제외 항목 미포함 처리, `FixCatalogPanel`의 `linkedVisibleEntries.length` 및 `matchWizardIssuesForFixKey` UI 연결을 검증한다.

### TS-86. `v0.68.2` 기능 점검 결함 수정 (Tauri 종료 정리·인쇄 Iframe 안전 정리·수신함 피드백·모달/필터 초기화)
- **TS-86-1 (Tauri 종료 시 장기 PowerShell 프로세스 정리)**: `src-tauri/src/lib.rs`의 `tauri::RunEvent::Exit`에서 `active_long_ps_pids()`를 비우고 `taskkill /PID ... /T /F`(`CREATE_NO_WINDOW`) 후 `set_power_save_blocker(false)`를 호출하는지 검증한다.
- **TS-86-2 (인쇄 Iframe `afterprint` 정리·중복 제거·오류 안내)**: `printHtmlViaHiddenIframe`의 `afterprint`(`once: true`) 및 60초 안전 타임아웃, `DeliveryReportTab.handlePrintCertificate` 공용 함수 재사용, `ServerInboxTab` 미리보기 모달의 인쇄 성공/실패 안내를 검증한다.
- **TS-86-3 (모달 복사 상태 및 펼치기 필터 초기화)**: `WizardSyncHistoryModal`이 닫힐 때 `copyState`·타이머를 초기화하고, `FixCatalogPanel`/`ExtraTab`이 필터 조건 변경 시 `showAllWizardResults`를 자동 초기화하는지 검증한다.

### TS-87. `v0.69.0` 자동 수리·재부팅 후 동일 오류 재발 처리 고도화 (캐시 오진 차단·재발 횟수 영속화·루프 방지·미시도 대안 에스컬레이션)
- **TS-87-1 (재부팅 완료 후 `reboot_pending_cached` 숨김 차단)**: `lastRebootResumedAt > capturedAt`이거나 `postRebootRecurrences`에 등록된 항목은 재부팅 후 동일 오류 재검출 시 기준선 캐시로 숨기지 않는지 검증한다.
- **TS-87-2 (재발 횟수·시도 명령 영속화 및 해소 시 자동 정리)**: `buildVerificationAudit`의 `persistedAfterReboot`/`recurrenceCount`/`triedFixKeys`, `applyPostRebootAuditToBaseline`의 스테일 캐시 무효화·누적·해소 정리, `pickNextUntriedAlternativeFixKey`의 미시도 대안 선택을 검증한다.
- **TS-87-3 (무한 재부팅 루프 방지 및 대안 실행 버튼 연동)**: `filterAutoSelectableIssuesAfterReboot`가 재발 항목(동일 ID 또는 domain+fixKey)을 자동 일괄 선택에서 제외하는지, `AutoDiagnosticsPanel.tsx < 3150`줄 유지·`onApplyAlternative` 연결·`DiagnosticVerificationSummary` 재발 배지 및 대안 소진 안내를 검증한다.

### TS-88. `v0.70.0` 재부팅 후 동일 오류 재검출 시 무한 루프 차단 및 고급 진단 분석 모드 자동 전환
- **TS-88-1 (`evaluatePostRebootEscalation` 고급 분석 전환 계획)**: 재발 항목 감지 시 전문가 모드(`expert`)·정밀 스캔(`deep`)·상세 근거 탭(`details`)·이상 항목 필터·BSOD 분석기(`bsod_driver` 재발 시) 전환 플래그를 검증한다.
- **TS-88-2 (`partitionBatchIssuesForLoopGuard` 반복 복구 차단)**: 이전 재부팅에서 실패한 동일 `recommendedFixKey`만 차단하고 미시도 대안(`dism` 등)과 무관한 신규 항목(`flushDNS`)은 통과시키는지 검증한다.
- **TS-88-3 (신규 스캔·일괄 실행 가드 및 UI 연동)**: `AutoDiagnosticsPanel.tsx < 3150`줄 유지, `handleStartScan`·`executeBatchAndVerify` 양쪽 루프 가드, `DiagnosticVerificationSummary`의 고급 진단 분석 모드 배지·바로가기 버튼을 검증한다.

### TS-89. `v0.71.0` 재부팅 루프 차단 해제 UI·누적 이력 패널·고객/엔지니어 재발 리포트 복사 및 핵심 UI 모듈 분할
- **TS-89-1 (`listPostRebootRecurrences`·개별/전체 차단 해제)**: 누적 재발 목록의 최신순 정렬, `removePostRebootRecurrenceFromBaseline`의 대상 `issueId` 및 스테일 `issueStateCache` 정밀 삭제와 루프 가드 재허용, `clearAllPostRebootRecurrencesFromBaseline` 일괄 해제를 검증한다.
- **TS-89-2 (`buildPostRebootRecurrenceReportText` 고객용·엔지니어용 요약 생성)**: 고객용(쉬운 원인 요약·시도한 복구 조치·재부팅 주의 안내) 및 엔지니어용(`issueId`·도메인·타임스탬프·시도 `fixKey` 목록·진단 판정·미시도 대안 `fixKey`·상세 근거) 텍스트 생성을 검증한다.
- **TS-89-3 (`ExtraTab.tsx`·`AutoDiagnosticsPanel.tsx` 분할 및 UI 연동)**: `ExtraTab.tsx < 900`줄(`ExtraFeatureTabsBar`·`PostRebootResumeBanner` 추출) 및 `AutoDiagnosticsPanel.tsx < 2950`줄(`useOfflineHiveOperations`·`useDiagnosticReportActions`·`PostRebootRecurrencePanel` 추출), 개별/전체 차단 해제 버튼 및 고객·엔지니어 요약 복사 버튼 연동을 검증한다.

### TS-90. `v0.71.1` 기능 점검 결함 수정 (하이브 드라이브 피드백 초기화·차단 해제 배지 전환·대안 복구 이력 추적)
- **TS-90-1 (`appendTriedFixKeyToRecurrence` 순수 헬퍼 검증)**: 기존 재발 항목의 `triedFixKeys`에 신규 대안 `fixKey`를 중복 없이 누적하고 재발 횟수/시각을 보존하며, `pickNextUntriedAlternativeFixKey`가 다음 미시도 대안 또는 전체 소진(`null`)으로 진행되는지 검증한다.
- **TS-90-2 (드라이브 변경 시 피드백 초기화·해제 배지 전환·`issueId` 보존 연동)**: `OfflineHiveAuditDrawer.onSelectDrive`의 `clearHiveBackupFeedback()` 호출, `DiagnosticVerificationSummary`의 `isStillLockedInBaseline`·`verify-item-unlocked-badge-*`·`liveTriedKeys` 병합, `AutoDiagnosticsPanel.handleApplyAlternativeForRecurrence`의 시도 이력 영속화 및 재부팅 세션 `beforeIssues` `issueId` 보존을 검증한다.

### TS-91. `v0.72.0` 자동 스캔 속도·정확도 향상, 원클릭 카탈로그 검색·추천·안전 프리셋 및 장기/오프라인 예외 복구 안내
- **TS-91-1 (도메인 LPT 병렬 스케줄링·타임아웃 가드·교차 오탐 억제·핵심 오류 보호)**: `orderScanDomainsForThroughput` 무거운 도메인 선행 배치, `computeScanWorkerConcurrency`(온라인 3 / 오프라인 WinPE 2 / 프리뷰 4), `DOMAIN_SCAN_TIMEOUT_MS`(`45s`/`120s`) 및 `createDomainTimeoutResult`, `deduplicateScanIssues` 최고 심각도 보존, `applyCrossDomainFalsePositiveGuards` Live 교차 검증 억제(`corroboration_guard` 및 근거 동반 시 유지), `isProtectedCriticalIssueId` 확장 보호(카탈로그 50종 불변)를 검증한다.
- **TS-91-2 (카탈로그 다중 토큰 검색·안전 프리셋·상황별 추천)**: `CATALOG_SAFETY_PRESETS`(5종)·`matchesCatalogSafetyPreset`·`getCatalogPresetCounts`, `scoreCatalogEntryMatch`/`filterAndRankCatalogEntries` 다중 토큰 AND·한/영 동의어 부스팅, `getRecommendedCatalogFixes` 오프라인 필터링·최근 스캔·실패 대안 우선 추천 및 `FixCatalogPanel`/`ExtraTab`(`< 900`줄) 연동을 검증한다.
- **TS-91-3 (장기 작업 무응답 감지·오프라인 안전 예외 복구 가이드)**: `analyzeLongTaskFailure` 8개 실패 분류(`offline_target_missing`, `offline_source_missing` 오프라인 전용 대안 필터, `sfc_unrepaired_run_dism`, `pending_reboot_lock`, `timeout`, `cancelled_midway`), `diagnoseFixFailure` 오프라인 호환 `recommendedNextFixKey`, `LongTaskProgressCard`/`useLongTaskRunner` UI 연동을 검증한다.

### TS-92. `v0.72.1` 기능 점검 결함 수정 (오탐 억제 후 영역 점수 동기화·타임아웃 예외 가드·UI/메모이제이션 보강)
- **TS-92-1 (`buildFullScanReport` `domainSummaries`·점수 동기화)**: 교차 검증 오탐 필터로 제외된 이슈(`drv_ntbtlog_not_loaded`, `net_netsetup_log_errors`, `sec_defender_stale`, `perf_dx_bloat`, `perf_prefetch_bloat`)가 `domainSummaries`의 `issues`/`checks`/`healthyCount`/`healthPercent`와 `overallHealthScore`까지 일관되게 정정되는지 검증한다.
- **TS-92-2 (타임아웃 Promise 가드·재스캔 선택 정합성·카탈로그/장기카드 UI 보강)**: `runWindowsAutoScan` 타임아웃 후 `scanPromise.catch` 방어, `handleRescanSingleDomain` 동기화 이슈 기준 선택, `ExtraTab` `isBusy` 전달 및 `allHelpEntries` 메모이제이션, `FixCatalogPanel` 추천 완료 배지·빈 검색어 메시지, `LongTaskProgressCard` 중복 실행 방지 `disabled`를 검증한다.

### TS-93. `v0.72.2` 전체 기능 점검 결함 수정 (외부 팝업 권한 차단·멀티부팅 ETA·클립보드 폴백·CMD 로그 정규식 보강)
- **TS-93-1 (Electron 외부 팝업 `preload.js` 상속 차단)**: `main.js` `setWindowOpenHandler`가 로컬 앱(`file:` 및 개발 모드 `localhost`/`127.0.0.1`) 창에만 `preload.js`를 허용하고, 외부 `http:`/`https:`/`mailto:` URL은 `shell.openExternal`로 위임하며 `{ action: 'deny' }`를 반환하는지 검증한다.
- **TS-93-2 (`targetDrive` 컨텍스트·`executionEngine` 복원·재발 건수 연동·공용 클립보드 폴백·CMD `findstr` 경계 보강)**: `DiagnosticScopeConfigSection`의 `getRuntimeScanContext(targetDrive)` 전달, `useAppStore`의 `ahbiyout_execution_engine` 초기 복원, `AutoDiagnosticsPanel`(`< 2950`줄) → `DiagnosticResultsSummaryView` `recurringCount` 전달, `copyTextWithFallback` 공통 적용, WinPE CMD `findstr`의 0x0 경계 정규식(`0x00*\>`) 수정을 검증한다.

### TS-94. `v0.72.3` 심층 기능 점검 결함 수정 (Win10 오판 수정·PowerShell 문법/WinPE SAM 해제·실시간 Defender 정책·서비스 검증·bootDrive 동적 연동)
- **TS-94-1 (`systemBootstrapper` Win10 오판 제거)**: `displayVersion`(`21H`/`22H`) 기반의 Windows 10 → 11 강제 치환을 제거하고 빌드 번호(`>= 22000`) 기반 판별만 유지하는지 검증한다.
- **TS-94-2 (`powerShellCommands` 문법 및 WinPE 오프라인 SAM 잠금 해제 수정)**: `Set-ItemProperty -PropertyType` 오기(`-Type DWord`로 수정), `update-os-install-date`의 `-Value ([int]$unix)` 괄호 보정, `accounts-offline-modify`의 성공 여부 실측(`$LASTEXITCODE`) 및 `reg.exe query` 기반 RID 파싱·GC 언로드를 검증한다.
- **TS-94-3 (실시간 Defender 정책 제거·서비스명 검증 강화·`bootDrive` 연동)**: `fixDefender` 실시간 모드의 `DisableRealtimeMonitoring` 정책 삭제, `sanitizeServiceName`의 선행 `-`/`.` 차단, `useSystem.createRestorePoint`의 `bootDrive` 동적 전달을 검증한다.

### TS-95. `v0.72.4` 한국어 Windows 호환성 및 런타임 점검 결함 수정 (`bcdedit`/`netsh`/`cmdkey`, CIM 작업 그룹, 방화벽 리소스 ID, BIOS `bcdboot`, 타이머 정리)
- **TS-95-1 (한글·영문 `bcdedit` 파싱·BIOS `bcdboot /s` 대상 지정·BCD 백업 경로 정리)**: `winpeBootRecoveryService`의 `identifier|식별자`·`No|아니요`·`Yes|예` 정규식, `buildEfiBcdRebuildScript` BIOS/MBR 분기의 `/s "$($drv):"` 지정 및 `Backups\Boot` 기본 백업 경로, `windowsAutoScanner`·`winpeOfflineScanner`의 한글 `bcdedit` 플래그 감지를 검증한다.
- **TS-95-2 (공유·네트워크·Wi-Fi PowerShell 명령 보정 및 `Footer` 타이머 정리)**: `repair-check-wifi` 한글 프로필 매칭(`모든 사용자 프로필`), `sharing-change-workgroup`의 `Invoke-CimMethod` 교체, `autodisconnect` `([int]-1) -Type DWord`, `cmdkey` 한글/영문(`Target|대상`) 파싱, `netsh advfirewall` 로캘 독립 `@FirewallAPI.dll` 리소스 ID(`-28502`, `-32752`), `Footer` 카운트다운 인터벌 언마운트 해제를 검증한다.

### TS-96. `v0.72.5` 전원 GUID·시작 프로그램 경로·배터리 진단·업데이트 일시중지 키 점검 결함 수정
- **TS-96-1 (잘못된 `powercfg` GUID·별칭 제거 및 AC 현재 설정 줄 매칭 보강)**: `powerShellCommands`, `fixCommandCatalog`, `windowsAutoScanner`, `main.js`에서 오기재된 USB·PCIe·하이브리드 절전 GUID와 `SLEEPIDLE` 별칭을 공식 GUID로 교체하고, `powercfg /q` 조회가 `Current AC Power Setting Index` / `현재 AC 전원 설정 인덱스` 줄만 정확히 매칭하는지 검증한다.
- **TS-96-2 (`StartupApproved` 경로·오프라인 SAM GC 언로드·예약 작업명·실측 배터리 진단·업데이트 종료 키 보정)**: `get-startup-apps`/`startup-control`의 `CurrentVersion\Explorer\StartupApproved\Run(32)` 경로 유지, `accounts-offline-repair`의 `[gc]::Collect()` 선행 언로드, `AhBiYoutDailyShutdown` 이름 통일, `Win32_Battery` 실측 조회, `main.js` `PauseFeatureUpdatesEndTime`/`PauseQualityUpdatesEndTime` 교체를 검증한다.

### TS-97. `v0.72.6` 오프라인 SAM RID 정규식 및 `main.js` 공유·계정·전원·설치일 핸들러 점검 결함 수정
- **TS-97-1 (`accounts-offline-modify` RID 정규식 이스케이프 보정)**: JS 템플릿 문자열 내 단일 역슬래시로 깨졌던 `^\s+\S.*?\s+0x([0-9a-fA-F]+)\s*$` 정규식을 이중 이스케이프 + `\r?$`로 수정하고 실제 `reg.exe query` 출력 샘플(`0x3ea`)이 매칭되는지 검증한다.
- **TS-97-2 (`main.js` 중복 핸들러 정합성 및 논리 오류 수정)**: `gaming-mode-restore-power`의 `powercfg /setactive SCHEME_CURRENT` 추가, `accounts-msa-clean` `/v LimitBlankPasswordUse`, `accounts-offline-repair` GC 선행 언로드, 한국어 `cmdkey`·`@FirewallAPI.dll,-28502`, `Invoke-CimMethod` 작업 그룹 변경, `sharing-virtual-adapter-fix` 물리 어댑터 우선순위 조건 반전 수정, `passwordSharing` 레지스트리 극성(`newState ? 0 : 1`) 통일, `update-os-install-date` `([int]$unix)` 보정을 검증한다.

### TS-98. `v0.72.7` Win11 24H2 디스크 조회 CIM 폴백·한글 `diskpart`·한글 BitLocker 감지 수정
- **TS-98-1 (`main.js` `get-native-disk-info` 보강)**: `wmic` 제거 환경(Windows 11 24H2+)을 위한 `Get-CimInstance` 폴백, 쓰기 가능한 `getTempPath()` 기반 임시 스크립트 경로, 한글·영문 `diskpart`(`디스크 ###`·`볼륨 ###`·`파티션`·`이동식`) 파싱을 검증한다.
- **TS-98-2 (한글·영문 `manage-bde` BitLocker 상태 파싱)**: `windowsAutoScanner` 및 `winpeOfflineScanner`가 영문과 한글(`잠금 상태: 잠김`, `변환 상태`, `보호 상태: 보호 켜짐`, `완전히 암호 해독됨`) 출력을 모두 정확히 인식하는지 검증한다.

### TS-99. `v0.72.8` Tauri 취소 경합·파일 저장 경로 매핑·`HKCR:`/`HKU:` 제거·한국어 CLI 파싱 수정
- **TS-99-1 (Tauri 백엔드 및 업데이트 핸드오프 안정화)**: `run_long_ps_start` 직후 PID 등록 전에 취소된 작업을 즉시 종료(`cancelled_early`)하고, `systemApi.saveFile`이 Tauri `output`을 `path`로 매핑하며, `downloadAndInstallUpdate`가 `$rawParentPid` null 시 `0`으로 방어하는지 검증한다.
- **TS-99-2 (기본 미마운트 드라이브 제거·오프라인 언로드·한글 CLI 파싱)**: `takeOwnership`/`removeTakeOwnership`의 `HKLM:\SOFTWARE\Classes\...` 교체, `main.js` `accounts-msa-clean`의 `Registry::HKEY_USERS\...` 교체 및 `accounts-msa-clean`/`accounts-fix-logon` 언로드 전 GC 수행, `resetNetwork`·`pingIpScan`·`w32tm`·`netsh winhttp`·`winmgmt`·`reagentc` 한글 출력 매칭, `pauseUpdate` 종료 시각 키 추가, 오프라인 `fixWinRE` 실패 보고 보강을 검증한다.

### TS-100. `v0.72.9` MDM 등록 감지·하이브 언로드 검증·WinPE CMD DISM 종료 코드·BCD 백업/GPT 가드·Tauri 디스크 조회 수정
- **TS-100-1 (`offlineHiveDiagnostics` MDM 감지 및 `unloadVerified` 직렬화 시점 수정)**: `HKLM:\` 누락·`PSPath` 전달 오류로 동작하지 않던 `Enrollments` 조회를 `.NET RegistryKey.OpenSubKey` 순회로 복구하고, `$reportObj` JSON 직렬화를 `finally` 언로드 검증 이후로 이동해 언로드 실패가 정확히 반환되는지 검증한다.
- **TS-100-2 (WinPE CMD `DISM_EXIT` 지연 확장 버그·`bcdedit` 인자 순서·GPT `bootsect` 보호·Tauri `getNativeDiskInfo`)**: 괄호 블록 내 `%ERRORLEVEL%` 대신 `&& echo DISM_EXIT=0 || echo DISM_EXIT=FAIL` 사용, `bcdedit /store ... /export ...` 정규 순서 및 백업 실존 검증, GPT 디스크 `ALL` 모드 `bootsect /mbr` 생략, Tauri `getNativeDiskInfo()`의 실측 PowerShell/CIM 디스크 조회를 검증한다.

### TS-101. `v0.72.10` PowerShell 따옴표 이스케이프·NIC 전원 복원 토글·`cmdkey` 대상 파싱·NTFS 공유 배열 처리 수정
- **TS-101-1 (`useSystem` 로그·오프라인 레지스트리 백업 PowerShell 따옴표 수정)**: `escapePsString()` 이스케이프 결과를 작은따옴표 `'...'` 대신 큰따옴표 `"..."`로 감싸 `$`·`` ` ``·`"`·`'` 문자가 포함된 사용자 경로에서도 구문 오류나 리터럴 백틱 오동작 없이 처리되는지 검증한다.
- **TS-101-2 (`main.js` `set-nic-power-optimize` OFF 복원 및 `powerShellCommands` `sharing-fix-ntfs` 배열 지원)**: `isOn === false`일 때 `Enable-NetAdapterPowerManagement`로 복원되도록 분기하고, `sharing-fix-ntfs`가 문자열 배열 `safePaths`와 `WRITE`/`READ` 권한 모드를 정상 처리하는지 검증한다.
- **TS-101-3 (`cmdkey /list` 자격 증명 대상 접두사 제거)**: 영어(`Target: LegacyGeneric:target=...`)와 한국어(`대상: Domain:target=...`) 출력에서 `<유형>:target=` 접두사를 제거해 `cmdkey /delete`에 순수 대상 이름만 전달하는지 검증한다.

### TS-102. `v0.72.11` Tauri/Electron 재부팅 1190 패리티·복원 지점 폴백/오류 전파·오프라인 SAM GC 언로드·Storage CIM 폴백 수정
- **TS-102-1 (`powerShellCommands` `system-reboot` `1190` 패리티 및 복원 지점 `::ERROR::` 전파)**: Tauri `system-reboot`이 기본 3초 지연과 종료 코드 `1190` 시 `shutdown.exe /a` 재예약을 수행하고, `repair-create-custom-restore-point` 실패 시 `::ERROR::` 태그를 함께 출력하는지 검증한다.
- **TS-102-2 (`useSystem` 복원 지점 PowerShell 리셋 폴백 및 `systemApi` 성공 후 캐시 적재)**: `nativeSysRestore.resetAndEnableProtection` 실패 시 `repair-reset-system-restore` 폴백 호출, JSON 오류 파싱, 그리고 Electron 라이브 모드에서 `executeSystemAction` 성공 확인 후에만 `mockDataStore.addRestorePoint`를 기록하는지 검증한다.
- **TS-102-3 (`accounts-toggle-offline` GC 언로드 및 Storage `Get-CimInstance` 폴백)**: `main.js` `accounts-toggle-offline`이 `reg.exe unload` 전 `[gc]::Collect()`/`WaitForPendingFinalizers()`를 수행하며, `captureWim`/`applyWim`/`formatPartition` 및 `winpeOfflineScanner` SMART 검사가 `Win32_*` CIM 폴백을 갖추는지 검증한다.

### TS-103. `v0.72.12` 네이티브 사이드카 실패 정직성·UTF-16LE 스트리밍·오류 우선순위·IPC 패리티·PID 검증·`Reset-AppxPackage`/SAM 보강
- **TS-103-1 (Tauri/Electron 사이드카 허위 성공 제거, UTF-16LE 전환 및 선행 취소 응답)**: `ahbiyout_core.exe` 부재 시 양쪽 모두 `success: false`를 반환하고, 첫 청크 이후 `0x00` 등장 시 UTF-16LE로 전환하며, `run_long_ps_cancel`의 선행 취소 큐잉 시 `success: true`를 반환하는지 검증한다.
- **TS-103-2 (정상 종료 시 `error` 해제 및 `::ERROR::` 우선 반환)**: Tauri `run_powershell`/`run_long_ps_start`와 Electron `run-long-ps-start`/`executePowerShell`이 성공 시 오류 필드를 비우고 실패 시 `::ERROR::`를 `stderr`보다 우선 노출하는지 검증한다.
- **TS-103-3 (`systemApi` 패리티·PID 검증·`Reset-AppxPackage` 가드·오프라인 `SAM` `reg.exe add`)**: `runNativeCpp` `processedPayload` 전달, Tauri 다이얼로그 `title`/`defaultPath`, Electron `runCmd` `normalizedCmd`, `killProcess` 양의 정수 PID 검증, `Get-Command Reset-AppxPackage` 가드, `accounts-offline-repair` `reg.exe add /t REG_BINARY` 및 `$LASTEXITCODE` 검사를 검증한다.

### TS-104. `v0.73.0` 오탐지 제외 예외 목록 관리 — 발견된 오류 원클릭 수동등록
- **TS-104-1 (도메인별 기본 카테고리 추론)**: `inferExclusionCategoryFromDomain`이 `bsod_driver`/`update_store` → `dev_diag`, `perf_power` → `perf_tuning`, `integrity_disk`/`apps_runtime` → `cache_cleanup`, 그 외 → `optional_service`로 매핑하는지 검증한다.
- **TS-104-2 (단건/일괄 원클릭 수동등록 및 보호 가드)**: `registerDetectedIssueAsManualException`이 정책 잠금·`critical`·보호 대상 치명적 ID를 차단하고, 비활성 기본 규칙(별칭 `sim_temp_bloat` → `perf_temp_bloat` 포함)을 `enabled_builtin`으로 활성화하며, 신규 수동 오류 등록 및 중복 ID 차단을 수행하고 `registerDetectedIssuesBatch`가 `addedCount`/`enabledBuiltinCount`/`skippedCount`를 정확히 집계하는지 검증한다.
- **TS-104-3 (모달·감사 화면 원클릭 등록 UI 배선)**: `FalsePositiveExceptionManagerModal`(`getScanHistory` 폴백, `fp-manager-quick-register-panel`, `fp-manager-quick-register-all-btn`, `fp-manager-candidate-quickadd-`) 및 `DiagnosticIssuesAuditView`(`ShieldPlus`, `audit-fp-register-`, `audit-fp-quick-notice`, `registerDetectedIssueAsManualException`) 배선을 검증한다.
