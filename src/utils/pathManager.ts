
import { Language } from '@/types';
import { bootstrapSystemEnv } from '@/services/systemBootstrapper';

export interface PathConfig {
  base: string;
  logs: string;
  backups: string;
  registry: string;
  wifi: string;
  temp: string;
  storage: string;
}

export class PathManager {
  private static config: PathConfig | null = null;
  private static isWinPE: boolean = false;
  private static targetOSDrive: string = 'C:';

  static async initialize() {
    const data = await bootstrapSystemEnv();
    
    this.isWinPE = data.isWinPE;
    this.targetOSDrive = data.targetDrive;

    const base = data.basePath;
    this.config = {
      base,
      logs: `${base}\\Logs`,
      backups: `${base}\\Backups`,
      registry: `${base}\\Backups\\Registry`,
      wifi: `${base}\\Backups\\WiFi`,
      temp: `${base}\\Temp`,
      storage: `${base}\\Storage`
    };
  }

  static getConfig(): PathConfig {
    if (!this.config) {
      // Fallback if not initialized
      return {
        base: 'C:\\AhBiYout_Helper',
        logs: 'C:\\AhBiYout_Helper\\Logs',
        backups: 'C:\\AhBiYout_Helper\\Backups',
        registry: 'C:\\AhBiYout_Helper\\Backups\\Registry',
        wifi: 'C:\\AhBiYout_Helper\\Backups\\WiFi',
        temp: 'C:\\AhBiYout_Helper\\Temp',
        storage: 'C:\\AhBiYout_Helper\\Storage'
      };
    }
    return this.config;
  }

  static getIsWinPE() {
    return this.isWinPE;
  }

  static getTargetOSDrive() {
    return this.targetOSDrive;
  }

  static setTargetOSDrive(drive: string) {
    const letter = String(drive || 'C').trim().replace(/[^A-Za-z]/g, '').toUpperCase();
    this.targetOSDrive = letter ? `${letter[0]}:` : 'C:';
  }

  static getLocalizedPathDesc(lang: Language): string {
    const path = this.getConfig().base;
    return lang === 'KO' 
      ? `데이터 저장 위치: ${path}` 
      : `Data storage location: ${path}`;
  }
}
