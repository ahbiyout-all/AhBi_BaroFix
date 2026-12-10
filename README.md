
# 🌐 AhBiYout Helper v18.20.0 (Ultra-Master Edition)

**AhBiYout Helper**는 현대적인 **Electron + React** 아키텍처와 **Gemini 3 Pro AI** 엔진을 결합하여, 단순한 유틸리티를 넘어선 지능형 시스템 관리 환경을 제공합니다.

## 🚀 주요 특징 (Key Features)

- **GitHub Releases 실시간 자동 업데이트**: GitHub 저장소(`AhBiYout/AhBiYout-all`)의 최신 릴리즈를 실시간 감지하여 자동 업데이트 알림 팝업 및 원클릭 다운로드 파이프라인을 지원합니다.
- **GitHub 원클릭 자동 배포 & 버전 동기화**: `github_sync.bat`, `github_release.bat`, `scripts/sync_version.js`를 통해 SemVer 2.0.0 표준에 맞춘 버전 일괄 동기화 및 릴리즈 게시를 자동화합니다.
- **배치 최적화 엔진 (Batch Optimizer)**: 여러 설정을 한 번에 선택하여 단일 시퀀스로 적용하는 고성능 일괄 처리 기술을 탑재했습니다.
- **AI 시스템 진단 (Gemini Powered)**: 실시간 PowerShell 로그를 분석하여 0x800... 계열의 복잡한 윈도우 오류에 대한 전문적인 해결책을 제시합니다.
- **WinPurify Pro v7.0 & System App Manager**: 시스템 전 영역을 정밀 최적화하는 200개의 전문 모듈과 핵심 앱(CORE) 보호 로직이 적용된 27종의 시스템 앱 개별 관리 기능을 제공합니다.
- **네트워크 하드닝 및 WOL 진단**: DNS-over-HTTPS 강제 적용 및 취약 프로토콜 차단과 더불어, 원격 부팅을 위한 MAC, 로컬 IP, 리얼 IP(Public IP) 실시간 조회 기능을 지원합니다.
- **오프라인 무결성 및 안전장치**: 모든 실행 로직과 에셋이 내장되어 있으며, 전원 관리 플랜 제어 실패 시 윈도우 기본 설정 창으로 자동 폴백(Fallback)하는 안전장치를 갖추고 있습니다.

## 🎨 신규 모노크롬 에디션
v17.5부터 제공되는 **Monochrome (Grayscale)** 테마는 장시간 작업하는 엔지니어를 위해 눈의 피로를 최소화하도록 정밀하게 튜닝된 그레이스케일 환경을 지원합니다.

## 🪶 [신규] Tauri 기반 초경량 독립 실행 모듈 빌드 파이프라인
기존 Electron 마이크로 모듈 아키텍처를 진화시켜, **Rust + Tauri** 기반의 궁극의 초경량화 독립 실행 모듈 빌드 시스템을 구성했습니다.
- **초경량 최적화 (Size Optimization)**: `Cargo.toml` Release 프로필에 `opt-level = "z"`, **Full LTO**, **Symbol Stripping**, `panic = "abort"`를 적용하여 불필요한 바이너리 크기를 극한으로 감축했습니다.
- **지능형 자동 분기 모듈화**: 빌드 후 단일 실행 파일을 목적별로 분리(`AhBiYout_Dashboard.exe`, `AhBiYout_Sharing.exe`)하며, 파일명 또는 CLI 파라미터(`--app=`, `--tab=`)를 자동 감지하여 해당 기능 전용 모듈 모드로 즉시 실행됩니다.
- **UPX 압축 연동 지원**: 빌드 파이프라인에서 시스템 PATH 내 `upx` 존재 여부를 검사하여 `--best --ultra-brute` 알고리즘으로 최종 바이너리 풋프린트를 최소화합니다.
- **간편한 빌드 실행**: 루트 디렉토리의 `build.bat` 또는 `build.ps1`에서 **[7] Build Ultra-Lightweight Standalone Tauri Modules** 옵션을 선택하거나 `build_tauri_modules.bat` / `build_tauri_modules.ps1`을 실행하여 즉시 빌드할 수 있습니다.

## 🌐 공식 채널 및 제작자 정보 (Official Channels)

- **개발자 (Developer)**: AhBiYout
- **GitHub 저장소 (Repository)**: [https://github.com/AhBiYout-all/AhBiYout-Helper](https://github.com/AhBiYout-all/AhBiYout-Helper)
- **공식 구글 블로그 (Google Blog)**: [https://ahbiyoutvibe.blogspot.com/](https://ahbiyoutvibe.blogspot.com/)
- **소속 (Organization)**: [https://www.cisnet.co.kr](https://www.cisnet.co.kr)

---
© 1998-2026 CISNET & AhBiYout. All Rights Reserved.
