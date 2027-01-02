# 📝 AhBi_BaroFix - 구글 블로거(Blogger) 공식 배포 문서 (`v0.72.12`)

> 이 문서는 구글 블로그([https://ahbiyoutvibe.blogspot.com/](https://ahbiyoutvibe.blogspot.com/)) 게시 시 그대로 복사하여 사용할 수 있도록 **[작성 모드 (서식 있는 텍스트)]**와 **[HTML 편집 모드]** 두 가지 형식으로 구성되어 있습니다.  
> 구성 순서: **제목 → 본문 → 업데이트 → 앱 그림 → 다운로드 → 버전정보 → 시스템 요구 사항 → 제작자 및 공식 채널 안내 → 전체 업데이트 → 추천 태그**

---

## 1️⃣ [작성 모드 (서식 있는 텍스트)]

### 1. 제목
`[공식 배포] AhBi_BaroFix v0.72.12 - Windows 자동 오류 진단 및 182개 원클릭 시스템 복구 스위트 (WinPE · 멀티부팅 지원)`

---

### 2. 본문
Windows 10 및 Windows 11을 사용하다 보면 갑작스러운 **블루스크린(BSOD)**, **Windows Update 실패(`0x800...`)**, **응용프로그램 충돌**, **네트워크·DNS 끊김**, **탐색기·셸 응답 없음** 등 다양한 시스템 장애가 발생합니다.

**AhBi_BaroFix**는 복잡한 복구 명령어나 레지스트리 경로를 일일이 찾지 않아도, **8대 핵심 영역(심층 110개 / 빠른 점검 49개 프로브)**을 병렬로 자동 스캔해 근본 원인을 클러스터로 묶어 분석하고, 검증된 **182개 원클릭 복구 도구**로 즉시 수리할 수 있는 Windows 전용 통합 진단·복구 스위트입니다.

일반 Windows 실시간 환경은 물론, 부팅이 불가능한 PC를 점검하는 **WinPE(Windows PE) 오프라인 환경과 멀티부팅 보조 OS 드라이브**까지 완벽하게 지원하며, 주의가 필요한 작업 전에는 명령 미리보기와 레지스트리 자동 `.reg` 백업을 제공합니다.

---

### 3. 업데이트 (`v0.72.12` 최신 주요 변경 사항)
- **심층 자가 점검 & Tauri/Electron 재부팅·복원 지점·오프라인 SAM·Storage CIM 폴백 패치 (`v0.72.1`~`v0.72.11`)**: LPT 병렬 스캔 오탐 억제 점수 동기화, 외부 팝업 `preload.js` 격리, `Win10` 빌드 판별 정확화, 한국어 Windows 10/11(`bcdedit`·`netsh`·`cmdkey`·`diskpart`·`manage-bde`)·24H2 CIM 디스크 조회 완전 호환, `powercfg` 공식 GUID 통일, Tauri 장기 작업 취소 레이스/저장 경로·`system-reboot` `1190` 충돌 자동 해제, `useSystem` 복원 지점 PowerShell 리셋 폴백 및 `::ERROR::` 원인 추출, 오프라인 `SAM` 하이브 `[gc]::Collect()` 언로드 및 `captureWim`/`applyWim`/`formatPartition`/WinPE SMART CIM 폴백을 적용했습니다. (`TS-92`~`TS-102`, 총 269종)
- **LPT 병렬 스캔 가속 · 182종 카탈로그 다중 토큰 검색/5종 안전 프리셋 · 장기/오프라인 8분류 복구 가이드 (`v0.72.0`)**: 무거운 도메인 선행(LPT) 병렬 스케줄링·타임아웃 가드·교차 오탐 억제(`Auto-Guard`), 한/영 동의어·오류 코드 다중 토큰 랭킹 검색 및 상황별 추천 카드, 장기 작업 무응답 감지·오프라인 안전 예외 복구 8분류 가이드를 신설했습니다. (`TS-91`)
- **다중 재부팅 무한 루프 차단 · 고급 진단 자동 전환 · 재발 해제 UI & 고객/엔지니어 요약 리포트 (`v0.69.0`~`v0.71.1`)**: 재부팅 후 동일 오류 재검출 시 캐시 오진 차단·재발 횟수 영속화·`RECURRENCE_THRESHOLD = 2` 루프 가드·미시도 대안 에스컬레이션·`PostRebootRecurrencePanel` 차단 해제 및 고객/엔지니어 재발 리포트 복사를 구축했습니다. (`TS-87`~`TS-90`)
- **장기 복구 2·3·4시간 타임아웃 · Fix Wizard 수집 이력 · 절전 방지 & 자동 재검사 (`v0.67.0`~`v0.68.2`)**: `SFC`(2시간)/`DISM`(3시간)/`마스터 복구`(4시간) 타임아웃 확대, `Windows Fix Wizard` 수집 이력 모달(필터·CSV/JSON 내보내기), 일괄 복구 순서 고정, `powerSaveBlocker` 절전 방지·완료 후 자동 재검사 및 `windowsAutoScanner.ts` 모듈 분할을 적용했습니다. (`TS-82`~`TS-86`)
- **수신함 고객 전화번호 검색 · 상단 외부 SFC/DISM 실행기 & 182종 카탈로그 전수 정밀 점검 (`v0.65.0`~`v0.66.1`)**: 수신함 `customerPhone` 검색·스트리밍 인코딩·장기 작업 전역 잠금, 상단 바 외부 64비트 `Sysnative\cmd.exe` `SFC`/`DISM` 실행기, 182개 원클릭 복구 카탈로그 PS 5.1 비호환(`Reset-AppxPackage`) 제거 및 13종 스텁 복원을 완료했습니다. (`TS-78`~`TS-81`)
- **Windows Home 누락 도구 자동 감지 및 대체 레지스트리 우회 (`v0.64.0`)**: `gpedit.msc`·`gpupdate.exe`·`secedit.exe`·`Clear-BCCache`·`winrm` 누락·실패 시 `HOME_TOOL_FALLBACK_CATALOG` 기반으로 직접 레지스트리 우회 스크립트(`[HOME_REG_FALLBACK]`)를 적용하고, 실패 진단 오분류 방지 및 UI 우회 안내 배너를 추가했습니다. (`TS-77`, 총 202종)
- **SFC · DISM · 마스터 복구 단계별 장기 타임아웃 확대 (`v0.63.2`)**: DISM이 기본 30분 이상 소요되는 현장 환경을 반영해 `sfc`/`chkdsk`/`wim` **30분**, `dism`/`scrub_cache` **60분**, `master-repair`(DISM+SFC 연속) **90분** 단계별 타임아웃과 분/초 병기 오류 메시지를 적용했습니다. (`TS-76`, 총 199종)
- **SFC · DISM 실행 안정화 및 타임아웃·인코딩 오류 전면 수정 (`v0.63.1`)**: `sfc` 조기 타임아웃 및 `dism` 대소문자 감지 누락, 32비트 WOW64 환경 `Sysnative` 64비트 우선 탐색, Electron/Tauri `stdin` 대기 방지 및 UTF-16LE 자동 디코딩, `CBS.log` 안내·오프라인 DISM 인자 정합성·한국어/영문 실패 판별을 일괄 보강했습니다. (`TS-76`, 총 199종)
- **Windows Home(`Core` 계열) 호환 대비책 전면 적용 (`v0.63.0`)**: `Core`·`CoreSingleLanguage`·`CoreN` 자동 감지 기반 사전 점검 분기(`Hyper-V` 사전 차단, `resetSecPol` `EnableLUA=1` 레지스트리 직접 복원 폴백, `resetGPO` `gpupdate.exe` 미존재 보호, `gpedit` `.mum` 패키지 검증), **장치 암호화(Device Encryption)** 복구 키 안내 및 사전 점검 바 호환 모드 표시를 추가했습니다. (`TS-75`, 총 196종)
- **대형 탭 모듈화 · 수동 복구 사전 점검 통일 · 공임/부품 단가 프리셋 & 자동 합계 (`v0.62.0`)**: `ExtraTab`(3,407줄→959줄)·`DeliveryReportTab`(3,105줄→2,330줄)·`CustomPrintTemplateModal`을 5개 전용 모듈로 분리하고, 182개 중복 인라인 복구 함수를 제거해 `evaluateFixPreflight` + `FIX_COMMAND_CATALOG`로 통합했으며, 수리 영수증에 공임·부품 단가 프리셋 8종·커스텀 프리셋 관리·공급가/부가세(10%) 토글·실시간 자동 합계를 추가했습니다. (`TS-74`, 총 193종)
- **출고 검수서 2단 툴바 정리 · 심층 감사 안정성·경계 검증 패치 (`v0.61.2`)**: 출고 검수서 상단 바를 이력 영역과 3영역 워크플로우 툴바로 정돈하고, 최근 진단 반영 시 `boardSerial` 보존, `ExtraTab` 서비스 복구 카탈로그(`repairServices`) 통합, 커스텀 인쇄 모달 PDF 파일명 실시간 반영·언마운트 가드, 수신함 원격 직인/서명 이미지 정제 폴백 및 `ingestServerReport` 비객체 페이로드 차단을 완료했습니다. (`TS-73`, 총 190종)
- **심층 자가 점검 감사 · 인쇄 보안·모달 격리·시리얼 영속화·복구 안정성 패치 (`v0.61.1`)**: 인쇄 직인/서명 HTML 속성 이스케이프, 수신함 `편집 후 인쇄`(`report_edit`) 세션 시드 복원·템플릿 덮어쓰기 방지·`seedOverrides` PDF 파일명 적용·언마운트 가드, `boardSerial` 스냅샷 영속화·초안/이력 상태 정렬, `MpCmdRun.exe` 플랫폼 경로 탐색·`repairServices` 상태 검증 하드닝 및 공식 문서 전면 현행화를 완료했습니다. (`TS-72`, 총 186종)
- **복구 판정 정확도 강화 · 부품 시리얼(S/N) 자동 추출 · 수신함 바로 편집 후 인쇄 · 템플릿/백엔드 통합 정리 (`v0.61.0`)**: `::ERROR::`/종료코드(`0`/`3010`) 기반 허위 성공 차단(`resolveFixExecutionResult`) 및 복구 명령 하드닝, Windows CIM/WMI 기반 CPU·메인보드·RAM·비USB SSD·GPU 부품 S/N 자동 추출(OEM 더미 필터링), 매장 정보 ↔ 커스텀 인쇄 템플릿 양방향 동기화, 수신함 `편집 후 인쇄` 모달 연동 및 미사용 백업/예외동기화 백엔드 정리를 완료했습니다. (`TS-71`, 총 182종)
- **커스텀 출고 검수서/수리 영수증 모달(A4/80mm), 파일 이름 규칙 & 경량 HTTP `수신함 · 인쇄` (`v0.58.0`~`v0.60.0`)**: 과설계된 예외 차트·중앙 동기화·`recharts`·허위 터미널·서버 백업 UI를 정리(`v0.54.0`~`v0.57.0`)한 뒤, 단일 포트 HTTP `수신 → 바로 인쇄` 전용 `수신함 · 인쇄`를 복구하고, 상호명·연락처·점검·부품 S/N·수리 금액·A4/80mm 감열지 실시간 미리보기를 지원하는 커스텀 출력 템플릿 모달 및 `{PREFIX}`/`{DATE}`/`{CUSTOMER}`/`{CERT}`/`{TAG}` 생성 파일 이름 규칙 편집기를 추가했습니다. (`TS-66`~`TS-70`)
- **사후 검증 4상태 감사 · 레지스트리/파일 상태 캐시 · 베이스라인 초기화 · 스캔 예외 격리 & 복원 지점 버튼 (`v0.49.0`~`v0.53.0`)**: 상단 바 시스템 복원 지점 버튼 신설(`v0.49.0`), 스캔 예외 격리·실시간 오류 피드·원클릭 리포트 복사(`v0.50.0`), 기준선 컷오프·4상태 검증 감사(`v0.51.0`), 레지스트리/파일 시스템 상태 지문 캐시(`v0.52.0`) 및 설정 모달 2단계 베이스라인 초기화·전체 재검사 동기화(`v0.53.0`)를 적용했습니다. (`TS-61`~`TS-65`)
- **미참조 Windows 기록 문서·이벤트 채널 18종 전면 통합 (`v0.48.0`)**: `SrtTrail.txt`, `ntbtlog.txt`, `Kernel-Boot`, `Wininit/Chkdsk`, `dism.log`, `Setup.evtx`, `Panther\setupact.log`·`CompatData*.xml`, `MoSetup\BlueBox.log`·`WindowsUpdate\*.etl`, `BITS-Client/Operational`, `NetSetup.LOG`, `WLAN-AutoConfig/Operational`, `CodeIntegrity/Operational`, `WER Report.wer` 내용 파싱, `Win32_ReliabilityRecords`(실시간 전용), 기존 `powercfg` HTML 리포트·`SRUDB.dat`, `DeviceSetupManager`·`Kernel-PnP`, `Windows Defender/Operational`, `TaskScheduler`·`Security.evtx`(4625/4740 건수 전용 비식별)를 심층 스캔(**92개 → 110개 / 빠른 점검 49개 유지**)과 WinPE/오프라인 CMD 폴백에 통합했습니다. (`TS-60`, 총 157종)
- **심층 자가 점검 감사 · URL/호스트/메타데이터 보안 검증 및 복구 안내 정확도 패치 (`v0.47.1`)**: 외부 링크(`http:`/`https:`/`mailto:`) URL 파싱 검증, 보고서 수신 서버 대상 주소 검증 일원화(링크-로컬·메타데이터 차단 및 LAN/로컬호스트 유지), 예외 동기화 `autoRegisteredMeta` 예약 키·수량 정제, 오프라인 `DISM /Image:` 드라이브 정규화, 최적화 복구 CLI(`powercfg`/`cleanmgr`/`LanmanServer`) 정확도 수정, 멀티부팅 오프라인 감지(`getRuntimeScanContext`), 비연관 오류 자동 확장 제한·클립보드 복사 실패 안내 및 동기화 동시성 가드를 완료했습니다. (`TS-59`, 총 154종)
- **전역 원클릭 대체 복구 알림 UI · DISM/WMI/최적화 대체 전략 확장 및 심층 감사 수정 (`v0.47.0`)**: 자동 복구 및 `DISM`·`WMI`·배달 최적화·전원·성능 카운터 최적화 중 권한 오류(`0x80070005`·`Error 740`)나 실패 발생 시 하단 상태 배너 위로 단계별 원인·`관리자 권한 즉시 재실행`·`1순위 대안 실행`·CLI 복구 명령 복사(`winmgmt /verifyrepository`, `DISM /StartComponentCleanup`, `0x800f081f` `/Source:WIM:`) 패널을 자동 표시합니다. 또한 스풀러 대안 키(`fixPrintQueue`)·WMI 반환값·실패 근거 격리를 정밀 보완했습니다. (`TS-58`, 총 151종)
- **예외 관리 대화상자 `서버 동기화` 설정·상태 UI & `DISM·WMI 고속 제외` 실시간 진행/예상 시간 (`v0.45.0`~`v0.46.0`)**: 관리 대화상자에 서버 IP/포트/세션 공유 키 설정·연결 테스트·`병합`/`전체 교체` 상태 표시 탭을 신설하고, 심층 스캔 `DISM·WMI 고속 제외` 선택·진행 중 예상 소요 시간/단축 시간 및 남은 예상 시간을 실시간 표시합니다. (`TS-56`~`TS-57`, 총 149종)
- **자동 복구 안정성 · 수동 예외 CRUD · Recharts 누적/TOP 10/자동 보호(`Auto-Guard`) 차트 · `/api/exceptions` 중앙 동기화 (`v0.41.0`~`v0.44.0`)**: 오탐지 예외 목록 수동 조회·추가·삭제 대화상자, 상시 `Auto-Guard` 차단 요약 카드 및 `TOP 10` 수평 차트, 기간 필터·CSV/PNG 저장·막대 클릭 이동, 설치형 보고서 서버 기반 중앙 예외 동기화 및 원클릭 관리자 재실행/대체 복구 추천을 추가했습니다. (`TS-52`~`TS-55`, 총 145종)
- **정밀 진단 고오탐지 예외 자동 등록 & 규칙 확장 (`v0.40.0`)**: 가정·사무용 오탐지 필터를 44종 → **50종**(`가정·사무용 권장` 44종 / `가정용 전용` 50종: 실시간 보호 정상 상태의 Defender 정의 지연, 48시간 NDIS 재설정 경고, 오프라인 하이브 CrashControl/TdrDelay, 가정용 wscsvc·DNS 캐시 지연 추가)으로 확장하고, `RealTime=false` 등 근거 문자열 기반 `Auto-Guard`와 감지된 안전한 고오탐지 항목을 예외 목록에 자동 등록(`자동 등록됨` 배지·토글·비우기)하는 엔진을 신설했습니다. (`TS-51`, 총 134종)
- **심층 자가 점검 감사 · 백업 무결성 · 실패 진단 정밀화 및 설정 모달 동기화 (`v0.39.1`)**: 실패 원인 판별에서 성공 시 잔류 원시 오류를 즉시 비워 근거 혼선을 차단하고 `Error 5`/`Error 2`/`Error 3` 등 단일 자리 Win32 오류 코드를 추가 지원했습니다. 서버 백업 복원에 인덱스 중복 제거·리비전 우선 병합·월별 이동 샤드 정리를 적용하고, 백업 카드 오류 알림·클램핑 배지·`Escape` 확인 취소, 설정 모달 재오픈/실시간 이벤트 동기화·오류 배너 아이콘(`AlertCircle`)·타이머 정리·보증 기간 클램핑(`0~120`) 및 Base64 패딩 용량 보정을 완료했습니다. (`TS-50`, 총 131종)
- **가정·사무용 고(高)오탐지 자동 필터링 확장 & 연관 오류 자동 보호(`Auto-Guard`) (`v0.39.0`)**: 오탐지율이 높은 9종(CBS/Panther 로그, DCOM 등 이벤트 급증, 일시적 BITS 오류, 광고 차단·사내망 Hosts, WinHTTP 프록시, NlaSvc 일시 중지, 유휴 msiexec, 가정용 VSS/단발성 드라이버 경고)을 추가해 총 **44종**(`가정·사무용 권장` 40종 / `가정용 전용` 44종)으로 확장하고, 실제 WU 오류·DNS 실패·BSOD·용량 부족·`critical` 등급 동반 시 자동으로 보호 유지합니다. (`TS-49`, 총 128종)
- **전역 설정 모달 & 공용 매장 도장·담당자 사인 업로드/미리보기 컴포넌트 (`v0.38.0`)**: 상단 헤더 **설정** 버튼 및 `Ctrl+Shift+P`에서 열 수 있는 설정 모달(`매장 · 서명` / `일반`)을 신설하고, 드래그 앤 드롭·PNG/JPG/WebP(최대 5MB) 검증·자동 압축·용량(KB) 표시·확대 미리보기(`Escape` 닫기)·A4 서명란 인쇄 미리보기를 지원하는 공용 업로더를 출고 검수서와 실시간 양방향 동기화했습니다. (`TS-48`, 총 125종)
- **해결 실패 원인 판별 · 판단 근거 엔진 & 대체 복구 추천 (`v0.37.0`)**: 복구 명령이 실패하거나 재검증에서 증상이 남았을 때 실제 오류 메시지(`stderr`)·출력·종료 코드(`exitCode`)·권한/오프라인 상태·반복 실패 이력을 자동 분석해 **① 명령어 오류 의심**, **② 환경·권한 차단(명령어 정상)**, **③ 다른 해결 방법 권장(원클릭 대체 적용)**, **④ 원인 미확정(수동 확인)**으로 근거와 함께 판별합니다. (`TS-47`, 총 123종)
- **설치형(Install) 전용 보고서 수신 서버 자료 보호 · 백업 및 복원 (`v0.36.0`)**: `서버 수신함`에서 **`지금 백업`**, **자동 백업(주기 1~168시간 · 보관 개수 1~100개 · 외장/다른 드라이브 폴더 지정)**, **`외부 파일로 저장`** 및 **`백업 파일 복원`**을 지원합니다. 모든 백업은 SHA-256 무결성 검증(`.ahbibak.gz`)을 포함하며 공유 키 해시는 제외됩니다. 복원 직전에는 항상 **복원 전 안전 백업(`pre_restore`)**이 자동 생성되어 `안전 병합(merge)` / `전체 교체(replace)` 시 자료 유실을 방지하며, `TS-46`(총 120종) 단위 테스트를 추가했습니다.
- **출고 검수서 매장 도장·사인 사진, 문서·주문번호 규칙 설정 & 담당자용 USB 자동 제외 (`v0.35.0`)**: 매장 도장(직인)·담당자 사인 사진을 업로드(PNG·JPG·WebP, 자동 압축·보안 검증)해 A4 PDF/인쇄물 서명란에 깔끔하게 출력하며, 문서번호·주문번호 생성 규칙(`{PREFIX}`, `{YYYY}`, `{YY}`, `{MM}`, `{DD}`, `{HHMM}`, `{SEQ}`, `{RAND}`, 자릿수·자동 증가·매일 초기화)을 매장 기준으로 수정할 수 있습니다. 또한 저장장치 구성 및 OS 설치 디스크 별도 표시에서 컴퓨터 가게 담당자용 USB 장치(`USB`/`BusType 7`/외장 USB-NVMe/플래시 드라이브)를 자동 제외하고 `TS-45`(총 118종) 단위 테스트를 추가했습니다.
- **가정용 · 사무용 무영향 오류 엄선 제외 분류 (`v0.34.0`)**: 일반 PC 실사용에 지장이 없는 35종(개발·진단 로그 8, 캐시 정리 9, 성능·전원 미세 설정 12, 선택 기능 6)을 엄선해 `전체 보기` / `가정·사무용 권장`(33종, 인쇄 2종 유지) / `가정용 전용`(35종) 프로필을 신설했습니다. 보안·BSOD·디스크·인터넷·소리·한글 입력·업데이트 오류는 절대 제외하지 않으며, 요약·상세 감사 필터·원클릭 무시 이동·전용 관리 서랍 및 MD/HTML/CSV/쉬운 요약 `.txt` 리포트와 `TS-44`(총 114종) 단위 테스트를 추가했습니다.
- **심층 자가 점검 감사 · 서버 실시간 재바인딩 · VBS WMI 보호 & 문서 전수 현행화 (`v0.33.2`)**: Tier 3 시작프로그램 VBScript의 WMI 프로세스 중복 검사를 따옴표 안전 전체 순회(Electron/Tauri 모두 보호)로 보강하고 부팅 시 Temp 포함 4중 훅 정리를 적용했으며, 수신 서버 설정 검증·실행 중 포트 변경 즉시 재바인딩·원자적 `.tmp` 정리, `ServerSyncModal` 재오픈 시 대기열 실시간 동기화·`Escape` 접근성·재부팅 완료 유예 및 `TS-43`(총 111종) 단위 테스트를 추가했습니다.
- **Windows Update 재부팅 후 앱 자동 재실행 다중 안전장치 & 단계별 진행 알림 (`v0.33.1`)**: 예약 변수 `$args` 충돌·MSA/Entra ID 계정 실패를 해결한 **SID 기반 작업 스케줄러(`PT6S`)**, `schtasks.exe /RL HIGHEST` 폴백, UAC 차단을 회피하는 UTF-16LE 시작프로그램 **VBScript 보조 훅** 및 `shutdown 1190` 타이머 자동 해제를 구축하고, 재부팅·스캔·복구·수집 전 과정의 단계별 진행 레일(`TS-42`, 총 108종)을 보강했습니다.
- **보고서 서버 전송 · IP 저장 & 설치형(Install) 전용 수신 서버 (`v0.33.0`)**: 출고 검수서·자동 진단 보고서를 사내 서버로 원클릭 전송(IP 저장·세션 공유 키·오프라인 대기열 지원)하고, `AhBi_BaroFix` **설치형(Setup) 전용** `서버 수신함`에서 월별 분할 `.json.gz` gzip 압축·SHA-256 중복 차단·`scrypt` 인증·CSV 내보내기를 지원합니다. (`TS-41`, 총 105종)
- **출고 검수 보고서 A4 PDF 즉시 내보내기 & 샌드박스 미리보기 모달 (`v0.32.0`)**: 외부 라이브러리 없이 Electron `printToPDF`(`javascript: false` 샌드박스 창)로 선명한 A4 PDF 파일을 즉시 저장하고, 웹/Tauri 안전 인쇄 폴백·`sandbox=""` 미리보기 창·PDF 인쇄 CSS를 제공합니다. (`TS-40`, 총 103종)
- **출고 검수 체크리스트 12개 항목 개별 제외·복원 (`v0.31.0`)**: 각 체크리스트 항목의 `제외` 버튼과 상단 복원 바를 추가해 제외 항목을 최종 판정·일괄 처리·A4 PDF/HTML·요약 TXT에서 자동 생략하고 기본 제외 목록·프리셋에 함께 저장합니다. (`TS-39`, 총 101종)
- **특이사항 · 무상 보증/A/S 안내 문구 기본 저장 & 상용구 관리 (`v0.30.0`)**: 특이사항 및 무상 보증/A/S 안내 문구(1,000자 확장)의 `기본 문구 저장`과 재사용 상용구(각 15개) 저장·적용·삭제를 추가했습니다. (`TS-38`, 총 99종)
- **출고 검수 체크리스트 항목별 자주 쓰는 메모 프리셋 (`v0.29.0`)**: 12개 전 항목에 실무용 한/영 메모 프리셋 5종씩(드롭다운+`<datalist>` 자동완성)과 기존 수동 메모/`불량` 항목을 보호하는 `빈 메모 대표값 채우기`를 추가했습니다. (`TS-37`, 총 97종)
- **출고 검수 체크리스트 프리셋 & 다중 상태 일괄 처리 (`v0.28.0`)**: 내장 프리셋 6종·사용자 맞춤 프리셋 저장과 함께 `정상`/`해당없음`/`불량`/`대기` × `미확인만`/`전체` 일괄 변경 도구를 추가했습니다. (`TS-36`, 총 95종)
- **출고 검수 다중 저장장치 & Windows OS 설치 디스크 별도 구분 (`v0.27.0`)**: 연결된 모든 NVMe SSD/SATA SSD/HDD를 수집해 `Windows 설치됨` 디스크와 `보조 / 데이터` 디스크를 UI와 A4/TXT 보고서에 분리 표기합니다. (`TS-35`, 총 93종)
- **PC 판매점 전용 `출고 검수서` 탭 신설 (`v0.26.0`)**: 자동 스캔 사양·점수 원클릭 기입, 매장/고객 정보, 12개 검수 체크리스트, 최종 출고 판정 및 A4 확인서 출력을 지원합니다. (`TS-34`, 총 91종)
- **12종 교차 PC 환경 관계 판정 엔진 & 요약 UI/리포트 반영 (`v0.25.0`)**: 복수 백신 충돌·관리 PC+BitLocker·디스크 부족↔업데이트 연쇄·노트북 배터리·VM 게스트 등 12종 교차 환경 관계(`evaluateEnvironmentRelationships`)를 분석해 요약 카드와 MD/HTML/쉬운 요약에 반영했습니다. (`TS-33`, 총 89종)
- **원클릭 인쇄 · 쉬운 요약(`.txt`) 저장 & 상단 툴바/안정화 카드 분리 (`v0.24.0`)**: 간단·전문가 모드 모두에서 바로 인쇄/PDF 저장 및 마크다운 기호 없는 쉬운 요약(`.txt`) 저장을 지원하며 `DiagnosticHeaderToolbar`·`DiagnosticStabilizeCard`를 분리했습니다. (`TS-32`, 총 87종)
- **간단 모드(기본) / 전문가 모드 토글 신설 (`v0.23.0`)**: 최초 실행 시 필수 진단 중심의 `간단` 모드로 시작하고 상단 토글로 `전문가` 모드의 고급 도구를 즉시 전환합니다. (`TS-31`, 총 85종)
- **하이브 포매터·스캔 진행 매트릭스 분리 · 하이브 검색/상태 필터 & 정책 해제 사유 메모 (`v0.22.0`)**: 오프라인 하이브 리포트 포매터/파서를 `offlineHiveReportFormatter.ts`로, 병렬 스캔 진행 매트릭스·일괄 적용 바를 `DiagnosticScanProgressPanel.tsx`로 분리하고, 하이브 결과 검색·상태 필터·이상 항목만 보기 토글과 정책 잠금 수동 해제 시 선택형 사유 메모(최대 200자, 전 리포트 포맷 반영)를 추가했습니다. (`TS-29`~`TS-30`, 총 83종 단위 테스트)
- **대형 진단 패널 추가 분리 · 정책 해제 감사 이력 패널 · 오프라인 하이브 CSV/HTML & 이력 관리 (`v0.21.0`)**: `DiagnosticPreFlightBar`와 `DiagnosticVerificationSummary`를 분리해 자동 진단 패널을 경량화하고, 로컬·불러온 리포트의 정책 잠금 수동 해제 이력을 조회·필터·검색·CSV 내보내기·2단계 비우기할 수 있는 `DiagnosticPolicyOverrideDrawer`를 추가했습니다. 또한 오프라인 하이브 진단 리포트에 CSV(수식 인젝션 방어)·HTML 내보내기와 이력 개별 삭제·2단계 비우기를 지원하고 `TS-27`~`TS-28`(총 79종) 단위 테스트를 추가했습니다.
- **오프라인 하이브 JSON 불러오기 · 비교 연동 · 정책 해제 감사 이력 & 복구 탭/모달 분리 (`v0.20.0`)**: 저장된 오프라인 하이브 진단 JSON 리포트를 불러와 현재 점검 결과와 자동 비교하거나 원본 조회할 수 있으며, 정책 잠금 수동 해제·재잠금 감사 이력(`ahbi_policy_override_log_v1`)을 Markdown·HTML·CSV·JSON 리포트 전 포맷에 표기합니다. 또한 복구 도구 탭(`DiagnosticRecoveryTab`)과 명령 미리보기 모달(`DiagnosticCommandPreviewModal`)을 분리하고 `TS-25`~`TS-26`(총 75종) 단위 테스트를 추가했습니다.
- **오프라인 하이브 진단 이력 · 비교 Diff · MD/JSON 내보내기 · 정책 잠금 개별 해제 & 영역 선택 분리 (`v0.19.0`)**: 오프라인 `SYSTEM`/`SOFTWARE`/`SAM` 하이브 점검 이력을 자동 보관(`ahbi_offline_hive_history_v1`)하고 이전 점검 대비 변화(증감·해결·신규·지속) 비교 및 Markdown/JSON 내보내기를 지원하며, 기업·학교 정책 잠금 항목의 2단계 확인 기반 개별 수동 해제(기본 제외 유지), `DiagnosticScopeConfigSection` 분리 및 `TS-23`~`TS-24`(총 71종) 단위 테스트를 추가했습니다.
- **백업 드라이버 이력 · 원클릭 복원 · 정책 요약 배지 · CSV 내보내기 & 프리셋 바 분리 (`v0.18.0`)**: 제거 전 자동 백업된 타사 `oem*.inf` 드라이버 이력을 앱 내 저장(`ahbi_driver_backups_v1`)하고 Live(`pnputil /add-driver`)·오프라인 WinPE(`DISM /Add-Driver`) 원클릭 재설치를 지원하며, 요약 뷰 조직 정책 배지, 엑셀 호환 UTF-8 BOM CSV 리포트 내보내기(수식 인젝션 방어), `DiagnosticPresetsBar` 분리 및 `TS-21`~`TS-22`(총 67종) 단위 테스트를 추가했습니다.
- **드라이버 삭제 전 자동 백업 · 의심 일괄 제거 · Intune/Entra ID 감지 & 카탈로그 분리 (`v0.17.0`)**: 타사 `oem*.inf` 드라이버 삭제 전 자동 백업(Live `pnputil /export-driver` · WinPE `FileRepository` 복사, 실패 시 삭제 중단), 의심 전체 선택 및 일괄 제거 UI, AD 외 Intune/MDM·Entra ID(Azure AD) 감지와 오프라인 하이브 `policyContext` 연동 안내, `bsodStopCodeCatalog.ts`/`previewProbeCatalog.ts` 분리 및 `TS-19`~`TS-20`(총 63종) 단위 테스트를 추가했습니다.
- **GPO/MDM 정책 잠금 자동 제외 · 불러온 리포트 자동 비교 & 모듈 분리 (`v0.16.0`)**: 도메인/MDM 관리 PC의 업데이트·Defender·텔레메트리 정책 잠금을 실측 스캔에 연동해 기본 일괄 복구에서 자동 제외하고 배지로 안내하며, 다른 PC·이전 세션의 JSON 리포트를 불러올 때 현재 진단 결과와 자동 비교하는 전환 배너(`ImportedReportBanner`), 리포트 포매터 분리(`diagnosticReportFormatter.ts`) 및 `TS-17`~`TS-18`(총 58종) 단위 테스트를 추가했습니다.
- **BSOD ↔ 타사 드라이버 자동 매칭 · 이동식 JSON 리포트 불러오기 & GPO/MDM 정책 판정 (`v0.15.0`)**: 블루스크린/크래시 로그(`.sys`/Stop 코드)와 설치된 `oem*.inf` 드라이버를 자동 대조해 의심 드라이버를 최상단에 강조 표시하고 **`BSOD 의심만`** 필터를 제공하며, 다른 PC·WinPE에서 내보낸 진단 리포트 JSON 번들(`ahbi_barofix_report_v1`)을 앱에 바로 불러와 분석하는 기능, 도메인/MDM 관리 정책 설명기(`evaluatePolicyEnvironment`) 및 `TS-15`~`TS-16`(총 54종) 단위 테스트를 추가했습니다.
- **다중 디스크 WinPE ESP 보호 · 롤백 무결성 검증 · 서랍 안전성 & 다국어 보강 (`v0.14.2`)**: 다중 GPT 디스크/WinPE USB 환경에서 OS 디스크와 동일한 ESP를 우선 선택하고 UEFI ESP 누락 및 DISM/pnputil 실패 로그를 정확히 전달하며, `.reg` 백업 크기/종료코드 검증·서비스 복원 `try/catch` 추적·오프라인 빈 롤백 차단·전체 삭제 2단계 확인·요약 뷰 영문 현지화 및 `TS-13-3`/`TS-14-5`(총 50종) 단위 테스트를 추가했습니다.
- **WinPE 부트로더 PS 5.1 구문 오류 수정 · 서랍 안전성/테마/접근성 보강 & PnP 집계 정교화 (`v0.14.1`)**: EFI/BCD 감사·재구축 스크립트의 PowerShell 5.1 변수-콜론(`$drv:\`/`$espLetter:\`) 구문 오류 7개소 교정 및 `bcdboot`/`bootsect` 독립 종료 코드 판별, 롤백/WinPE 서랍의 안전 스냅샷 조회·명시적 라이트/다크 테마·키보드 `Escape`/배경 클릭 닫기·비동기 경합 차단, 임시 분리 USB(`Code 45`)·수동 비활성(`Code 22`) 장치별 정확한 집계 전파와 `TS-14-4`(총 48종) 회귀 단위 테스트를 반영했습니다.
- **PC 환경 맞춤 오진 방지 · 자동 백업/원클릭 롤백 · WinPE EFI/BCD 재구축/드라이버 제거 & 요약 우선 뷰 (`v0.14.0`)**: 타사 백신/방화벽(`AhnLab V3`, `ALYac`, `Kaspersky` 등) 활성 시 `WinDefend`/`mpssvc` 오진 억제, 임시 분리 USB(`Code 45`)·수동 비활성(`Code 22`)·가상 어댑터 분리 집계, 일괄 복구 전 자동 `.reg`/서비스 스냅샷 백업 및 앱 내 **원클릭 롤백**(`RollbackManagerDrawer`), WinPE 오프라인 **EFI/BCD 부트로더 자동 재구축** 및 타사 `oem*.inf` 드라이버 제거(`WinpeBootDriverDrawer`), 스캔 완료 후 **요약 우선 3단 뷰 전환**과 6개 컴포넌트 모듈 분리, `TS-12`~`TS-14`(총 47종) 단위 테스트 확장을 적용했습니다.
- **오류 처리 · 자동 재부팅 직후 시작 시 "앱 오류 수집 중" 전용 팝업 창 신설 (`v0.13.0`)**: 오류 해결 후 자동 재부팅으로 컴퓨터가 시작될 때 앱 부팅 즉시 전용 팝업 창(`PostRebootCollectionModal`)을 열어 4단계 진행률(`부팅 복귀 → 안정화·후속 복구 → 앱 오류 수집 → 결과 확정`), 안정화 대기 건너뛰기, 8대 영역별 실시간 수집 상태 및 수집 이슈 건수, 백그라운드 숨기기·다시 열기, 재부팅 전·후 건강 점수/해소 건수 비교 요약과 `TS-10`(총 36종) 단위 테스트를 제공합니다.
- **재부팅 안내 모달(`REBOOT_GUIDANCE`) 로딩 오류 해결 & 복귀 세션 안전 정규화 (`v0.12.6`)**: `RebootGuidanceModal` 등 핵심 셸 모달 4종을 동적 청크 로드 실패 없는 정적 번들링으로 전환하고, 레거시·부분 저장된 `reboot_resume` 세션 배열 누락 시에도 크래시 없이 복원되도록 `normalizeRebootResumeSession()` 가드 및 `TS-09-7`(총 34종) 단위 테스트를 추가했습니다.
- **WinPE 무-PowerShell CMD 네이티브 자동 스캔 · 다중 드라이브 탐색 & 프로브 실패 가드 (`v0.12.5`)**: PowerShell 미탑재 WinPE 및 읽기 전용 매체 환경에서 자동 스캔이 즉시 종료되며 "모두 정상"으로 오인 표시되던 현상을 해결했습니다. 쓰기 가능 `X:\Windows\Temp` 실측 검증, Tauri 네이티브 `run_cmd` 커맨드, CMD 기반 `C:`–`Z:` OS 파티션 탐색, CMD 네이티브 8대 영역 오프라인 스캔(`reg load`/`wevtutil`/`DISM`/`bcdedit`), 스캔 전 부트스트랩 대기 및 프로브 실패/오선택 드라이브 경고 UI(`summarizeProbeFailures`)와 `TS-09` 단위 테스트를 추가했습니다.
- **심층 자가 점검 감사 · 런타임/보안 방어 강화 & 자동 단위 테스트 스위트 구축 (`v0.12.4`)**: Electron/Tauri `save-file` 경로 탈출 차단 및 IPC·PowerShell 입력/날짜/GUID 검증(`safePayload`) 전수 적용, `systemBootstrapper` CMD `EditionID` 파싱·`winpeDialog` 이스케이프 수정, 도메인 격리 기준선·빠른/심층(`49/92`) 프로브 게이트 정합화·동적 `$sysDrv` 지원과 함께 `TS-01`~`TS-08` 27개 단위 테스트 스위트(`npm test`)를 구축했습니다.
- **재부팅 후 부팅 경과 시간·`TrustedInstaller` 기반 가변 안정화 대기 & 즉시 건너뛰기 (`v0.12.3`)**: 재부팅 복귀 시 무조건 고정 대기하지 않고 Windows 부팅 경과 시간(`35초` 기준)과 `TrustedInstaller` 서비스 활성 여부를 측정해 `5~18초`만 자동 안정화 대기(`바로 재검증 시작` 즉시 건너뛰기 지원, 비재부팅 즉시 재검증 `2초` 대기)한 뒤 기준선을 갱신해 정확한 해결 검증을 수행합니다.
- **점검 영역 설명 최신화 · 세부 항목 펼치기 & `DISM·WMI 고속 제외` 옵션 (`v0.12.2`)**: 8대 점검 영역 카드 설명에 최신 프로브(`EFI ESP`·`BCD`·`fltMC`·`SSD` 수명·`임시 프로필`·`방화벽 프로필`·`SecureBoot/TPM` 등)를 반영하고, 영역별 **항목 보기(세부 항목 펼치기)** 아코디언과 심층 스캔 시 시간이 오래 걸리는 `DISM`·`WMI` 검사를 건너뛰는 **`DISM·WMI 고속 제외`** 토글(Live/WinPE·예상 시간 연동)을 추가했습니다.
- **심층 자가 점검 감사 · PowerShell 정규식 복원 · 오프라인 복구 27종 완성 (`v0.12.1`)**: `windowsAutoScanner.ts`·`powerShellCommands.ts`의 JS 템플릿 리터럴 내 정규식 백슬래시 누락 43개소(CPU 이름 `'s'` 유실·`Defender ExclusionPath` 패턴 예외·`powercfg /requests` 구문 오류·`BugCheck`/`fltMC`/`netsh`/전원 플랜 파싱)를 전수 수정하고, `fixWinRE`·`fixPnP`·`defenderScan`을 WinPE 오프라인 복구(27종)에 편입했으며, `scanIntelligence.ts` 방화벽/프로필 클러스터 오분류 및 `offlineHiveDiagnostics.ts` `SAM` 안전 언로드·동적 `ControlSet` 복구를 보강했습니다.
- **CPU · GPU · OS UBR · 최근 KB/복원지점 텔레메트리 & BCD/EFI/보안 심층 프로브 확대 (`v0.12.0`)**: Live 및 WinPE/오프라인 진단 요약에 CPU·GPU·`DisplayVersion`/`UBR`·최근 KB 3건·VSS 복원 지점 수를 추가하고, EFI 시스템 파티션(ESP) 여유 공간(`0x800f0922` 예방), `bcdedit` 부트 플래그, `ProfileList\*.bak` 임시 프로필, `fltMC` 미니필터, DNS/TCP Auto-Tuning, `powercfg /lastwake`·`/requests`, `PrintService`, Defender 위험 예외 경로 및 방화벽 프로필 점검을 추가해 **심층 92개 / 빠른 점검 49개** 체계를 구축했습니다.
- **하드웨어·보안 자세·신뢰성 텔레메트리 확장 & 심층 로그/NVMe/BitLocker 프로브 (`v0.11.0`)**: 메인보드·BIOS·RAM DIMM·Secure Boot·TPM 2.0·BitLocker·VBS·안정성 모니터 지수·배터리 잔여 수명 텔레메트리를 도입하고, `w32tm` 시간 동기화·`CBS.log`/`Panther\setuperr.log`·사용자 프록시·`LiveKernelReports`·`setupapi.dev.log`·NTFS Dirty 비트·SSD/NVMe `StorageReliabilityCounter`·비표준 예약 작업 및 WinPE BitLocker 잠금 경고를 추가했습니다.
- **손상 레지스트리 하이브 진단·복구 6종 확장 & 하이브 안전 백업·일괄 복구 (`v0.10.1`)**: `SYSTEM\Select`·`ControlSet`, `BootExecute`·`KnownDlls`, `.exe` 파일 연결, `IFEO` 하이재킹, `AppInit_DLLs`, `RegBack` 복원 6종과 `Winlogon` 빈 값/누락 탐지 보완, 잔여 고아 키 자동 정리·3회 검증 언로드(`Invoke-VerifiedHiveUnload`), **하이브 안전 백업** 및 **백업 후 이상 키 일괄 복구** UI를 추가했습니다.
- **오프라인 Windows 드라이브 선택 및 레지스트리 하이브 마운트 진단 신설 (`v0.10.0`)**: 고정·외장/이동식 Windows 볼륨 탐지 및 수동 드라이브 지정(`A:`–`Z:`)과 함께, 대상 볼륨의 `System32\config\{SYSTEM,SOFTWARE,SAM}` 하이브를 안전하게 임시 마운트(`reg load` -> 점검/복구 -> `[gc]::Collect()` 후 `reg unload` 검증)하여 부팅 저장소 드라이버(`storahci`/`stornvme`), `SafeBoot` 잠금, 핵심 서비스 13종 비활성(`Start=4`), `CBS\RebootPending`, `CrashControl`, `Winlogon` 셸 변조, WU/Defender/UAC 정책을 정밀 진단하고 오프라인·전용 하이브 1클릭 복구를 제공합니다.
- **Tauri 포터블 관리자 권한 판정 · 네이티브 Win32 UAC 승격 오류 수정 (`v0.9.7`)**: `LanmanServer` 서비스 중지 환경에서 `net session`이 관리자를 일반 권한으로 오탐하던 결함을 Win32 `CheckTokenMembership`/`TokenElevation`·`fltmc` 직접 검증으로 해결하고, `__COMPAT_LAYER=RunAsInvoker` 환경 변수 정리 및 `\\?\` 경로 접두사 제거 후 네이티브 `ShellExecuteW("runas")` 승격과 `systemApi`/`Footer` 실패 피드백을 보강했습니다.
- **심층 자가 점검 감사 · 동시 실행 잠금 카운터 & 안전한 ESC/업데이터 보호 (`v0.9.6`)**: 중첩 시스템 작업의 조기 잠금 해제 레이스를 `activeExecCountRef` 카운터로 해결하고, 자동 스캔·일괄 복구·커널 명령을 통합 `activeTaskLock`과 DOM `inert` 격리로 일원화해 단축키(`Ctrl+Shift+P`·`/`·`?`) 우회를 차단했습니다. 상단 창 제어(`z-[195]`)는 유지하면서 실시간 진행률 바·스캔 중지 버튼을 플로팅 카드에 추가했고, 다운로드·재부팅 모달의 `Escape` 강제 종료 방지, 무시된 버전(`isDismissed`) 업데이트 깜빡임 억제 및 오프라인 시작 후 온라인 복구 시 자동 업데이트 확인을 보강했습니다.
- **상단 깜빡임 업데이트 아이콘 트리거 · 전역 작업 잠금 및 진행 애니메이션 강화 (`v0.9.5`)**: 시작 시 자동 업데이트 팝업을 띄우지 않고 상단 우측 업데이트 아이콘이 깜빡이며 클릭 시 열리도록 개편하고, 작업 진행 중 전역 백드롭 잠금과 다중 링 회전·Shimmer 플로팅 진행 지표를 적용했습니다.
- **Windows Fix Wizard 지식베이스 동기화 강화 · 오프라인 지연 자동 재동기화 (`v0.9.4`)**: GitHub Raw 및 GitHub Pages **이중 미러 폴백**, ID 중복 제거 및 신규·갱신 변경분 추적(`+N`)을 추가하고, 앱 실행 직후 인터넷 미연결 상태에서도 시드·로컬 캐시로 즉시 동작한 뒤 `online` 이벤트·창 활성화·`15초~5분` 지수 백오프 및 네트워크 복구 도구 성공 직후 자동으로 최신 가이드를 재동기화하도록 강화했습니다.
- **WinPE · 표준 PowerShell 5.1 구문 안전성 및 예외 처리 전면 감사 (`v0.9.3`)**: WinPE 관리자 권한 판정 수정(`net session` 우회), 모든 오프라인 레지스트리 하이브(`reg load`) `try/finally` 자동 언로드 보장, PS7 연산자·`reg add .PSPath`·0나눗셈·빈 배열 구문 오류 제거, 다국어 표준 SID(`*S-1-5-32-544`/`*S-1-1-0`) 및 동적 `%SystemDrive%` 통일, WinPE 프로브 실패 은폐 차단(`chk_winpe_probe_status`), 오프라인 DISM `/ScratchDir` 격리, `$env:LOCALAPPDATA` 폴백 및 WinPE RAM·CMD·업데이터 폴백(`-ErrorAction Stop`)을 전수 보강했습니다.
- **윈도우 자동 오류 스캔 · 정밀 해결 파이프라인 감사 (`v0.9.2`)**: 네트워크 게이트웨이 프로브 PowerShell 5.1 `??` 오류 수정, `needsReboot`·클러스터 단계·182개 핸들러 정합성 일원화, `.reg` 백업 단일 인용부호 보호, WinPE/멀티부팅 대상 드라이브 전용 19종 오프라인 복구·호스트 가드 및 재검증 UI 보완을 반영했습니다.
- **자동 업데이트 로직 전면 점검 & 데스크톱 인앱 자동 설치 지원 (`v0.9.1`)**: SemVer 2.0.0 프리릴리즈·빌드 비교 및 `no-store` 캐시 우회·요청 병합, GitHub HTTPS 호스트 화이트리스트 검증, 백그라운드 타이머/모달 충돌 차단, 수동 업데이트 창 빈 상태 결함 수정, 상단 메뉴 바 **업데이트** 버튼 및 **시작 시 자동 확인** 토글 추가, Tauri 포터블 런타임 오인 수정(`detectUpdateRuntime`), Electron/Tauri `.exe` `MZ` PE 헤더 검증 기반 **자동 다운로드 및 설치**(Setup 실행/Portable 백그라운드 교체 재실행)와 `spawn_blocking` 안정화를 반영했습니다.
- **블루스크린(BSOD) 코드 점검 스캔 확장 · `.dmp` 헤더 직접 파싱 & 스톱 코드 조회 (`v0.9.0`)**: 진단 프로브를 **심층 69개 / 빠른 점검 48개**로 확장해 `CrashControl` 미니덤프 기록 설정 점검 및 `enableMinidump`(182번째 원클릭 복구), `WHEA-Logger` 하드웨어 오류 전조(`0x124`) 점검, 40종 BSOD 스톱 코드 카탈로그, Live/WinPE `BugCheck 1001`·`Kernel-Power 41` XML fallback 및 `.dmp` 96바이트 바이너리 헤더 직접 파싱, 전용 **블루스크린 코드 점검** 원클릭 프리셋과 **블루스크린 코드 조회** 인라인 검색 서랍을 추가했습니다.
- **4차 심층 코드 감사 · Electron/Tauri UAC·CMD 브리지·WinPE RAM & 로그 파이프라인 보강 (`v0.8.4`)**: Electron PowerShell `code !== 0` 실패 판정 통일, UAC 승격 취소 시 앱 강제 종료 방지 및 `WinPE` PowerShell 경로 탐색 보강, Tauri `runCmd` UTF-8 Base64·`ProcessStartInfo` 안전 실행, WinPE RAM 가속(`X:\Temp\AhBiYout_RAM`) 스토어 연동, `logService` 후속 저장 큐 및 `useSystem` 경로 이스케이프·미리보기 중복 실행 가드를 적용했습니다.
- **3차 심층 코드 감사 · 재부팅 실패 복원/Tauri·PowerShell 보강 및 종료 정리 동기화 (`v0.8.3`)**: OS 재부팅 실패 시 `reboot_resume.json` 상태 롤백으로 후속 오작동 차단, Tauri `run_powershell` 비정상 종료 코드(`!success`) 및 `restart_as_admin` WinPE/UAC 승격 검증 보강, RAM 가속 종료 임시 폴더 정리 레이스 해소, `ExtraTab` 불리언 실패 판별·전역 외부 링크 `Element` 가드·`install.bat` `Core` 방화벽 규칙 패리티를 반영했습니다.
- **2차 심층 코드 감사 · 런타임/UI 오류 수정 및 빌드 스크립트 정비 (`v0.8.2`)**: RAM 가속 실행 시 PowerShell 종료 스크립트(`-EncodedCommand`/Base64) 인용·변수 확장 오류 수정, Electron `diskpart` 폴백 정규식 버그 수정, 통합 명령 팔레트(`Ctrl+Shift+P`) `ESC` 연쇄 닫힘 방지 및 키보드 내비게이션 보강, `WizardGuideModal` 상태 초기화 결함 및 UI 배율 하한(`80%`) 일치, 삭제된 구형 스크립트 참조 정리를 완료했습니다.
- **1차 전수 코드 감사 · 기준선 매핑 완비 & PowerShell/Tauri 보강 (`v0.8.1`)**: 63개 자동 스캔 복구 키 및 181개 원클릭 도구의 도메인 기준선(`FIX_TO_DOMAINS`) 매핑을 완비하고, PowerShell/재부팅(`shutdown /r`) 종료 코드 판정 정확도·웹 미리보기 기준선 연동·Tauri 외부 링크(`&` 쿼리 문자열 포함) 브라우저 실행 안전성을 보강했으며, 전체 `docs/` 문서를 최신 기능과 동기화했습니다.
- **재부팅 후 작업 결과·해결 여부 정밀 검증 & 과거 이벤트 오진 방지 (`v0.8.0`)**: 수정 적용 시각 및 재부팅 복귀 시각(`remediation_baseline.json`) 이전의 과거 BSOD·업데이트·네트워크·앱·부팅 이벤트를 자동 제외해 오진을 차단하고, 재부팅 직후 **해결 확인 / 추가 점검 필요 / 적용 실패** 항목별 체크리스트와 **기준선 초기화** 기능을 추가했습니다.
- **Tauri 외부 웹 링크 기본 브라우저 실행 연동 (`v0.7.2`)**: Tauri 및 Electron 앱 내 푸터(CISNET, 블로그, GitHub), 모달 및 가이드의 외부 웹 링크 클릭 시 OS 기본 브라우저로 즉시 열리도록 보완했습니다.
- **재부팅 안내 모달·상단 바·배너 재열기 및 누락 핸들러 복구 (`v0.7.1`)**: `disableFastStartup`·`fixWinRE` 핸들러와 카탈로그 폴백 실행을 보강하고, 모달을 닫거나 보류한 뒤에도 상단 재부팅 바 및 진단 패널 배너에서 언제든 재부팅 안내 창을 다시 열 수 있도록 수정했습니다.
- **가이드 자동 재부팅 · Windows 1회성 자동 복귀 및 이어서 작업 완료 (`v0.7.0`)**: 재부팅이 필요한 복구 실행 시 15초 카운트다운 안내 모달을 표시하고, Windows 작업 스케줄러/`RunOnce`로 `--resume-after-reboot` 1회성 자동 실행을 등록해 재부팅 후 보류된 후속 복구(`DISM`/`SFC`)와 자동 검증 스캔을 완주합니다.
- **미사용 레거시 코드·문서 정리 및 로컬 자동 스크립트 검증 (`v0.6.6`~`v0.6.10`)**: Electron/Tauri 설치판·포터블 4종 릴리즈, `TaskDialogIndirect` 매니페스트 수정, 자동 진단 헤더 2단 분리 레이아웃 정리 및 로컬 빌드·설치 스크립트 일괄 검증을 완료했습니다.

---

### 4. 앱 그림
> *(Blogger 작성 모드에서 아래 위치에 앱 실행 스크린샷 이미지를 업로드하여 삽입하세요. HTML 편집 모드에서는 자체 SVG 대시보드 프리뷰 카드와 이미지 슬롯이 자동 표시됩니다.)*

- **추천 캡처 구성 1**: 메인 자동 오류 스캔 화면 (사전 점검 스트립 + 8개 영역 선택 + 원클릭 즉시 시작 프리셋)
- **추천 캡처 구성 2**: BSOD 스톱 코드 분석 및 근본 원인 클러스터 권장 복구 로드맵 화면
- **추천 캡처 구성 3**: GitHub Releases 실시간 자동 업데이트 알림 팝업창

---

### 5. 다운로드
- **공식 GitHub Releases 최신 설치 · 포터블 파일 다운로드**:  
  [https://github.com/AhBiYout-all/AhBi_BaroFix/releases/latest](https://github.com/AhBiYout-all/AhBi_BaroFix/releases/latest)
- **배포 파일명 (설치판 & 포터블)**:
  - Electron 설치판: `AhBi_BaroFix-Setup-v0.72.12.exe` *(Windows NSIS Unpacked Multi-File 인스톨러)*
  - Electron 포터블: `AhBi_BaroFix-Portable-v0.72.12.exe` *(무설치 단일 실행 파일)*
  - Tauri v2 설치판: `AhBi_BaroFix-Tauri-Setup-v0.72.12.exe` *(WebView2 기반 초경량 NSIS 인스톨러)*
  - Tauri v2 포터블: `AhBi_BaroFix-Tauri-Portable-v0.72.12.exe` *(WebView2 기반 초경량 단일 실행 파일)*
- **무인(자동) 설치 명령 옵션**:  
  `AhBi_BaroFix-Setup-v0.72.12.exe /S` 또는 `AhBi_BaroFix-Tauri-Setup-v0.72.12.exe /S`

---

### 6. 버전정보
- **앱 이름**: AhBi_BaroFix
- **최신 버전**: `v0.72.12` (Semantic Versioning 2.0.0)
- **배포 형태**: Windows NSIS Setup 2종 + Single-File Portable 2종 (Electron / Tauri v2)
- **자동 업데이트**: GitHub Releases API 실시간 SemVer 비교, 환경별(Setup/Portable) 자동 추천 및 데스크톱 인앱 PE 검증 자동 다운로드·설치 지원

---

### 7. 시스템 요구 사항
- **운영체제(OS)**: Windows 10 / Windows 11 (64-bit) 또는 Windows PE 10/11 복구 환경
- **실행 권한**: 관리자 권한(Administrator) 필수 (레지스트리·DISM·SFC·서비스·방화벽 제어용)
- **저장 공간**: 약 250 MB 이상의 여유 디스크 공간 (Unpacked Multi-File 설치 기준)
- **런타임**: 별도 프레임워크 추가 설치 불필요 (PowerShell / DISM / C++ 네이티브 사이드카 내장)
- **네트워크**: 오프라인/WinPE 진단·수리 완전 지원 (GitHub 자동 업데이트 및 Fix Wizard 지식베이스 동기화 시 인터넷 연결 권장)

---

### 8. 제작자 및 공식 채널 안내
- **개발자**: AhBiYout
- **저작권**: AhBiYout
- **GitHub 저장소**: [https://github.com/AhBiYout-all/AhBi_BaroFix](https://github.com/AhBiYout-all/AhBi_BaroFix) (개발자 계정: [https://github.com/AhBiYout-all](https://github.com/AhBiYout-all))
- **공식 구글 블로그**: [https://ahbiyoutvibe.blogspot.com/](https://ahbiyoutvibe.blogspot.com/)
- **소속**: [https://www.cisnet.co.kr](https://www.cisnet.co.kr)
- **소속회사**: (주)청운정보시스템

---

### 9. 전체 업데이트 (이전 기록 포함 · 기능 개선 내역)
- **v0.72.1~v0.72.11**: 심층 자가 점검 & 호환성/안정성 패치 — LPT 병렬 오탐 억제 점수 동기화, 외부 팝업 `preload.js` 격리, `Win10` 빌드 판별 보정, 한국어 `bcdedit`/`netsh`/`cmdkey`/`diskpart`/`manage-bde` 완전 파싱, Win11 24H2 `Get-CimInstance` 디스크 조회, `powercfg` 공식 GUID 통일, Tauri 장기 작업 취소 레이스/`saveFile` 매핑/`system-reboot` `1190` 자동 해제, `useSystem` 복원 지점 PowerShell 리셋 폴백 및 `::ERROR::` 원인 추출, 오프라인 `SAM` 하이브 GC 언로드 및 `captureWim`/`applyWim`/`formatPartition`/WinPE SMART CIM 폴백 적용(`TS-92`~`TS-102`, 총 269종)
- **v0.72.0**: LPT 무거운 도메인 선행 병렬 스케줄링·타임아웃 가드·교차 오탐 억제(`Auto-Guard`), 182종 카탈로그 다중 토큰 검색·5종 안전 프리셋·상황별 추천, 장기 작업 무응답 감지·8분류 오프라인 안전 복구 가이드(`TS-91`)
- **v0.69.0~v0.71.1**: 재부팅 후 동일 오류 재검출 시 캐시 오진 차단·재발 횟수 영속화·2회 이상 재발 무한 루프 차단(`RECURRENCE_THRESHOLD = 2`)·고급 진단 분석 자동 전환·`PostRebootRecurrencePanel` 차단 해제 UI 및 고객/엔지니어 요약 리포트(`TS-87`~`TS-90`)
- **v0.67.0~v0.68.2**: 장기 복구 타임아웃 확대(`SFC` 2시간/`DISM` 3시간/`마스터 복구` 4시간), `Fix Wizard` 수집 이력 모달(필터·CSV/JSON 내보내기), 일괄 복구 순서 고정, `powerSaveBlocker` 절전 방지 및 완료 후 자동 재검사, `windowsAutoScanner.ts` 모듈 분할, Tauri/인쇄/수신함 안정화(`TS-82`~`TS-86`)
- **v0.65.0~v0.66.1**: `수신함 · 인쇄` `customerPhone` 서버 검색·스트리밍 인코딩·장기 작업 전역 잠금, 상단 바 외부 64비트 `Sysnative\cmd.exe` `SFC`/`DISM` 실행기, 182개 원클릭 복구 카탈로그 전수 정밀 점검(PS 5.1 비호환 제거·13종 복원·WinPE 배지 일치)(`TS-78`~`TS-81`)
- **v0.41.0~v0.64.0**: 수동 오탐지 예외 관리·`Auto-Guard` 요약·전역 원클릭 대체 복구 알림(`0x80070005`·`Error 740`), `DISM·WMI 고속 제외`, 18종 확장 Windows 로그(`SrtTrail`·`Setup.evtx` 등 심층 110개), 상단 `복원 지점` 버튼·4상태 검증 감사·레지스트리 상태 지문 캐시, 경량 HTTP `수신함 · 인쇄`·커스텀 A4/80mm 출력 템플릿·파일명 규칙, 부품 S/N 자동 추출, Windows Home(`Core`) 호환 모드·대체 레지스트리 우회(`TS-52`~`TS-77`, 총 202종)
- **v0.40.0**: 가정·사무용 고오탐지 예외 자동 등록 엔진(`autoRegisterFalsePositiveExceptions`) 및 규칙 확장(44종 → 50종: Defender 정의 지연·48시간 NDIS 경고·오프라인 하이브 CrashControl/TdrDelay·가정용 wscsvc/DNS 캐시 지연), `RealTime=false` 근거 기반 `Auto-Guard`, 관리 서랍 토글/`자동 등록됨` 배지/비우기 및 `TS-51`(총 134종) 단위 테스트 확장
- **v0.39.1**: 심층 자가 점검 감사 패치 — 실패 진단 원시 오류 격리 및 단일 자리 Win32 코드(`Error 5`/`2`/`3`) 추출, 서버 백업 복원 인덱스 중복 제거·리비전 우선 병합·이동 샤드 정리, 백업 카드 오류 알림·클램핑·`Escape` 취소, 설정 모달 재오픈/이벤트 동기화·오류 배너 아이콘·타이머 정리·보증 기간 클램핑, Base64 패딩 보정 및 `TS-50`(총 131종) 단위 테스트 확장
- **v0.39.0**: 가정·사무용 고(高)오탐지 자동 필터링 확장(35종 → 44종: CBS/Panther 로그, 이벤트 급증, 일시적 BITS, Hosts, WinHTTP 프록시, NlaSvc, 유휴 msiexec, 가정용 VSS/단발성 드라이버 경고), 연관 실제 오류·용량 부족·`critical` 등급 동반 시 자동 유지 보호(`Auto-Guard`), UI 배지·4종 리포트(CSV `GUARDED`) 연동 및 `TS-49`(총 128종) 단위 테스트 확장
- **v0.38.0**: 전역 설정 모달(`SettingsModal`, 헤더·`Ctrl+Shift+P` 진입) 및 공용 매장 도장·담당자 사인 이미지 업로드/미리보기 컴포넌트(드래그 앤 드롭·PNG/JPG/WebP 검증·자동 압축·확대 `Escape`·A4 서명란 미리보기·출고 검수서 실시간 동기화) 신설 및 `TS-48`(총 125종) 단위 테스트 확장
- **v0.37.0**: 해결 실패 원인 판별 · 판단 근거 엔진(실제 `exitCode`/`stderr`/`stdout`/반복 실패 수집 기반 명령어 오류 vs 환경·권한 차단 vs 다른 해결 방법 권장 4단계 분류 및 원클릭 대체 복구 추천) 및 `TS-47`(총 123종) 단위 테스트 확장
- **v0.36.0**: **설치형(Install) 전용** 보고서 수신 서버 자료 보호 백업·복원 엔진(`.ahbibak.gz` 단일 압축 번들 · SHA-256 상수 시간 검증 · 공유 키 해시 제외 · 자동/수동 백업 · 외부 저장/복원 · 복원 전 안전 백업 `pre_restore` · 안전 병합/전체 교체 · 인라인 2단계 확인) 및 `TS-46`(총 120종) 단위 테스트 확장
- **v0.35.0**: 출고 검수서 매장 도장·담당자 사인 사진 입력/보안 검증 및 A4 인쇄 출력, 매장 맞춤 문서번호·주문번호 규칙 설정 모달, 저장장치 구성·OS 설치 디스크 표시에서 담당자용 USB 장치 자동 제외 및 `TS-45`(총 118종) 단위 테스트 확장
- **v0.34.0**: 일반 가정·사무용 무영향 Windows 오류 35종 엄선 제외 분류(`가정·사무용 권장` 33종 / `가정용 전용` 35종), 전용 관리 서랍·요약/상세 필터·원클릭 무시 이동·4종 리포트 반영 및 `TS-44`(총 114종) 단위 테스트 확장
- **v0.33.2**: 심층 자가 점검 감사 기반 Tier 3 VBS WMI 따옴표 안전 순회·4중 훅 정리, 원자적 `.tmp` 삭제·서버 설정 검증 및 실행 중 포트 실시간 재바인딩, `ServerSyncModal` 재오픈 동기화·`Escape` 접근성·재부팅 완료 유예 및 `TS-43`(총 111종) 단위 테스트 확장
- **v0.33.1**: Windows 업데이트 재부팅 후 SID 작업 스케줄러(`PT6S`)·`schtasks.exe /RL HIGHEST`·UTF-16LE 시작프로그램 VBScript 보조 훅 다중 등록·`shutdown 1190` 타이머 해제 및 재부팅/스캔/복구/수집 단계별 진행 레일·`TS-42`(총 108종) 단위 테스트 확장
- **v0.33.0**: 출고 검수서·자동 진단 보고서 LAN 서버 전송(IP 설정·세션 공유 키·오프라인 대기열), **설치형(Setup) 전용** `서버 수신함`(월별 분할 `.json.gz`·SHA-256 중복 차단·원자적 쓰기·`scrypt` 인증·CSV 내보내기) 및 `TS-41`(총 105종) 단위 테스트 확장
- **v0.32.0**: 출고 검수 보고서 Electron 네이티브 `printToPDF`(`javascript: false` 샌드박스 창) A4 PDF 즉시 내보내기, 웹/Tauri 안전 인쇄 폴백, `sandbox=""` 미리보기 모달, A4 인쇄 CSS 및 `TS-40`(총 103종) 단위 테스트 확장
- **v0.31.0**: 출고 검수 체크리스트 12개 항목 개별 제외·복원(최종 판정·일괄 처리·A4/TXT 자동 생략, 기본 제외 저장·프리셋 연동) 및 `TS-39`(총 101종) 단위 테스트 확장
- **v0.30.0**: 출고 검수 특이사항 · 무상 보증/A/S 안내 문구(1,000자) 기본 문구 저장·재사용 상용구(항목별 15개) 관리 및 `TS-38`(총 99종) 단위 테스트 확장
- **v0.29.0**: 출고 검수 체크리스트 12개 전 항목 한/영 자주 쓰는 메모 프리셋 5종(드롭다운+`<datalist>` 자동완성), 수동 메모/`fail` 보호 기반 `빈 메모 대표값 채우기` 및 `TS-37`(총 97종) 단위 테스트 확장
- **v0.28.0**: 출고 검수 체크리스트 내장 프리셋 6종·사용자 맞춤 프리셋 저장/삭제, `정상`/`해당없음`/`불량`/`대기` 다중 상태 일괄 변경 및 `TS-36`(총 95종) 단위 테스트 확장
- **v0.27.0**: 다중 저장장치(NVMe/SATA/HDD) 자동 감지 및 `Windows 설치됨` OS 디스크 우선 정렬·별도 분리 표기(UI·A4/TXT) 및 `TS-35`(총 93종) 단위 테스트 확장
- **v0.26.0**: PC 판매점 전용 `출고 검수서` 탭 신설(자동 스캔 사양·점수 기입, 매장/고객 정보, 12개 체크리스트, 최종 출고 판정, A4 확인서 인쇄) 및 `TS-34`(총 91종) 단위 테스트 확장
- **v0.25.0**: 12종 다중 교차 PC 환경 관계 판정 엔진(`evaluateEnvironmentRelationships`·환경 위험 등급) 및 요약 뷰·MD/HTML/쉬운 요약 반영·`TS-33`(총 89종) 단위 테스트 확장
- **v0.24.0**: 진단 결과 원클릭 인쇄·쉬운 요약(`.txt`) 저장, `DiagnosticHeaderToolbar`·`DiagnosticStabilizeCard` 안전 분리 및 `TS-32`(총 87종) 단위 테스트 확장
- **v0.23.0**: 상단 `간단` / `전문가` 모드 전환 토글 신설(최초 실행 `간단` 모드 기본) 및 `TS-31`(총 85종) 단위 테스트 확장
- **v0.22.0**: `offlineHiveReportFormatter.ts`·`DiagnosticScanProgressPanel.tsx` 분리, 오프라인 하이브 검색·상태 필터·이상 항목만 보기 토글, 정책 잠금 수동 해제 선택형 사유 메모(200자·전 리포트 반영) 및 `TS-29`~`TS-30`(총 83종) 단위 테스트 확장
- **v0.21.0**: `DiagnosticPreFlightBar`·`DiagnosticVerificationSummary` 분리 경량화, `DiagnosticPolicyOverrideDrawer`(필터·검색·CSV·2단계 비우기) 및 불러온 JSON 리포트 `policyOverrides` 연동, 오프라인 하이브 CSV/HTML 내보내기·이력 개별 삭제/2단계 비우기 및 `TS-27`~`TS-28`(총 79종) 단위 테스트 확장
- **v0.20.0**: 오프라인 하이브 진단 JSON 불러오기·기준선 비교/원본 전환, 정책 잠금 수동 해제 감사 이력 저장 및 MD/HTML/CSV/JSON 리포트 표기, `DiagnosticRecoveryTab`·`DiagnosticCommandPreviewModal` 안전 분리 및 `TS-25`~`TS-26`(총 75종) 단위 테스트 확장
- **v0.19.0**: 오프라인 하이브 진단 이력 저장·이전 점검 비교 Diff·Markdown/JSON 내보내기, 2단계 확인 기반 정책 잠금 개별 수동 해제(기본 제외 유지), `DiagnosticScopeConfigSection` 안전 분리 및 `TS-23`~`TS-24`(총 71종) 단위 테스트 확장
- **v0.18.0**: 백업된 타사 `oem*.inf` 드라이버 앱 내 이력 저장 및 원클릭 복원(Live/WinPE), 요약 뷰 조직 정책 배지, 엑셀 호환 CSV 리포트 내보내기(수식 인젝션 차단), `DiagnosticPresetsBar` 안전 분리 및 `TS-21`~`TS-22`(총 67종) 단위 테스트 확장
- **v0.17.0**: 타사 `oem*.inf` 삭제 전 자동 백업(실패 시 삭제 중단)·의심 전체 선택·일괄 제거 UI, Intune/MDM·Entra ID(Azure AD) 감지 및 오프라인 하이브 정책 연동 안내, `bsodStopCodeCatalog.ts`/`previewProbeCatalog.ts` 안전 분리 및 `TS-19`~`TS-20`(총 63종) 단위 테스트 확장
- **v0.16.0**: 도메인/GPO/MDM 정책 잠금 실측 연동 및 일괄 복구 자동 제외, 불러온 JSON 리포트 ↔ 현재 상태 자동 비교 배너(`ImportedReportBanner`), 리포트 포매터 안전 분리(`diagnosticReportFormatter.ts`) 및 `TS-17`~`TS-18`(총 58종) 단위 테스트 확장
- **v0.15.0**: BSOD/크래시 로그 ↔ 타사 `oem*.inf` 드라이버 자동 매칭·상단 강조·`BSOD 의심만` 필터, 이동식 JSON 진단 번들(`ahbi_barofix_report_v1`) 내보내기/불러오기, 도메인/GPO/MDM 관리 정책 판정기 및 `TS-15`~`TS-16`(총 54종) 단위 테스트 확장
- **v0.14.2**: 다중 디스크 WinPE OS-ESP 우선 매칭 및 UEFI/드라이버 실제 오류 로그 전달, `.reg` 백업 크기/종료코드 검증·서비스 복원 `try/catch` 추적·실패/오프라인 빈 롤백 차단·전체 삭제 2단계 확인, `Promise.allSettled`/영문 현지화 보강 및 `TS-13-3`/`TS-14-5`(총 50종) 단위 테스트 추가
- **v0.14.1**: WinPE EFI/BCD PowerShell 5.1 변수-콜론 구문 오류 7개소 및 `bcdboot`/`bootsect` 종료 코드 판별 수정, 롤백/WinPE 서랍 안전 저장소·`isLight` 테마·`role="dialog"`·`Escape`/비동기 가드 보강, 임시 USB/사용중지 PnP 장치별 실제 집계 전파 및 `TS-14-4`(총 48종) 단위 테스트 추가
- **v0.14.0**: PC 환경 맞춤 오진 방지(타사 백신/방화벽·임시 USB `Code 45`·가상 어댑터 분리), 일괄 복구 전 자동 `.reg`/서비스 백업 및 앱 내 **원클릭 롤백**, WinPE **EFI/BCD 부트로더 자동 재구축** 및 타사 `oem*.inf` 드라이버 제거, **요약 우선 3단 뷰 전환**·진단 패널 모듈 분리 및 `TS-12`~`TS-14`(총 47종) 단위 테스트 확장
- **v0.13.0**: 오류 처리 후 자동 재부팅 시작 시 **"앱 오류 수집 중" 전용 팝업 창(`POST_REBOOT_COLLECTION`)** 신설(부팅 동기 감지, 실시간 4단계 진행률·8대 영역 수집 현황, 대기 건너뛰기, 백그라운드 숨기기/다시 열기, 전·후 비교 요약 및 `TS-10` 포함 36종 단위 테스트)
- **v0.12.6**: `모달 모듈 로딩 중 오류 발생: REBOOT_GUIDANCE` 해결(핵심 셸 모달 4종 정적 번들 전환으로 동적 청크 로드 오류 차단, `normalizeRebootResumeSession` 복귀 세션 안전화 및 `TS-09-7` 포함 34종 단위 테스트)
- **v0.12.5**: WinPE 자동 스캔 즉시 종료/거짓 정상 표시 수정(쓰기 가능 RAMDisk Temp 실측, Tauri 네이티브 `run_cmd` 커맨드, CMD 다중 OS 드라이브 탐색, PowerShell 미탑재 WinPE용 8대 영역 CMD 오프라인 스캔 엔진, 부트스트랩 선대기·프로브 실패/미존재 드라이브 경고 표출 및 `TS-09` 단위 테스트 완비)
- **v0.12.4**: 심층 자가 점검 감사 기반 Electron/Tauri `save-file` 경로 탈출 차단 및 `clean_win_path` 보강, IPC·PowerShell 입력/날짜/GUID 검증(`safePayload`) 전수 적용, CMD `EditionID` 정규식·`winpeDialog` HTML 안전성 수정, 도메인 격리 기준선(`maxIso`)·빠른/심층 프로브 게이트·동적 `$sysDrv` 정합화 및 `TS-01`~`TS-08` 27개 단위 테스트(`npm test`) 구축
- **v0.12.3**: 재부팅 복귀 후 Windows 부팅 경과 시간(`LastBootUpTime`)·`TrustedInstaller` 활성 여부 기반 `5~18초` 가변 안정화 대기 카운트다운, **바로 재검증 시작** 즉시 건너뛰기 UI, 안정화 완료 기준선 재설정 및 비재부팅 즉시 재검증 `2초` 반영 대기 추가
- **v0.12.2**: 8대 점검 영역 카드 설명 최신화, 영역별 세부 점검 목록 **항목 보기/펼치기** 아코디언 및 심층 스캔용 **`DISM·WMI 고속 제외`** 토글(Live/WinPE 실행·예상 시간 연동) 추가
- **v0.12.1**: 심층 자가 점검 감사 기반 PowerShell 5.1 정규식 백슬래시 누락 43개소(CPU 이름 `'s'` 유실·`Defender ExclusionPath`·`powercfg /requests`·전원 플랜 파싱 등) 전수 수정, WinPE 오프라인 복구 27종 완성(`fixWinRE`·`fixPnP`·`defenderScan` 추가), `scanIntelligence.ts` 클러스터 오분류 해소, `SAM` 하이브 검증 언로드·동적 `ControlSet` 보강 및 공식 문서/버전 일원화
- **v0.12.0**: 심층 92개 / 빠른 점검 49개 프로브 완성(CPU·GPU·`DisplayVersion`/`UBR`·최근 KB·VSS 복원지점 텔레메트리 확장, EFI ESP 여유 공간·`bcdedit`·`ProfileList\*.bak`·`fltMC` 미니필터·TCP Auto-Tuning·`powercfg /lastwake`/`/requests`·`PrintService`·Defender 예외/방화벽 프로필 및 WinPE 오프라인 확장)
- **v0.11.0**: 하드웨어·보안·신뢰성 텔레메트리(메인보드/BIOS/RAM/Secure Boot/TPM/BitLocker/VBS/안정성 지수/배터리 수명) 및 심층 로그(`w32tm`/`CBS.log`/`LiveKernelReports`/`setupapi.dev.log`), NTFS Dirty 비트, SSD/NVMe Wear·온도, WinPE BitLocker 잠금 탐지 추가(심층 81개 / 빠른 점검 49개)
- **v0.10.1**: `SYSTEM\Select`·`BootExecute`·`.exe` 연결·`IFEO`·`AppInit_DLLs`·`RegBack` 복구 6종 추가, `Winlogon` 누락 탐지 수정, 고아 키 정리·3회 검증 언로드, 하이브 안전 백업 및 백업 후 일괄 복구 UI 구현
- **v0.10.0**: 오프라인 Windows 드라이브 선택 및 레지스트리 하이브 마운트 진단 기능 신설(외장/이동식·수동 드라이브 지정, `SYSTEM`/`SOFTWARE`/`SAM` 임시 마운트 정밀 감사 UI 및 부팅 드라이버·`SafeBoot`·13종 서비스·`Winlogon`·정책 자동 스캔/오프라인 하이브 1클릭 복구)
- **v0.9.7**: Tauri 포터블 관리자 권한 획득 실패 수정(Win32 `CheckTokenMembership`/`TokenElevation`·`fltmc` 권한 판별 전환, `__COMPAT_LAYER` 정리 및 네이티브 `ShellExecuteW("runas")` 승격, `systemApi` 잘못된 폴백 종료 방지·`Footer` 안내 및 Electron `-ErrorAction Stop` 동기화)
- **v0.9.6**: 심층 자가 점검 감사 및 오류 수정(`activeExecCountRef` 동시 실행 카운터, 통합 `activeTaskLock` + `inert` 단축키 우회 차단, 상단 창 제어 `z-[195]` 유지, 실시간 진행 바·스캔 중지 버튼, 다운로드/재부팅 모달 `ESC` 보호, 무시된 업데이트 깜빡임 억제 및 `online` 복구 재조회)
- **v0.9.5**: 상단 우측 깜빡이는 업데이트 아이콘 클릭 트리거 개편, 작업 중 중복 실행 방지 전역 백드롭 잠금 및 다중 링·Shimmer 진행 애니메이션 강화
- **v0.9.4**: Windows Fix Wizard 지식베이스 동기화 강화 및 실행 직후 오프라인 지연 자동 재동기화(GitHub Raw/Pages 이중 미러 폴백, ID 중복 제거·변경분 추적, `15초~5분` 지수 백오프·`online`/포커스·네트워크 복구 도구 완료 후 자동 재시도 및 섹션 헤더 동기화 UI 보강)
- **v0.9.3**: WinPE 및 표준 PowerShell 5.1 전체 스크립트 구문 안전성·예외 처리 감사(WinPE 관리자 판별 수정, 오프라인 하이브 `finally reg unload` 보장, PS7·`.PSPath`·빈 배열 제거, 표준 SID·동적 `%SystemDrive%`·ASCII Hosts, WinPE 프로브 오류 표출·DISM `/ScratchDir`·`LOCALAPPDATA` 가드 및 RAM/CMD/업데이터 폴백 보강)
- **v0.9.2**: 윈도우 자동 오류 스캔 & 정밀 해결 전체 파이프라인 검증·보강(네트워크 프로브 PowerShell 5.1 `??` 오류 수정, `needsReboot`·클러스터 단계 기준 통일, `enableMinidump` 핸들러 182/182 완비, `fixNightLight`/`fixRecycleBin` `$` 이스케이프 및 `.reg` 백업 단일 인용부호 보호, WinPE/멀티부팅 대상 드라이브 전용 19종 오프라인 복구 라우팅·호스트 보호 가드, 개별 영역 재스캔·일괄 실패 검증 UI 보완)
- **v0.9.1**: 자동 업데이트 로직 전수 점검 및 보강(SemVer 2.0.0·캐시 우회·HTTPS 화이트리스트, 수동 열기 빈 모달 수정, 상단 바 업데이트 버튼·자동 확인 토글, Tauri 포터블 런타임 감지 수정, Electron/Tauri `.exe` `MZ` PE 검증 인앱 자동 다운로드 및 Setup/Portable 교체 설치 지원)
- **v0.9.0**: 블루스크린(BSOD) 코드 점검 스캔 확장(심층 69/빠른 48 프로브), 40종 BSOD 스톱 코드 카탈로그, Live/WinPE `.dmp` 미니덤프 헤더 직접 파싱·`BugCheck 1001`/`Kernel-Power 41` XML fallback, `CrashControl` 기록 점검/`enableMinidump`(182개 도구), `WHEA-Logger` 하드웨어 오류 전조 점검, 전용 스캔 프리셋 및 인라인 코드 조회 서랍 추가
- **v0.8.4**: 4차 심층 감사 기반 Electron `executePowerShell` 종료 코드 판정 통일, Electron/Tauri UAC 승격 취소 시 종료 방지 및 WinPE PowerShell 탐색 보강, Tauri `runCmd` UTF-8 Base64·`ProcessStartInfo` 안전 실행, `Footer` WinPE RAM 경로 연동, `logService` 후속 플러시 예약, `useSystem` 경로 이스케이프 및 미리보기 모달 실행 가드 추가
- **v0.8.3**: 3차 심층 감사 기반 재부팅 실패 시 복귀 세션 상태 롤백, Tauri `run_powershell` 종료 코드·`restart_as_admin` UAC 승격·`--tab` 인자 안전성 보강, RAM 가속 종료 정리 동기화, `ExtraTab`·`ModalRenderer`·`Ctrl+Wheel` 상한 수정 및 `install.bat` Core 방화벽 규칙 정렬
- **v0.8.2**: 2차 심층 감사 기반 RAM 가속 복사 종료 스크립트(`-EncodedCommand`/Base64)·Electron `diskpart` 폴백 정규식·`QuickModalLauncher` 포커스/ESC 전파·`WizardGuideModal` 재렌더 초기화·UI 배율 하한(`80%`) 오류 수정 및 삭제된 구형 GitHub 스크립트 참조·문서 일괄 정리
- **v0.8.1**: 전수 코드 감사 기반 도메인 기준선(`FIX_TO_DOMAINS`) 전 복구 키 완비, `run_powershell`·`shutdown /r` 종료 코드 오류 판별 및 `RebootToast` 실패 복구 보완, Tauri 외부 URL(`&` 쿼리 포함) 기본 브라우저 안전 실행 개선, 전체 `docs/` 최신화
- **v0.8.0**: 수정 기준선 서비스(`remediationBaselineService.ts`, `%LOCALAPPDATA%\AhBiYout\remediation_baseline.json`) 신설로 수정 전 과거 이벤트 오진 자동 차단, 재부팅 후 **해결 확인 / 추가 점검 필요 / 적용 실패** 항목별 정밀 감사 UI 및 **기준선 초기화** 기능 추가
- **v0.7.2**: Tauri 및 Electron 데스크톱 앱 내 외부 웹 링크(`http://`, `https://`, `mailto:`) 기본 브라우저 실행 연동(`open_external_url` 및 전역 클릭 가로채기)
- **v0.7.1**: `disableFastStartup`·`fixWinRE` 누락 핸들러 및 카탈로그 폴백 보강, 재부팅 안내 모달·상단 바·진단 배너 재열기 경로 전면 복구 및 `needsReboot` 기준 통일
- **v0.7.0**: 재부팅 필요 오류 자동 감지 및 15초 카운트다운 안내 모달(`REBOOT_GUIDANCE`), Windows 작업 스케줄러/`RunOnce` 1회성 `--resume-after-reboot` 자동 복귀, `pending.xml` 해제 후 재부팅 뒤 `DISM`/`SFC` 이어서 실행 및 자동 검증 스캔 구현
- **v0.6.10**: 미사용 레거시 오버레이·구형 모달·다중 모듈 분기 코드 및 오래된 문서 참조 제거, `build.bat`·`build.ps1`·`build_release.bat`·`build_web.bat`·`install.bat`·`sync_version.js` 오류 수정 및 로컬 자동화 스크립트 일괄 검증
- **v0.6.9**: 자동 오류 스캔 헤더 제목·툴바 2단 분리로 세로 압착 현상 해소, 메인 컨테이너 여백 축소 및 전체 탭·프리셋·푸터 반응형 줄바꿈 레이아웃 정리
- **v0.6.8**: Tauri v2 Windows 매니페스트에 `Microsoft.Windows.Common-Controls` v6.0.0.0 의존성 및 `PerMonitorV2` DPI 설정을 반영해 `TaskDialogIndirect` 시작 지점 오류 해결
- **v0.6.7**: Electron 단일 포터블(`AhBi_BaroFix-Portable-v0.6.7.exe`) 및 Tauri v2 초경량 포터블(`AhBi_BaroFix-Tauri-Portable-v0.6.7.exe`) 생성·릴리즈 파이프라인과 포터블 런타임 우선 업데이트 지원 추가
- **v0.6.6**: Electron 앱 상단 우측 최소화·최대화/복원·닫기 창 제어 버튼 복구, Tauri v2 데스크톱 런타임 및 Windows NSIS 인스톨러(`AhBi_BaroFix-Tauri-Setup-v0.6.6.exe`) 빌드·릴리즈 파이프라인 추가
- **v0.6.5**: 구 메뉴 왼쪽 슬라이더 트리 메뉴 및 상단 전환 토글 완전 제거, 단일 메인 작업 영역으로 UI 레이아웃 정돈
- **v0.6.4**: GitHub Actions 릴리즈 상태 확인 안정화 및 NSIS 인스톨러 매크로(`customInit`) 컴파일 무결성 강화
- **v0.6.3**: GitHub Actions Node.js 24 네이티브 액션 전환(`checkout@v5`, `setup-node@v5`) 및 `main` 푸시 시 미게시 버전 자동 인스톨러 릴리즈 트리거 연동
- **v0.6.2**: 구글 블로거(`GOOGLE_BLOG_POST.md`) 및 GitHub(`GITHUB_GUIDE.md`) 공식 배포 문서 생성, 문서 인덱스·사용자 가이드(`v0.6.2`) 최신화 및 SemVer 버전 동기화 대상 확장
- **v0.6.1**: GitHub Releases 실시간 자동 업데이트 알림 팝업(업데이트 버튼·GitHub 경로·버전 비교) 통합, GitHub Actions Windows 전용(Node 22/24) 인스톨러 단일 릴리즈 파이프라인 구축, Unpacked Multi-File 설치 구조 전환, 기존 설치 시 삭제/덮어쓰기 선택 및 `/S` 무인 설치 지원, 방화벽 기본·버전별 앱 규칙 조용한 사전 등록
- **v0.6.0**: 스캔 전 권한·환경·엔진 사전 점검 스트립 추가, WinPE/멀티부팅 대상 OS 드라이브 선택기 및 볼륨 재탐색 기능 구현, 앱 실행 시 빠른 점검 자동 시작 옵션, 동적 예상 소요 시간 산출, 원클릭 즉시 시작 프리셋 3종, 병렬 진행 영역 실시간 상태 및 경과 시간 모니터 추가
- **v0.5.0**: 정밀 진단 프로브 67개(빠른 점검 47개) 확장, 제한 동시성 병렬 워커 스캔 및 WinPE 오프라인 OS 자동 분기 구현, 실행 전 명령 미리보기·자동 `.reg` 백업·실패 대처 가이드 및 HTML 인쇄 리포트 추가, 통합 명령 팔레트(`Ctrl+Shift+P`) 고도화
- **v0.4.0**: 점검 대상 영역 4개→8개 세분화, 한글/터치 입력기(IME) 프로브 추가, 영역 전체 선택/해제 제어 및 스캔 프로필·근본 원인 클러스터 연동 강화
- **v0.3.0**: 정밀 진단 프로브 60개 확장, 연관 오류 근본 원인 클러스터 상관분석 및 3단계 우선순위 안전 일괄 복구 구현, 이전 스캔 대비 상태 변화 추적(Diff) 및 사용자 스캔 프로필 저장 기능 추가
- **v0.2.0**: `Windows Fix Wizard` 공개 지식베이스(217+건) 실시간 동기화 및 3계층 오프라인 캐시 구축, 읽기 전용 안전 해결 모달 및 자동 스캔·증상 마법사·전체 검색 뷰 통합 연동
- **v0.1.0**: Windows 자동 스캔 시 블루스크린(BSOD) BugCheck 스톱 코드 및 Minidump 정밀 분석 추가, BSOD 전용 진단 뷰 및 원클릭 해결 자동 매핑 구현
- **v0.0.0**: AhBi_BaroFix 초기 클린 릴리즈(상단 헤더 간소화, 51개 프로브 Windows 자동 진단 및 원클릭 복구 스위트 기반 구축)

---

### 10. 추천 태그
`AhBi_BaroFix,AhBiYout,CISNET,청운정보시스템,윈도우오류수정,블루스크린해결,WindowsRepair,WinPE,BSOD,시스템최적화,원클릭복구,자동진단,Windows11,Windows10,업데이트오류,네트워크복구,PC관리,GitHub`

---

## 2️⃣ [HTML 편집 모드]

> 구글 블로거 글쓰기 화면 상단 좌측의 **연필 아이콘 ➔ HTML 보기**로 전환한 뒤 아래 코드를 전체 복사하여 붙여넣기 하세요.  
> **제목 입력란**에는 `[공식 배포] AhBi_BaroFix v0.72.12 - Windows 자동 오류 진단 및 182개 원클릭 복구 스위트` 를 입력하세요.

```html
<div style="font-family:'Pretendard','Malgun Gothic',-apple-system,BlinkMacSystemFont,sans-serif;max-width:860px;margin:0 auto;color:#1e293b;line-height:1.75;font-size:15px;">

  <!-- 1. 제목 배너 -->
  <div style="background:linear-gradient(135deg,#0f172a 0%,#1e1b4b 55%,#312e81 100%);color:#f8fafc;padding:28px 26px;border-radius:16px;margin-bottom:24px;box-shadow:0 12px 30px rgba(15,23,42,0.18);">
    <div style="display:inline-block;background:rgba(99,102,241,0.28);border:1px solid rgba(129,140,248,0.45);color:#c7d2fe;font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;letter-spacing:0.6px;margin-bottom:10px;">
      OFFICIAL RELEASE · v0.72.12
    </div>
    <h1 style="margin:0 0 8px 0;font-size:24px;line-height:1.35;color:#ffffff;font-weight:800;">
      AhBi_BaroFix v0.72.12 — Windows 자동 오류 진단 &amp; 182개 원클릭 복구 스위트
    </h1>
    <p style="margin:0;color:#cbd5e1;font-size:14px;">
      Windows 10/11 실시간 환경과 WinPE · 멀티부팅 오프라인 환경까지 완벽 지원하는 통합 진단 및 자동 복구 도구
    </p>
  </div>

  <!-- 2. 본문 -->
  <h2 style="font-size:19px;color:#0f172a;border-left:4px solid #4f46e5;padding-left:12px;margin:26px 0 12px 0;">
    1. 프로그램 소개 (Overview)
  </h2>
  <p style="margin:0 0 12px 0;">
    <strong>AhBi_BaroFix</strong>는 Windows 사용 중 빈번하게 발생하는 <strong>블루스크린(BSOD)</strong>, <strong>Windows Update 실패(0x800...)</strong>, <strong>응용프로그램 응답 없음</strong>, <strong>네트워크·DNS 장애</strong>, <strong>탐색기 및 셸 충돌</strong>을 자동으로 정밀 진단하고 <strong>182개 검증된 원클릭 복구 도구</strong>로 즉시 해결해 주는 Windows 전용 시스템 복구 스위트입니다.
  </p>
  <p style="margin:0 0 18px 0;">
    일반 부팅 상태뿐 아니라 <strong>WinPE 응급 복구 환경 및 멀티부팅 보조 OS 드라이브</strong>까지 자동으로 식별해 오프라인 DISM/이벤트 로그 진단을 수행하며, 명령어 미리보기 및 레지스트리 자동 <code>.reg</code> 백업을 통해 안전하게 복구할 수 있습니다.
  </p>

  <!-- 3. 업데이트 (최신 하이라이트) -->
  <h2 style="font-size:19px;color:#0f172a;border-left:4px solid #4f46e5;padding-left:12px;margin:26px 0 12px 0;">
    2. 최신 업데이트 핵심 요약 (v0.72.12)
  </h2>
  <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:18px 20px;margin-bottom:20px;">
    <ul style="margin:0;padding-left:20px;">
      <li style="margin-bottom:8px;"><strong>심층 자가 점검 &amp; Tauri/Electron · Win11 24H2 · 한글 CLI 완전 호환 패치 (v0.72.1~v0.72.11)</strong>: Win11 24H2 <code>Get-CimInstance</code> 디스크 조회, 한/영 <code>bcdedit</code>·<code>netsh</code>·<code>cmdkey</code>·<code>diskpart</code>·<code>manage-bde</code> 파싱, <code>powercfg</code> 공식 GUID 통일, Tauri <code>system-reboot</code> <code>1190</code> 충돌 자동 해제, <code>useSystem</code> 복원 지점 PowerShell 리셋 폴백/<code>::ERROR::</code> 원인 추출, 오프라인 <code>SAM</code> GC 언로드 및 Storage CIM 폴백을 반영했습니다(<code>TS-92</code>~<code>TS-102</code>, 총 269종).</li>
      <li style="margin-bottom:8px;"><strong>LPT 병렬 스캔 가속 · 182종 카탈로그 다중 토큰 검색/5종 안전 프리셋 · 장기/오프라인 예외 가이드 (v0.72.0)</strong>: 무거운 도메인 선행 병렬 스케줄링·타임아웃 가드·교차 오탐 억제, 한/영 동의어·오류 코드 검색 및 상황별 추천 카드, 장기 작업 무응답 감지·8분류 오프라인 안전 복구 가이드를 신설했습니다(<code>TS-91</code>).</li>
      <li style="margin-bottom:8px;"><strong>다중 재부팅 루프 차단 · 고급 진단 자동 전환 &amp; 재발 리포트 패널 (v0.69.0~v0.71.1)</strong>: 재부팅 후 동일 오류 재검출 시 캐시 오진 차단, 2회 이상 재발 루프 가드, 미시도 대안 에스컬레이션, <code>PostRebootRecurrencePanel</code> 차단 해제 및 고객/엔지니어 요약 리포트 복사를 추가했습니다(<code>TS-87</code>~<code>TS-90</code>).</li>
      <li style="margin-bottom:8px;"><strong>장기 복구 2·3·4시간 타임아웃 · Fix Wizard 수집 이력 · 절전 방지 &amp; 자동 재검사 (v0.67.0~v0.68.2)</strong>: <code>SFC</code>(2시간)/<code>DISM</code>(3시간)/<code>마스터 복구</code>(4시간) 상향, 수집 이력 모달·CSV/JSON 내보내기, 일괄 복구 순서 고정, <code>powerSaveBlocker</code> 절전 방지 및 완료 후 자동 재검사를 적용했습니다(<code>TS-82</code>~<code>TS-86</code>).</li>
      <li style="margin-bottom:8px;"><strong>수신함 연락처 검색 · 상단 외부 SFC/DISM 실행기 &amp; 182종 카탈로그 전수 점검 (v0.65.0~v0.66.1)</strong>: 수신함 <code>customerPhone</code> 검색·스트리밍 인코딩 보강, 상단 바 외부 64비트 <code>SFC</code>/<code>DISM</code> CMD 실행기 및 182개 원클릭 복구 카탈로그 PS 5.1 비호환 제거/13종 복원을 완료했습니다(<code>TS-78</code>~<code>TS-81</code>).</li>
      <li style="margin-bottom:8px;"><strong>Windows Home 누락 도구 자동 감지 &amp; 레지스트리 우회 (v0.64.0)</strong>: <code>gpedit.msc</code>·<code>gpupdate</code>·<code>secedit</code>·<code>Clear-BCCache</code>·<code>winrm</code> 누락 시 대체 레지스트리 스크립트(<code>[HOME_REG_FALLBACK]</code>)를 자동 적용하고 오분류 방지 및 우회 안내 배너를 추가했습니다(<code>TS-77</code>, 총 202종).</li>
      <li style="margin-bottom:8px;"><strong>SFC · DISM · 마스터 복구 단계별 장기 타임아웃 확대 (v0.63.2)</strong>: DISM이 기본 30분 이상 소요되는 환경을 반영해 <code>sfc</code>/<code>chkdsk</code> <strong>30분</strong>, <code>dism</code> <strong>60분</strong>, <code>master-repair</code> <strong>90분</strong> 단계별 타임아웃으로 상향했습니다(<code>TS-76</code>, 총 199종).</li>
      <li style="margin-bottom:8px;"><strong>SFC · DISM 실행 안정화 및 타임아웃·인코딩 오류 수정 (v0.63.1)</strong>: <code>sfc</code> 25초 조기 타임아웃 및 <code>dism</code> 감지 누락 수정, <code>Sysnative</code> 64비트 우선 탐색, Electron/Tauri <code>stdin</code> 닫기 및 UTF-16LE 자동 디코딩, <code>CBS.log</code> 안내 및 한국어/영문 실패 판별을 보강했습니다(<code>TS-76</code>, 총 199종).</li>
      <li style="margin-bottom:8px;"><strong>Windows Home(<code>Core</code> 계열) 호환 대비책 전면 적용 (v0.63.0)</strong>: <code>Core</code>·<code>CoreSingleLanguage</code>·<code>CoreN</code> 자동 감지 기반 사전 점검 분기(<code>Hyper-V</code> 사전 차단, <code>resetSecPol</code> <code>EnableLUA=1</code> 직접 복원 폴백, <code>resetGPO</code> <code>gpupdate</code> 보호, <code>gpedit</code> <code>.mum</code> 검증), <strong>장치 암호화(Device Encryption)</strong> 안내 및 사전 점검 바 호환 모드 표시를 추가했습니다(<code>TS-75</code>, 총 196종).</li>
      <li style="margin-bottom:8px;"><strong>대형 탭 모듈화 · 수동 복구 사전 점검 통일 &amp; 단가 프리셋/자동 합계 (v0.62.0)</strong>: <code>ExtraTab</code>(72% 감량)·<code>DeliveryReportTab</code>·<code>CustomPrintTemplateModal</code>을 5개 모듈로 분리하고, 182개 중복 인라인 복구 래퍼를 제거해 <code>evaluateFixPreflight</code> 단일 검증으로 통합했으며, 수리 영수증 공임·부품 단가 프리셋 8종·커스텀 관리·부가세(10%) 토글·자동 합계를 추가했습니다(<code>TS-74</code>, 총 193종).</li>
      <li style="margin-bottom:8px;"><strong>출고 검수서 2단 툴바 정리 &amp; 심층 감사 안정성 패치 (v0.61.2)</strong>: 출고 검수서 상단 툴바를 이력·출력·양식/전송 영역으로 깔끔히 정리하고, 진단 반영 시 <code>boardSerial</code> 보존, <code>ExtraTab</code> 서비스 복구 카탈로그 통합, 커스텀 인쇄 모달 PDF 파일명 실시간 반영·언마운트 가드, 수신함 원격 직인·서명 이미지 정제 및 수신 페이로드 객체 검증을 완료했습니다(<code>TS-73</code>, 총 190종).</li>
      <li style="margin-bottom:8px;"><strong>심층 자가 점검 감사 &amp; 인쇄/모달/시리얼/복구 안정성 패치 (v0.61.1)</strong>: 인쇄 직인·서명 속성 이스케이프, 수신함 <code>편집 후 인쇄</code>(<code>report_edit</code>) 원본 시드 복원·기본 템플릿 보호·<code>seedOverrides</code> 파일명 적용, <code>boardSerial</code> 영속화 및 <code>MpCmdRun.exe</code>/<code>repairServices</code> 복구 명령 하드닝을 완료했습니다(<code>TS-72</code>, 총 186종).</li>
      <li style="margin-bottom:8px;"><strong>복구 정확도 개선 · 부품 S/N 자동 추출 · 수신함 편집 후 인쇄 &amp; 백엔드 경량화 (v0.61.0)</strong>: <code>::ERROR::</code>/종료코드 기반 허위 성공 차단, Windows CIM/WMI CPU·메인보드·RAM·SSD·GPU S/N 자동 추출(USB 제외), 매장 ↔ 템플릿 양방향 동기화, 수신함 <code>편집 후 인쇄</code> 및 미사용 서버 백업/예외동기화 제거를 반영했습니다(<code>TS-71</code>, 총 182종).</li>
      <li style="margin-bottom:8px;"><strong>커스텀 A4/80mm 출력 템플릿 · 파일 이름 규칙 &amp; 경량 HTTP 수신함 복구 (v0.58.0~v0.60.0)</strong>: 과설계 UI·차트·백업 카드를 정리(<code>v0.54.0</code>~<code>v0.57.0</code>)하고, 단일 포트 수신 → 바로 인쇄 전용 <code>수신함 · 인쇄</code>, A4/80mm 출고 검수서·수리 영수증 커스텀 모달 및 생성 파일 이름 패턴 규칙 편집기를 도입했습니다(<code>TS-66</code>~<code>TS-70</code>).</li>
      <li style="margin-bottom:8px;"><strong>복원 지점 버튼 · 스캔 예외 격리 · 사후 검증 4상태 감사 · 상태 캐시 초기화 (v0.49.0~v0.53.0)</strong>: 상단 바 Windows 시스템 복원 지점 버튼, 실시간 진행/오류 스트림, 기준선 컷오프·4상태 검증 감사, 레지스트리/파일 지문 캐시 및 설정 모달 2단계 베이스라인 초기화를 추가했습니다(<code>TS-61</code>~<code>TS-65</code>).</li>
      <li style="margin-bottom:8px;"><strong>미참조 Windows 기록 문서·이벤트 채널 18종 전면 통합 (v0.48.0)</strong>: <code>SrtTrail.txt</code>, <code>ntbtlog.txt</code>, <code>dism.log</code>, <code>Setup.evtx</code>, <code>CompatData*.xml</code>, <code>BlueBox.log</code>, <code>CodeIntegrity</code>, <code>WER Report.wer</code> 내용 파싱, 신뢰성 모니터, <code>powercfg</code>/<code>SRUDB.dat</code>, <code>Defender/Operational</code>, <code>Security.evtx</code>(건수 요약 전용)까지 <strong>심층 110개 / 빠른 점검 49개</strong>로 확대했습니다(<code>TS-60</code>, 총 157종).</li>
      <li style="margin-bottom:8px;"><strong>심층 자가 점검 감사 &amp; 보안·복구 정확도 패치 (v0.47.1)</strong>: 외부 링크 URL 스킴 검증, 수신 서버 링크-로컬·메타데이터 차단 및 LAN 유지, 예외 동기화 메타데이터 정제, 오프라인 <code>DISM /Image:</code> 드라이브 정규화, 최적화 복구 CLI 정확도 수정, 멀티부팅 오프라인 감지 및 동기화 동시성 가드를 완료했습니다(<code>TS-59</code>, 총 154종).</li>
      <li style="margin-bottom:8px;"><strong>전역 원클릭 대체 복구 알림 UI &amp; DISM/WMI 실패 대응·심층 감사 수정 (v0.47.0)</strong>: 자동 복구·DISM/WMI·최적화 작업 중 권한 오류(<code>0x80070005</code>·<code>Error 740</code>)나 실패가 발생하면 하단 상태 배너 위로 <strong>관리자 권한 재실행</strong>·<strong>1순위 대안 실행</strong>·CLI 명령 복사 패널을 자동 표시하며 스풀러 키(<code>fixPrintQueue</code>)·WMI 반환·실패 근거 격리를 정밀 보완했습니다(<code>TS-58</code>, 총 151종).</li>
      <li style="margin-bottom:8px;"><strong>예외 관리 대화상자 중앙 서버 동기화 탭 &amp; DISM·WMI 고속 제외 진행/예상 시간 (v0.45.0~v0.46.0)</strong>: 관리 대화상자에 서버 IP·포트·세션 공유 키 설정/상태 탭을 신설하고, 심층 스캔 <code>DISM·WMI 고속 제외</code> 선택·진행 중 예상/단축 및 남은 시간을 실시간 표시합니다(<code>TS-56</code>~<code>TS-57</code>, 총 149종).</li>
      <li style="margin-bottom:8px;"><strong>수동 예외 CRUD · Recharts 누적/TOP 10/Auto-Guard 차트 · 중앙 동기화 &amp; 원클릭 대안 복구 (v0.41.0~v0.44.0)</strong>: 오탐지 예외 관리 대화상자, 상시 <code>Auto-Guard</code> 요약 카드 및 <code>TOP 10</code> 차트, 기간 필터·CSV/PNG 저장·막대 클릭 이동, <code>/api/exceptions</code> 중앙 동기화 및 실패 카드·재검증 원클릭 관리자 승격/대체 복구 추천을 추가했습니다(<code>TS-52</code>~<code>TS-55</code>, 총 145종).</li>
      <li style="margin-bottom:8px;"><strong>정밀 진단 고오탐지 예외 자동 등록 &amp; 규칙 확장 (v0.40.0)</strong>: 가정·사무용 오탐지 필터를 44종 → <strong>50종</strong>(<code>가정·사무용 권장</code> 44종 / <code>가정용 전용</code> 50종: 실시간 보호 정상 상태의 Defender 정의 지연, 48시간 NDIS 재설정 경고, 오프라인 하이브 CrashControl/TdrDelay, 가정용 wscsvc·DNS 캐시 지연 추가)으로 확장하고, <code>RealTime=false</code> 등 근거 문자열 기반 <code>Auto-Guard</code>와 안전한 고오탐지 항목 자동 등록(<code>자동 등록됨</code> 배지·토글·비우기)을 신설했습니다(<code>TS-51</code>, 총 134종).</li>
      <li style="margin-bottom:8px;"><strong>심층 자가 점검 감사 · 백업 무결성 · 실패 진단 정밀화 및 설정 모달 동기화 (v0.39.1)</strong>: 실패 진단 성공 시 잔류 원시 오류를 즉시 비워 근거 혼선을 차단하고 <code>Error 5</code>/<code>Error 2</code>/<code>Error 3</code> 단일 자리 Win32 코드를 지원했습니다. 서버 백업 복원 시 인덱스 중복 제거·리비전 우선 병합·월별 이동 샤드 정리를 적용하고, 백업 카드 오류 알림·클램핑 배지·<code>Escape</code> 확인 취소, 설정 모달 재오픈/이벤트 동기화·오류 아이콘(<code>AlertCircle</code>)·타이머 정리·보증 기간 클램핑(<code>0~120</code>) 및 Base64 패딩 보정을 완료했습니다(<code>TS-50</code>, 총 131종).</li>
      <li style="margin-bottom:8px;"><strong>가정·사무용 고(高)오탐지 자동 필터링 확장 &amp; 연관 오류 자동 보호(<code>Auto-Guard</code>) (v0.39.0)</strong>: 오탐지율이 높은 9종(CBS/Panther 로그, DCOM 등 이벤트 급증, 일시적 BITS, 광고 차단·사내망 Hosts, WinHTTP 프록시, NlaSvc 일시 중지, 유휴 msiexec, 가정용 VSS/단발성 드라이버 경고)을 추가해 총 <strong>44종</strong>(<code>가정·사무용 권장</code> 40종 / <code>가정용 전용</code> 44종)으로 확장하고, 실제 WU 오류·DNS 실패·BSOD·용량 부족·<code>critical</code> 등급 동반 시 자동으로 보호 유지합니다(<code>TS-49</code>, 총 128종).</li>
      <li style="margin-bottom:8px;"><strong>전역 설정 모달 &amp; 공용 매장 도장·담당자 사인 업로드/미리보기 컴포넌트 (v0.38.0)</strong>: 상단 헤더 <strong>설정</strong> 버튼 및 <code>Ctrl+Shift+P</code>에서 열 수 있는 설정 모달(<code>매장 · 서명</code> / <code>일반</code>)을 신설하고, 드래그 앤 드롭·PNG/JPG/WebP(최대 5MB) 검증·자동 압축·용량(KB) 표시·확대 미리보기(<code>Escape</code> 닫기)·A4 서명란 인쇄 미리보기를 지원하는 공용 업로더를 출고 검수서와 실시간 양방향 동기화했습니다(<code>TS-48</code>, 총 125종).</li>
      <li style="margin-bottom:8px;"><strong>해결 실패 원인 판별 · 판단 근거 엔진 &amp; 대체 복구 추천 (v0.37.0)</strong>: 복구 명령 실패 또는 재검증 미해결 시 실제 <code>exitCode</code>·<code>stderr</code>·출력·권한/오프라인 상태·반복 실패 횟수를 분석해 <strong>명령어 오류 의심</strong> / <strong>환경·권한 차단</strong> / <strong>다른 해결 방법 권장(원클릭 대체 적용)</strong> / <strong>원인 미확정</strong>으로 근거와 함께 판별합니다(<code>TS-47</code>, 총 123종).</li>
      <li style="margin-bottom:8px;"><strong>설치형(Install) 전용 보고서 수신 서버 자료 보호 · 백업 및 복원 (v0.36.0)</strong>: <code>서버 수신함</code>에서 <strong>지금 백업</strong>, 자동 백업(주기 1~168시간 · 보관 개수 1~100개 · 외장/다른 드라이브 폴더 지정), 외부 파일 저장 및 복원을 지원합니다. 모든 백업은 SHA-256 무결성 검증(<code>.ahbibak.gz</code>)을 포함하며 공유 키 해시는 제외됩니다. 복원 직전 자동 <strong>안전 백업(<code>pre_restore</code>)</strong>을 생성해 <code>안전 병합</code> / <code>전체 교체</code> 시 자료 유실을 방지하고 <code>TS-46</code>(총 120종)을 반영했습니다.</li>
      <li style="margin-bottom:8px;"><strong>출고 검수서 매장 도장·사인 사진, 문서·주문번호 규칙 설정 &amp; 담당자용 USB 자동 제외 (v0.35.0)</strong>: 매장 도장·담당자 사인 사진을 업로드(PNG·JPG·WebP, 자동 압축·보안 검증)해 A4 PDF/인쇄물 서명란에 출력하고, 문서번호·주문번호 규칙(<code>{PREFIX}</code>, <code>{YYYY}</code>, <code>{YY}</code>, <code>{MM}</code>, <code>{DD}</code>, <code>{HHMM}</code>, <code>{SEQ}</code>, <code>{RAND}</code>, 자릿수·자동 증가·매일 초기화)을 매장 기준으로 설정할 수 있습니다. 또한 저장장치 구성에서 담당자용 USB 장치를 자동 제외하고 <code>TS-45</code>(총 118종)를 반영했습니다.</li>
      <li style="margin-bottom:8px;"><strong>가정용 · 사무용 무영향 오류 엄선 제외 분류 (v0.34.0)</strong>: 일반 PC 사용에 지장이 없는 35종(개발·진단 로그 8, 캐시 정리 9, 성능·전원 미세 설정 12, 선택 기능 6)을 엄선해 <code>가정·사무용 권장</code>(33종, 인쇄 2종 유지)·<code>가정용 전용</code>(35종) 프로필을 제공합니다. 보안·BSOD·디스크·인터넷·소리·한글 입력·업데이트 오류는 절대 제외하지 않으며, 요약/상세 필터·관리 서랍·4종 리포트 및 <code>TS-44</code>(총 114종)를 반영했습니다.</li>
      <li style="margin-bottom:8px;"><strong>심층 자가 점검 감사 · 서버 실시간 재바인딩 · VBS WMI 보호 &amp; 문서 전수 현행화 (v0.33.2)</strong>: Tier 3 VBScript의 WMI 프로세스 검사를 따옴표 안전 전체 순회로 보강하고 부팅 시 4중 훅 정리·원자적 <code>.tmp</code> 삭제·실행 중 서버 포트 실시간 재바인딩·<code>ServerSyncModal</code> 재오픈 대기열 동기화·<code>Escape</code> 접근성·재부팅 완료 유예 및 <code>TS-43</code>(총 111종)을 반영했습니다.</li>
      <li style="margin-bottom:8px;"><strong>Windows Update 재부팅 후 자동 재실행 다중 안전장치 &amp; 단계별 진행 알림 (v0.33.1)</strong>: <code>$args</code> 충돌·MSA/Entra ID 계정 실패를 해결한 SID 작업 스케줄러(<code>PT6S</code>), <code>schtasks.exe /RL HIGHEST</code> 폴백, UTF-16LE 시작프로그램 VBScript 보조 훅(UAC 회피), <code>shutdown 1190</code> 타이머 해제 및 전 과정 단계별 진행 레일(<code>TS-42</code>, 총 108종)을 적용했습니다.</li>
      <li style="margin-bottom:8px;"><strong>보고서 서버 전송 · IP 저장 &amp; 설치형(Install) 전용 수신 서버 (v0.33.0)</strong>: 출고 검수서·자동 진단 보고서를 사내 서버로 전송(IP 저장·세션 키·오프라인 대기열)하고, <strong>설치형(Setup) 전용</strong> <code>서버 수신함</code>에서 월별 분할 <code>.json.gz</code> gzip 저장·SHA-256 중복 차단·<code>scrypt</code> 인증·CSV 내보내기를 지원합니다(<code>TS-41</code>, 총 105종).</li>
      <li style="margin-bottom:8px;"><strong>출고 검수 보고서 A4 PDF 내보내기 &amp; 샌드박스 미리보기 (v0.32.0)</strong>: Electron 네이티브 <code>printToPDF</code>(<code>javascript: false</code> 샌드박스 창) 기반 A4 PDF 즉시 저장, 웹/Tauri 안전 인쇄 폴백, <code>sandbox=""</code> 미리보기 모달 및 PDF 인쇄 CSS를 추가했습니다(<code>TS-40</code>, 총 103종).</li>
      <li style="margin-bottom:8px;"><strong>출고 검수 체크리스트 12개 항목 개별 제외·복원 (v0.31.0)</strong>: 각 항목의 <code>제외</code>/복원 바로 불필요한 항목을 판정·일괄 처리·A4 PDF/HTML·TXT 출력에서 생략하고 기본 제외 목록·프리셋에 함께 저장합니다(<code>TS-39</code>, 총 101종).</li>
      <li style="margin-bottom:8px;"><strong>특이사항 · 무상 보증/A/S 안내 문구 저장 &amp; 상용구 관리 (v0.30.0)</strong>: 특이사항 및 보증/A/S 문구(1,000자 확장)의 <code>기본 문구 저장</code>과 재사용 상용구(항목별 15개) 저장·적용·삭제를 추가했습니다(<code>TS-38</code>, 총 99종).</li>
      <li style="margin-bottom:8px;"><strong>출고 검수 체크리스트 항목별 자주 쓰는 메모 프리셋 (v0.29.0)</strong>: 12개 전 항목 한/영 메모 프리셋 5종(드롭다운+<code>&lt;datalist&gt;</code>)과 수동 메모/<code>fail</code> 보호 <code>빈 메모 대표값 채우기</code>를 추가했습니다(<code>TS-37</code>, 총 97종).</li>
      <li style="margin-bottom:8px;"><strong>출고 검수 체크리스트 프리셋 &amp; 다중 상태 일괄 처리 (v0.28.0)</strong>: 내장 프리셋 6종·사용자 맞춤 프리셋 저장과 <code>정상</code>/<code>해당없음</code>/<code>불량</code>/<code>대기</code> × <code>미확인만</code>/<code>전체</code> 일괄 적용을 추가했습니다(<code>TS-36</code>, 총 95종).</li>
      <li style="margin-bottom:8px;"><strong>출고 검수 다중 저장장치 &amp; Windows 설치 디스크 별도 표시 (v0.27.0)</strong>: NVMe/SATA/HDD 전체 디스크와 <code>Windows 설치됨</code> 디스크를 UI와 A4/TXT 보고서에 분리 표기합니다(<code>TS-35</code>, 총 93종).</li>
      <li style="margin-bottom:8px;"><strong>PC 판매점 전용 출고 검수서 탭 신설 (v0.26.0)</strong>: 자동 스캔 사양·점수 기입, 매장/고객 정보, 12개 체크리스트, 최종 출고 판정 및 A4 확인서 인쇄를 추가했습니다(<code>TS-34</code>, 총 91종).</li>
      <li style="margin-bottom:8px;"><strong>12종 교차 PC 환경 관계 판정 &amp; 원클릭 인쇄·쉬운 요약·간단/전문가 모드 (v0.23.0~v0.25.0)</strong>: 상단 <code>간단</code>/<code>전문가</code> 모드 토글(간단 기본), 원클릭 인쇄·쉬운 요약(<code>.txt</code>) 저장, 12종 교차 PC 환경 관계 분석(<code>TS-31</code>~<code>TS-33</code>, 총 89종)을 도입했습니다.</li>
      <li style="margin-bottom:8px;"><strong>하이브 포매터·스캔 진행 매트릭스 분리 · 하이브 검색/상태 필터 &amp; 정책 해제 사유 메모 (v0.22.0)</strong>: <code>offlineHiveReportFormatter.ts</code>·<code>DiagnosticScanProgressPanel.tsx</code>를 분리하고, 하이브 결과 검색·상태 필터·이상 항목만 보기 토글 및 정책 잠금 수동 해제 선택형 사유 메모(전 리포트 포맷 반영·총 83종 단위 테스트)를 추가했습니다.</li>
      <li style="margin-bottom:8px;"><strong>대형 진단 패널 추가 분리 · 정책 해제 감사 이력 패널 · 오프라인 하이브 CSV/HTML &amp; 이력 관리 (v0.21.0)</strong>: <code>DiagnosticPreFlightBar</code>·<code>DiagnosticVerificationSummary</code>를 분리하고, 로컬/불러온 리포트의 정책 수동 해제 이력을 조회·필터·CSV 내보내기·비우기할 수 있는 <code>DiagnosticPolicyOverrideDrawer</code>, 오프라인 하이브 CSV/HTML 내보내기·개별 이력 삭제·2단계 비우기 및 총 79종 단위 테스트를 추가했습니다.</li>
      <li style="margin-bottom:8px;"><strong>오프라인 하이브 JSON 불러오기 · 비교 연동 · 정책 해제 감사 이력 &amp; 복구 탭/모달 분리 (v0.20.0)</strong>: 저장된 하이브 진단 JSON 리포트를 불러와 현재 결과와 비교하거나 원본 조회할 수 있으며, 정책 잠금 수동 해제 감사 이력을 Markdown/HTML/CSV/JSON 리포트에 모두 표기하고 <code>DiagnosticRecoveryTab</code>·<code>DiagnosticCommandPreviewModal</code> 분리 및 총 75종 단위 테스트를 추가했습니다.</li>
      <li style="margin-bottom:8px;"><strong>오프라인 하이브 진단 이력 · 비교 Diff · MD/JSON 내보내기 · 정책 잠금 개별 해제 &amp; 영역 선택 분리 (v0.19.0)</strong>: 오프라인 하이브 점검 이력 저장과 이전 점검 대비 변화 비교, Markdown/JSON 내보내기, 2단계 확인 기반 정책 잠금 개별 수동 해제, <code>DiagnosticScopeConfigSection</code> 분리 및 총 71종 단위 테스트를 추가했습니다.</li>
      <li style="margin-bottom:8px;"><strong>백업 드라이버 이력 · 원클릭 복원 · 정책 요약 배지 · CSV 내보내기 &amp; 프리셋 바 분리 (v0.18.0)</strong>: 백업된 <code>oem*.inf</code> 드라이버 이력 저장과 Live/WinPE 원클릭 재설치, 요약 뷰 조직 정책 배지, 엑셀 호환 UTF-8 BOM CSV 내보내기(수식 인젝션 차단), <code>DiagnosticPresetsBar</code> 분리 및 총 67종 단위 테스트를 추가했습니다.</li>
      <li style="margin-bottom:8px;"><strong>드라이버 삭제 전 자동 백업 · 의심 일괄 제거 · Intune/Entra ID 감지 &amp; 카탈로그 분리 (v0.17.0)</strong>: 타사 <code>oem*.inf</code> 드라이버 삭제 전 자동 백업(실패 시 중단), 의심 전체 선택 및 일괄 제거 UI, Intune/MDM·Entra ID 감지 및 오프라인 하이브 정책 안내 배너, BSOD/프리뷰 카탈로그 모듈 분리 및 총 63종 단위 테스트를 추가했습니다.</li>
      <li style="margin-bottom:8px;"><strong>GPO/MDM 정책 잠금 자동 제외 · 불러온 리포트 자동 비교 &amp; 모듈 분리 (v0.16.0)</strong>: 도메인/MDM 정책 잠금 항목을 스캔 단계에서 식별해 일괄 복구에서 자동 제외하고 배지로 안내하며, 타 PC·이전 세션의 JSON 리포트를 불러올 때 현재 진단 결과와 자동 비교하는 전환 배너, 리포트 포매터 분리 및 총 58종 단위 테스트를 추가했습니다.</li>
      <li style="margin-bottom:8px;"><strong>BSOD ↔ 타사 드라이버 자동 매칭 · 이동식 JSON 리포트 불러오기 &amp; GPO/MDM 정책 판정 (v0.15.0)</strong>: 크래시 로그(<code>.sys</code>/Stop 코드)와 <code>oem*.inf</code> 드라이버 자동 대조·의심 필터, 타 PC/WinPE JSON 리포트 번들 불러오기(<code>ahbi_barofix_report_v1</code>), 도메인/MDM 정책 판정기 및 총 54종 단위 테스트를 추가했습니다.</li>
      <li style="margin-bottom:8px;"><strong>다중 디스크 WinPE ESP 보호 · 롤백 무결성 검증 · 서랍 안전성 &amp; 다국어 보강 (v0.14.2)</strong>: 다중 GPT 디스크/WinPE USB 환경에서 OS 디스크 ESP 우선 선택, UEFI ESP 누락/드라이버 실패 로그 전달, <code>.reg</code> 백업 크기/종료코드 검증과 서비스 복원 <code>try/catch</code> 추적, 오프라인 빈 롤백 차단 및 전체 삭제 2단계 확인, 요약 뷰 영문 현지화와 총 50종 단위 테스트를 반영했습니다.</li>
      <li style="margin-bottom:8px;"><strong>WinPE 부트로더 PS 5.1 구문 오류 수정 · 서랍 안전성/테마/접근성 보강 &amp; PnP 집계 정교화 (v0.14.1)</strong>: EFI/BCD 스크립트의 변수-콜론(<code>$drv:\</code>/<code>$espLetter:\</code>) 파서 오류 교정과 <code>bcdboot</code>/<code>bootsect</code> 독립 종료 코드 판별, 롤백/WinPE 서랍 안전 조회·<code>isLight</code> 테마·<code>Escape</code>/비동기 가드, 임시 USB/수동 비활성 PnP 실제 개수 집계 및 <code>TS-14-4</code>(총 48종) 단위 테스트를 반영했습니다.</li>
      <li style="margin-bottom:8px;"><strong>PC 환경 맞춤 오진 방지 · 자동 백업/원클릭 롤백 · WinPE EFI/BCD 재구축/드라이버 제거 &amp; 요약 우선 뷰 (v0.14.0)</strong>: 타사 백신/방화벽(AhnLab V3, ALYac 등) 활성 시 Defender/방화벽 오진 억제, 임시 USB(Code 45)·가상 어댑터 분리, 일괄 복구 전 자동 백업 및 앱 내 원클릭 롤백, WinPE EFI/BCD 자동 재구축과 타사 <code>oem*.inf</code> 드라이버 제거, 요약 우선 3단 뷰 전환 및 모듈 분리와 <code>TS-12</code>~<code>TS-14</code>(총 47종) 단위 테스트를 반영했습니다.</li>
      <li style="margin-bottom:8px;"><strong>재부팅 안내 모달(<code>REBOOT_GUIDANCE</code>) 로딩 오류 해결 &amp; 복귀 세션 안전 정규화 (v0.12.6)</strong>: 핵심 셸 모달 4종을 동적 청크 실패 위험 없는 정적 번들로 전환하고, 불완전한 재부팅 복귀 세션도 크래시 없이 복원되도록 <code>normalizeRebootResumeSession</code> 및 34종 단위 테스트를 반영했습니다.</li>
      <li style="margin-bottom:8px;"><strong>WinPE 무-PowerShell CMD 네이티브 자동 스캔 · 다중 드라이브 탐색 &amp; 프로브 실패 가드 (v0.12.5)</strong>: PowerShell 미탑재 WinPE에서 스캔이 즉시 끝나며 "모두 정상"으로 오인되던 문제를 수정하고, 쓰기 가능 Temp 실측·Tauri <code>run_cmd</code> 커맨드·CMD OS 파티션 탐색·8대 영역 CMD 오프라인 진단·프로브 실패 경고 UI 및 <code>TS-09</code> 단위 테스트를 완비했습니다.</li>
      <li style="margin-bottom:8px;"><strong>심층 자가 점검 감사 · 런타임/보안 방어 &amp; 자동 단위 테스트 스위트 (v0.12.4)</strong>: Electron/Tauri <code>save-file</code> 경로 탈출 차단 및 IPC·PowerShell 입력/GUID/날짜 검증(<code>safePayload</code>)을 전수 적용하고, CMD <code>EditionID</code> 파싱·<code>winpeDialog</code> 이스케이프·도메인 격리 기준선·빠른/심층(<code>49/92</code>) 프로브 정합화 및 27종 자동 단위 테스트(<code>npm test</code>)를 구축했습니다.</li>
      <li style="margin-bottom:8px;"><strong>재부팅 후 부팅 경과·<code>TrustedInstaller</code> 기반 가변 안정화 대기 &amp; 즉시 건너뛰기 (v0.12.3)</strong>: 재부팅 복귀 시 부팅 경과 시간(<code>35초</code> 기준)과 <code>TrustedInstaller</code> 활성 여부를 측정해 <code>5~18초</code>만 가변 안정화 대기(<strong>바로 재검증 시작</strong> 건너뛰기 및 비재부팅 <code>2초</code> 반영 대기 지원) 후 기준선을 갱신해 오진 없는 해결 검증을 수행합니다.</li>
      <li style="margin-bottom:8px;"><strong>점검 영역 설명 최신화 · 세부 항목 펼치기 &amp; DISM·WMI 고속 제외 (v0.12.2)</strong>: 8대 점검 영역 카드 설명에 최신 프로브(EFI ESP·BCD·<code>fltMC</code>·SSD 수명·임시 프로필·방화벽 등)를 반영하고, 카드별 <strong>항목 보기</strong> 아코디언과 심층 스캔용 <strong>DISM·WMI 고속 제외</strong> 토글(Live/WinPE·소요 시간 연동)을 추가했습니다.</li>
      <li style="margin-bottom:8px;"><strong>심층 자가 점검 감사 · PowerShell 정규식 복원 &amp; 오프라인 복구 27종 완성 (v0.12.1)</strong>: PowerShell 5.1 스크립트 내 JS 템플릿 이스케이프 누락 43개소(CPU 명칭 <code>'s'</code> 유실, <code>Defender ExclusionPath</code> 예외, <code>powercfg /requests</code>, 전원 플랜 파싱 등)를 수정하고, <code>fixWinRE</code>·<code>fixPnP</code>·<code>defenderScan</code> 오프라인 복구(총 27종), 클러스터 오분류 수정 및 <code>SAM</code> 하이브 검증 언로드를 반영했습니다.</li>
      <li style="margin-bottom:8px;"><strong>CPU/GPU/KB/UBR 텔레메트리 &amp; EFI·BCD·프로필·미니필터·방화벽 심층 프로브 (v0.12.0)</strong>: 진단 상단 요약 및 리포트에 CPU·GPU·<code>DisplayVersion</code>/<code>UBR</code>·최근 KB·VSS 복원 지점 수를 표시하고, EFI ESP 여유 공간, <code>bcdedit</code> 플래그, <code>ProfileList\*.bak</code>, <code>fltMC</code>, TCP Auto-Tuning, <code>powercfg</code> 절전 방해, <code>PrintService</code>, Defender 예외 및 방화벽 프로필까지 <strong>심층 92개 / 빠른 점검 49개</strong>로 확장했습니다.</li>
      <li style="margin-bottom:8px;"><strong>하드웨어·보안 자세·신뢰성 텔레메트리 &amp; 심층 로그·NVMe·BitLocker 탐지 (v0.11.0)</strong>: 메인보드·BIOS·RAM·Secure Boot·TPM·BitLocker·VBS·안정성 지수·배터리 수명과 <code>w32tm</code>·<code>CBS.log</code>·<code>LiveKernelReports</code>·<code>setupapi.dev.log</code>·NTFS Dirty 비트·SSD/NVMe Wear/온도 및 WinPE BitLocker 잠금 경고를 추가했습니다.</li>
      <li style="margin-bottom:8px;"><strong>손상 레지스트리 키 6종 복구 &amp; 하이브 안전 백업·일괄 복구 UI (v0.10.1)</strong>: <code>SYSTEM\Select</code>·<code>BootExecute</code>·<code>.exe</code> 연결·<code>IFEO</code>·<code>AppInit_DLLs</code>·<code>RegBack</code> 복구 6종, <code>Winlogon</code> 빈 값/누락 탐지 수정, 3회 검증 하이브 언로드 및 백업 후 이상 키 일괄 복구 서랍 UI를 보강했습니다.</li>
      <li style="margin-bottom:8px;"><strong>오프라인 Windows 드라이브 선택 · 레지스트리 하이브 마운트 진단 신설 (v0.10.0)</strong>: 외장/이동식 Windows 볼륨 탐지 및 수동 드라이브 지정과 함께 <code>SYSTEM</code>·<code>SOFTWARE</code>·<code>SAM</code> 하이브를 안전하게 임시 마운트(<code>reg load</code> / <code>reg unload</code>)하여 부팅 저장소 드라이버(<code>storahci</code>/<code>stornvme</code>), <code>SafeBoot</code> 잠금, 핵심 서비스 비활성(<code>Start=4</code>), <code>Winlogon</code> 변조, WU/Defender/UAC 정책을 정밀 진단·복구합니다.</li>
      <li style="margin-bottom:8px;"><strong>Tauri 포터블 관리자 권한 판정 · 네이티브 Win32 UAC 승격 수정 (v0.9.7)</strong>: <code>LanmanServer</code> 중지 시 <code>net session</code> 오탐을 Win32 <code>CheckTokenMembership</code>/<code>TokenElevation</code>·<code>fltmc</code> 검증으로 교체하고, <code>__COMPAT_LAYER=RunAsInvoker</code> 환경 변수 정리·<code>\\?\</code> 경로 제거 후 네이티브 <code>ShellExecuteW("runas")</code> 승격 및 실패 피드백을 보강했습니다.</li>
      <li style="margin-bottom:8px;"><strong>심층 자가 점검 감사 · 실행 잠금 레이스 및 모달/업데이터 안정화 (v0.9.6)</strong>: 동시 실행 카운터(<code>activeExecCountRef</code>)로 조기 잠금 해제 레이스를 해결하고, 자동 스캔·일괄 복구·커널 명령을 통합 <code>activeTaskLock</code> 및 DOM <code>inert</code> 격리로 묶어 단축키 우회를 차단했습니다. 상단 창 제어는 그대로 유지하면서 실시간 진행률 바·스캔 중지 버튼을 추가하고, 다운로드/재부팅 모달 <code>ESC</code> 차단, 무시된 버전 깜빡임 억제 및 <code>online</code> 복구 시 자동 업데이트 확인을 보강했습니다.</li>
      <li style="margin-bottom:8px;"><strong>깜빡이는 업데이트 아이콘 트리거 · 전역 작업 잠금 및 진행 애니메이션 (v0.9.5)</strong>: 시작 시 자동 업데이트 팝업을 띄우지 않고 상단 우측 업데이트 아이콘이 깜빡여 클릭 시 열리도록 개편했으며, 작업 진행 중 전역 백드롭 잠금과 다중 링·Shimmer 플로팅 지표를 도입했습니다.</li>
      <li style="margin-bottom:8px;"><strong>Windows Fix Wizard 지식베이스 동기화 강화 · 오프라인 지연 자동 재동기화 (v0.9.4)</strong>: GitHub Raw/Pages 이중 미러 폴백 및 ID 중복 제거·신규 건수 추적을 도입하고, 실행 직후 오프라인/네트워크 지연 환경에서도 시드·캐시로 우선 동작한 뒤 인터넷 복구(<code>online</code>·지수 백오프·네트워크 복구 도구 성공 직후) 시 자동으로 재동기화합니다.</li>
      <li style="margin-bottom:8px;"><strong>WinPE &amp; PowerShell 5.1 구문 안전성 · 예외 처리 전수 감사 (v0.9.3)</strong>: WinPE 관리자 권한 판별(<code>MiniNT</code>) 수정, 오프라인 레지스트리 하이브 <code>try/finally reg unload</code> 보장, PS7·<code>reg add .PSPath</code>·0나눗셈 제거, 다국어 표준 SID(<code>*S-1-5-32-544</code>/<code>*S-1-1-0</code>) 및 동적 <code>%SystemDrive%</code> 적용, WinPE 프로브 실패 경고 표출·DISM <code>/ScratchDir</code>·<code>LOCALAPPDATA</code> 폴백 및 RAM/CMD/업데이터 예외 폴백을 보강했습니다.</li>
      <li style="margin-bottom:8px;"><strong>자동 스캔 · 정밀 해결 파이프라인 감사 &amp; WinPE/오프라인 복구 보강 (v0.9.2)</strong>: 네트워크 지연 프로브 PowerShell 5.1 호환성 수정, <code>needsReboot</code>·클러스터 단계·182개 핸들러 정합성 일원화, 레지스트리 <code>.reg</code> 백업 단일 인용부호 안전화, WinPE·멀티부팅 대상 드라이브 전용 19종 오프라인 복구(<code>DISM /Image:</code>·<code>SFC /OFFWINDIR=</code> 등) 및 일괄 실패 재검증 가드를 적용했습니다.</li>
      <li style="margin-bottom:8px;"><strong>자동 업데이트 로직 점검 &amp; 데스크톱 인앱 자동 설치 (v0.9.1)</strong>: SemVer 2.0.0·<code>no-store</code> 캐시 우회·GitHub HTTPS 경로 검증, 수동 업데이트 창 빈 상태 결함 수정, 상단 메뉴 바 <strong>업데이트</strong> 버튼·자동 확인 토글 추가, Tauri 포터블 런타임 판별 수정 및 Electron/Tauri <code>MZ</code> PE 헤더 검증 기반 <strong>자동 다운로드 및 설치</strong>(Setup 실행/Portable 백그라운드 교체 재실행)를 지원합니다.</li>
      <li style="margin-bottom:8px;"><strong>블루스크린(BSOD) 코드 점검 스캔 확장 &amp; 직접 조회 서랍 (v0.9.0)</strong>: 스캔 프로브를 <strong>심층 69개 / 빠른 점검 48개</strong>로 확장하고, 40종 BSOD 스톱 코드 카탈로그, Live/WinPE <code>.dmp</code> 미니덤프 헤더 직접 파싱·<code>BugCheck 1001</code>/<code>Kernel-Power 41</code> XML fallback, <code>CrashControl</code> 기록 점검 및 <code>enableMinidump</code>(182번째 도구), <code>WHEA-Logger</code> 하드웨어 전조 점검, 전용 스캔 프리셋과 <strong>블루스크린 코드 조회</strong> 검색 서랍을 추가했습니다.</li>
      <li style="margin-bottom:8px;"><strong>4차 심층 감사 &amp; Electron/Tauri UAC·CMD·WinPE RAM 안정화 (v0.8.4)</strong>: Electron PowerShell <code>code !== 0</code> 판별 통일, UAC 거절 시 앱 종료 방지 및 WinPE PowerShell 탐색 보강, Tauri <code>runCmd</code> UTF-8 Base64/<code>ProcessStartInfo</code> 안전 실행, WinPE RAM 경로 연동, <code>logService</code> 후속 플러시 큐 및 UI 실행 가드를 반영했습니다.</li>
      <li style="margin-bottom:8px;"><strong>3차 심층 감사 &amp; 재부팅 롤백·Tauri/PowerShell·인스톨러 보강 (v0.8.3)</strong>: 재부팅 실패 시 복귀 세션 상태 롤백, Tauri PowerShell 비정상 종료 코드·UAC 승격 경로 검증 및 <code>--tab</code> 화이트리스트, RAM 가속 종료 정리 동기화, <code>ExtraTab</code> 불리언 실패 판별·<code>ModalRenderer</code> 안정화 및 <code>install.bat</code> Core 방화벽 등록을 완료했습니다.</li>
      <li style="margin-bottom:8px;"><strong>2차 심층 감사 &amp; 런타임·UI 안정성 정비 (v0.8.2)</strong>: RAM 가속 복사 안전 종료(<code>-EncodedCommand</code>/Base64), Electron <code>diskpart</code> 폴백 정규식 수정, 명령 팔레트 키보드·ESC 전파 차단, <code>WizardGuideModal</code> 상태 유지, UI 배율(80~125%) 일치 및 빌드 파이프라인·문서 정리를 완료했습니다.</li>
      <li style="margin-bottom:8px;"><strong>전수 코드 감사 &amp; 기준선·브라우저 실행 보강 (v0.8.1)</strong>: 63개 자동 스캔 복구 키 및 181개 원클릭 도구의 기준선 도메인 매핑을 100% 동기화하고, PowerShell·재부팅 실패 감지 정확도와 Tauri 외부 웹 링크 브라우저 실행 안전성을 보강했습니다.</li>
      <li style="margin-bottom:8px;"><strong>재부팅 후 해결 검증 &amp; 과거 이벤트 오진 방지 (v0.8.0)</strong>: 수정 적용·재부팅 시각 기준선(<code>remediation_baseline.json</code>) 이전의 과거 이벤트를 자동 제외해 오진을 막고, 항목별 <strong>해결 확인 / 추가 점검 필요 / 적용 실패</strong> 검증 체크리스트와 <strong>기준선 초기화</strong>를 제공합니다.</li>
      <li style="margin-bottom:8px;"><strong>가이드 자동 재부팅 &amp; 1회성 자동 복귀 완료 (v0.7.0~v0.7.2)</strong>: 재부팅 안내 모달(15초 카운트다운·일시정지·상단 바 재열기), Windows 작업 스케줄러/<code>RunOnce</code> 1회성 자동 실행, 재부팅 후 후속 <code>DISM</code>/<code>SFC</code> 및 검증 이어서 실행, Tauri 외부 브라우저 링크 연동을 완비했습니다.</li>
      <li style="margin-bottom:8px;"><strong>레이아웃 정리 &amp; 로컬 스크립트 검증 (v0.6.9~v0.6.10)</strong>: 자동 진단 2단 헤더 분리 및 전체 여백 정돈, 미사용 레거시 코드 제거, Windows 빌드·설치 자동 스크립트 일괄 검증을 완료했습니다.</li>
      <li><strong>Setup &amp; Portable 4종 배포 &amp; 자동 업데이트 (v0.6.1~v0.6.8)</strong>: Electron/Tauri 설치판(<code>Setup</code>)과 무설치 포터블(<code>Portable</code>) 4종 릴리즈, Common Controls v6 매니페스트, GitHub Releases 실시간 자동 업데이트, 무인 설치(<code>/S</code>) 및 방화벽 사전 등록을 지원합니다.</li>
    </ul>
  </div>

  <!-- 4. 앱 그림 -->
  <h2 style="font-size:19px;color:#0f172a;border-left:4px solid #4f46e5;padding-left:12px;margin:26px 0 12px 0;">
    3. 앱 화면 미리보기 (App Preview)
  </h2>
  <div style="background:#0f172a;border:1px solid #334155;border-radius:14px;padding:18px;color:#e2e8f0;margin-bottom:20px;">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #1e293b;padding-bottom:10px;margin-bottom:14px;font-size:12px;">
      <span style="font-weight:800;color:#ffffff;">AhBi_BaroFix v0.72.12 — Auto-Diagnostics &amp; One-Click Fix Suite</span>
      <span style="background:#10b981;color:#022c22;font-weight:700;padding:2px 8px;border-radius:6px;font-size:11px;">ADMIN READY · WinPE/Live</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;font-size:12px;">
      <div style="background:#1e293b;padding:12px;border-radius:10px;border:1px solid #334155;">
        <div style="color:#818cf8;font-weight:700;margin-bottom:4px;">01. 8대 영역 병렬 자동 스캔</div>
        <div style="color:#94a3b8;">업데이트 · 네트워크 · BSOD 코드 · 앱 충돌 · 무결성 · 성능 · 주변장치 · 보안 (심층 110개 / 빠른 49개)</div>
      </div>
      <div style="background:#1e293b;padding:12px;border-radius:10px;border:1px solid #334155;">
        <div style="color:#34d399;font-weight:700;margin-bottom:4px;">02. 근본 원인 &amp; 안전 일괄 복구</div>
        <div style="color:#94a3b8;">연관 오류 클러스터 분석, 3단계 권장 로드맵, .reg 자동 백업 지원</div>
      </div>
      <div style="background:#1e293b;padding:12px;border-radius:10px;border:1px solid #334155;">
        <div style="color:#fbbf24;font-weight:700;margin-bottom:4px;">03. 182개 원클릭 복구 도구</div>
        <div style="color:#94a3b8;">Fix Wizard 217+ 지식베이스 및 Ctrl+Shift+P 통합 명령 팔레트</div>
      </div>
    </div>
    <p style="margin:12px 0 0 0;font-size:11px;color:#94a3b8;text-align:center;">
      ※ 블로거 에디터에서 실제 실행 캡처 이미지를 위 카드 아래에 추가 삽입할 수 있습니다.
    </p>
  </div>

  <!-- 5. 다운로드 -->
  <h2 style="font-size:19px;color:#0f172a;border-left:4px solid #4f46e5;padding-left:12px;margin:26px 0 12px 0;">
    4. 공식 다운로드 (Download)
  </h2>
  <div style="background:linear-gradient(135deg,#eef2ff 0%,#f5f3ff 100%);border:1px solid #c7d2fe;border-radius:12px;padding:18px 20px;margin-bottom:20px;text-align:center;">
    <p style="margin:0 0 12px 0;font-weight:700;color:#1e1b4b;">
      GitHub 공식 릴리즈에서 최신 Windows 설치 파일만 안전하게 다운로드하세요.
    </p>
    <a href="https://github.com/AhBiYout-all/AhBi_BaroFix/releases/latest" target="_blank" rel="noopener noreferrer"
       style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:800;font-size:14px;padding:12px 24px;border-radius:10px;">
      AhBi_BaroFix Setup &amp; Portable 다운로드 (GitHub Releases)
    </a>
    <p style="margin:12px 0 0 0;font-size:12px;color:#475569;">
      설치판: <code>AhBi_BaroFix-Setup-v0.72.12.exe</code> · <code>AhBi_BaroFix-Tauri-Setup-v0.72.12.exe</code> (무인 설치 <code>/S</code>)<br/>
      포터블: <code>AhBi_BaroFix-Portable-v0.72.12.exe</code> · <code>AhBi_BaroFix-Tauri-Portable-v0.72.12.exe</code>
    </p>
  </div>

  <!-- 6. 버전정보 -->
  <h2 style="font-size:19px;color:#0f172a;border-left:4px solid #4f46e5;padding-left:12px;margin:26px 0 12px 0;">
    5. 버전 정보 (Version Info)
  </h2>
  <table style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:14px;">
    <tbody>
      <tr style="background:#f8fafc;">
        <th style="text-align:left;padding:10px 12px;border:1px solid #e2e8f0;width:30%;">앱 이름</th>
        <td style="padding:10px 12px;border:1px solid #e2e8f0;"><strong>AhBi_BaroFix</strong></td>
      </tr>
      <tr>
        <th style="text-align:left;padding:10px 12px;border:1px solid #e2e8f0;">현재 버전</th>
        <td style="padding:10px 12px;border:1px solid #e2e8f0;"><strong>v0.72.12</strong> (SemVer 2.0.0)</td>
      </tr>
      <tr style="background:#f8fafc;">
        <th style="text-align:left;padding:10px 12px;border:1px solid #e2e8f0;">패키징 방식</th>
        <td style="padding:10px 12px;border:1px solid #e2e8f0;">Windows Unpacked Multi-File NSIS Setup Installer</td>
      </tr>
      <tr>
        <th style="text-align:left;padding:10px 12px;border:1px solid #e2e8f0;">방화벽 및 업데이트</th>
        <td style="padding:10px 12px;border:1px solid #e2e8f0;">설치 시 기본/버전별 방화벽 규칙 자동 등록 · GitHub Releases 실시간 확인 및 인앱 PE 검증 자동 다운로드·설치</td>
      </tr>
    </tbody>
  </table>

  <!-- 7. 시스템 요구 사항 -->
  <h2 style="font-size:19px;color:#0f172a;border-left:4px solid #4f46e5;padding-left:12px;margin:26px 0 12px 0;">
    6. 시스템 요구 사항 (System Requirements)
  </h2>
  <ul style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px 16px 34px;margin:0 0 20px 0;">
    <li style="margin-bottom:6px;"><strong>운영체제</strong>: Windows 10 / Windows 11 (x64) 및 WinPE 10/11 오프라인 복구 환경</li>
    <li style="margin-bottom:6px;"><strong>실행 권한</strong>: 관리자 권한(Administrator) 필수 (UAC 자동 승격 지원)</li>
    <li style="margin-bottom:6px;"><strong>저장 공간</strong>: 여유 공간 250 MB 이상 (Unpacked 개별 파일 설치)</li>
    <li><strong>네트워크</strong>: 오프라인 복구 완전 지원 (자동 업데이트·지식베이스 동기화 시 인터넷 연결)</li>
  </ul>

  <!-- 8. 제작자 및 공식 채널 안내 -->
  <h2 style="font-size:19px;color:#0f172a;border-left:4px solid #4f46e5;padding-left:12px;margin:26px 0 12px 0;">
    7. 제작자 및 공식 채널 안내 (Developer &amp; Official Channels)
  </h2>
  <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:12px;padding:16px 20px;margin-bottom:22px;">
    <ul style="margin:0;padding-left:18px;list-style:none;">
      <li style="margin-bottom:6px;"><strong>개발자</strong>: AhBiYout</li>
      <li style="margin-bottom:6px;"><strong>저작권</strong>: AhBiYout</li>
      <li style="margin-bottom:6px;"><strong>GitHub 저장소</strong>: <a href="https://github.com/AhBiYout-all/AhBi_BaroFix" target="_blank" rel="noopener noreferrer" style="color:#4338ca;">https://github.com/AhBiYout-all/AhBi_BaroFix</a> (계정: <a href="https://github.com/AhBiYout-all" target="_blank" rel="noopener noreferrer" style="color:#4338ca;">AhBiYout-all</a>)</li>
      <li style="margin-bottom:6px;"><strong>공식 구글 블로그</strong>: <a href="https://ahbiyoutvibe.blogspot.com/" target="_blank" rel="noopener noreferrer" style="color:#c2410c;">https://ahbiyoutvibe.blogspot.com/</a></li>
      <li style="margin-bottom:6px;"><strong>소속</strong>: <a href="https://www.cisnet.co.kr" target="_blank" rel="noopener noreferrer" style="color:#0f172a;">https://www.cisnet.co.kr</a></li>
      <li><strong>소속회사</strong>: (주)청운정보시스템</li>
    </ul>
  </div>

  <!-- 9. 전체 업데이트 (이전 기록 포함 · 기능 개선 내역만 기록) -->
  <h2 style="font-size:19px;color:#0f172a;border-left:4px solid #4f46e5;padding-left:12px;margin:26px 0 12px 0;">
    8. 전체 업데이트 내역 (기능 개선 기록)
  </h2>
  <div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin-bottom:22px;font-size:14px;">
    <ul style="margin:0;padding-left:20px;">
      <li style="margin-bottom:8px;"><strong>v0.72.1~v0.72.11</strong> — 심층 자가 점검 &amp; 안정성·호환성 패치: LPT 오탐 억제 점수 동기화, 외부 팝업 <code>preload.js</code> 격리, <code>Win10</code> 빌드 판별, 한/영 <code>bcdedit</code>·<code>netsh</code>·<code>cmdkey</code>·<code>diskpart</code>·<code>manage-bde</code> 호환, Win11 24H2 CIM 디스크 조회, <code>powercfg</code> 공식 GUID 통일, Tauri 취소 레이스/<code>saveFile</code>/<code>system-reboot</code> <code>1190</code> 자동 해제, <code>useSystem</code> 복원 지점 PowerShell 리셋 폴백/<code>::ERROR::</code> 원인 추출, 오프라인 <code>SAM</code> GC 언로드 및 Storage CIM 폴백(<code>TS-92</code>~<code>TS-102</code>, 총 269종)</li>
      <li style="margin-bottom:8px;"><strong>v0.72.0</strong> — LPT 무거운 도메인 선행 병렬 스케줄링·타임아웃 가드·교차 오탐 억제(<code>Auto-Guard</code>), 182종 카탈로그 다중 토큰 검색·5종 안전 프리셋·상황별 추천, 장기 작업 무응답 감지·8분류 오프라인 안전 예외 복구 가이드(<code>TS-91</code>)</li>
      <li style="margin-bottom:8px;"><strong>v0.69.0~v0.71.1</strong> — 재부팅 후 동일 오류 재검출 시 캐시 오진 차단·재발 횟수 영속화·2회 이상 재발 무한 루프 차단(<code>RECURRENCE_THRESHOLD=2</code>)·고급 진단 자동 전환·<code>PostRebootRecurrencePanel</code> 차단 해제 및 고객/엔지니어 요약 리포트(<code>TS-87</code>~<code>TS-90</code>)</li>
      <li style="margin-bottom:8px;"><strong>v0.67.0~v0.68.2</strong> — 장기 복구 타임아웃 확대(<code>SFC</code> 2시간/<code>DISM</code> 3시간/<code>마스터</code> 4시간), <code>Fix Wizard</code> 수집 이력 모달·CSV/JSON 내보내기, 일괄 복구 순서 고정, <code>powerSaveBlocker</code> 절전 방지·자동 재검사, <code>windowsAutoScanner.ts</code> 분할 및 Tauri/인쇄/수신함 안정화(<code>TS-82</code>~<code>TS-86</code>)</li>
      <li style="margin-bottom:8px;"><strong>v0.65.0~v0.66.1</strong> — <code>수신함 · 인쇄</code> <code>customerPhone</code> 검색·스트리밍 인코딩·장기 작업 전역 잠금, 상단 외부 64비트 <code>SFC</code>/<code>DISM</code> CMD 실행기, 182종 카탈로그 전수 정밀 점검(PS 5.1 비호환 제거·13종 스텁 복원)(<code>TS-78</code>~<code>TS-81</code>)</li>
      <li style="margin-bottom:8px;"><strong>v0.64.0</strong> — Windows Home 누락 도구(<code>gpedit.msc</code>·<code>gpupdate</code>·<code>secedit</code>·<code>Clear-BCCache</code>·<code>winrm</code>) 자동 감지, 대체 레지스트리 우회(<code>[HOME_REG_FALLBACK]</code>), 실패 진단 오분류 방지, UI 우회 배너 및 <code>TS-77</code>(총 202종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.63.2</strong> — SFC · DISM · 마스터 복구 단계별 타임아웃 확대: <code>sfc</code>/<code>chkdsk</code> 30분, <code>dism</code> 60분, <code>master-repair</code> 90분 및 분/초 병기 오류 메시지 적용</li>
      <li style="margin-bottom:8px;"><strong>v0.63.1</strong> — SFC · DISM 실행 안정화: <code>sfc</code>/<code>dism</code> 장기 타임아웃 및 대소문자 무관 감지, <code>Sysnative</code> 64비트 우선 탐색, Electron/Tauri UTF-16LE 자동 디코딩 및 <code>stdin</code> 닫기, 스크립트 하드닝(<code>CBS.log</code> 안내·진행률 필터링) 및 <code>TS-76</code>(총 199종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.63.0</strong> — Windows Home(<code>Core</code>·<code>CoreSingleLanguage</code>·<code>CoreN</code>) 호환 대비책 전면 적용: <code>evaluateFixPreflight</code> Home 분기(<code>Hyper-V</code> 사전 차단 및 <code>resetSecPol</code>·<code>resetGPO</code>·<code>gpedit</code> 안내), <code>EnableLUA=1</code> 직접 복원 폴백, 장치 암호화(Device Encryption) 복구 키 안내, 사전 점검 바 호환 모드 표시 및 <code>TS-75</code>(총 196종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.62.0</strong> — 대형 탭·모달(<code>ExtraTab</code> 72% 감량·<code>DeliveryReportTab</code>·<code>CustomPrintTemplateModal</code>) 5개 모듈 분리, 182개 인라인 복구 래퍼 제거 및 <code>evaluateFixPreflight</code> 단일 사전 점검 통합, 수리 영수증 공임·부품 단가 프리셋 8종·커스텀 관리·공급가/부가세(10%) 토글·자동 합계 추가 및 <code>TS-74</code>(총 193종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.61.2</strong> — 출고 검수서 상단 워크플로우 2단 툴바 정리, 진단 반영 시 <code>boardSerial</code> 보존, <code>ExtraTab</code> 서비스 복구 카탈로그 통합, 커스텀 인쇄 모달 PDF 파일명 실시간 반영·언마운트 가드, 수신함 원격 이미지 URL 정제·수신 페이로드 객체 검증, 문서 현행화 및 <code>TS-73</code>(총 190종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.61.1</strong> — 심층 자가 점검 감사 패치: 인쇄 직인·서명 URL 속성 이스케이프, 수신함 <code>편집 후 인쇄</code>(<code>report_edit</code>) 원본 시드 복원·기본 템플릿 보호·<code>seedOverrides</code> PDF 파일명 적용·언마운트 가드, <code>boardSerial</code> 영속화 및 초안/이력 상태 정렬, <code>MpCmdRun.exe</code>/<code>repairServices</code> 복구 명령 하드닝, 문서 현행화 및 <code>TS-72</code>(총 186종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.61.0</strong> — <code>::ERROR::</code>·종료코드 기반 복구 성공 판별 정확도 개선 및 카탈로그 하드닝, Windows CIM/WMI 부품 S/N(CPU·메인보드·RAM·비USB SSD·GPU) 자동 추출, 매장 프로파일 ↔ 커스텀 인쇄 템플릿 양방향 동기화, 수신함 <code>편집 후 인쇄</code>, 미사용 서버 백업(<code>.ahbibak.gz</code>)·예외동기화 백엔드 완전 제거 및 <code>TS-71</code>(총 182종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.60.0</strong> — 출고 검수서 생성 파일 이름 규칙(<code>{PREFIX}</code>·<code>{DATE}</code>·<code>{CUSTOMER}</code>·<code>{CERT}</code>·<code>{TAG}</code>·5종 프리셋·예약어/경로 탈출 정제) 미리 설정 모달 연동 및 <code>TS-70</code> 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.59.0</strong> — 매장용 출고 검수서·수리 내역 영수증 커스텀 인쇄 템플릿 모달(<code>A4</code>/<code>80mm</code> 감열지 실시간 샌드박스 미리보기·즉시 인쇄·PDF 저장) 신설 및 <code>TS-69</code> 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.58.0</strong> — 단일 포트 HTTP <code>수신 → 바로 인쇄</code> 전용 경량 <code>수신함 · 인쇄</code> 탭 복구(5초 자동 갱신·숨김 iframe 즉시 인쇄) 및 <code>TS-68</code> 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.54.0~v0.57.0</strong> — 허위 터미널/데몬 모의 항목(<code>CommandTerminal</code> 등), 과설계 예외 차트/중앙 동기화 패널(<code>recharts</code> 제거, 2탭 CRUD 유지), 설치형 백업/복원 카드 정리(<code>TS-66</code>~<code>TS-67</code>)</li>
      <li style="margin-bottom:8px;"><strong>v0.51.0~v0.53.0</strong> — 기준선 컷오프·4상태 사후 검증 감사(<code>TS-63</code>), 레지스트리/파일 시스템 상태 지문 캐시(<code>TS-64</code>), 설정 모달 2단계 베이스라인 초기화 및 전체 재검사 동기화(<code>TS-65</code>) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.49.0~v0.50.0</strong> — 상단 바 Windows 시스템 복원 지점 버튼 및 <code>package-lock.json</code> 정합화(<code>TS-61</code>), 스캔 예외 격리·실시간 오류 스트림·상세 오류 리포트 원클릭 복사 및 Vite 순환 청크 해소(<code>TS-62</code>)</li>
      <li style="margin-bottom:8px;"><strong>v0.48.0</strong> — <code>SrtTrail.txt</code>, <code>ntbtlog.txt</code>, <code>dism.log</code>, <code>Setup.evtx</code>, <code>CompatData*.xml</code>, <code>BlueBox.log</code>, <code>CodeIntegrity</code>, <code>WER Report.wer</code>, <code>powercfg</code>/<code>SRUDB.dat</code> 등 확장 Windows 기록 18종 통합(심층 110개 / 빠른 점검 49개) 및 <code>TS-60</code>(총 157종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.45.0~v0.47.1</strong> — 전역 원클릭 대체 복구 알림 UI·DISM/WMI/최적화 대체 전략 확장, URL/호스트/메타데이터 검증, <code>DISM·WMI 고속 제외</code> 실시간 예상/단축 시간 표시 및 <code>TS-56</code>~<code>TS-59</code> 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.41.0~v0.44.0</strong> — 오탐지 예외 수동 조회/추가/삭제 관리 대화상자, 실시간 <code>Auto-Guard</code> 요약 카드 및 원클릭 관리자 승격·대체 복구 추천(<code>TS-52</code>~<code>TS-55</code>) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.40.0</strong> — 가정·사무용 고오탐지 예외 자동 등록 엔진(<code>autoRegisterFalsePositiveExceptions</code>) 및 규칙 확장(44종 → 50종: Defender 정의 지연·48시간 NDIS 경고·오프라인 하이브 CrashControl/TdrDelay·가정용 wscsvc/DNS 캐시 지연), <code>RealTime=false</code> 근거 기반 <code>Auto-Guard</code>, 관리 서랍 토글/<code>자동 등록됨</code> 배지/비우기 및 <code>TS-51</code>(총 134종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.39.1</strong> — 심층 자가 점검 감사 패치: 실패 진단 원시 오류 격리 및 단일 자리 Win32 코드(<code>Error 5</code>/<code>2</code>/<code>3</code>) 추출, 서버 백업 복원 인덱스 중복 제거·리비전 우선 병합·이동 샤드 정리, 백업 카드 오류 알림·클램핑·<code>Escape</code> 취소, 설정 모달 재오픈/이벤트 동기화·오류 배너 아이콘·타이머 정리·보증 기간 클램핑, Base64 패딩 보정 및 <code>TS-50</code>(총 131종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.39.0</strong> — 가정·사무용 고(高)오탐지 자동 필터링 확장(35종 → 44종: CBS/Panther 로그, 이벤트 급증, 일시적 BITS, Hosts, WinHTTP 프록시, NlaSvc, 유휴 msiexec, 가정용 VSS/단발성 드라이버 경고), 연관 실제 오류·용량 부족·<code>critical</code> 등급 동반 시 자동 유지 보호(<code>Auto-Guard</code>), UI 배지·4종 리포트(CSV <code>GUARDED</code>) 연동 및 <code>TS-49</code>(총 128종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.38.0</strong> — 전역 설정 모달(<code>SettingsModal</code>, 헤더·<code>Ctrl+Shift+P</code> 진입) 및 공용 매장 도장·담당자 사인 이미지 업로드/미리보기 컴포넌트(드래그 앤 드롭·PNG/JPG/WebP 검증·자동 압축·확대 <code>Escape</code>·A4 서명란 미리보기·출고 검수서 실시간 동기화) 신설 및 <code>TS-48</code>(총 125종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.37.0</strong> — 해결 실패 원인 판별 · 판단 근거 엔진(실제 <code>exitCode</code>/<code>stderr</code>/<code>stdout</code>/반복 실패 수집 기반 명령어 오류 vs 환경·권한 차단 vs 다른 해결 방법 권장 4단계 분류 및 원클릭 대체 복구 추천) 및 <code>TS-47</code>(총 123종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.36.0</strong> — <strong>설치형(Install) 전용</strong> 보고서 수신 서버 자료 보호 백업·복원 엔진(<code>.ahbibak.gz</code> 단일 압축 번들 · SHA-256 상수 시간 검증 · 공유 키 해시 제외 · 자동/수동 백업 · 외부 저장/복원 · 복원 전 안전 백업 <code>pre_restore</code> · 안전 병합/전체 교체) 및 <code>TS-46</code>(총 120종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.35.0</strong> — 출고 검수서 매장 도장·담당자 사인 사진 입력/보안 검증 및 A4 출력, 매장 맞춤 문서번호·주문번호 규칙 설정, 저장장치 구성·OS 설치 디스크 표시에서 담당자용 USB 장치 자동 제외 및 <code>TS-45</code>(총 118종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.34.0</strong> — 일반 가정·사무용 무영향 Windows 오류 35종 엄선 제외 분류(<code>가정·사무용 권장</code> 33종 / <code>가정용 전용</code> 35종), 전용 관리 서랍·요약/상세 필터·원클릭 무시 이동·4종 리포트 반영 및 <code>TS-44</code>(총 114종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.33.2</strong> — 심층 자가 점검 감사 기반 Tier 3 VBS WMI 따옴표 안전 순회·4중 훅 정리, 원자적 <code>.tmp</code> 삭제·서버 설정 검증 및 실행 중 포트 실시간 재바인딩, <code>ServerSyncModal</code> 재오픈 동기화·<code>Escape</code> 접근성·재부팅 완료 유예 및 <code>TS-43</code>(총 111종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.33.1</strong> — Windows Update 재부팅 후 SID 작업 스케줄러(<code>PT6S</code>)·<code>schtasks.exe /RL HIGHEST</code>·UTF-16LE 시작프로그램 VBScript 보조 훅·<code>shutdown 1190</code> 타이머 해제 및 전 과정 단계별 진행 레일·<code>TS-42</code>(총 108종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.33.0</strong> — 출고 검수서·자동 진단 보고서 LAN 서버 전송(IP 설정·세션 공유 키·오프라인 대기열), <strong>설치형(Setup) 전용</strong> <code>서버 수신함</code>(월별 분할 <code>.json.gz</code>·SHA-256 중복 차단·원자적 쓰기·<code>scrypt</code> 인증·CSV 내보내기) 및 <code>TS-41</code>(총 105종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.32.0</strong> — 출고 검수 보고서 Electron 네이티브 <code>printToPDF</code> A4 PDF 즉시 내보내기, 웹/Tauri 안전 인쇄 폴백, <code>sandbox=""</code> 미리보기 모달 및 <code>TS-40</code>(총 103종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.31.0</strong> — 출고 검수 체크리스트 12개 항목 개별 제외·복원(최종 판정·일괄 처리·A4/TXT 자동 생략·기본 제외 저장·프리셋 연동) 및 <code>TS-39</code>(총 101종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.30.0</strong> — 출고 검수 특이사항·무상 보증/A/S 안내 문구(1,000자) 기본 저장 및 재사용 상용구 관리·<code>TS-38</code>(총 99종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.29.0</strong> — 출고 검수 체크리스트 12개 전 항목 한/영 자주 쓰는 메모 프리셋 5종(드롭다운+자동완성)·<code>빈 메모 대표값 채우기</code> 및 <code>TS-37</code>(총 97종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.28.0</strong> — 출고 검수 체크리스트 내장 프리셋 6종·사용자 맞춤 프리셋 저장, <code>정상</code>/<code>해당없음</code>/<code>불량</code>/<code>대기</code> 다중 상태 일괄 변경 및 <code>TS-36</code>(총 95종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.27.0</strong> — 다중 저장장치(NVMe/SATA/HDD) 자동 감지 및 <code>Windows 설치됨</code> OS 디스크 우선 정렬·별도 분리 표기(UI·A4/TXT)·<code>TS-35</code>(총 93종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.26.0</strong> — PC 판매점 전용 <code>출고 검수서</code> 탭 신설(자동 스캔 사양·점수 기입, 매장/고객 정보, 12개 체크리스트, 최종 출고 판정, A4 확인서 인쇄)·<code>TS-34</code>(총 91종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.25.0</strong> — 12종 다중 교차 PC 환경 관계 판정 엔진(<code>evaluateEnvironmentRelationships</code>) 및 요약 뷰·MD/HTML/쉬운 요약 반영·<code>TS-33</code>(총 89종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.24.0</strong> — 진단 결과 원클릭 인쇄·쉬운 요약(<code>.txt</code>) 저장, <code>DiagnosticHeaderToolbar</code>·<code>DiagnosticStabilizeCard</code> 분리 및 <code>TS-32</code>(총 87종) 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.23.0</strong> — 상단 <code>간단</code> / <code>전문가</code> 모드 전환 토글 신설(간단 모드 기본) 및 <code>TS-31</code>(총 85종) 단위 테스트 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.14.0~v0.22.0</strong> — PC 환경 맞춤 오진 방지(타사 백신/Code 45), 일괄 복구 전 자동 백업·원클릭 롤백, WinPE EFI/BCD 재구축 및 타사 드라이버 백업/일괄 제거/원클릭 복원, BSOD↔드라이버 매칭, GPO/MDM/Intune/Entra ID 정책 잠금(2단계 개별 해제·사유 메모·감사 이력), 이동식/하이브 JSON·CSV·HTML 입출력·비교 및 요약 우선 뷰·패널 모듈 분리(<code>TS-12</code>~<code>TS-30</code>, 83종 단위 테스트)</li>
      <li style="margin-bottom:8px;"><strong>v0.13.0</strong> — 오류 처리 후 자동 재부팅 시작 시 <strong>"앱 오류 수집 중" 전용 팝업 창(<code>POST_REBOOT_COLLECTION</code>)</strong> 신설(부팅 동기 감지, 실시간 4단계 진행률·8대 영역 수집 현황, 대기 건너뛰기, 백그라운드 숨기기/재열기, 전후 비교 요약 및 36종 단위 테스트)</li>
      <li style="margin-bottom:8px;"><strong>v0.12.6</strong> — <code>REBOOT_GUIDANCE</code> 모달 모듈 로딩 오류 해결(핵심 셸 모달 정적 번들링 전환, <code>normalizeRebootResumeSession</code> 세션 안전 정규화 및 34종 단위 테스트)</li>
      <li style="margin-bottom:8px;"><strong>v0.12.5</strong> — WinPE 자동 스캔 즉시 종료 및 거짓 정상 표시 수정(쓰기 가능 RAMDisk Temp 실측, Tauri 네이티브 <code>run_cmd</code>, CMD OS 드라이브 탐색, 8대 영역 CMD 오프라인 진단 엔진, 부트스트랩 선대기·프로브 실패 경고 표출)</li>
      <li style="margin-bottom:8px;"><strong>v0.12.4</strong> — 심층 자가 점검 감사 기반 Electron/Tauri <code>save-file</code> 경로 탈출 차단 및 <code>clean_win_path</code> 보강, IPC·PowerShell 입력/날짜/GUID 검증(<code>safePayload</code>) 전수 적용, CMD <code>EditionID</code>·<code>winpeDialog</code> 수정, 도메인 격리 기준선(<code>maxIso</code>)·빠른/심층 프로브·동적 <code>$sysDrv</code> 정합화 및 27종 단위 테스트(<code>npm test</code>) 구축</li>
      <li style="margin-bottom:8px;"><strong>v0.12.3</strong> — 재부팅 복귀 후 Windows 부팅 경과 시간·<code>TrustedInstaller</code> 활성 여부 기반 <code>5~18초</code> 가변 안정화 대기 카운트다운, <strong>바로 재검증 시작</strong> 즉시 건너뛰기 UI, 기준선 재설정 및 비재부팅 즉시 재검증 <code>2초</code> 대기 추가</li>
      <li style="margin-bottom:8px;"><strong>v0.12.2</strong> — 8대 점검 영역 카드 설명 최신화, 영역별 세부 점검 목록 <strong>항목 보기/펼치기</strong> 아코디언 및 심층 스캔용 <strong>DISM·WMI 고속 제외</strong> 토글 추가</li>
      <li style="margin-bottom:8px;"><strong>v0.12.1</strong> — 심층 자가 점검 감사 기반 PowerShell 5.1 정규식 이스케이프 누락 43개소 수정, WinPE 오프라인 복구 27종 완비(<code>fixWinRE</code>·<code>fixPnP</code>·<code>defenderScan</code>), 클러스터 오분류 해소, <code>SAM</code> 검증 언로드·동적 <code>ControlSet</code> 보강 및 문서/버전 일원화</li>
      <li style="margin-bottom:8px;"><strong>v0.12.0</strong> — 심층 92개 / 빠른 점검 49개 프로브 완성(CPU·GPU·UBR·KB·복원지점 텔레메트리, EFI ESP 여유·<code>bcdedit</code>·<code>ProfileList\*.bak</code>·<code>fltMC</code>·TCP Auto-Tuning·<code>powercfg</code>·<code>PrintService</code>·Defender 예외·방화벽 프로필 및 WinPE 오프라인 확장)</li>
      <li style="margin-bottom:8px;"><strong>v0.11.0</strong> — 하드웨어/보안/신뢰성 텔레메트리(메인보드·BIOS·RAM·Secure Boot·TPM·BitLocker·VBS·안정성 지수·배터리 수명) 및 <code>w32tm</code>·<code>CBS.log</code>·<code>LiveKernelReports</code>·<code>setupapi.dev.log</code>·NTFS Dirty·SSD/NVMe 수명·WinPE BitLocker 잠금 탐지(심층 81/빠른 49)</li>
      <li style="margin-bottom:8px;"><strong>v0.10.1</strong> — <code>SYSTEM\Select</code>·<code>BootExecute</code>·<code>.exe</code> 연결·<code>IFEO</code>·<code>AppInit_DLLs</code>·<code>RegBack</code> 복구 6종 추가, <code>Winlogon</code> 누락 탐지 수정, 검증 언로드·하이브 안전 백업 및 백업 후 일괄 복구 UI 구현</li>
      <li style="margin-bottom:8px;"><strong>v0.10.0</strong> — 오프라인 Windows 드라이브 선택 및 레지스트리 하이브 마운트 진단 기능 신설(외장/이동식·수동 드라이브 지정, <code>SYSTEM</code>/<code>SOFTWARE</code>/<code>SAM</code> 임시 마운트 정밀 감사 UI 및 부팅 드라이버·<code>SafeBoot</code>·13종 서비스·<code>Winlogon</code>·정책 자동 스캔/오프라인 복구)</li>
      <li style="margin-bottom:8px;"><strong>v0.9.7</strong> — Tauri 포터블 관리자 권한 획득 실패 수정(Win32 <code>CheckTokenMembership</code>/<code>TokenElevation</code>·<code>fltmc</code> 전환, <code>__COMPAT_LAYER</code> 정리 및 <code>ShellExecuteW("runas")</code> 승격, <code>systemApi</code> 폴백 종료 방지·<code>Footer</code> 안내 보강)</li>
      <li style="margin-bottom:8px;"><strong>v0.9.6</strong> — 심층 자가 점검 감사 및 오류 수정(<code>activeExecCountRef</code> 동시 실행 카운터, 통합 <code>activeTaskLock</code>·<code>inert</code> 단축키 우회 차단, 상단 창 제어 <code>z-[195]</code> 유지, 실시간 진행 바·스캔 중지 버튼, 다운로드/재부팅 모달 <code>ESC</code> 보호, 무시된 업데이트 깜빡임 억제 및 <code>online</code> 복구 재조회)</li>
      <li style="margin-bottom:8px;"><strong>v0.9.5</strong> — 상단 우측 깜빡이는 업데이트 아이콘 클릭 트리거 개편, 작업 중 중복 실행 방지 전역 백드롭 잠금 및 다중 링·Shimmer 진행 애니메이션 강화</li>
      <li style="margin-bottom:8px;"><strong>v0.9.4</strong> — Windows Fix Wizard 지식베이스 동기화 강화 및 실행 직후 오프라인 지연 자동 재동기화(GitHub Raw/Pages 이중 미러 폴백, ID 중복 제거·변경분 추적, <code>15초~5분</code> 지수 백오프·<code>online</code>·네트워크 복구 도구 완료 후 자동 재시도 및 섹션 헤더 재동기화 UI)</li>
      <li style="margin-bottom:8px;"><strong>v0.9.3</strong> — WinPE 및 표준 PowerShell 5.1 스크립트 구문 안전성·예외 처리 감사(WinPE 관리자 판별 수정, 오프라인 하이브 <code>finally reg unload</code> 보장, PS7·<code>.PSPath</code>·빈 배열 제거, 표준 SID·동적 드라이브·ASCII Hosts, WinPE 프로브 오류 표출·DISM <code>/ScratchDir</code>·<code>LOCALAPPDATA</code> 가드 및 RAM/CMD/업데이터 폴백 보강)</li>
      <li style="margin-bottom:8px;"><strong>v0.9.2</strong> — 윈도우 자동 오류 스캔 &amp; 정밀 해결 파이프라인 감사(PowerShell 5.1 <code>??</code> 제거, <code>needsReboot</code>·클러스터·182개 핸들러 정합성 일원화, <code>.reg</code> 백업 단일 인용부호 보호, WinPE/멀티부팅 대상 드라이브 전용 19종 오프라인 복구·호스트 가드 및 재검증 UI 보완)</li>
      <li style="margin-bottom:8px;"><strong>v0.9.1</strong> — 자동 업데이트 로직 전수 점검 및 보강(SemVer 2.0.0·캐시 우회·HTTPS 화이트리스트, 수동 열기 빈 모달 수정, 상단 바 업데이트 버튼·자동 확인 토글, Tauri 포터블 런타임 감지 수정, Electron/Tauri <code>.exe</code> <code>MZ</code> PE 검증 인앱 자동 다운로드 및 Setup/Portable 교체 설치 지원)</li>
      <li style="margin-bottom:8px;"><strong>v0.9.0</strong> — 블루스크린(BSOD) 코드 점검 스캔 확장(심층 69/빠른 48 프로브), 40종 BSOD 스톱 코드 카탈로그, Live/WinPE <code>.dmp</code> 미니덤프 헤더 직접 파싱·<code>BugCheck 1001</code>/<code>Kernel-Power 41</code> XML fallback, <code>CrashControl</code> 기록 점검 및 <code>enableMinidump</code>(182개 도구), <code>WHEA-Logger</code> 하드웨어 오류 전조 점검, 전용 스캔 프리셋 및 인라인 코드 조회 서랍 추가</li>
      <li style="margin-bottom:8px;"><strong>v0.8.4</strong> — 4차 심층 감사 기반 Electron <code>executePowerShell</code> 종료 코드 판정 통일, Electron/Tauri UAC 승격 취소 시 종료 방지 및 WinPE PowerShell 탐색 보강, Tauri <code>runCmd</code> UTF-8 Base64·<code>ProcessStartInfo</code> 안전 실행, <code>Footer</code> WinPE RAM 경로 연동, <code>logService</code> 후속 플러시 예약, <code>useSystem</code> 경로 이스케이프 및 미리보기 실행 가드 추가</li>
      <li style="margin-bottom:8px;"><strong>v0.8.3</strong> — 3차 심층 감사 기반 재부팅 실패 시 복귀 세션 롤백, Tauri <code>run_powershell</code> 종료 코드·<code>restart_as_admin</code> UAC 승격 보강, RAM 종료 정리 동기화, <code>ExtraTab</code>·<code>ModalRenderer</code>·<code>Ctrl+Wheel</code> 상한 수정 및 <code>install.bat</code> Core 방화벽 규칙 정렬</li>
      <li style="margin-bottom:8px;"><strong>v0.8.2</strong> — 2차 심층 감사 기반 RAM 가속 종료 스크립트·Electron <code>diskpart</code> 폴백 정규식·명령 팔레트 <code>ESC</code> 전파·<code>WizardGuideModal</code> 상태 초기화·UI 배율 하한(<code>80%</code>) 수정 및 삭제된 스크립트 참조·문서 정비</li>
      <li style="margin-bottom:8px;"><strong>v0.8.1</strong> — 전수 코드 감사 기반 도메인 기준선(<code>FIX_TO_DOMAINS</code>) 전 복구 키 완비, PowerShell·재부팅 실패 감지 정확도 및 <code>RebootToast</code> 실패 복구 보완, Tauri 외부 URL(<code>&amp;</code> 쿼리 포함) 기본 브라우저 안전 실행 개선, 전체 문서 최신화</li>
      <li style="margin-bottom:8px;"><strong>v0.8.0</strong> — 수정 기준선 서비스(<code>remediation_baseline.json</code>)로 수정 전 과거 이벤트 오진 자동 차단, 재부팅 후 <strong>해결 확인 / 추가 점검 필요 / 적용 실패</strong> 항목별 검증 감사 UI 및 <strong>기준선 초기화</strong> 기능 추가</li>
      <li style="margin-bottom:8px;"><strong>v0.7.2</strong> — Tauri 및 Electron 데스크톱 앱 내 외부 웹 링크(<code>http://</code>, <code>https://</code>, <code>mailto:</code>) OS 기본 브라우저 안전 실행 연동</li>
      <li style="margin-bottom:8px;"><strong>v0.7.1</strong> — <code>disableFastStartup</code>·<code>fixWinRE</code> 누락 핸들러 및 카탈로그 폴백 보강, 재부팅 안내 모달·상단 바·진단 배너 재열기 경로 전면 복구</li>
      <li style="margin-bottom:8px;"><strong>v0.7.0</strong> — 재부팅 안내 모달(15초 카운트다운), Windows 작업 스케줄러/<code>RunOnce</code> 1회성 <code>--resume-after-reboot</code> 자동 복귀 및 <code>pending.xml</code> 해제 후 재부팅 뒤 <code>DISM</code>/<code>SFC</code> 이어서 실행·검증 구현</li>
      <li style="margin-bottom:8px;"><strong>v0.6.10</strong> — 미사용 레거시 오버레이·구형 모달·다중 모듈 분기 코드 및 오래된 문서 참조 제거, <code>build.bat</code>·<code>build.ps1</code>·<code>build_release.bat</code>·<code>build_web.bat</code>·<code>install.bat</code>·<code>sync_version.js</code> 오류 수정 및 로컬 자동화 스크립트 일괄 검증</li>
      <li style="margin-bottom:8px;"><strong>v0.6.9</strong> — 자동 오류 스캔 헤더 제목·툴바 2단 분리로 세로 압착 현상 해소, 메인 컨테이너 여백 축소 및 전체 탭·프리셋·푸터 반응형 줄바꿈 레이아웃 정리</li>
      <li style="margin-bottom:8px;"><strong>v0.6.8</strong> — Tauri v2 Windows 매니페스트에 <code>Microsoft.Windows.Common-Controls</code> v6.0.0.0 의존성 및 <code>PerMonitorV2</code> DPI 설정을 추가해 <code>TaskDialogIndirect</code> 시작 지점 오류 해결</li>
      <li style="margin-bottom:8px;"><strong>v0.6.7</strong> — Electron 단일 포터블(<code>AhBi_BaroFix-Portable-v0.6.7.exe</code>) 및 Tauri v2 초경량 포터블(<code>AhBi_BaroFix-Tauri-Portable-v0.6.7.exe</code>) 생성·릴리즈 파이프라인과 포터블 런타임 우선 업데이트 지원 추가</li>
      <li style="margin-bottom:8px;"><strong>v0.6.6</strong> — Electron 앱 상단 우측 최소화·최대화/복원·닫기 창 제어 버튼 복구, Tauri v2 데스크톱 런타임 및 Windows NSIS 인스톨러(<code>AhBi_BaroFix-Tauri-Setup-v0.6.6.exe</code>) 빌드·릴리즈 파이프라인 추가</li>
      <li style="margin-bottom:8px;"><strong>v0.6.5</strong> — 구 메뉴 왼쪽 슬라이더 트리 메뉴 및 상단 전환 토글 완전 제거, 단일 메인 작업 영역으로 UI 레이아웃 정돈</li>
      <li style="margin-bottom:8px;"><strong>v0.6.4</strong> — GitHub Actions 릴리즈 상태 확인 안정화 및 NSIS 인스톨러 매크로(<code>customInit</code>) 컴파일 무결성 강화</li>
      <li style="margin-bottom:8px;"><strong>v0.6.3</strong> — GitHub Actions Node.js 24 네이티브 액션 전환(<code>checkout@v5</code>, <code>setup-node@v5</code>) 및 <code>main</code> 푸시 시 미게시 버전 자동 인스톨러 릴리즈 트리거 연동</li>
      <li style="margin-bottom:8px;"><strong>v0.6.2</strong> — 구글 블로거·GitHub 공식 배포 문서 추가 및 전체 문서·버전 동기화 범위 확장</li>
      <li style="margin-bottom:8px;"><strong>v0.6.1</strong> — GitHub Releases 실시간 자동 업데이트 알림 팝업 통합, Windows 전용 CI/CD 단일 인스톨러 릴리즈 자동화, Unpacked Multi-File 설치 구조 전환, 기존 설치 삭제/덮어쓰기 선택 안내, <code>/S</code> 무인 설치 및 기본·버전별 방화벽 규칙 자동 등록 구현</li>
      <li style="margin-bottom:8px;"><strong>v0.6.0</strong> — 스캔 시작 전 사전 점검 스트립, WinPE/멀티부팅 대상 OS 드라이브 선택기 및 볼륨 재탐색, 앱 실행 시 빠른 점검 자동 시작 옵션, 동적 예상 소요 시간 산출, 원클릭 즉시 시작 프리셋 3종, 병렬 진행 실시간 상태·경과 시간 모니터 추가</li>
      <li style="margin-bottom:8px;"><strong>v0.5.0</strong> — 정밀 진단 프로브 67개(빠른 점검 47개) 확장, 제한 동시성 병렬 스캔 및 WinPE 오프라인 OS 자동 분기, 실행 전 명령 미리보기·자동 <code>.reg</code> 백업·실패 대처 가이드·HTML 인쇄 리포트 추가, 통합 명령 팔레트(<code>Ctrl+Shift+P</code>) 고도화</li>
      <li style="margin-bottom:8px;"><strong>v0.4.0</strong> — 점검 영역 4개→8개 세분화, 한글/터치 입력기(IME) 프로브 및 전체 선택/해제 제어·스캔 프로필·근본 원인 클러스터 연동 강화</li>
      <li style="margin-bottom:8px;"><strong>v0.3.0</strong> — 정밀 진단 프로브 60개 확장, 근본 원인 클러스터 상관분석 및 3단계 안전 일괄 복구, 이전 스캔 대비 상태 변화 추적(Diff) 및 사용자 스캔 프로필 저장 지원</li>
      <li style="margin-bottom:8px;"><strong>v0.2.0</strong> — Windows Fix Wizard 공개 지식베이스(217+건) 실시간 자동 동기화 및 3계층 오프라인 캐시, 읽기 전용 안전 해결 모달, 자동 스캔·증상 마법사·전체 검색 통합 연동</li>
      <li style="margin-bottom:8px;"><strong>v0.1.0</strong> — Windows 자동 스캔 시 블루스크린(BSOD) BugCheck 스톱 코드 및 Minidump 정밀 분석과 원클릭 해결 자동 매핑 추가</li>
      <li><strong>v0.0.0</strong> — AhBi_BaroFix 초기 클린 릴리즈(간소화 헤더, 51개 프로브 자동 진단 및 원클릭 복구 스위트 기반 구축)</li>
    </ul>
  </div>

  <!-- 10. 추천 태그 (한글+영문, 20개 이하, 200글자 이내) -->
  <h2 style="font-size:19px;color:#0f172a;border-left:4px solid #4f46e5;padding-left:12px;margin:26px 0 12px 0;">
    9. 추천 태그 (Labels)
  </h2>
  <p style="background:#f8fafc;border:1px dashed #cbd5e1;padding:12px 14px;border-radius:10px;font-family:monospace;font-size:13px;color:#334155;">
    AhBi_BaroFix,AhBiYout,CISNET,청운정보시스템,윈도우오류수정,블루스크린해결,WindowsRepair,WinPE,BSOD,시스템최적화,원클릭복구,자동진단,Windows11,Windows10,업데이트오류,네트워크복구,PC관리,GitHub
  </p>

</div>
```
