/**
 * One-command deploy for wetoken.lol.
 *
 * One build flag matters for this host and is easy to forget when more than one
 * session works in this folder:
 *
 *   VITE_FORCE_THEME=bai   the backend still reports theme_template "market",
 *                          so without this the b.ai theme never renders
 *
 * The mainland-China gate is gone from the source (see src/App.jsx), so there
 * is no VITE_ALLOW_MAINLAND to remember any more. Pinning the theme here means
 * `npm run deploy` produces the same site no matter who runs it. Override by
 * exporting the variable before calling.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
// A new staging directory keeps Vite away from the tracked dist/functions.
const outDir = mkdtempSync(join(tmpdir(), 'wetoken-site-'));
const buildOnly = process.argv.includes('--build-only');

const env = {
  ...process.env,
  VITE_FORCE_THEME: process.env.VITE_FORCE_THEME || 'bai',
};

const run = (args) => {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', env, cwd: root });
  if (result.status !== 0) {
    if (result.error) console.error(result.error.message);
    console.error(`\n[deploy] 失败于: node ${args.join(' ')}`);
    process.exit(result.status ?? 1);
  }
};

console.log('[deploy] VITE_FORCE_THEME =', env.VITE_FORCE_THEME);
console.log('[deploy] 产物目录 =', outDir);

// npm's prebuild is not invoked by a direct Vite build; generate explicitly.
run(['scripts/build-i18n-bundles.mjs']);
run(['node_modules/vite/bin/vite.js', 'build', '--outDir', outDir, '--emptyOutDir=false']);
run(['scripts/sync-functions.mjs', outDir]);

if (!buildOnly) {
  run([
    'node_modules/wrangler/bin/wrangler.js',
    'pages',
    'deploy',
    outDir,
    '--project-name',
    'wetoken-my',
    '--branch',
    'main',
    '--commit-dirty=true',
  ]);
}
