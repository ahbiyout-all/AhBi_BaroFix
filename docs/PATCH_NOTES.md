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
