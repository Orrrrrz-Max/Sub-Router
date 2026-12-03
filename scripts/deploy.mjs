/**
 * One-command deploy for wetoken.lol.
 *
 * Two build flags matter for this host and are easy to forget when more than
 * one session works in this folder:
 *
 *   VITE_FORCE_THEME=bai   the backend still reports theme_template "market",
 *                          so without this the b.ai theme never renders
 *   VITE_ALLOW_MAINLAND=1  the backend keeps the mainland access flag on;
 *                          without this every visitor from CN sees a block page
 *
 * Pinning them here means `npm run deploy` produces the same site no matter
 * who runs it. Override by exporting the variable before calling.
 */
import { spawnSync } from 'node:child_process';

const env = {
  ...process.env,
  VITE_FORCE_THEME: process.env.VITE_FORCE_THEME || 'bai',
  VITE_ALLOW_MAINLAND: process.env.VITE_ALLOW_MAINLAND || '1',
};

const run = (cmd, args) => {
  const result = spawnSync(cmd, args, { stdio: 'inherit', env, shell: true });
  if (result.status !== 0) {
    console.error(`\n[deploy] 失败于: ${cmd} ${args.join(' ')}`);
    process.exit(result.status ?? 1);
  }
};

console.log('[deploy] VITE_FORCE_THEME =', env.VITE_FORCE_THEME);
console.log('[deploy] VITE_ALLOW_MAINLAND =', env.VITE_ALLOW_MAINLAND);

run('npx', ['vite', 'build']);
run('node', ['scripts/sync-functions.mjs']);
run('npx', [
  'wrangler',
  'pages',
  'deploy',
  'dist',
  '--project-name',
  'wetoken-my',
  '--branch',
  'main',
  '--commit-dirty=true',
]);
