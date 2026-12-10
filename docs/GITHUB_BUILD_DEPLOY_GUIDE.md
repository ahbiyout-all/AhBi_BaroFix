# 🚀 AhBiYout Helper - GitHub 핵심 빌드 자산 스테이징 및 배포 가이드
*(GitHub Clean Core Build Staging & Deployment Guide)*

---

## 📌 1. 개요 및 설계 목적

AhBiYout Helper는 **React 18 SPA 프론트엔드**와 **15대 순수 창작 Win32 C++17 Sidecar 엔진**으로 구성된 대규모 하이브리드 시스템입니다.

로컬 개발 환경에서는 컴파일 산출물(`*.exe`, `*.dll`, `*.obj`), 번들 디렉터리(`dist/`, `release/`, `bin/`), 임시 로그, 의존성 패키지(`node_modules/`) 등으로 인해 폴더 용량이 기가바이트(GB) 단위로 비대해질 수 있습니다.

본 가이드와 자동화 시스템은 **GitHub에 업로드할 때 오직 실제 빌드에 100% 필요한 순수 핵심 소스 및 설정 파일만 선별 추출**하여 전용 관리 폴더인 **`github_core/`**에 독립 스테이징하고 무결성을 자동 검증하는 아키텍처를 제공합니다.

---

## 📂 2. 전용 스테이징 폴더 (`github_core/`) 구성

자동 추출 스크립트 실행 시 생성되는 `github_core/`는 다음과 같은 엄격한 화이트리스트 원칙으로 구성됩니다:

```
github_core/
├── .github/                     # GitHub Actions CI/CD 워크플로우
├── docs/                        # 시스템 아키텍처 및 패치노트 마스터 문서
├── public/                      # 웹 에셋, 파비콘 및 config.json SSoT
├── scripts/                     # SSoT 버전 동기화 및 빌드 유틸리티
│   ├── sync_version.js          # 전역 SemVer 일괄 동기화 엔진
│   └── export_github_core.js    # 핵심 빌드 자산 스테이징 엔진
├── src/                         # 핵심 소스 코드 (UI 컴포넌트 & 15대 Win32 C++ 엔진)
│   ├── components/              # 대시보드 및 공통 UI
│   ├── native/                  # 15대 순수 창작 Win32 C++ 네이티브 모듈 (.cpp/.h)
│   ├── services/                # API, PowerShell 브릿지 및 DLL 무결성 관리자
│   ├── tabs/                    # 탭별 독립 비즈니스 로직
│   ├── index.tsx                # 웹 엔트리포인트
│   └── App.tsx                  # 최상위 애플리케이션 컴포넌트
├── build-config-*.json          # 일렉트론 모듈러 빌더 프로필 7종
├── build.bat                    # Windows 올인원 마스터 컴파일 스크립트
├── build_cpp.bat                # C++ 네이티브 Sidecar 전용 컴파일러
├── build_installer.bat          # Inno Setup / NSIS 인스톨러 생성기
├── build_release.bat            # 릴리스 패키징 파이프라인
├── github_sync.bat              # 깃허브 자동 푸시 및 사전 검증 스크립트
├── prepare_github_core.bat      # 전용 핵심 폴더 원클릭 추출 배치 파일
├── installer.nsh                # NSIS 커스텀 인스톨러 설정
├── package.json                 # 프로젝트 종속성 및 버전 명세
├── package-lock.json            # 무결성 고정 록 파일
├── tsconfig.json                # TypeScript 컴파일 구성
├── vite.config.ts               # Vite 번들러 구성
├── index.html                   # HTML 진입점
├── main.js & preload.js         # 일렉트론 메인 프로세스
├── BUILD_MANIFEST.json          # 스테이징 검증 결과 및 파일 무결성 매니페스트
└── README.md                    # 클린 소스 기반 빌드 안내서
```

---

## 🚫 3. 영구 배제 대상 (Blacklist Exclusions)

다음 파일 및 폴더는 GitHub에 절대로 업로드되지 않도록 원천 차단됩니다:

| 구분 | 배제 대상 항목 |
| :--- | :--- |
| **의존성 & 패키지** | `node_modules/`, `.pnp`, `.npm/`, `bun.lockb` |
| **빌드 산출물** | `dist/`, `dist-ssr/`, `build/`, `release/`, `bin/`, `src-tauri/target/` |
| **네이티브 바이너리** | `*.exe`, `*.dll`, `*.obj`, `*.o`, `*.pdb`, `*.ilk`, `*.exp`, `*.lib`, `*.a` |
| **임시 캐시** | `.vite/`, `.cache/`, `.turbo/`, `temp/`, `tmp/` |
| **로컬 로그 및 백업** | `logs/`, `*.log`, `Logs/`, `Backups/`, `npm-debug.log*` |
| **IDE 및 운영체제 잡음** | `.vscode/`, `.idea/`, `Thumbs.db`, `desktop.ini`, `.DS_Store` |

---

## ⚡ 4. 사용 방법 (Usage)

### 방법 A: Windows 배치 파일로 원클릭 스테이징
프로젝트 루트에서 다음 스크립트를 더블 클릭하거나 명령 프롬프트에서 실행합니다:
```cmd
prepare_github_core.bat
```
- 기존 `github_core/` 폴더를 클린업한 뒤 222개 핵심 빌드 자산을 1초 만에 추출합니다.
- 23대 크리티컬 의존성(C++ 모듈, React 엔트리포인트 등)의 존재 여부를 자동 검증합니다.

### 방법 B: npm 스크립트 실행
```bash
npm run prepare:github
```

### 방법 C: 깃허브 동기화 파이프라인 연계
```cmd
github_sync.bat
```
- `github_sync.bat` 실행 시 버전 동기화(Step 1) 직후 **`github_core/` 클린 스테이징(Step 2)**을 자동으로 수행하므로, 깃허브 업로드 전 핵심 자산 상태를 즉시 점검할 수 있습니다.

---

## 🔍 5. 무결성 매니페스트 (`BUILD_MANIFEST.json`)

스테이징 완료 시 `github_core/BUILD_MANIFEST.json`이 자동 발행되며, 추출된 파일 개수, 압축 전 총 용량, 타깃 버전 및 클린 빌드 가능 여부가 명시됩니다:

```json
{
  "appName": "AhBiYout Helper",
  "version": "18.23.0",
  "stageTarget": "github_core",
  "status": "VERIFIED_BUILD_READY",
  "totalFiles": 222,
  "totalSizeMB": "6.43 MB",
  "verificationChecklistPassed": true
}
```

이 전용 폴더의 전체 크기는 약 **6.4MB** 내외로, 수백 MB에서 수 GB에 달하는 개발 작업 폴더에서 순수 소스만 완벽하게 정제되어 GitHub 저장소를 가볍고 쾌적하게 유지할 수 있습니다.
