/**
 * AhBi_BaroFix - Single Source of Truth (SSoT) Version Synchronizer
 * Rules: SemVer 2.0.0 (MAJOR.MINOR.PATCH)
 * Synchronizes version across all project files:
 * 1. docs/PATCH_NOTES.md (source header)
 * 2. package.json & package-lock.json
 * 3. public/config.json & public/module-manifest.json
 * 4. src/components/Footer.tsx & src/services/gitHubUpdaterService.ts
 * 5. src/services/ahbiyout_core.rc
 * 6. installer.nsh & install.bat (including versioned firewall rule name)
 * 7. src-tauri/tauri.conf.json, Cargo.toml & windows/hooks.nsh
 * 8. build.bat, build_release.bat, build_tauri.bat, and build.ps1
 * 9. README.md, docs/INDEX.md, docs/USER_GUIDE.md, docs/GOOGLE_BLOG_POST.md, docs/GITHUB_GUIDE.md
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
    return '0.6.10';
  }
}

const version = getTargetVersion();
const vTag = `v${version}`;
const commaVersion = `${version.split('.').slice(0, 3).join(',')},0`;

console.log(`=======================================================`);
console.log(`[*] AhBi_BaroFix SSoT Version Synchronizer -> ${vTag}`);
console.log(`=======================================================`);

let updatedCount = 0;

function updateFile(relPath, replacerFn, optional = false) {
  const fullPath = path.join(rootDir, relPath);
  if (!fs.existsSync(fullPath)) {
    if (!optional) {
      console.warn(`[SKIP] File not found: ${relPath}`);
    }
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

// 1. package.json & package-lock.json
updateFile('package.json', (content) => {
  return content.replace(/"version":\s*"[^"]+"/, `"version": "${version}"`);
});

updateFile('package-lock.json', (content) => {
  try {
    const lock = JSON.parse(content);
    let changed = false;
    if (lock.version !== version) {
      lock.version = version;
      changed = true;
    }
    if (lock.packages && lock.packages[''] && lock.packages[''].version !== version) {
      lock.packages[''].version = version;
      changed = true;
    }
    return changed ? JSON.stringify(lock, null, 2) + '\n' : content;
  } catch {
    return content;
  }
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

// 3. src/services/gitHubUpdaterService.ts & ahbiyout_core.rc
updateFile('src/services/gitHubUpdaterService.ts', (content) => {
  return content.replace(/export const CURRENT_APP_VERSION = '[^']+';/, `export const CURRENT_APP_VERSION = '${version}';`);
});

updateFile('src/services/ahbiyout_core.rc', (content) => {
  return content
    .replace(/FILEVERSION\s+\d+,\d+,\d+,\d+/g, `FILEVERSION     ${commaVersion}`)
    .replace(/PRODUCTVERSION\s+\d+,\d+,\d+,\d+/g, `PRODUCTVERSION  ${commaVersion}`)
    .replace(/(VALUE "FileVersion",\s*")[^"]+(")/g, `$1${version}.0\\0$2`)
    .replace(/(VALUE "ProductVersion",\s*")[^"]+(")/g, `$1${version}\\0$2`);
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

// 6. src-tauri/tauri.conf.json, Cargo.toml & windows/hooks.nsh
updateFile('src-tauri/tauri.conf.json', (content) => {
  return content.replace(/"version":\s*"[^"]+"/, `"version": "${version}"`);
});

updateFile('src-tauri/Cargo.toml', (content) => {
  return content.replace(/^version\s*=\s*"[^"]+"/m, `version = "${version}"`);
});

updateFile('src-tauri/windows/hooks.nsh', (content) => {
  return content.replace(/v\d+\.\d+\.\d+/g, vTag);
});

// 7. Batch & PowerShell build scripts
const batFiles = [
  { file: 'build.bat', optional: false },
  { file: 'build_release.bat', optional: false },
  { file: 'build_tauri.bat', optional: false },
];
batFiles.forEach(({ file, optional }) => {
  updateFile(file, (content) => {
    return content.replace(/v\d+\.\d+\.\d+/g, vTag);
  }, optional);
});
updateFile('build.ps1', (content) => {
  return content.replace(/return "\d+\.\d+\.\d+"/, `return "${version}"`);
}, true);

// 8. Core Documentation Header Versions
updateFile('README.md', (content) => {
  return content.replace(/# 🛠️ AhBi_BaroFix \(v\d+\.\d+\.\d+\)/g, `# 🛠️ AhBi_BaroFix (${vTag})`);
});

updateFile('docs/INDEX.md', (content) => {
  return content
    .replace(/DOC-AHBI-INDEX-v\d+\.\d+\.\d+/g, `DOC-AHBI-INDEX-${vTag}`)
    .replace(/(?:AhBiYout Helper|AhBi_BaroFix) v\d+\.\d+\.\d+/g, `AhBi_BaroFix ${vTag}`);
});

updateFile('docs/USER_GUIDE.md', (content) => {
  return content
    .replace(/DOC-AHBI-USER-GUIDE-v\d+\.\d+\.\d+/g, `DOC-AHBI-USER-GUIDE-${vTag}`)
    .replace(/AhBi_BaroFix(?:-Tauri)?-(?:Setup|Portable)-v\d+\.\d+\.\d+\.exe/g, (m) => m.replace(/v\d+\.\d+\.\d+/, vTag))
    .replace(/(?:AhBiYout Helper|AhBi_BaroFix) v\d+\.\d+\.\d+/g, `AhBi_BaroFix ${vTag}`);
});

updateFile('docs/GOOGLE_BLOG_POST.md', (content) => {
  const splitSection = (text, marker, fn) => {
    const idx = text.indexOf(marker);
    if (idx === -1) return fn(text);
    return fn(text.slice(0, idx)) + text.slice(idx);
  };

  let res = content
    .replace(/(구글 블로거\(Blogger\) 공식 배포 문서 \(`)v\d+\.\d+\.\d+(`\))/g, `$1${vTag}$2`)
    .replace(/(\[공식 배포\] AhBi_BaroFix )v\d+\.\d+\.\d+/g, `$1${vTag}`)
    .replace(/(### 3\. 업데이트 \(`)v\d+\.\d+\.\d+(`)/g, `$1${vTag}$2`)
    .replace(/(OFFICIAL RELEASE · )v\d+\.\d+\.\d+/g, `$1${vTag}`)
    .replace(/(최신 버전\*\*:\s*`)v\d+\.\d+\.\d+(`)/g, `$1${vTag}$2`)
    .replace(/(현재 버전<\/th>\s*<td[^>]*><strong>)v\d+\.\d+\.\d+(<\/strong>)/g, `$1${vTag}$2`)
    .replace(/(최신 업데이트 핵심 요약 \()v\d+\.\d+\.\d+(\))/g, `$1${vTag}$2`)
    .replace(/(AhBi_BaroFix )v\d+\.\d+\.\d+( — Windows 자동 오류 진단)/g, `$1${vTag}$2`)
    .replace(/(AhBi_BaroFix )v\d+\.\d+\.\d+( — Auto-Diagnostics)/g, `$1${vTag}$2`);

  // Replace .exe filenames outside historical changelog blocks (Section 9 in Markdown, Section 8 in HTML)
  const mdHtmlSplit = res.indexOf('## 2️⃣ [HTML 편집 모드]');
  const replaceExe = (seg) =>
    seg.replace(/AhBi_BaroFix(?:-Tauri)?-(?:Setup|Portable)-v\d+\.\d+\.\d+\.exe/g, (m) => m.replace(/v\d+\.\d+\.\d+/, vTag));

  if (mdHtmlSplit !== -1) {
    const mdPart = splitSection(res.slice(0, mdHtmlSplit), '### 9. 전체 업데이트', replaceExe);
    const htmlPart = splitSection(res.slice(mdHtmlSplit), '<!-- 9. 전체 업데이트', replaceExe);
    res = mdPart + htmlPart;
  } else {
    res = replaceExe(res);
  }
  return res;
});

updateFile('docs/GITHUB_GUIDE.md', (content) => {
  return content
    .replace(/(릴리즈 · CI\/CD 운영 문서 \(`)v\d+\.\d+\.\d+(`\))/g, `$1${vTag}$2`)
    .replace(/(AhBi_BaroFix )v\d+\.\d+\.\d+( — GitHub Release)/g, `$1${vTag}$2`)
    .replace(/AhBi_BaroFix(?:-Tauri)?-(?:Setup|Portable)-v\d+\.\d+\.\d+\.exe/g, (m) => m.replace(/v\d+\.\d+\.\d+/, vTag))
    .replace(/(AhBi_BaroFix )v\d+\.\d+\.\d+([`"<])/g, `$1${vTag}$2`);
});

console.log(`=======================================================`);
console.log(`[SUCCESS] Synchronized ${updatedCount} files to version ${vTag}`);
console.log(`=======================================================`);
