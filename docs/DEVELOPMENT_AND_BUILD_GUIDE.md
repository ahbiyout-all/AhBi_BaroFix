# 📦 AhBiYout Helper - 개발 규약 및 자동 빌드 파이프라인 종합 가이드 (Development & Build Master Guide)
**문서 식별자**: `DOC-AHBI-DEV-BUILD-v18.20.0`  
**기준 버전**: AhBiYout Helper v18.20.0 (SemVer 2.0.0 SSoT)  
**최종 갱신일**: 2026년 10월 6일  
**통합 원본**: `BUILD_GUIDE.md` + `GUIDELINES.md` (개발 규약 및 빌드 파이프라인 완전 통합)  
**저작권**: Copyright © 1998-2026 CISNET & AhBiYout. All Rights Reserved.  

---

## 📑 목차 (Table of Contents)
1. [개발 행동 강령 및 무결성 원칙 (Behavioral Guidelines)](#1-개발-행동-강령-및-무결성-원칙)
2. [빌드 아키텍처 핵심 요약 (Architecture Highlights)](#2-빌드-아키텍처-핵심-요약)
3. [제공되는 자동 빌드 스크립트 일람](#3-제공되는-자동-빌드-스크립트-일람)
4. [스크립트별 사용 방법 (Usage Instructions)](#4-스크립트별-사용-방법)
5. [C++ 네이티브 사이드카 9대 모듈 컴파일 파이프라인](#5-c-네이티브-사이드카-9대-모듈-컴파일-파이프라인)
6. [GitHub Actions CI/CD 클라우드 릴리즈 자동화](#6-github-actions-cicd-클라우드-릴리즈-자동화)

---

## 1. 개발 행동 강령 및 무결성 원칙 (Behavioral Guidelines)

LLM 및 기여자가 코드를 작성하거나 수정할 때 범하기 쉬운 실수를 원천 방지하기 위한 절대 원칙입니다.

### 1.1 Think Before Coding (추측 금지, 투명한 설계)
- 구현 전 가정을 명시하고, 모호한 요구사항은 임의로 결정하지 않고 확인합니다.
- 복잡한 구현보다 언제나 단순하고 검증 가능한 접근법을 최우선합니다.

### 1.2 Simplicity First (단순성 최우선)
- 요구되지 않은 과도한 추상화나 불필요한 설정 계층을 추가하지 않습니다.
- 50줄로 작성 가능한 코드를 200줄로 장황하게 늘리지 않습니다.

### 1.3 Surgical Changes (정밀 수정 원칙)
- 문제 해결에 필요한 파일과 라인만 정밀하게 수정합니다.
- 정상 동작 중인 인접 코드나 무관한 주석/서식을 임의로 변경하지 않습니다.
- 변경으로 인해 고아(Orphan)가 된 import, 변수, 함수는 즉시 정리합니다.

### 1.4 Goal-Driven Execution (목표 검증 루프)
- 목표를 검증 가능한 단계로 분할하고 실행 후 컴파일 및 린트로 무결성을 즉시 확인합니다.

---

## 2. 빌드 아키텍처 핵심 요약 (Architecture Highlights)

1. **자동 버전 단일 진실 공급원 (SemVer SSoT)**:
   - `docs/PATCH_NOTES.md` 최상단의 SemVer 버전(예: `v18.20.0`)을 기준으로 `package.json`, `public/config.json`, `installer.nsh`, `src/components/Header.tsx`, `Footer.tsx` 및 산출물 파일명(`AhBiYout-Helper-Setup-vX.Y.Z.exe`)을 100% 동기화합니다.
2. **다중 C++ 컴파일러 자동 감지 엔진 (MSVC / MinGW / Clang)**:
   - CMD 괄호 파싱 크래시를 방지하는 Linear Goto 패턴을 통해 MSVC(`cl.exe`), MinGW(`g++`), LLVM(`clang++`)을 순차 감지하여 9대 네이티브 모듈 일체형 `ahbiyout_core.exe`를 빌드합니다.
3. **네이티브 의존성 무결성 (Zero-Dependency)**:
   - .NET 런타임 없이 순수 Windows 시스템 DLL(`Advapi32`, `Netapi32`, `Winmm`, `Avrt`, `Ws2_32`, `Iphlpapi`, `Shlwapi`, `Psapi`)에만 링크합니다.
4. **UAC 관리자 권한 자동 승격 매니페스트**:
   - 모든 인스톨러 및 단독 실행 파일에 `requireAdministrator` 매니페스트를 임베딩하여 원클릭 실행 시 즉시 UAC 관리자 권한을 획득합니다.
5. **독립 마이크로 앱 & Tauri 2.11 듀얼 빌드**:
   - 필요 시 6개 핵심 기능을 단독 실행 파일(`AhBiYout_*.exe`)로 분리 빌드하여 저사양 WinPE(3MB)에서도 즉각 구동할 수 있습니다.

---

## 3. 제공되는 자동 빌드 스크립트 일람

| 스크립트 파일명 | 주요 기능 및 빌드 대상 | 추천 사용 상황 |
| :--- | :--- | :--- |
| **`build.bat`** | **통합 대화형 빌드 생성기 (5대 선택 메뉴)** | C++ 사이드카, 독립 모듈, 메인 인스톨러 개별/일괄 빌드 (가장 추천) |
| **`build_release.bat`** | 메인 통합 설치판 (`AhBiYout-Helper-Setup.exe`) 원클릭 빌드 | 정식 릴리즈 배포용 인스톨러를 한 번에 빌드할 때 사용 |
| **`build_cpp.bat`** | **9대 순수 창작 Win32 C++ 네이티브 사이드카 전용 빌드** | `ahbiyout_core.exe` 바이너리 단독 컴파일 및 검증 시 사용 |
| **`build_tauri_modules.bat`** | **6개 마이크로 앱 독립 `.exe` 바이너리 동시 빌드** | Rust/Tauri 기반 초경량 단독 포터블 모듈 생성 시 사용 |
| **`github_sync.bat`** | **GitHub 소스 동기화 및 릴리즈 태그 자동 발행** | 버전 승급 후 GitHub 커밋/푸시 및 태그 릴리즈 생성 시 사용 |
| **`github_release.bat`** | GitHub Releases 자산 직접 업로드 | 로컬 빌드 산출물(`.exe`, `.zip`)을 원격 릴리즈에 직접 첨부할 때 사용 |
| **`repair_dependency_sync.bat`** | `package-lock.json` 강제 복구 및 동기화 | `npm ci` 실패 또는 의존성 버전 충돌 발생 시 원클릭 해결 |

---

## 4. 스크립트별 사용 방법 (Usage Instructions)

### 4.1 통합 대화형 빌드 (`build.bat`)
Windows 탐색기에서 `build.bat`을 더블 클릭합니다.
```text
=======================================================================
             AHBIYOUT HELPER - EXECUTABLE BUILD GENERATOR
=======================================================================
 [1] Compile Windows Installer Setup (AhBiYout-Helper-Setup-vX.Y.Z.exe)
 [2] Compile Portable Standalone Binary (.exe)
 [3] Compile All 6 Independent Micro App Binaries (.exe)
 [4] Compile C++ Native Sidecar Engine (ahbiyout_core.exe)
 [5] Full Automated Build Suite (Installer + Portable + Modules)
 [0] Exit Builder
=======================================================================
```
원하는 번호를 입력하면 즉시 최적화된 바이너리가 생성되어 `release/` 폴더에 배치됩니다.

### 4.2 원클릭 릴리즈 빌드 (`build_release.bat`)
릴리즈 배포용 설치 파일과 포터블 실행 파일, C++ 사이드카를 한 번에 빌드하려면 `build_release.bat`을 실행합니다. 오류 발생 시 창이 닫히지 않고 정확한 원인 메시지를 출력합니다.

---

## 5. C++ 네이티브 사이드카 15대 모듈 컴파일 파이프라인

`build_cpp.bat` 및 `build_release.bat`은 다음 15대 순수 창작 모듈을 단일 바이너리로 컴파일합니다:

```cmd
:: MSVC 64-bit Native Compile Command
cl.exe /O2 /EHsc ^
  src/services/ahbiyout-core.cpp ^
  src/native/AhBiTimerOpt.cpp ^
  src/native/AhBiShareAcl.cpp ^
  src/native/AhBiHiveMount.cpp ^
  src/native/AhBiDiskRaw.cpp ^
  src/native/AhBiVssLite.cpp ^
  src/native/AhBiNetFast.cpp ^
  src/native/AhBiAccountSam.cpp ^
  src/native/AhBiBcdBoot.cpp ^
  src/native/AhBiMemPurge.cpp ^
  src/native/AhBiFileUnlock.cpp ^
  src/native/AhBiCpuTopology.cpp ^
  src/native/AhBiScmOpt.cpp ^
  src/native/AhBiEvtClean.cpp ^
  src/native/AhBiAudioOpt.cpp ^
  src/native/AhBiSysRestore.cpp ^
  /link /out:ahbiyout_core.exe ^
  Advapi32.lib Netapi32.lib User32.lib Shell32.lib Winmm.lib Avrt.lib Ole32.lib Ws2_32.lib Iphlpapi.lib Shlwapi.lib Psapi.lib Powrprof.lib
```

컴파일 완료 후 산출물은 다음 위치에 자동 복제 배치됩니다:
- `bin\ahbiyout_core.exe`
- `release\ahbiyout_core.exe`
- `release\bin\ahbiyout_core.exe`
- `src-tauri\bin\ahbiyout_core.exe`

---

## 6. GitHub Actions CI/CD 클라우드 릴리즈 자동화

`.github/workflows/release.yml`은 Node.js 22 LTS 환경에서 다음 단계를 무인 수행합니다:
1. `npm ci`로 의존성 무결성 검증.
2. `scripts/sync_version.js`로 SemVer 버전 자동 추출 및 GitHub Output 바인딩.
3. Vite 웹 에셋 빌드 및 ZIP 아카이브 압축.
4. MSVC 환경 로드(`ilammy/msvc-dev-cmd`) 후 15대 C++ 네이티브 사이드카 컴파일.
5. `electron-builder`를 통한 Windows 설치 파일(`AhBiYout-Helper-Setup.exe`) 및 포터블 바이너리 패키징.
6. `softprops/action-gh-release@v2`를 통해 모든 `.exe`, `.zip`, `config.json`, 최신 패치 노트를 GitHub Releases 페이지에 원클릭 등록.
