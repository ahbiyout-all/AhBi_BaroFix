# 🐙 AhBi_BaroFix - GitHub 저장소 · 릴리즈 · CI/CD 운영 문서 (`v0.72.12`)

> 이 문서는 GitHub 저장소(`https://github.com/AhBiYout-all/AhBi_BaroFix`) 및 GitHub Releases 본문·위키에 바로 활용할 수 있도록 **[작성 모드 (서식 있는 텍스트 / Markdown)]**와 **[HTML 편집 모드]**를 함께 제공합니다.

---

## 1️⃣ [작성 모드 (서식 있는 텍스트 / GitHub Markdown)]

### 📌 저장소 기본 규칙 및 공식 채널
- **개발자**: AhBiYout
- **저작권**: AhBiYout
- **GitHub 개발자 계정명**: `AhBiYout-all` ([https://github.com/AhBiYout-all](https://github.com/AhBiYout-all))
- **기본 저장소 이름**: 앱 이름(`AhBi_BaroFix`)과 동일 → [https://github.com/AhBiYout-all/AhBi_BaroFix](https://github.com/AhBiYout-all/AhBi_BaroFix)
- **공식 구글 블로그**: [https://ahbiyoutvibe.blogspot.com/](https://ahbiyoutvibe.blogspot.com/)
- **소속**: [https://www.cisnet.co.kr](https://www.cisnet.co.kr)
- **소속회사**: (주)청운정보시스템

---

### 🔄 SemVer 2.0.0 버전 연동 및 실시간 자동 업데이트
- **단일 원천 버전 동기화 (`scripts/sync_version.js`)**: `package.json`, `package-lock.json`, `public/config.json`, `public/module-manifest.json`, `src/services/gitHubUpdaterService.ts`, `src/services/ahbiyout_core.rc`, `src/components/Footer.tsx`, `installer.nsh`, `install.bat`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/windows/hooks.nsh`, `README.md`, `docs/*`, 빌드 배치 스크립트까지 단일 명령으로 일괄 동기화합니다.
- **GitHub Releases 실시간 자동 업데이트 (`gitHubUpdaterService.ts`, `GitHubUpdateModal.tsx`, `EngineerMenuBar.tsx`)**:
  - 앱 시작 및 주기적 백그라운드 확인, 상단 메뉴 바 **업데이트** 버튼, `Ctrl+Shift+P`를 통해 `https://api.github.com/repos/AhBiYout-all/AhBi_BaroFix/releases/latest`(`cache: 'no-store'`)를 조회하며 SemVer 2.0.0 비교 및 GitHub HTTPS 경로 화이트리스트 검증을 수행합니다.
  - 신규 릴리즈가 감지되면 실행 중인 런타임(Electron/Tauri 및 Setup/Portable 판별 보강)에 맞는 배포 자산을 자동 추천하며, 데스크톱 환경에서는 `.exe` `MZ` PE 헤더 검증을 거친 **자동 다운로드 및 설치**(Setup 실행 / Portable 교체 후 재실행)와 **브라우저 다운로드** 폴백, 시작 시 자동 확인 토글을 모두 지원합니다.

---

### 🧹 GitHub 클린 업로드 및 보안 위생 정책 (`.gitignore`)
GitHub 저장소에는 **실제 빌드에 필요한 핵심 소스코드, 공식 문서, 설정 파일, CI/CD 및 빌드 스크립트**만 업로드됩니다.
- **추적 및 푸시 제외 대상**:
  - 빌드 산출물 및 캐시 (`node_modules/`, `dist/`, `release/`, `bin/`, `modules/`, `target/`, `.aistudio/`)
  - 컴파일 바이너리·압축·모바일 아카이브 (`*.exe`, `*.dll`, `*.zip`, `*.apk`, `*.ipa`)
  - 임시 릴리즈 메타데이터 및 스크래치 파일 (`release_notes_temp.md`, `RELEASE_CHANGELOG.md`, `BUILD_MANIFEST.json`, `*.tmp`, `*.bak`)
  - 개인정보·인증 정보·비밀키 (`.env*`, `*.pem`, `*.key`, `*.pfx`, `*secret*`, `*credential*`)
- `.gitignore` 규칙이 빌드 바이너리, 환경 변수, 임시 로그 및 AI Studio 메타데이터의 스테이징을 원천 차단합니다.

---

### ⚙️ GitHub Actions CI/CD 및 Windows 전용 인스톨러 릴리즈 (`.github/workflows/release.yml`)
- **Node.js 20 EOL 완전 대응**: 워크플로에서 `node-version: '22'` (Node.js 22 LTS) 및 `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: true`를 적용해 Node.js 20 지원 종료 경고를 제거했습니다.
- **Windows PC 전용 타깃**: 본 프로젝트는 Windows 네이티브/WinPE 유틸리티이므로 미지원 APK/iOS 모바일 빌드를 완전히 제외했습니다.
- **릴리즈 자산 정책**: `v*` 태그 푸시, `main` 미게시 버전 푸시, 또는 수동 실행 시 Electron Setup(`AhBi_BaroFix-Setup-vX.Y.Z.exe`)·Electron Portable(`AhBi_BaroFix-Portable-vX.Y.Z.exe`)·Tauri Setup(`AhBi_BaroFix-Tauri-Setup-vX.Y.Z.exe`)·Tauri Portable(`AhBi_BaroFix-Tauri-Portable-vX.Y.Z.exe`) 4종을 생성해 GitHub Release 자산으로 첨부합니다.

---

### 📦 Windows Unpacked Multi-File & Tauri v2 인스톨러 사양 (`package.json`, `installer.nsh`, `src-tauri/windows/hooks.nsh`)
- **폴더 풀림(Unpacked Multi-File) 개별 파일 설치**: `"asar": false` 설정으로 실행 리소스를 개별 파일로 풀림 설치하며, 설치 폴더 내부에는 불필요한 문서(`docs/**`, `README.md`) 및 포터블 파일을 포함하지 않습니다. Tauri v2 버전은 `build_tauri.bat` 또는 `npx tauri build --bundles nsis`로 별도 경량 인스톨러와 포터블 EXE를 생성합니다.
- **기존 설치 감지 분기**: 설치 시 레지스트리 및 설치 폴더를 검사해 기존 버전이 있으면 **[예: 기존 버전 삭제 후 새로 설치] / [아니오: 덮어쓰기] / [취소]**를 선택할 수 있습니다.
- **무인 설치 지원**: `/S` 플래그 실행 시 모든 확인 대화 상자를 생략하고 자동으로 업그레이드 및 설치를 완료합니다.
- **방화벽 규칙 조용한 사전 등록**: 설치 중 콘솔 창 노출 없이 `netsh advfirewall firewall`로 **기본 앱 이름(`AhBi_BaroFix`)**과 **버전 포함 이름(`AhBi_BaroFix v0.72.12`)** 양쪽의 인바운드·아웃바운드 허용 규칙을 자동 등록하며, 제거 시 깔끔히 삭제합니다.

---

### 🚀 로컬 빌드 · 검증 · 릴리즈 실행 절차 (로컬 Windows)
1. `docs/PATCH_NOTES.md` 최상단에 변경 규모(MAJOR/MINOR/PATCH)에 맞는 패치 노트를 기록하고 `node scripts/sync_version.js X.Y.Z`로 전체 버전을 동기화합니다.
2. `npm test`(`TS-01`~`TS-102`, 269개 회귀 단위 테스트) 및 `build.bat` (`[5]` 검증 실행), `build.ps1`, `build_release.bat`를 통해 `sync_version.js` → `npm run lint` → `npm run build` → Windows Setup/Portable 4종 패키징을 일괄 검증할 수 있습니다. (태그 `vX.Y.Z` 또는 `main` 푸시 시 `.github/workflows/release.yml`이 자동으로 Windows 4종 릴리즈를 게시합니다.)

---

## 2️⃣ [HTML 편집 모드]

> GitHub Releases 본문, 프로젝트 소개 페이지 또는 외부 HTML 기반 문서 포털에 바로 삽입할 수 있는 HTML 블록입니다.

```html
<section style="font-family:'Pretendard','Segoe UI',sans-serif;max-width:860px;margin:0 auto;color:#1e293b;line-height:1.7;">
  <div style="background:#0f172a;color:#f8fafc;padding:24px;border-radius:14px;margin-bottom:20px;">
    <h1 style="margin:0 0 6px 0;font-size:22px;color:#ffffff;">AhBi_BaroFix v0.72.12 — GitHub Release &amp; CI/CD Guide</h1>
    <p style="margin:0;color:#94a3b8;font-size:13px;">
      Developer: <strong>AhBiYout</strong> (GitHub: <strong>AhBiYout-all</strong>) · Affiliation: <strong>(주)청운정보시스템 (CISNET)</strong>
    </p>
  </div>

  <h2 style="font-size:18px;border-bottom:2px solid #e2e8f0;padding-bottom:6px;">1. Repository &amp; Official Links</h2>
  <ul>
    <li><strong>GitHub Repository</strong>: <a href="https://github.com/AhBiYout-all/AhBi_BaroFix" target="_blank" rel="noopener noreferrer">https://github.com/AhBiYout-all/AhBi_BaroFix</a></li>
    <li><strong>GitHub Profile</strong>: <a href="https://github.com/AhBiYout-all" target="_blank" rel="noopener noreferrer">https://github.com/AhBiYout-all</a></li>
    <li><strong>Official Blog</strong>: <a href="https://ahbiyoutvibe.blogspot.com/" target="_blank" rel="noopener noreferrer">https://ahbiyoutvibe.blogspot.com/</a></li>
    <li><strong>Company</strong>: (주)청운정보시스템 (<a href="https://www.cisnet.co.kr" target="_blank" rel="noopener noreferrer">https://www.cisnet.co.kr</a>)</li>
  </ul>

  <h2 style="font-size:18px;border-bottom:2px solid #e2e8f0;padding-bottom:6px;">2. CI/CD &amp; Installer Packaging Policy</h2>
  <ul>
    <li><strong>Node Runtime</strong>: Node.js 22 LTS + <code>FORCE_JAVASCRIPT_ACTIONS_TO_NODE24=true</code> (Node.js 20 EOL compliant).</li>
    <li><strong>Target Platform</strong>: Windows x64 PC &amp; WinPE only (no APK/iOS targets).</li>
    <li><strong>Release Assets</strong>: Windows Setup &amp; Portable EXEs (<code>AhBi_BaroFix-Setup-v0.72.12.exe</code>, <code>AhBi_BaroFix-Portable-v0.72.12.exe</code>, <code>AhBi_BaroFix-Tauri-Setup-v0.72.12.exe</code>, <code>AhBi_BaroFix-Tauri-Portable-v0.72.12.exe</code>).</li>
    <li><strong>Installer &amp; Portable Mode</strong>: Unpacked Multi-File NSIS (<code>asar: false</code>), Tauri v2 NSIS, standalone single-file Portable EXEs, existing install Delete/Overwrite prompt, silent <code>/S</code> switch, and quiet Windows Firewall rules for both <code>AhBi_BaroFix</code> and <code>AhBi_BaroFix v0.72.12</code>.</li>
  </ul>

  <h2 style="font-size:18px;border-bottom:2px solid #e2e8f0;padding-bottom:6px;">3. Auto-Updater &amp; Clean Sync Rules</h2>
  <p>
    Launch-time and menu-bar update checks query <code>AhBiYout-all/AhBi_BaroFix</code> releases with strict SemVer 2.0.0 comparison and HTTPS allowlist verification, detect Electron/Tauri Setup vs Portable runtimes accurately, and support in-app <code>MZ</code> PE-verified <code>.exe</code> download and installer/portable replacement handoff alongside browser download fallback. Local push batch scripts and PII/credentials are strictly excluded via <code>.gitignore</code>.
  </p>
</section>
```
