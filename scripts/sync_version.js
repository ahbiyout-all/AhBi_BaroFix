/**
 * AhBi_BaroFix - Single Source of Truth (SSoT) Version Synchronizer
 * Rules: SemVer 2.0.0 (MAJOR.MINOR.PATCH)
 * Synchronizes version across all project files:
 * 1. docs/PATCH_NOTES.md
 * 2. package.json
 * 3. public/config.json & public/module-manifest.json
 * 4. src/components/Footer.tsx
 * 5. src/services/gitHubUpdaterService.ts
 * 6. installer.nsh & install.bat (including versioned firewall rule name)
 * 7. src-tauri/tauri.conf.json
 * 8. build.bat, build_release.bat, github_sync.bat, github_release.bat
 * 9. README.md, docs/INDEX.md, docs/USER_GUIDE.md
 */

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

function getTargetVersion() {
  const cliVer = process.argv[2];
  if (cliVer) {
    return cliVer.replace(/^v/i, '');
  }

  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    return pkg.version;
  } catch (e) {
    return '0.6.1';
  }
}

const version = getTargetVersion();
const vTag = `v${version}`;

console.log(`=======================================================`);
console.log(`[*] AhBi_BaroFix SSoT Version Synchronizer -> ${vTag}`);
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

// 2. public/config.json & public/module-manifest.json
updateFile('public/config.json', (content) => {
  return content.replace(/"version":\s*"[^"]+"/, `"version": "${version}"`);
});

updateFile('public/module-manifest.json', (content) => {
  let res = content.replace(/"coreVersion":\s*"[^"]+"/, `"coreVersion": "${version}"`);
  res = res.replace(/"version":\s*"[^"]+"/g, `"version": "${version}"`);
  return res;
});

// 3. src/services/gitHubUpdaterService.ts
updateFile('src/services/gitHubUpdaterService.ts', (content) => {
  return content.replace(/export const CURRENT_APP_VERSION = '[^']+';/, `export const CURRENT_APP_VERSION = '${version}';`);
});

// 4. src/components/Footer.tsx
updateFile('src/components/Footer.tsx', (content) => {
  return content.replace(/(?:AhBiYout Helper|AhBi_BaroFix) v\d+\.\d+\.\d+/g, `AhBi_BaroFix ${vTag}`);
});

// 5. installer.nsh & install.bat (syncs version tag and firewall versioned rule name)
updateFile('installer.nsh', (content) => {
  return content.replace(/v\d+\.\d+\.\d+/g, vTag);
});

updateFile('install.bat', (content) => {
  return content
    .replace(/set "APP_VERSION=\d+\.\d+\.\d+"/g, `set "APP_VERSION=${version}"`)
    .replace(/v\d+\.\d+\.\d+/g, vTag);
});

// 6. src-tauri/tauri.conf.json
updateFile('src-tauri/tauri.conf.json', (content) => {
  return content.replace(/"version":\s*"[^"]+"/, `"version": "${version}"`);
});

// 7. Batch build & local sync scripts
const batFiles = ['build.bat', 'build_release.bat', 'github_sync.bat', 'github_release.bat'];
batFiles.forEach((file) => {
  updateFile(file, (content) => {
    return content.replace(/v\d+\.\d+\.\d+/g, vTag);
  });
});

// 8. Core Documentation Header Versions
updateFile('README.md', (content) => {
  return content.replace(/# 🛠️ AhBi_BaroFix \(v\d+\.\d+\.\d+\)/g, `# 🛠️ AhBi_BaroFix (${vTag})`);
});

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
