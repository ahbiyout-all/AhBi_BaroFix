# Project Rules & Semantic Version Management Protocol (SemVer 2.0.0)

## 📌 규칙: 유의적 버전(Semantic Versioning: MAJOR.MINOR.PATCH) 관리 원칙

모든 변경 사항은 **SemVer(Semantic Versioning: X.Y.Z)** 표준에 따라 변경 규모를 3단계로 엄격히 구분하여 버전을 책정하고 동기화합니다.

```
      v  X   .   Y   .   Z
         │       │       │
         │       │       └─ 3. PATCH (패치: 하위 호환 버그 수정, 핫픽스, 미세 조정)
         │       └───────── 2. MINOR (마이너: 하위 호환 신규 기능 추가, 모듈 신설)
         └───────────────── 1. MAJOR (메이저: 아키텍처 대개편, 호환 불가 파괴적 변경)
```

---

### 1️⃣ 3단계 버전 구분 및 승급 기준 (Version Progression Criteria)

| 단계 | 형식 | 구분 (Type) | 승급 기준 (Trigger Conditions) | 초기화 규칙 |
| :--- | :--- | :--- | :--- | :--- |
| **MAJOR** | **`v(X+1).0.0`** | **메이저 대규모 개편** | • 핵심 시스템 아키텍처 대개편<br>• 이전 버전과 호환되지 않는 파괴적 변경 (Breaking Changes)<br>• 네이티브 코어 엔진 교체 또는 데이터 규격 전면 재설계 | `Y = 0`, `Z = 0` 초기화<br>*(예: `v18.1.2` ➔ `v19.0.0`)* |
| **MINOR** | **`vX.(Y+1).0`** | **마이너 기능 추가** | • 기존 호환성을 유지하는 신규 기능/모듈/탭/마이크로 앱 신설<br>• 새로운 최적화 모듈, 도구 추가 및 UI/UX 대규모 개편<br>• 주요 컴포넌트 기능성 확장 | `Z = 0` 초기화<br>*(예: `v18.1.2` ➔ `v18.2.0`)* |
| **PATCH** | **`vX.Y.(Z+1)`** | **패치/버그 수정** | • 하위 호환 버그 픽스(Bug Fix), 오작동 수정<br>• 권한 감지 오류, 인코딩 문제 해결<br>• 빌드 스크립트 오류 수정 및 라이브러리 종속성 버전 정합성 정렬<br>• 경미한 성능 미세 튜닝 및 텍스트/스타일 수정 | `Z`만 1 증가<br>*(예: `v18.1.2` ➔ `v18.1.3`)* |

---

### 2️⃣ 특이점 감지 시 패치노트 기록 (`docs/PATCH_NOTES.md`)

- 코드베이스에 기능 추가, 버그 해결, 빌드 스크립트 수정, UI/UX 개선 등의 변경이 발생할 때마다 `docs/PATCH_NOTES.md` 최상단에 해당하는 버전 섹션을 추가합니다.
- **포맷 규칙**:
  ```markdown
  # 🛠 AhBiYout Helper vX.Y.Z (메이저|마이너|패치) 노트 (Patch Notes)

  ## 📅 패치 개요
  - **버전**: vX.Y.Z (<패치 키워드/코드명>)
  - **배포일**: YYYY년 M월 D일
  - **구분**: 메이저(MAJOR) / 마이너(MINOR) / 패치(PATCH)

  ## 🔍 핵심 변경 사항 (Key Changes)
  ### 1. ...
  ### 2. ...
  ```

---

### 3️⃣ 전체 프로젝트 버전 동기화 체계 (Single Source of Truth)

버전 승급 시 다음 대상 파일들의 버전을 100% 동일하게 일괄 동기화합니다:
1. `docs/PATCH_NOTES.md` (최상단 버전 정의)
2. `package.json` (`"version": "X.Y.Z"`)
3. `public/config.json` (`"version": "X.Y.Z"`)
4. `src/components/layout/Footer.tsx` & `src/services/gitHubUpdaterService.ts` (UI·업데이터 버전 표기)
5. `installer.nsh`, `tauri.conf.json`, `module-manifest.json` (인스톨러·Tauri·모듈 매니페스트)
6. `build.bat`, `build_release.bat`, `docs/INDEX.md`, `docs/USER_GUIDE.md` (빌드 파이프라인 및 문서 태깅)

