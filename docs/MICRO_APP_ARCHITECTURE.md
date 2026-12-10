# 🔌 AhBiYout Helper - Independent Micro-App Plugin Architecture Specification (v18.1.2)

본 문서는 **AhBiYout Helper v18.1.2**에 적용된 **독립 컴파일 모듈(Independent Micro-App) 및 플러그인 아키텍처**의 기술 사양, 커널 버스 IPC, 동적 모듈 로더, UAC 자동 승격 및 빌드 파이프라인 명세를 다룹니다.

---

## 1. 아키텍처 개요 (Overview)

AhBiYout Helper는 단일 거대 monolithic 구조에서 벗어나, 6개 핵심 기능 영역을 **독립적으로 컴파일/실행 가능한 마이크로 앱 모듈(Micro-App Modules)** 및 **동적 플러그인 레지스트리**로 분리 전환되었습니다.

### 🎯 핵심 설계 목표
1. **독립 바이너리 패키징**: 각 모듈(`Dashboard`, `Performance`, `Disk Cleaner`, `OS Repair`, `Sharing`, `Themes`)은 메인 대시보드 없이 개별 독립 `.exe` 바이너리로 개별 패키징 및 독립 단독 실행이 가능합니다.
2. **장애 격리 (Fault Isolation & Trapping)**: 특정 마이크로 앱 모듈 내부에서 심각한 런타임 예외가 발생하더라도 대시보드 코어 및 타 모듈은 크래시되지 않으며, `MicroAppErrorBoundary` 샌드박스에서 예외를 포획하여 모듈 자가 재부팅을 수행합니다.
3. **중앙 IPC & 이벤트 버스 (`KernelBus`)**: 모듈 간 결합을 최소화하면서 실시간 상태 변경(탭 전환, 리소스 센서 갱신, 로그 전달 등)을 발행/구독(Pub/Sub) 구조로 전달합니다.
4. **공유 런타임 벤더 스코프 (`__AHBIYOUT_VENDOR__`)**: 전역 메모리 상에 React, Lucide Icons, Common Store 등의 공유 인스턴스를 유지하여 모듈의 번들 용량 및 RAM 사용량을 최소화합니다.
5. **UAC 관리자 권한 자동 승격 (Auto-Elevation)**: 일반 권한으로 독립 모듈을 실행하더라도, 매니페스트 `requireAdministrator`와 UAC 감지 루틴을 통해 자동으로 관리자 권한을 획득합니다.

---

## 2. 모듈 사양 및 독립 바이너리 맵 (Module Specifications)

| 모듈 ID | 독립 실행 파일명 (`executable`) | 모듈명 (KO/EN) | 카테고리 | 관리자 권한 |
| :--- | :--- | :--- | :--- | :--- |
| `dashboard` | `AhBiYout_Dashboard.exe` | 대시보드 & 모니터링 | `KERNEL_REPAIR` | N/A (General) |
| `performance` | `AhBiYout_Performance.exe` | 성능 & 게이밍 튜닝 | `PERFORMANCE_TUNING` | **필수 (Admin)** |
| `disk` | `AhBiYout_Cleaner.exe` | 저장공간 & 디스크 파지 | `HARDWARE_DISK` | **필수 (Admin)** |
| `repair` | `AhBiYout_Repair.exe` | OS 무결성 & 부팅 복구 | `KERNEL_REPAIR` | **필수 (Admin)** |
| `network_accounts` | `AhBiYout_Sharing.exe` | 네트워크 & 계정 공유 | `NETWORK_SECURITY` | **필수 (Admin)** |
| `themes` | `AhBiYout_Themes.exe` | 비주얼 테마 & 스타일 | `UTILITY` | N/A (General) |

---

## 3. 핵심 인터페이스 및 데이터 계약 (`MicroAppContract.ts`)

모든 마이크로 앱 모듈 및 플러그인은 아래의 공통 규격을 준수합니다.

```typescript
// /src/types/MicroAppContract.ts

export type MicroAppCategory =
  | 'KERNEL_REPAIR'
  | 'PERFORMANCE_TUNING'
  | 'HARDWARE_DISK'
  | 'NETWORK_SECURITY'
  | 'UTILITY';

export interface MicroAppMeta {
  id: string;
  executable: string;
  bundlePath: string;
  version: string;
  name: { KO: string; EN: string };
  description: { KO: string; EN: string };
  icon: string;
  tabId: string;
  enabled: boolean;
  standalone: boolean;
  requireAdmin: boolean;
  category: MicroAppCategory;
  sha256?: string;
}

export interface MicroAppContext {
  lang: 'KO' | 'EN';
  theme: any;
  runSystemAction: (action: string, payload?: any, description?: string, silence?: boolean, isHighRisk?: boolean) => Promise<any>;
  addLog: (msg: string, type?: 'info' | 'error' | 'success' | 'command') => void;
  editionId?: string;
  winVersion?: string;
  isExecuting?: boolean;
  hasPowerShell?: boolean;
}

export interface MicroAppContract {
  meta: MicroAppMeta;
  initialize: (context: MicroAppContext) => Promise<void>;
  mount: (container: HTMLElement, props?: any) => Promise<void>;
  unmount: () => Promise<void>;
  getStatus: () => MicroAppHealthStatus;
}
```

---

## 4. 중앙 IPC 커널 버스 (`KernelBus.ts`)

중앙 이벤트 버스는 Publish/Subscribe 패턴으로 작동합니다.

```typescript
// /src/services/kernelBus.ts
import { KernelBusEvent, MicroAppHealthStatus, MicroAppMeta } from '../types/MicroAppContract';

class KernelBusService {
  private listeners: Map<string, Array<(event: KernelBusEvent) => void>> = new Map();
  private healthRegistry: Map<string, MicroAppHealthStatus> = new Map();
  private moduleRegistry: Map<string, MicroAppMeta> = new Map();

  // 이벤트 발행
  public dispatch(event: KernelBusEvent): void { ... }

  // 이벤트 구독
  public subscribe(eventType: string, handler: (event: KernelBusEvent) => void): () => void { ... }

  // 모듈 헬스 상태 업데이트 및 관측
  public updateHealth(moduleId: string, status: Partial<MicroAppHealthStatus>): void { ... }
}
```

---

## 5. 장애 격리 트랩 (`MicroAppErrorBoundary.tsx`)

모듈 내부에서 예외 발생 시, 호스트 크래시를 전파하지 않고 샌드박스 UI를 띄워 모듈 재시작 기회를 제공합니다.

- **안전 보장**: 0% Crash Propagation (대시보드 코어 shell 수명 보장)
- **복구 기능**: `handleRetry()`를 통한 모듈 상태 초기화 및 자가 재부팅

---

## 6. 빌드 및 매니페스트 시스템

1. **`public/config.json`**:
   - 호스트 및 스탠드얼론 로더 설정 (`loaderSettings`)
   - 6개 모듈 구성 정보
2. **`public/module-manifest.json`**:
   - 모듈별 SHA-256 서명, 바이너리 매핑 및 무결성 검증 매니페스트
3. **`build_tauri_modules.bat`**:
   - Tauri 2.11 / Cargo 직결 빌드 파이프라인으로 6개 독립 모듈(`.exe`)을 고속 번들링
4. **`build.bat` / `build_release.bat`**:
   - `docs/PATCH_NOTES.md` 최신 버전을 기반으로 통합 NSIS 설치판 및 포터블 릴리즈 자동 패키징

---
*최종 작성일: 2026-08-19 (v18.1.2)*
*AhBiYout Helper Core Engineering Team*

