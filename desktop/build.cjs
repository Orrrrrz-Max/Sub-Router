'use strict';

/**
 * Builds a self-contained, double-clickable Windows app from the Electron
 * runtime already in node_modules. No online packager, no NSIS download, no
 * extra 200MB of tooling — assembles the same layout electron-packager would,
 * then stamps the exe with our icon and version info.
 *
 *   node desktop/build.cjs            # assemble
 *   node desktop/build.cjs --shortcut # assemble + desktop shortcut
 *   node desktop/build.cjs --skip-site-build
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const ELECTRON_DIR = path.join(ROOT, 'node_modules', 'electron', 'dist');
const SITE_DIST = path.join(ROOT, 'dist');
/* 发布目录可用 WA_OUT_DIR 覆盖：上一版还在被系统索引占用时，直接换个目录出新包 */
const OUT_DIR = process.env.WA_OUT_DIR
  ? path.resolve(process.env.WA_OUT_DIR)
  : path.join(__dirname, 'release', 'wetoken-agent');
const APP_DIR = path.join(OUT_DIR, 'resources', 'app');
const EXE_NAME = 'wetoken agent.exe';

const CODEX_VENDOR = path.join(
  ROOT,
  'node_modules',
  '@openai',
  'codex-win32-x64',
  'vendor',
  'x86_64-pc-windows-msvc'
);
const CODEX_OUT = path.join(OUT_DIR, 'resources', 'codex');
// The agent loop is the real Codex binary, so it ships with the app. Only the
// pieces a headless app-server run touches are copied — code-mode-host and the
// voice host together add ~70MB and are never loaded here.
const CODEX_FILES = [
  ['bin', 'codex.exe'],
  ['codex-path', 'rg.exe'],
  ['codex-resources', 'codex-command-runner.exe'],
  ['codex-resources', 'codex-windows-sandbox-setup.exe'],
];

const args = process.argv.slice(2);
const wantShortcut = args.includes('--shortcut');
const skipSiteBuild = args.includes('--skip-site-build');

/** Copy a tree. Robocopy is an order of magnitude faster than fs.cpSync for the
 *  ~270MB Electron runtime, which is mostly small files. */
function copyTree(src, dst) {
  if (process.platform === 'win32') {
    try {
      execFileSync(
        'robocopy',
        [src, dst, '/E', '/R:1', '/W:1', '/NFL', '/NDL', '/NJH', '/NJS', '/NP'],
        { stdio: 'ignore' }
      );
    } catch (error) {
      // robocopy reports 1..7 for "copied something" — anything above 7 is real.
      if (typeof error.status === 'number' && error.status <= 7) return;
      throw error;
    }
    return;
  }
  fs.cpSync(src, dst, { recursive: true });
}

function step(text) {
  process.stdout.write(`\n› ${text}\n`);
}

function ensureInputs() {
  if (!skipSiteBuild) {
    step('构建前端（vite build）');
    execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit', shell: true });
  }
  if (!fs.existsSync(path.join(SITE_DIST, 'index.html'))) {
    throw new Error('缺少 dist/index.html，请先运行 npm run build');
  }
  if (!fs.existsSync(path.join(ELECTRON_DIR, 'electron.exe'))) {
    throw new Error('缺少 Electron 运行时，请先 npm i -D electron');
  }
}

function assemble() {
  step('复制 Electron 运行时');
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  copyTree(ELECTRON_DIR, OUT_DIR);

  step('写入应用代码');
  fs.mkdirSync(APP_DIR, { recursive: true });
  for (const file of ['main.cjs', 'server.cjs', 'proxy-agent.cjs', 'codex-bridge.cjs', 'preload.cjs', 'package.json', 'icon.png']) {
    fs.copyFileSync(path.join(__dirname, file), path.join(APP_DIR, file));
  }
  copyTree(SITE_DIST, path.join(APP_DIR, 'dist'));

  step('内置 Codex 引擎');
  let copied = 0;
  for (const [dir, file] of CODEX_FILES) {
    const src = path.join(CODEX_VENDOR, dir, file);
    if (!fs.existsSync(src)) {
      process.stdout.write(`  （缺少 ${dir}/${file}，跳过）\n`);
      continue;
    }
    const dstDir = path.join(CODEX_OUT, dir);
    fs.mkdirSync(dstDir, { recursive: true });
    fs.copyFileSync(src, path.join(dstDir, file));
    copied += 1;
  }
  if (copied === 0) {
    process.stdout.write('  （未内置 Codex：装好后运行 npm i -D @openai/codex 再打包）\n');
  }

  step('重命名可执行文件');
  fs.renameSync(path.join(OUT_DIR, 'electron.exe'), path.join(OUT_DIR, EXE_NAME));
}

function stampExe() {
  const rcedit = path.join(ROOT, 'node_modules', 'rcedit', 'bin', 'rcedit-x64.exe');
  if (!fs.existsSync(rcedit)) {
    process.stdout.write('  （跳过图标与版本信息：未安装 rcedit）\n');
    return;
  }
  step('写入图标与版本信息');
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
  const version = `${pkg.version}.0`;
  execFileSync(rcedit, [
    path.join(OUT_DIR, EXE_NAME),
    '--set-icon', path.join(__dirname, 'icon.ico'),
    '--set-version-string', 'CompanyName', 'wetoken',
    '--set-version-string', 'FileDescription', pkg.productName,
    '--set-version-string', 'ProductName', pkg.productName,
    '--set-version-string', 'InternalName', 'wetoken-agent',
    '--set-version-string', 'OriginalFilename', EXE_NAME,
    '--set-version-string', 'LegalCopyright', 'Copyright © 2026 wetoken',
    '--set-version-string', 'FileVersion', version,
    '--set-version-string', 'ProductVersion', version,
    '--set-file-version', version,
    '--set-product-version', version,
  ], { stdio: 'inherit' });
}

function makeShortcut() {
  const exe = path.join(OUT_DIR, EXE_NAME);
  const desktop = path.join(process.env.USERPROFILE || '', 'Desktop');
  if (!fs.existsSync(desktop)) {
    process.stdout.write('  （跳过快捷方式：未找到桌面目录）\n');
    return;
  }
  step('创建桌面快捷方式');
  // PowerShell receives the whole script as UTF-16 base64 so that Chinese and
  // spaced paths survive the shell boundary intact.
  const script = [
    '$shell = New-Object -ComObject WScript.Shell',
    `$link = $shell.CreateShortcut('${path.join(desktop, 'wetoken agent.lnk').replace(/'/g, "''")}')`,
    `$link.TargetPath = '${exe.replace(/'/g, "''")}'`,
    `$link.WorkingDirectory = '${OUT_DIR.replace(/'/g, "''")}'`,
    `$link.IconLocation = '${exe.replace(/'/g, "''")},0'`,
    `$link.Description = "wetoken agent"`,
    '$link.Save()',
  ].join('; ');
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    stdio: 'inherit',
  });
}

function report() {
  const walk = (dir) => {
    let total = 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) total += walk(full);
      else if (entry.isFile()) total += fs.statSync(full).size;
    }
    return total;
  };
  const size = walk(OUT_DIR) / 1024 / 1024;
  process.stdout.write(
    `\n完成：${path.join(OUT_DIR, EXE_NAME)}\n体积：${size.toFixed(0)} MB\n`
  );
}

try {
  ensureInputs();
  assemble();
  stampExe();
  if (wantShortcut) makeShortcut();
  report();
} catch (error) {
  process.stderr.write(`\n构建失败：${error && error.message ? error.message : error}\n`);
  process.exit(1);
}
