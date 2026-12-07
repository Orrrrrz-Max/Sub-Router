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

const env = {
  ...process.env,
  VITE_FORCE_THEME: process.env.VITE_FORCE_THEME || 'bai',
};

const run = (cmd, args) => {
  const result = spawnSync(cmd, args, { stdio: 'inherit', env, shell: true });
  if (result.status !== 0) {
    console.error(`\n[deploy] 失败于: ${cmd} ${args.join(' ')}`);
    process.exit(result.status ?? 1);
  }
};

console.log('[deploy] VITE_FORCE_THEME =', env.VITE_FORCE_THEME);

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
