# 📘 AhBi_BaroFix v0.3.1 사용자 가이드 (User Guide)
**문서 식별자**: `DOC-AHBI-USER-GUIDE-v0.3.1`  
**기준 버전**: AhBi_BaroFix v0.3.1  
**저작권**: Copyright © 1998-2026 CISNET & AhBiYout. All Rights Reserved.  

---

## 📌 1. 개요

**AhBi_BaroFix**는 Windows 시스템의 블루스크린(BSOD), 업데이트 오류, 응용프로그램/드라이버 충돌, 네트워크 및 셸 오류를 자동으로 스캔해 근본 원인을 분석하고 원클릭으로 복구하는 통합 진단·수리 스위트입니다.

---

## 🔍 2. 주요 사용 흐름

1. **자동 오류 스캔 (`AutoDiagnosticsPanel`)**:
   - **빠른 점검(43개)** 또는 **정밀 심층 점검(60개)**을 실행하면 BSOD, 업데이트(`0x800...`), 앱 충돌(Event 1000/1002), GPU/커널 드라이버(`LiveKernelEvent`), NDIS 네트워크, 부팅 지연 등을 검사합니다.
   - 스캔 결과는 근본 원인 그룹별로 정리되며 **1단계 안전 즉시 → 2단계 심층·드라이버 → 3단계 수동·재부팅** 순서의 권장 복구 로드맵과 **안전 일괄 복구**를 제공합니다.
   - 스캔 프로필을 저장/전환하거나, 이전 스캔 결과와 비교해 **해소됨·신규·재발** 상태를 추적하고 Markdown/JSON 리포트로 내보낼 수 있습니다.
2. **증상 해결 마법사 (`SymptomWizardPanel`)**:
   - 증상 카테고리를 선택하면 `Windows Fix Wizard` 지식베이스와 연결된 해결 절차, 명령어 미리보기·복사, 내장 원클릭 복구 실행을 바로 수행할 수 있습니다.
3. **카테고리별 170+ 원클릭 해결 (`ExtraTab`)**:
   - 상단/좌측 탐색 트리 또는 검색 필터를 통해 10대 카테고리(`REPAIR`, `NETWORK`, `POWER`, `CLEAN`, `SYSTEM`, `THEMES`, `UPDATES`, `SHARING`, `ACCOUNTS`, `DISK`)의 항목을 실행하고 하단 터미널에서 실행 결과를 확인할 수 있습니다.
