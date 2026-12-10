/**
 * AhBiYout Helper - Single Source of Truth (SSoT) Version Synchronizer
 * Rules: SemVer 2.0.0 (MAJOR.MINOR.PATCH)
 * Synchronizes version across all project files:
 * 1. docs/PATCH_NOTES.md
 * 2. package.json
 * 3. public/config.json
 * 4. src/components/Header.tsx
 * 5. src/components/Footer.tsx
 * 6. src/services/gitHubUpdaterService.ts
 * 7. installer.nsh
 * 8. build.bat, build_release.bat, build_tauri_modules.bat
 */

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

function getTargetVersion() {
  // If passed as CLI arg: node scripts/sync_version.js 18.20.0
  const cliVer = process.argv[2];
  if (cliVer) {
    return cliVer.replace(/^v/i, '');
  }

  // Else read from package.json
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    return pkg.version;
  } catch (e) {
    return '18.27.2';
  }
}

const version = getTargetVersion();
const vTag = `v${version}`;
const fourPartVersion = `${version}.0`;

console.log(`=======================================================`);
console.log(`[*] AhBiYout SSoT Version Synchronizer -> Target: ${vTag}`);
console.log(`=======================================================`);

let updatedCount = 0;

function updateFile(relPath, replacerFn) {
  const fullPath = path.join(rootDir, relPath);
  if (!fs.existsSync(fullPath)) {
    console.warn(`[SKIP] File not found: ${relPath}`);
    return;
  }
  const original = fs.readFileSync(fullPath, 'utf8');
  const updated = replacerFn(original);
  if (original !== updated) {
    fs.writeFileSync(fullPath, updated, 'utf8');
    console.log(`[UPDATED] ${relPath} -> ${version}`);
    updatedCount++;
  } else {
    console.log(`[ALREADY SYNCED] ${relPath}`);
  }
}

// 1. package.json
updateFile('package.json', (content) => {
  return content.replace(/"version":\s*"[^"]+"/, `"version": "${version}"`);
});

// 2. public/config.json
updateFile('public/config.json', (content) => {
  return content.replace(/"version":\s*"[^"]+"/, `"version": "${version}"`);
});

// 3. src/services/gitHubUpdaterService.ts
updateFile('src/services/gitHubUpdaterService.ts', (content) => {
  return content.replace(/export const CURRENT_APP_VERSION = '[^']+';/, `export const CURRENT_APP_VERSION = '${version}';`);
});

// 4. src/components/Header.tsx
updateFile('src/components/Header.tsx', (content) => {
  let res = content.replace(/AhBiYout-Helper\.exe v\d+\.\d+\.\d+/g, `AhBiYout-Helper.exe ${vTag}`);
  res = res.replace(/<span className="text-emerald-400 font-bold">\d+\.\d+\.\d+\.\d+<\/span>/g, `<span className="text-emerald-400 font-bold">${fourPartVersion}</span>`);
  res = res.replace(/<span className="text-indigo-400 font-bold">\d+\.\d+\.\d+<\/span>/g, `<span className="text-indigo-400 font-bold">${version}</span>`);
  res = res.replace(/AHBIYOUT HELPER CORE v\d+\.\d+\.\d+/g, `AHBIYOUT HELPER CORE ${vTag}`);
  return res;
});

// 4b. src/components/Footer.tsx
updateFile('src/components/Footer.tsx', (content) => {
  return content.replace(/(?:AhBiYout Helper|AhBi_BaroFix) v\d+\.\d+\.\d+/g, `AhBi_BaroFix ${vTag}`);
});

// 5. installer.nsh
updateFile('installer.nsh', (content) => {
  return content.replace(/v\d+\.\d+\.\d+/g, vTag);
});

// 5b. src-tauri/tauri.conf.json
updateFile('src-tauri/tauri.conf.json', (content) => {
  return content.replace(/"version":\s*"[^"]+"/, `"version": "${version}"`);
});

// 5c. public/module-manifest.json
updateFile('public/module-manifest.json', (content) => {
  let res = content.replace(/"coreVersion":\s*"[^"]+"/, `"coreVersion": "${version}"`);
  res = res.replace(/"version":\s*"[^"]+"/g, `"version": "${version}"`);
  return res;
});

// 6. Batch files default fallback versions
const batFiles = ['build.bat', 'build_release.bat', 'build_tauri_modules.bat', 'github_sync.bat', 'github_release.bat'];
batFiles.forEach(file => {
  updateFile(file, (content) => {
    return content.replace(/v\d+\.\d+\.\d+/g, vTag);
  });
});

// 7. Core Documentation Header Versions
updateFile('docs/INDEX.md', (content) => {
  return content.replace(/DOC-AHBI-INDEX-v\d+\.\d+\.\d+/g, `DOC-AHBI-INDEX-${vTag}`)
                .replace(/(?:AhBiYout Helper|AhBi_BaroFix) v\d+\.\d+\.\d+/g, `AhBi_BaroFix ${vTag}`);
});

updateFile('docs/USER_GUIDE.md', (content) => {
  return content.replace(/(?:AhBiYout Helper|AhBi_BaroFix) v\d+\.\d+\.\d+/g, `AhBi_BaroFix ${vTag}`);
});

console.log(`=======================================================`);
console.log(`[SUCCESS] Synchronized ${updatedCount} files to version ${vTag}`);
console.log(`=======================================================`);
