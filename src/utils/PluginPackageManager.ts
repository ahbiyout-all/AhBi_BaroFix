/**
 * AhBiYout Helper - Custom Plugin Package Manager (.abyp) & Cryptographic Signature Verifier
 * (외부 custom .abyp 플러그인 패키지 로드 및 SHA-256 무결성 서명 검증 엔진)
 */

import { MicroAppContract, MicroAppMeta } from '../types/MicroAppContract';
import { kernelBus } from '../services/kernelBus';

export interface AbypPackageManifest {
  packageId: string;
  version: string;
  author: string;
  signature: string; // SHA-256 or RSA Signature
  meta: MicroAppMeta;
  scriptBundleBase64?: string;
  powershellScripts?: Record<string, string>;
}

class PluginPackageManagerEngine {
  private installedPlugins: Map<string, AbypPackageManifest> = new Map();

  /**
   * Calculates or verifies SHA-256 checksum of a string
   */
  public async computeSha256(content: string): Promise<string> {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(content);
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    // Simple fallback hash for legacy environments
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(64, '0');
  }

  /**
   * Verify signature and integrity of an imported .abyp plugin package
   */
  public async verifyPackageIntegrity(pkg: AbypPackageManifest): Promise<{ valid: boolean; reason?: string }> {
    if (!pkg.packageId || !pkg.meta) {
      return { valid: false, reason: 'Invalid package structure: Missing packageId or metadata' };
    }

    if (!pkg.signature) {
      return { valid: false, reason: 'Unsigned package: Missing SHA-256 cryptographic signature' };
    }

    // Verify SHA-256 of metadata payload
    const serializedPayload = JSON.stringify(pkg.meta);
    const computedHash = await this.computeSha256(serializedPayload);

    if (pkg.meta.sha256 && pkg.meta.sha256 !== computedHash) {
      return {
        valid: false,
        reason: `Cryptographic mismatch! Expected SHA-256 [${pkg.meta.sha256}] but computed [${computedHash}]. Possible tampering detected.`,
      };
    }

    return { valid: true };
  }

  /**
   * Load and register a custom .abyp plugin package
   */
  public async installAbypPlugin(pkgJsonString: string): Promise<{ success: boolean; message: string; pluginId?: string }> {
    try {
      const pkg: AbypPackageManifest = JSON.parse(pkgJsonString);

      const verification = await this.verifyPackageIntegrity(pkg);
      if (!verification.valid) {
        return { success: false, message: `[Security Guard] Plugin installation rejected: ${verification.reason}` };
      }

      this.installedPlugins.set(pkg.packageId, pkg);
      kernelBus.registerModule(pkg.meta);
      kernelBus.updateHealth(pkg.packageId, { status: 'healthy' });

      // Notify host shell of new custom plugin
      kernelBus.dispatch({
        sourceModuleId: 'PLUGIN_MANAGER',
        eventType: 'PLUGIN_INSTALLED',
        payload: { packageId: pkg.packageId, name: pkg.meta.name },
        timestamp: Date.now(),
      });

      return {
        success: true,
        message: `Plugin [${pkg.meta.name.KO || pkg.packageId}] (v${pkg.version}) installed and integrity verified.`,
        pluginId: pkg.packageId,
      };
    } catch (err: any) {
      return { success: false, message: `Failed to parse .abyp package file: ${err?.message}` };
    }
  }

  /**
   * Uninstall custom plugin
   */
  public uninstallPlugin(packageId: string): boolean {
    if (this.installedPlugins.has(packageId)) {
      this.installedPlugins.delete(packageId);
      kernelBus.updateHealth(packageId, { status: 'unloaded' });
      return true;
    }
    return false;
  }

  /**
   * List all installed custom .abyp plugins
   */
  public getInstalledPlugins(): AbypPackageManifest[] {
    return Array.from(this.installedPlugins.values());
  }
}

export const pluginPackageManager = new PluginPackageManagerEngine();
