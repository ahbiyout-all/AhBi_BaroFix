# 🏗️ AhBiYout Helper v18.20.0 종합 아키텍처 및 기술 사양서 (Unified Technical Specification)
**문서 식별자**: `DOC-AHBI-APP-SPEC-v18.20.0`  
**기준 버전**: AhBiYout Helper v18.20.0  
**통합 포함 문서**: `APP_SPECIFICATION.md`, `AHBIYOUT_TECHNICAL_SPECIFICATION.md`, `TECHNICAL_DETAILS.md`  
**최종 갱신일**: 2026년 10월 6일  
**저작권**: Copyright © 1998-2026 CISNET & AhBiYout. All Rights Reserved.  

---

## 📌 1. 프로젝트 개요 (Project Overview & Value Proposition)

**AhBiYout Helper**는 현대적인 **React 19 + TypeScript** 웹 프론트엔드와 **Electron / Tauri 2.11 듀얼 런타임**, 그리고 **고성능 C++17 Win32 NTAPI/IOCTL 네이티브 사이드카(`ahbiyout_core.exe`)**가 결합된 프로페셔널 Windows 시스템 유틸리티 및 독립 마이크로 앱 스위트입니다.

### 🎯 핵심 설계 가치
1. **Zero-Latency Native Control**: 무거운 WMI 및 스크립트 오버헤드를 배제하고, 마이크로초 단위의 C++ 네이티브 API로 윈도우 커널 및 하드웨어를 직접 제어합니다.
2. **Dual-Environment Resilience**: 일반 온라인 윈도우(Windows 10/11)뿐만 아니라, 부팅 불가 PC를 구조하는 **세르게이 PE(Sergei Strelec) 및 순정 WinPE** 환경을 3MB 초경량 바이너리로 완벽 지원합니다.
3. **Fault-Isolated Micro-Apps**: 6개 핵심 기능이 개별 독립 `.exe`로 단독 실행되며, 샌드박스 장애 격리(`MicroAppErrorBoundary`)를 통해 예외가 코어로 전파되지 않습니다.
4. **USB Safe Hot-Unplug (RAM LOAD)**: 앱 실행 즉시 자신을 휘발성 메모리(RAM/Temp)로 섀도우 복사하여 구동하므로, 작업 중 원본 USB 디스크를 안전하게 뽑을 수 있습니다.

---

## 💻 2. 기술 스택 및 다중 런타임 구성 (Technology Stack)

```
┌────────────────────────────────────────────────────────────────────────┐
│                        React 19 / TypeScript Frontend                  │
│     Zustand Store  │  Tailwind CSS v4  │  Framer Motion  │  Lucide SVG │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ window.electron / window.__TAURI__
┌───────────────────────────────────▼────────────────────────────────────┐
│                    Dual Runtime Execution Layer                        │
│   [Electron 35+ (Full GUI)]       │      [Tauri 2.11 / Rust Engine]    │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ IPC Process Bridge
┌───────────────────────────────────▼────────────────────────────────────┐
│              AhBiYout Core C++ Native Sidecar (ahbiyout_core.exe)      │
│  - AhBiTimerOpt.dll  - AhBiShareAcl.dll  - AhBiHiveMount.dll            │
│  - AhBiDiskRaw.dll   - AhBiVssLite.dll   - Win32 NTAPI / Direct IOCTL  │
└────────────────────────────────────────────────────────────────────────┘
```

- **프론트엔드**: React 19, TypeScript (Strict ES2022), Vite 7
- **스타일링 & 애니메이션**: Tailwind CSS, `motion/react` (Framer Motion), Glassmorphism 디자인 시스템
- **상태 관리**: Zustand (`useAppStore`, `useModalStore`), `mockDataStore` (Safe Storage)
- **런타임 엔진**:
  - **Electron**: 풀스택 GUI 및 온디맨드 마이크로 앱 패키징
  - **Tauri 2.11 (Rust)**: WinPE용 3MB~5MB 초경량 독립 실행 바이너리
  - **C++17 Sidecar (`ahbiyout_core.exe`)**: MSVC 2022 및 GCC로 컴파일되는 최고 권한 Win32 서비스 브릿지

---

## 🎨 3. UI/UX 디자인 시스템 및 접근성 (Design Language & Accessibility)

### 3.1. Glassmorphism & 테마 시스템
- **3대 마스터 테마**: `Obsidian Deep Black`, `Slate Cool Grey`, `Amber Warm Beige` 및 엔지니어용 `Monochrome Grayscale` 테마 지원.
- **Glass 유틸리티 클래스**:
  ```css
  .glass {
      background: rgba(255, 255, 255, 0.05);
      backdrop-filter: blur(10px);
      border: 1px solid rgba(255, 255, 255, 0.1);
  }
  ```

### 3.2. WinpeDialog 접근성 및 보안 강화
- **포커스 자동 복원**: 모달 호출 전 `document.activeElement`를 캡처하고 닫힐 때 원래 포커스를 복원하여 키보드 트래핑 방지.
- **순정 단축키 전면 지원**: `Enter`(확인), `Esc`(취소/닫기), `Space` 키 지원으로 마우스 없이 완벽 제어.
- **XSS 원천 차단**: 시스템 에러 및 파워쉘 로그 텍스트를 `escapeHtml` 헬퍼 함수를 통해 살균하여 DOM 인젝션 원천 차단.

---

## ⚙️ 4. 딥 커널 & 시스템 인터랙션 핵심 기술 (Deep System Engines)

### 4.1. PowerShell Hybrid Bridge v3.0
- **원자적 순차 실행 (Strict Serial Execution)**: 경합 상태(Race Condition)를 방지하기 위해 모든 큐 명령을 동기식으로 순차 디스패치.
- **Base64 EncodedCommand**: 특수문자 및 한글 경로 호환성을 위해 `UTF-16LE` 기반 Base64 인코딩을 적용하여 AMSI 오탐 완화.
- **Flush Delay Logic**: 레지스트리 쓰기 후 하드웨어 디스크 플러시 시간을 보장하기 위해 1,500ms의 동기화 버퍼 적용.

### 4.2. PHOENIX 커널 동기화 & 프로세스 가드
- **Kernel Sync Barrier**: `[System.GC]::Collect()` 및 `WaitForPendingFinalizers()`를 즉각 호출하여 메모리 누수 방지.
- **Safe Process Guard**: 탐색기(`explorer.exe`) 재시작 시 부모 프로세스 트리를 추적하여 관리 도구가 함께 닫히는 현상 지능적 차단.

### 4.3. USB 안전 분리를 위한 RAM LOAD (섀도우 복사) 기술
1. **부모 프로세스 역추적**: `Win32_Process`를 순회하여 진짜 원본 실행 프로그램(.exe)의 절대 경로 탐색.
2. **휘발성 램디스크 복사**: 확인된 원본을 `%TEMP%` 또는 WinPE `X:\Temp` 공간으로 고유 UID 디렉토리 생성 후 복사.
3. **독립 인스턴스 기동**: 복사된 인스턴스를 관리자 권한으로 실행하고 이전 프로세스를 종료하여, **실행 중인 상태에서도 원본 USB를 즉시 안전하게 분리** 가능.

### 4.4. 디스크 인접 감지형 자동 EFI 부팅 구성 파이프라인
1. **부모 디스크 번호 역추적**: 선택된 대상 OS 볼륨(예: `W:\Windows`)의 실제 물리 디스크 번호(DiskNumber) 감지.
2. **동일 디스크 내 ESP 우선순위**: 타 디스크의 부트로더를 건드리지 않고, 동일 물리 디스크의 시스템 ESP 파티션(`{c12a7328-f81f-11d2-ba4b-00a0c93ec93b}`)을 표적화.
3. **임시 문자 바인딩 & 자동 소멸**: 미사용 임시 문자(`S, T...`)를 일시 바인딩하여 `bcdboot` 구성을 완료한 즉시 `Remove-PartitionAccessPath`로 가상 드라이브 자동 언마운트.

### 4.5. WIM/ESD 멀티 인덱스 스캔 & 정밀 압축 관리자
- **비동기 인덱스 파서**: WIM/ESD 이미지 경로 지정 시 백그라운드로 에디션 목록(`Windows 11 Pro`, `Home`)과 인덱스 번호를 자동 파싱.
- **동적 압축 스왑**: 대상 확장자가 `.esd`이면 `Recovery` 초고압축 모드로 자동 설정되고, `.wim`이면 고속 무결성 전송 모드 기본 바인딩.

### 4.6. 초고속 부트스트래핑 (Single Batch Bootstrap)
- 기존에 5~7회 순차 호출되던 초기화 PowerShell 명령을 **단 1회의 통합 시스템 배치 스크립트**로 병합.
- `SystemBootstrapData` 인터페이스로 Promise 캐싱 처리하여 초기 구동 딜레이를 3초 이상 단축.

---

## 🛡️ 5. WinPE 호환성 매트릭스 (WinPE Subsystem Compatibility)

- **순정 Standard WinPE**: 브라우저 엔진(Chromium) 및 Win32 서브시스템이 없으므로 Electron 버전은 구동되지 않으며, **C++ 사이드카(`ahbiyout_core.exe`) 및 Rust/Tauri 초경량 바이너리**를 통해 구동됩니다.
- **커스텀 Sergei Strelec WinPE / Win10XPE**: 전체 Win32 서브시스템 및 브라우저 엔진이 완비되어 있으므로, Electron 및 Tauri 모든 모듈이 100% 정상 구동됩니다.

---

© 1998-2026 CISNET & AhBiYout. All Rights Reserved.
