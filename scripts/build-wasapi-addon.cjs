const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { join } = require('node:path');

if (process.platform !== 'win32') {
  console.log('[wasapi] native WASAPI addon is Windows-only; skipping on this platform.');
  process.exit(0);
}

const root = process.cwd();
const addonDir = join(root, 'native', 'wasapi-output');
const builtAddon = join(addonDir, 'build', 'Release', 'nexus_wasapi.node');
const comspec = process.env.ComSpec || 'cmd.exe';

console.log('[wasapi] building Windows N-API 8 addon with node-gyp 13.1.0');
const result = spawnSync(comspec, ['/d', '/s', '/c', 'npx.cmd --yes node-gyp@13.1.0 rebuild'], {
  cwd: addonDir,
  stdio: 'inherit',
  shell: false,
  windowsHide: true,
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
if (!existsSync(builtAddon)) {
  throw new Error(`node-gyp completed without creating ${builtAddon}`);
}
console.log('[wasapi] compiled:', builtAddon);
