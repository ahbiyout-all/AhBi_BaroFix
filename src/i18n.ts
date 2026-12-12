import { Language } from './types';

export const I18N: Record<Language, {
  appTitle: string;
  rebootRequired: string;
  rebootNow: string;
  later: string;
}> = {
  KO: {
    appTitle: 'AhBi_BaroFix',
    rebootRequired: '⚠️ 작업 완료: 변경사항을 적용하려면 시스템 재부팅이 필요합니다.',
    rebootNow: '지금 재부팅',
    later: '나중에',
  },
  EN: {
    appTitle: 'AhBi_BaroFix',
    rebootRequired: '⚠️ Completed: System reboot is required to apply changes.',
    rebootNow: 'Reboot Now',
    later: 'Later',
  },
};
