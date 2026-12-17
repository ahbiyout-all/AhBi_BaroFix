import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const entryFile = path.join(rootDir, 'tests', 'core.unit.test.ts');
const tempOut = path.join(os.tmpdir(), `ahbi-barofix-unit-${process.pid}.mjs`);

try {
  await build({
    entryPoints: [entryFile],
    outfile: tempOut,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    sourcemap: 'inline',
    logLevel: 'silent',
    alias: {
      '@': path.join(rootDir, 'src')
    },
    external: ['node:*']
  });

  const res = spawnSync(process.execPath, ['--test', '--test-reporter=spec', tempOut], {
    cwd: rootDir,
    stdio: 'inherit'
  });

  if (typeof res.status === 'number' && res.status !== 0) {
    process.exitCode = res.status;
  } else if (res.error) {
    console.error(res.error);
    process.exitCode = 1;
  }
} catch (err) {
  console.error('[Unit Test Build Error]', err);
  process.exitCode = 1;
} finally {
  try {
    if (fs.existsSync(tempOut)) fs.unlinkSync(tempOut);
  } catch {
    // ignore temp cleanup failure
  }
}
