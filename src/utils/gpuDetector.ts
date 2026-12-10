/**
 * GPU Detection Utility
 * Uses WebGL extensions to detect the actual physical graphics hardware
 * in browser / WebView environments without relying on static dummy data.
 */

export interface DetectedGpu {
  name: string;
  vendor: string;
  driver: string;
  vram: string;
  isDiscrete?: boolean;
}

export function detectBrowserGpu(): DetectedGpu | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return null;

    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    let rawRenderer = '';
    let rawVendor = '';

    if (ext) {
      rawRenderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '';
      rawVendor = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || '';
    }

    if (!rawRenderer) {
      rawRenderer = gl.getParameter(gl.RENDERER) || '';
      rawVendor = gl.getParameter(gl.VENDOR) || '';
    }

    if (!rawRenderer) return null;

    let cleanName = rawRenderer;

    // Handle ANGLE format: e.g. "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0, D3D11)"
    const angleMatch = rawRenderer.match(/ANGLE\s*\([^,]+,\s*([^,]+?)(?:Direct3D|vs_\d|OpenGL|\))/i);
    if (angleMatch && angleMatch[1]) {
      cleanName = angleMatch[1].trim();
    } else {
      // Remove leading ANGLE (...) wrapper if any
      cleanName = cleanName.replace(/^ANGLE\s*\([^,]*,\s*/i, '').replace(/\)$/, '').trim();
    }

    // Clean up Direct3D / OpenGL trailing tokens
    cleanName = cleanName.replace(/\s+Direct3D.*$/i, '')
                         .replace(/\s+vs_\d.*$/i, '')
                         .replace(/\s+D3D\d+.*$/i, '')
                         .replace(/\s+OpenGL.*$/i, '')
                         .trim();

    if (!cleanName || cleanName === 'WebGL' || cleanName === 'Generic') {
      cleanName = 'Standard Display Adapter';
    }

    const isNvidia = /nvidia|geforce|quadro|rtx|gtx/i.test(cleanName) || /nvidia/i.test(rawVendor);
    const isAmd = /amd|radeon|ati/i.test(cleanName) || /advanced micro devices/i.test(rawVendor);
    const isIntel = /intel|iris|uhd|arc/i.test(cleanName);
    const isApple = /apple/i.test(cleanName) || /apple/i.test(rawVendor);

    let vendor = "Display Device";
    if (isNvidia) vendor = "NVIDIA";
    else if (isAmd) vendor = "AMD";
    else if (isIntel) vendor = "Intel";
    else if (isApple) vendor = "Apple";

    const isDiscrete = isNvidia || (isAmd && !/graphics/i.test(cleanName));

    return {
      name: cleanName,
      vendor,
      driver: "WDDM / Hardware Accelerated",
      vram: isDiscrete ? "Dedicated Hardware" : "Shared System Memory",
      isDiscrete
    };
  } catch (e) {
    console.warn("WebGL GPU detection exception:", e);
    return null;
  }
}
