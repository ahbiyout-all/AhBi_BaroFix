# 🗺️ AhBiYout Helper - 종합 개발 및 리팩토링 로드맵 (Unified Roadmap & Engineering Plan)
**문서 식별자**: `DOC-AHBI-ROADMAP-v18.25.0`  
**기준 버전**: AhBiYout Helper v18.25.0  
**통합 포함 문서**: `ROADMAP.md`, `INDEPENDENT_COMPILATION_ROADMAP.md`, `REFACTORING_PLAN.md`  
**최종 갱신일**: 2026년 10월 13일  
**저작권**: Copyright © 1998-2026 CISNET & AhBiYout. All Rights Reserved.  

---

## 📌 1. 개요 및 설계 비전 (Executive Summary & Architectural Vision)

**AhBiYout Helper**는 단순한 단일 GUI 유틸리티를 넘어, **독립 마이크로 앱(Micro-App) 생태계**, **16대 순수 창작 Win32 C++ DLL 엔진**, 그리고 **오프라인 WinPE 3MB 초경량 긴급 복구 파이프라인**을 결합한 통합 시스템 엔지니어링 스위트입니다.

본 문서는 Phase 1부터 Phase 6까지의 **구현 완료 마일스톤**, 마이크로 앱 독립 컴파일 이행 사양, 그리고 코드 무결성 및 방어적 에러 트랩을 위한 **종합 리팩토링 계획**을 하나로 집대성한 마스터 엔지니어링 계획서입니다.

```
[Phase 1-4 완료] ───────────────► [Phase 5 완료 (v18.19.4)] ───────────────► [Phase 6 완료 (v18.25.0)]
Tauri 마이크로 앱 6개 바이너리,   WinPE 4중 교차 감지 & 오프라인 복구     16대 순수 창작 Win32 DLL 엔진 전격 통합,
UAC 자동 승격 & SemVer 3단계     전 탭 토글 방향 시맨틱 100% 일관화       DXGI 1.6 GPU 전원/스케줄링 & CI/CD 완비
```

---

## 📅 2. 개발 마일스톤 및 릴리즈 현황 (Phased Milestones)

### ✅ Phase 1: Tauri 독립 실행 파이프라인 안정화 및 경량화 [완료]
- **Rust z-Size 최적화 & 다중화**: `Cargo.toml` Release 프로필에 `opt-level = "z"`, Full LTO, Symbol Stripping, `panic = "abort"`를 적용하여 초경량 바이너리 구현 완료.
- **UPX 자동 압축 파이프라인 정형화**: 다양한 OS(WinPE, 순정 Windows 10/11)의 패커 호환성 및 백신 오탐지율 최소화 완료.

### ✅ Phase 2: 4대 핵심 최적화 및 제어 모듈 정밀 탑재 [완료]
- **디스크 이미징 및 볼륨 배치 백업 엔진**: VHDX 동적 할당 및 VSS 섀도 복사본 제어.
- **고성능 게이밍 저지연 시스템 튜닝**: MMCSS 우선순위 커스텀 프로파일러 및 GPU 인터럽트 분배기(MSI-Mode).
- **실시간 네트워크 세션 감시 및 하드닝**: 활성 포트 세션 매퍼 및 인바운드 원클릭 포트 블로커.
- **시스템 무결성 복구 게이지 파싱**: 실시간 프로그레스 스트리밍 및 오프라인 드라이버 백업/복구 관리자.

### ✅ Phase 3: 독립 마이크로 앱 & 동적 플러그인 아키텍처 대개편 [완료]
- **6개 독립 모듈 Executable 패키징 (`AhBiYout_*.exe`)**: `Dashboard`, `Performance`, `Cleaner`, `Repair`, `Sharing`, `Themes` 바이너리 분리 완료.
- **장애 격리 샌드박스 (`MicroAppErrorBoundary`)**: 특정 모듈 크래시 시 코어 호스트 0% 전파 및 모듈 자가 재부팅 보장.
- **중앙 IPC 커널 버스 (`kernelBus`)**: Pub/Sub 이벤트 버스 및 전역 벤더 공유 스코프 (`__AHBIYOUT_VENDOR__`) 구축 완료.

### ✅ Phase 4: UAC 자동 승격 및 커널 권한 감지 파이프라인 [완료]
- **UAC 관리자 권한 자동 승격(Auto-Elevation)**: 일반 권한 실행 시 자동 UAC 다이얼로그 호출 및 최고 권한 프로세스 전환 완료.
- **Windows 커널 즉시 감지(`net session`)**: 비동기 PowerShell 지연으로 인한 권한 감지 오작동 제거.
- **Tauri 2.11 / Cargo Direct Fallback**: `build_tauri_modules.bat` 직결 빌드 엔진 구축.

### ✅ Phase 5: 세르게이 PE 통합, 4중 환경 감지 및 토글 시맨틱 통일 [완료]
- **세르게이 PE(Sergei Strelec) 3MB 초경량 바이너리 보장**: 무거운 외부 런타임 번들링을 배제하고 네이티브 C++ 사이드카(`ahbiyout_core.exe`) 및 Direct IOCTL을 통해 3MB~5MB 수준 초경량 유지.
- **WinPE 자동 감지 4중 교차 검증 알고리즘**: `MiniNT` 레지스트리, `X:\` 램디스크 플래그, `wpeutil` 프로세스, `winpe.bmp` 파일 4중 검증으로 부팅 시 오탐률 0% 달성.
- **상단 중앙 3-Way 반응형 환경 스위처**: [일반 윈도우 / 윈도우 PE / 양쪽 공통] 1클릭 전환 및 오프라인 OS 드라이브 선택 바 연동.
- **전 탭 토글 스위치 방향 시맨틱 100% 일관화**: 오른쪽(ON) = [허용/활성화/적용], 왼쪽(OFF) = [차단/비활성화/해제] 표준 확립.

### ✅ Phase 6: 16대 순수 창작 Win32 DLL 네이티브 엔진 및 GPU/전원 최적화 [완료 (v18.25.0)]
- **16대 순수 창작 Win32 C++ DLL 엔진 구축 완료**:
  - `AhBiTimerOpt.dll` (0.500ms 커널 해상도), `AhBiShareAcl.dll` (불변 보안 SID ACL)
  - `AhBiHiveMount.dll` (RAII 오프라인 하이브 마운터), `AhBiDiskRaw.dll` (Direct IOCTL 진단)
  - `AhBiVssLite.dll` (섀도 볼륨 덤프), `AhBiNetFast.dll` (초고속 IPHLPAPI 텔레메트리 & WOL)
  - `AhBiAccountSam.dll` (오프라인 SAM 바이너리 패처), `AhBiBcdBoot.dll` (순수 Win32 EFI BCD 복구)
  - `AhBiMemPurge.dll` (초고속 NT 커널 메모리 정제), `AhBiFileUnlock.dll` (NT 커널 핸들 스캐너/언락)
  - `AhBiCpuTopology.dll` (코어 토폴로지 & 파킹 해제), `AhBiScmOpt.dll` (Direct SCM 초고속 제어)
  - `AhBiEvtClean.dll` (Direct Win32 이벤트 로그 정제), `AhBiAudioOpt.dll` (초저지연 WASAPI & MMCSS)
  - `AhBiSysRestore.dll` (Direct srclient.dll 시스템 복원 및 VSS 스토리지 엔진)
  - `AhBiGpuOpt.dll` (Direct DXGI 1.6 & HAGS GPU 스케줄링 및 전원 상태 최적화)
- **DLL 무결성 검증 매니저 (`dllIntegrityManager.ts`) 16대 전수 동기화**:
  - SHA-256 암호학적 해시 검증, 실시간 변조 감지 및 자동 복구 시맨틱 확립.
- **GitHub Core 자동 스테이징 파이프라인 최적화 (`scripts/export_github_core.js`)**:
  - 227개+ 순수 핵심 소스/스크립트 선별 추출 (6.5MB), 16대 엔진 빌드 무결성 자동 검증(`BUILD_MANIFEST.json`).

---

## 🧩 3. 독립 마이크로 앱 & 동적 플러그인 전환 사양 (Independent Micro-App Architecture)

기존 단일 번들(Monolithic SPA) 방식에서 **모듈별 독립 컴파일(Independent Compilation) 및 동적 로딩(Dynamic Plugin Loading)** 구조로 전환된 핵심 사양입니다.

```
┌────────────────────────────────────────────────────────────────────────┐
│                   AhBiYout Core Host Shell (Main Control)              │
│  - Window Frame, Navigation, System Kernel Bus, Dynamic Plugin Engine  │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Inter-Module Kernel IPC / Dynamic Import
        ┌───────────────────────────┼───────────────────────────┐
        ▼                           ▼                           ▼
┌──────────────────┐       ┌──────────────────┐       ┌──────────────────┐
│  Disk Module     │       │  Repair Module   │       │ Gaming Module    │
│  (AhBiYout_Disk) │       │  (AhBiYout_Repair│       │ (AhBiYout_Gaming)│
│  - Independent   │       │  - Independent   │       │  - Independent   │
│    Compilation   │       │    Compilation   │       │    Compilation   │
└──────────────────┘       └──────────────────┘       └──────────────────┘
```

1. **장애 격리 (Fault Tolerance & Crash Isolation)**
   - 개별 수리 모듈(예: 디스크 파티셔닝 중 메모리 크래시 발생)에서 비정상적인 예외가 발생하더라도 메인 대시보드(Host Shell) 및 다른 수리 모듈이 함께 종료되지 않고 안전하게 분리 보호됩니다.
2. **최소 메모리 점유 및 고속 부팅 (Zero-Baseline Footprint)**
   - WinPE나 메모리가 제한된 긴급 복구 환경에서 부팅 시 메인 대시보드 코어(Host Shell)만 최소 자원으로 로딩하며, 엔지니어가 필요한 수리 모듈(예: `DiskModule`, `RepairModule`)만 동적으로 로드하여 사용 후 언로드(GC)합니다.
3. **독립 바이너리 개별 패치 (Hot-Swappable Module Updates)**
   - 전체 애플리케이션을 다시 빌드하지 않고, 업데이트가 필요한 특정 수리 모듈만 독립 컴파일(`AhBiYout_Repair.exe`)하여 교체 및 배포할 수 있습니다.
4. **공유 벤더 스코프 (`window.__AHBIYOUT_VENDOR__`)**
   - React, Lucide-React, Motion 등 공통 라이브러리의 중복 번들링을 방지하기 위해 호스트 셸에서 전역 공유 메모리에 유지합니다.

---

## 🛠️ 4. 종합 리팩토링 계획 및 에러 완화 가이드 (Refactoring & Error Mitigation Plan)

코드 모듈화, 상태 영속성 일관성, PowerShell 커맨드 인젝션 방어, 방어적 에러 트랩을 위한 5대 리팩토링 타깃입니다.

### 🎯 Target 1: 모의 데이터 스토어 모듈화 (`/src/services/mockDataStore.ts`)
- **병목**: 테마, 전원, 서비스, 사용자, 시스템 앱의 Mock 상태가 `systemApi.ts`에 하드코딩되어 번들이 비대해짐.
- **전략**: 전용 `mockDataStore.ts` 모듈로 분리하고 `safeStorage`를 통해 안정적으로 영속화.
- **에러 완화**:
  - JSON 파싱 실패 시 `try-catch`로 포획하여 기본 스키마로 자동 복원.
  - 브라우저 스토리지 할당량 초과 시 인메모리 객체로 무중단 폴백.

### 🎯 Target 2: 시스템 API 디스패처 계층화 (`/src/services/systemApi.ts`)
- **병목**: `executeSystemAction`이 1400줄 이상의 거대 단일 분기문으로 구성되어 유지보수 어려움.
- **전략**: 도메인별 전용 핸들러(`themeHandlers`, `powerHandlers`, `serviceHandlers`, `diskHandlers`, `accountHandlers`, `updateHandlers`)로 분리.
- **에러 완화**:
  - 알 수 없는 액션 수신 시 크래시 없이 표준 JSON 에러(`{ success: false, output: string, error?: string }`) 반환.
  - C++ 사이드카 ➔ PowerShell/CMD ➔ Web Mock 3중 순차 폴백 라우팅 확립.

### 🎯 Target 3: PowerShell 스크립트 템플릿 & 커맨드 안전성 (`/src/services/powerShellCommands.ts`)
- **병목**: 인라인 문자열 결합 방식으로 인해 따옴표 및 특수문자 이스케이프 취약점 노출.
- **전략**: 파라미터 소독 헬퍼(`escapePsParam`)를 도입하고 커맨드 생성기를 도메인 객체로 구조화.
- **에러 완화**:
  - 동적 인수(파일명, 사용자명, 경로) 자동 이스케이프 처리로 스크립트 인젝션 차단.
  - 빈 파라미터 입력 시 기본 안전 인수로 자동 폴백.

### 🎯 Target 4: 탭 컴포넌트 방어적 파싱 & UX 로딩 복원 (`/src/tabs/*`)
- **병목**: 직접적인 `JSON.parse` 호출 및 비동기 작업 중단 시 로딩 스피너가 영구 고착되는 현상.
- **전략**: `safeJsonParse` 유틸리티 도입 및 모든 `useEffect` 라이프사이클에 `try-catch-finally` 적용.
- **에러 완화**:
  - `finally` 블록에서 반드시 `setLoading(false)`를 호출하여 무한 로딩 상태 원천 박멸.
  - IPC 반환 데이터가 비정상 형식일 때 UI 크래시 없이 클린 빈 상태 및 안내 메시지 표출.

### 🎯 Target 5: 시스템 실행 훅 통일 트랩 (`/src/hooks/useSystem.ts`)
- **병목**: 비동기 사이드카/IPC 호출에 대한 결과 래핑 및 알림 로깅이 균일하지 않음.
- **전략**: 비동기 실행 결과를 표준 인터페이스로 감싸고 사용자 알림 로그와 연동.
- **에러 완화**:
  - Tauri, Electron, Browser Web Mock 환경 간의 전환 시 Unhandled Promise Rejection 발생 차단.

---

## 📌 5. 향후 유지보수 계획 (Future Continuous Maintenance)

1. **최신 Windows 11 24H2+ 커널 변경에 따른 저지연 서비스 및 레지스트리 프로파일 실시간 업데이트**
2. **보안 백신(Defender, V3 등) 오탐지(False Positive) 방지를 위한 디지털 코드 서명(SignTool) 파이프라인 자동화**
3. **사용자 피드백에 따른 신규 WinPE 오프라인 복구 명령 및 독립 마이크로 앱 모듈 확장**
4. **GitHub Actions Node.js 22 LTS 기반 지속적 빌드 및 자동 릴리즈 모니터링**

---

© 1998-2026 CISNET & AhBiYout. All Rights Reserved.
