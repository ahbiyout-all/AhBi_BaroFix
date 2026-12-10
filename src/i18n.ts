import { Language } from './types';

export const I18N: Record<Language, any> = {
  KO: {
    appTitle: 'AhBi_BaroFix',
    rebootRequired: '⚠️ 작업 완료: 변경사항을 적용하려면 시스템 재부팅이 필요합니다.',
    rebootNow: '지금 재부팅',
    later: '나중에',
    installation: {
      title: 'AhBi_BaroFix 시작 설정',
      desc: '앱 실행 방식을 선택해주세요. 정식 설치를 통해 시스템 어디서나 편리하게 접근하거나, 흔적을 남기지 않는 포터블 모드를 사용할 수 있습니다.',
      install: '시스템에 정식 설치 (권장)',
      installDesc: 'Program Files에 앱을 복사하고 바탕화면 및 시작 메뉴 바로가기를 생성합니다.',
      portable: '포터블 모드로 즉시 실행',
      portableDesc: '설치 과정 없이 현재 위치에서 즉시 실행합니다. (USB 등에서 유용)',
      pathLabel: '설치 경로',
      startInstall: '설치 및 시작',
      installing: '시스템 설치 중...',
      success: '설치 완료!',
      successDesc: 'AhBi_BaroFix가 시스템에 성공적으로 설치되었습니다.',
      close: '앱 시작하기',
      error: '설치 중 오류가 발생했습니다.',
      eulaTitle: '사용자 라이선스 및 이용 약관',
      eulaDesc: 'AhBi_BaroFix를 사용하시기 전에 아래 약관을 반드시 읽고 동의해 주시기 바랍니다.',
      eulaContent: `[AhBi_BaroFix 이용 약관]

1. 용도: 본 프로그램은 Windows 네트워크 설정 최적화 및 시스템 복구를 돕는 도구입니다.
2. 시스템 변경: 본 프로그램은 방화벽, 레지스트리, 서비스 상태 등 시스템의 핵심 설정을 변경합니다.
3. 면책 조항: 개발자는 본 프로그램 사용으로 인해 발생하는 예기치 못한 시스템 오류, 데이터 손실 또는 하드웨어 문제에 대해 법적 책임을 지지 않습니다. 중요한 작업 전에는 반드시 시스템 복원 지점을 생성할 것을 권장합니다.
4. 권한: 일부 기능은 관리자 권한을 필요로 하며, 사용자는 이에 동의한 것으로 간주합니다.
5. 데이터: 본 앱은 성능 향상을 위해 익명의 시스템 진단 정보를 수집할 수 있으며, 사용자의 개인 식별 정보는 수집하지 않습니다.`,
      agree: '약관에 동의하며 계속합니다',
    },
  },
  EN: {
    appTitle: 'AhBi_BaroFix',
    rebootRequired: '⚠️ Completed: System reboot is required to apply changes.',
    rebootNow: 'Reboot Now',
    later: 'Later',
    installation: {
      title: 'AhBi_BaroFix Startup',
      desc: 'Please choose how to run the app. You can install it for easy access from anywhere, or use portable mode to leave no traces.',
      install: 'Install on System (Recommended)',
      installDesc: 'Copies the app to Program Files and creates Desktop/Start Menu shortcuts.',
      portable: 'Run as Portable',
      portableDesc: 'Run immediately from the current location without installation. (Useful for USB drives)',
      pathLabel: 'Installation Path',
      startInstall: 'Install & Start',
      installing: 'Installing to system...',
      success: 'Installation Complete!',
      successDesc: 'AhBi_BaroFix has been successfully installed on your system.',
      close: 'Start App',
      error: 'An error occurred during installation.',
      eulaTitle: 'User License & Terms of Use',
      eulaDesc: 'Please read and agree to the following terms before using AhBi_BaroFix.',
      eulaContent: `[AhBi_BaroFix Terms of Use]

1. Purpose: This program is a tool to help optimize Windows network settings and system recovery.
2. System Changes: This program modifies core system settings including firewall, registry, and service states.
3. Limitation of Liability: The developer is not legally responsible for any unexpected system errors, data loss, or hardware issues arising from the use of this program. It is highly recommended to create a system restore point before performing major tasks.
4. Permissions: Some features require administrator privileges, and the user is deemed to have agreed to this.
5. Data: This app may collect anonymous system diagnostic information to improve performance; it does not collect any personally identifiable information.`,
      agree: 'I agree to the terms and continue',
    },
  },
};
