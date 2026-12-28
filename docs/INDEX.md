# 📂 AhBi_BaroFix - 문서 인덱스 (Documentation Index)
**문서 식별자**: `DOC-AHBI-INDEX-v0.48.1`  
**기준 버전**: AhBi_BaroFix v0.48.1 (SemVer 2.0.0)  
**최종 갱신일**: 2026년 12월 28일  
**개발자 / 저작권**: AhBiYout (소속: [(주)청운정보시스템](https://www.cisnet.co.kr))  
**공식 저장소**: [https://github.com/AhBiYout-all/AhBi_BaroFix](https://github.com/AhBiYout-all/AhBi_BaroFix)  
**공식 구글 블로그**: [https://ahbiyoutvibe.blogspot.com/](https://ahbiyoutvibe.blogspot.com/)  

---

## 📌 문서 목록

- [사용자 가이드 (`USER_GUIDE.md`)](./USER_GUIDE.md) — 간단/전문가 모드 전환 · **전역 설정 모달(매장 도장·담당자 사인 업로드/드래그 앤 드롭/확대·A4 인쇄 미리보기 · 언어/테마/모드 설정 · 오탐지 예외 목록 관리 바로가기 · 실시간 동기화)** · 자동 오류 스캔(8대 영역 **심층 110개 / 빠른 점검 49개** · `SrtTrail`/`dism.log`/`Report.wer`/`CompatData`/`Setup.evtx`/`BlueBox`/`CodeIntegrity`/`ReliabilityRecords`/`Defender Operational`/`SRUDB` 등 18종 확장 로그 통합 · 요약 우선 3단 뷰 전환 · 타사 백신/방화벽·임시 USB `Code 45`·12종 교차 환경 관계 판정 · **가정·사무용 무영향/고오탐지 오류 제외 분류 50종 · 예외 자동 등록 · 수동 조회/추가/삭제 관리 대화상자 · 카테고리별 누적/TOP 10/자동 보호(Auto-Guard) Recharts 차트(기간 필터·CSV/PNG 저장·막대 클릭 이동) · 중앙 서버 동기화 설정/상태 탭 및 근거 기반 자동 보호**) · **해결 실패 원인 판별 근거 · 전역 실패/권한 오류(`0x80070005`·`Error 740`)·DISM/WMI 원클릭 대체 복구 알림 패널(관리자 재실행 · 1순위 대안 실행 · CLI 명령 복사 · 클립보드 실패 안내 · 멀티부팅 오프라인 감지)** · 일괄 복구 전 자동 `.reg`/서비스 백업 및 원클릭 롤백 · WinPE/오프라인 EFI/BCD 재구축 및 타사 `oem*.inf` 백업/제거/복원 · `SYSTEM`/`SOFTWARE`/`SAM` 하이브 마운트 진단·27종 오프라인 복구 · 블루스크린 코드 조회), PC 판매점 **출고 검수서(다중 저장장치/OS 디스크 구분·담당자용 USB 자동 제외·체크리스트 프리셋·메모 프리셋·항목 제외·보증 문구 저장·매장 도장/사인 사진 입력·문서/주문번호 규칙 설정·A4 PDF 내보내기/인쇄)**, **보고서 서버 전송 및 설치형(Install) 전용 수신 서버(오탐지 예외·통계 중앙 동기화 `/api/exceptions` · 대상 주소/메타데이터 보안 검증 · 자동·수동 백업 및 무결성 검증·리비전 안전 병합 복원 포함)**, 작업 중 전역 실행 잠금, 증상 마법사·Windows Fix Wizard(오프라인 지연 재동기화), **Windows Update 다중 재부팅 자동 복귀(SID 스케줄러/`schtasks`/VBS 보조 훅 · 단계별 진행 레일) · 부팅 안정화 대기·재검증(도메인 격리 기준선)**, 상단 깜빡임 아이콘 실시간 자동 업데이트, Unpacked 인스톨러 및 무인/방화벽 옵션 안내
- [단위 테스트 시나리오 (`TEST_SCENARIOS.md`)](./TEST_SCENARIOS.md) — 핵심 진단·기준선·업데이터·오프라인 카탈로그·WinPE CMD 폴백·재부팅 후 오류 수집 팝업·PC 환경 맞춤 필터 및 12종 교차 관계 판정·**가정·사무용 무영향/고오탐지 오류 50종 제외 분류 · 예외 자동 등록 · 수동 예외 조회/추가/삭제 CRUD/핵심 오류 보호 · 실시간 자동 보호 요약 카드 · 상시 표시 TOP 10 오탐지 차트 · 카테고리별 누적/자동 보호 통계 및 Recharts(기간 필터·CSV/PNG·드릴다운) · 중앙 서버 동기화 설정/상태 UI · 근거 기반 자동 보호(`Auto-Guard`)**·**`DISM·WMI 고속 제외` 실시간 진행·예상/남은 시간 표시**·**해결 실패 원인 판별 근거 · 전역 권한/DISM/WMI 실패 원클릭 대체 복구 알림 UI(`TS-58`) 및 우선순위 대체 복구 계획 · URL/호스트/메타데이터 검증 및 복구 정확도 회귀 검증(`TS-59`) · 18종 확장 Windows 로그 파서/카탈로그/CMD 폴백 검증(`TS-60`)**·사전 백업/원클릭 롤백·EFI/BCD 재구축·BSOD 드라이버 매칭·삭제 전 백업/일괄 제거/원클릭 복원·오프라인 하이브 이력/Diff/MD·JSON·CSV·HTML 입출력·검색/필터 및 이력 삭제·정책 잠금 개별 해제(사유 메모 포함) 및 감사 이력 패널/불러온 리포트 연동·Intune/Entra ID 정책 배지·CSV 내보내기·리포트 번들 입출력/자동 비교·간단/전문가 모드 토글·원클릭 인쇄/쉬운 요약 저장·판매점 출고 검수서(A4 출력·미리보기·PDF 내보내기/자동 기입/다중 저장장치 및 OS 디스크 별도 표시·**담당자용 USB 자동 제외**/체크리스트 프리셋·다중 상태 일괄 처리/항목별 메모 프리셋/특이사항·보증 문구 저장 및 상용구/항목 개별 제외·복원/**매장 도장·사인 사진 보안 검증 및 공용 업로더·설정 모달 동기화·문서/주문번호 규칙 설정**)·보고서 서버 전송 및 IP 저장·설치형(Install) 전용 수신 서버(월별 gzip 분할 저장/중복 차단/포트 실시간 재바인딩/**`/api/exceptions` 중앙 동기화 · 자료 보호 백업·복원 엔진 및 무결성·샤드 정리 검증**)·재부팅 후 다중 자동 재실행 훅·단계별 진행 알림 및 심층 감사 회귀 검증을 위한 `TS-01`~`TS-60` (157종) 단위 테스트 시나리오 및 `npm test` 실행 가이드
- [패치 노트 (`PATCH_NOTES.md`)](./PATCH_NOTES.md) — 버전별 전체 변경 이력 (SemVer 2.0.0: MAJOR / MINOR / PATCH)
- [구글 블로거 배포 문서 (`GOOGLE_BLOG_POST.md`)](./GOOGLE_BLOG_POST.md) — 작성 모드 & HTML 편집 모드, 전체 기능 개선 이력 및 추천 태그 포함
- [깃허브 운영·릴리즈 문서 (`GITHUB_GUIDE.md`)](./GITHUB_GUIDE.md) — `AhBiYout-all/AhBi_BaroFix` 저장소 규칙, CI/CD, `.gitignore` 보안 위생 및 로컬·자동 릴리즈 안내
