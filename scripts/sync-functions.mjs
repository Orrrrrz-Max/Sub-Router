// Pages Functions live in /functions at the repo root; the direct-upload
// deploy directory is /dist, so mirror them before every deploy.
// NOTE: fs.cpSync segfaults on this Node build, so copy manually.
import { existsSync, mkdirSync, readdirSync, copyFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';

const src = 'functions';
const dest = 'dist/functions';

if (!existsSync(src)) {
  console.log('no functions directory, skipping');
  process.exit(0);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

for (const file of walk(src)) {
  const target = join(dest, file.slice(src.length + 1));
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(file, target);
}
console.log('functions synced ->', dest);
