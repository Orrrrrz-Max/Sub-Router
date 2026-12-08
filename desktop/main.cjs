'use strict';

const { app, BrowserWindow, dialog, protocol, session, shell, ipcMain } = require('electron');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { startServer, UPSTREAM } = require('./server.cjs');
const { createProxyAgent } = require('./proxy-agent.cjs');
const { CodexBridge } = require('./codex-bridge.cjs');

const APP_NAME = 'wetoken agent';
const START_ROUTE = '/codex';

let mainWindow = null;
let localServer = null;
let localOrigin = '';
let codex = null;

app.setAppUserModelId('lol.wetoken.agent');

// Codex 的 `imageView` / `imageGeneration` 只给本地路径。要真把图显示出来，
// 就得有个能给 renderer 用的 URL scheme；这里只放行工作区与临时目录。
protocol.registerSchemesAsPrivileged([
  { scheme: 'wetoken-file', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// Only used while verifying the shell; harmless in normal runs.
if (process.env.WA_REMOTE_DEBUG) {
  app.commandLine.appendSwitch('remote-debugging-port', process.env.WA_REMOTE_DEBUG);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
  bootstrap();
}

function statePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function readWindowState() {
  try {
    const raw = JSON.parse(fs.readFileSync(statePath(), 'utf8'));
    if (!raw || typeof raw !== 'object') return null;
    const width = Number(raw.width);
    const height = Number(raw.height);
    if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
    if (width < 760 || height < 520) return null;
    return {
      width: Math.round(width),
      height: Math.round(height),
      x: Number.isFinite(Number(raw.x)) ? Math.round(Number(raw.x)) : undefined,
      y: Number.isFinite(Number(raw.y)) ? Math.round(Number(raw.y)) : undefined,
      maximized: Boolean(raw.maximized),
    };
  } catch {
    return null;
  }
}

function saveWindowState(win) {
  try {
    const bounds = win.getNormalBounds();
    fs.writeFileSync(
      statePath(),
      JSON.stringify(
        {
          width: bounds.width,
          height: bounds.height,
          x: bounds.x,
          y: bounds.y,
          maximized: win.isMaximized(),
        },
        null,
        1
      ),
      'utf8'
    );
  } catch {
    /* a lost window size is not worth interrupting the user over */
  }
}

/**
 * Chromium already knows how this machine reaches the internet (system proxy
 * settings, PAC file, or the http(s)_proxy environment). Node sockets don't, so
 * ask the browser's resolver once and hand the answer to the proxy tunnel —
 * otherwise the desktop app would work only on networks that route directly.
 */
async function resolveUpstreamAgent() {
  const verbose = Boolean(process.env.WA_VERBOSE);
  // A locally hosted backend must never be sent through the system proxy.
  if (['127.0.0.1', 'localhost', '::1', '[::1]'].includes(UPSTREAM.hostname)) return undefined;
  try {
    const resolved = await session.defaultSession.resolveProxy(UPSTREAM.origin);
    if (verbose) process.stdout.write(`[agent] resolveProxy -> ${resolved}\n`);
    const first = String(resolved || '')
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)[0] || 'DIRECT';
    const [kind, address] = first.split(/\s+/);
    if ((kind === 'PROXY' || kind === 'HTTPS') && address) {
      if (verbose) process.stdout.write(`[agent] upstream via proxy ${address}\n`);
      return createProxyAgent(`http://${address}`);
    }
    if (kind === 'SOCKS' || kind === 'SOCKS5') {
      if (verbose) process.stdout.write('[agent] SOCKS proxy is not supported, connecting directly\n');
    }
  } catch {
    /* fall through to the environment, then a direct connection */
  }

  // Electron reports the OS/PAC answer; when it says DIRECT but the shell was
  // launched with http(s)_proxy (common for CLI installs and corporate
  // launchers), honour that instead of guessing.
  const envProxy =
    process.env.HTTPS_PROXY || process.env.https_proxy ||
    process.env.HTTP_PROXY || process.env.http_proxy;
  if (envProxy && envProxy.trim()) {
    if (verbose) process.stdout.write(`[agent] upstream via env proxy ${envProxy}\n`);
    return createProxyAgent(envProxy);
  }
  return undefined;
}

/** Keep a sensible default centred on the display the window opens on. */
function initialBounds() {
  const saved = readWindowState();
  if (saved) return saved;
  return { width: 1320, height: 880, maximized: false };
}

function wireShortcuts(win) {
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const mod = input.control || input.meta;

    if (input.key === 'F12' || (mod && input.shift && input.key.toLowerCase() === 'i')) {
      win.webContents.toggleDevTools();
      event.preventDefault();
      return;
    }
    if (input.key === 'F5' || (mod && input.key.toLowerCase() === 'r')) {
      win.webContents.reload();
      event.preventDefault();
      return;
    }
    if (mod && input.shift && input.key.toLowerCase() === 'r') {
      win.webContents.reloadIgnoringCache();
      event.preventDefault();
    }
  });
}

/**
 * Codex engine wiring.
 *
 * Every renderer request funnels through one channel so the whitelist stays in
 * one place; events come back on `codex:event` and are fanned out to the window
 * that is currently showing the agent.
 */
function wireCodex(origin) {
  const overrides = {};
  if (process.env.WA_CODEX_BASE_URL) overrides.baseUrl = process.env.WA_CODEX_BASE_URL;
  if (process.env.WA_CODEX_KEY) overrides.apiKey = process.env.WA_CODEX_KEY;
  if (process.env.WA_CODEX_MODEL) overrides.model = process.env.WA_CODEX_MODEL;
  if (process.env.WA_CODEX_WORKSPACE) overrides.cwd = process.env.WA_CODEX_WORKSPACE;
  if (process.env.WA_CODEX_SANDBOX) overrides.sandbox = process.env.WA_CODEX_SANDBOX;
  if (process.env.WA_CODEX_APPROVAL) overrides.approvalPolicy = process.env.WA_CODEX_APPROVAL;

  codex = new CodexBridge({
    userData: app.getPath('userData'),
    documents: app.getPath('documents'),
    origin,
    verbose: Boolean(process.env.WA_VERBOSE),
    overrides,
  });

  codex.on('event', (payload) => {
    const win = mainWindow;
    if (win && !win.isDestroyed()) win.webContents.send('codex:event', payload);
  });

  const handlers = {
    status: () => codex.status(),
    settings: () => codex.readSettings(),
    'settings:save': (patch) => codex.saveSettings(patch || {}),
    pickFolder: async () => {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: '选择工作区',
        properties: ['openDirectory', 'createDirectory'],
      });
      return result.canceled ? null : result.filePaths[0];
    },
    openFolder: async (target) => {
      if (!target) return { ok: false };
      const error = await shell.openPath(String(target));
      return { ok: !error, error };
    },
    threads: (params) => codex.listThreads(params || {}),
    'thread:read': (threadId) => codex.readThread(threadId),
    'thread:start': (params) => codex.startThread(params || {}),
    'thread:resume': (threadId) => codex.resumeThread(threadId),
    'turn:start': (params) => codex.startTurn(params || {}),
    'turn:interrupt': (params) => codex.call('turn/interrupt', params || {}),
    'turn:steer': (params) => codex.steer(params || {}),
    'approval:respond': ({ id, decision }) => ({ ok: codex.respond(id, decision || 'decline') }),
  };

  // 顶部菜单由页面绘制，点开后的系统弹出菜单仍走主进程，快捷键与原生一致。
  ipcMain.handle('titlebar:invoke', (event, action) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const contents = event.sender;
    if (!win) return { ok: false };
    switch (action) {
      case 'close':
        win.close();
        break;
      case 'undo':
      case 'redo':
      case 'cut':
      case 'copy':
      case 'paste':
      case 'selectAll':
        contents[action]();
        break;
      case 'reload':
        contents.reload();
        break;
      case 'forceReload':
        contents.reloadIgnoringCache();
        break;
      case 'devtools':
        contents.toggleDevTools();
        break;
      case 'zoomReset':
        contents.setZoomLevel(0);
        break;
      case 'zoomIn':
        contents.setZoomLevel(contents.getZoomLevel() + 0.5);
        break;
      case 'zoomOut':
        contents.setZoomLevel(contents.getZoomLevel() - 0.5);
        break;
      case 'fullscreen':
        win.setFullScreen(!win.isFullScreen());
        break;
      case 'about':
        dialog.showMessageBox(win, {
          type: 'info',
          title: APP_NAME,
          message: APP_NAME,
          detail: `版本 ${app.getVersion()}\nElectron ${process.versions.electron}`,
          buttons: ['好'],
          noLink: true,
        });
        break;
      default:
        return { ok: false };
    }
    return { ok: true };
  });

  /* 主题切换时同步 Windows 标题栏按钮区域的颜色 */
  ipcMain.handle('titlebar:theme', (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || !payload) return { ok: false };
    try {
      win.setTitleBarOverlay({
        color: payload.color || '#fafafa',
        symbolColor: payload.symbolColor || '#5d5e60',
        height: 36,
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error?.message };
    }
  });

  /* 主题切换时同步 Windows 标题栏按钮区域的颜色 */
  ipcMain.handle('titlebar:theme', (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || !payload) return { ok: false };
    try {
      win.setTitleBarOverlay({
        color: payload.color || '#fafafa',
        symbolColor: payload.symbolColor || '#5d5e60',
        height: 36,
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error?.message };
    }
  });

  ipcMain.handle('codex:call', async (_event, message) => {
    const op = message && message.op;
    const handler = handlers[op];
    if (!handler) return { error: `unknown op ${op}` };
    try {
      const data = await handler(message.payload);
      return { data };
    } catch (error) {
      if (process.env.WA_VERBOSE) console.error('[codex]', op, error && (error.message || error));
      return { error: error && error.message ? error.message : String(error) };
    }
  });
}

function createWindow() {
  const state = initialBounds();

  const win = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 880,
    minHeight: 600,
    show: false,
    title: APP_NAME,
    backgroundColor: '#fbfaf7',
    // 官方窗口是 titleBarStyle: 'hidden' + titleBarOverlay：标题栏由界面自己画，
    // 右侧只留 Windows 原生三键。这里照抄同一套参数，顶部 36px 交给页面。
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#fafafa',
      symbolColor: '#5d5e60',
      height: 36,
    },
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  win.removeMenu();
  if (state.maximized) win.maximize();

  win.once('ready-to-show', () => win.show());

  let saveTimer = null;
  const scheduleSave = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveWindowState(win), 600);
  };
  win.on('resize', scheduleSave);
  win.on('move', scheduleSave);
  win.on('maximize', scheduleSave);
  win.on('unmaximize', scheduleSave);
  win.on('close', () => saveWindowState(win));

  // Only our own origin belongs inside the shell; anything else is a browser's
  // job. The site links out to docs, payment pages and mail, all of which are
  // better served by the user's real browser.
  const isInternal = (url) => url.startsWith(localOrigin);

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternal(url)) return { action: 'allow' };
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (isInternal(url)) return;
    event.preventDefault();
    if (/^https?:/i.test(url)) shell.openExternal(url);
  });

  win.webContents.on('render-process-gone', (_event, details) => {
    dialog
      .showMessageBox(win, {
        type: 'error',
        title: APP_NAME,
        message: '界面进程异常退出',
        detail: `原因：${details.reason}。重新加载即可恢复，本地会话不会丢失。`,
        buttons: ['重新加载', '退出'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      })
      .then(({ response }) => {
        if (response === 0) win.reload();
        else app.quit();
      });
  });

  win.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    dialog
      .showMessageBox(win, {
        type: 'error',
        title: APP_NAME,
        message: '页面加载失败',
        detail: `${description}（${code}）\n${url}`,
        buttons: ['重试', '退出'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      })
      .then(({ response }) => {
        if (response === 0) win.loadURL(localOrigin + START_ROUTE);
        else app.quit();
      });
  });

  wireShortcuts(win);

  if (process.env.WA_VERBOSE) {
    for (const name of ['did-start-loading', 'dom-ready', 'did-finish-load', 'did-stop-loading', 'did-fail-load', 'unresponsive', 'responsive']) {
      win.webContents.on(name, (...args) => {
        const detail = name === 'did-fail-load' ? ` ${args[1]} ${args[2]}` : name === 'did-finish-load' ? '' : '';
        console.log(`[nav] ${name}${detail}`);
      });
    }
  }

  /* A small self-check hook, off unless WA_SELFTEST points at a PNG path. It
     renders the window, optionally seeds storage and runs a script, then saves
     a screenshot — the packaged app is verified this way, without attaching an
     external debugger to the live window. */
  if (process.env.WA_SELFTEST) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitLoaded = () =>
      new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          setTimeout(resolve, Number(process.env.WA_SELFTEST_DELAY || 3000));
        };
        win.webContents.once('did-stop-loading', finish);
        setTimeout(finish, 12000);
      });

    win.webContents.on('console-message', (_event, level, message) => {
      if (level >= 2) console.log('[ui]', message.slice(0, 200));
    });

    win.webContents.once('did-stop-loading', async () => {
      try {
        await waitLoaded();
        if (process.env.WA_SELFTEST_SEED) {
          await win.webContents.executeJavaScript(
            `(() => { const seed = ${process.env.WA_SELFTEST_SEED};
               for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
               return Object.keys(seed).length; })()`,
            true
          );
          win.loadURL(localOrigin + START_ROUTE);
          await waitLoaded();
        }
        if (process.env.WA_SELFTEST_SCRIPT) {
          const script = fs.readFileSync(process.env.WA_SELFTEST_SCRIPT, 'utf8');
          const result = await win.webContents.executeJavaScript(script, true);
          console.log('SELFTEST SCRIPT ' + (typeof result === 'string' ? result : JSON.stringify(result)));
        } else {
          const info = await win.webContents.executeJavaScript(
            `(() => ({
               url: location.href, title: document.title, ready: document.readyState,
               root: !!document.querySelector('.wa-root'),
               greeting: document.querySelector('.wa-greeting')?.textContent || '',
               text: (document.body?.innerText || '').slice(0, 300),
               docW: document.documentElement.scrollWidth, vw: innerWidth, vh: innerHeight,
               desktop: !!window.wetokenDesktop,
             }))()`
          );
          console.log('SELFTEST ' + JSON.stringify(info));
        }
      } catch (error) {
        console.error('SELFTEST failed', error && (error.stack || error.message || error));
      }
      try {
        const image = await win.webContents.capturePage();
        fs.writeFileSync(process.env.WA_SELFTEST, image.toPNG());
        console.log('SELFTEST shot ' + process.env.WA_SELFTEST);
      } catch (error) {
        console.error('SELFTEST capture failed', error && (error.message || error));
      }
      if (process.env.WA_SELFTEST_EXIT) app.quit();
    });
  }

  win.loadURL(localOrigin + START_ROUTE);

  mainWindow = win;
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  return win;
}

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
};

/**
 * `wetoken-file://local/<absolute path>` → 本地文件。
 * Codex 的时间线里，`imageView` / `imageGeneration` 只有路径，没有 URL；
 * 但只放行工作区、Codex 数据目录与临时目录，别的地方一律拒绝。
 */
function registerFileProtocol() {
  protocol.handle('wetoken-file', async (request) => {
    let target = '';
    try {
      const parsed = new URL(request.url);
      target = decodeURIComponent(parsed.pathname || '').replace(/^\/+/, '');
      if (!/^[a-zA-Z]:/.test(target)) return new Response('bad path', { status: 400 });
      target = path.resolve(target);
      const settings = codex ? codex.readSettings() : {};
      const roots = [settings.cwd, codex?.home, os.tmpdir(), app.getPath('temp'), app.getPath('userData')].filter(Boolean);
      const lower = target.toLowerCase();
      const allowed = roots.some((root) => {
        const base = path.resolve(root).toLowerCase();
        return lower === base || lower.startsWith(base + path.sep);
      });
      if (!allowed) return new Response('forbidden', { status: 403 });
      const data = await fs.promises.readFile(target);
      return new Response(data, {
        headers: { 'content-type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' },
      });
    } catch {
      return new Response('not found', { status: 404 });
    }
  });
}

/**
 * The SPA sits next to the shell's code once packaged, and one level up when
 * running straight from the repo (`npx electron desktop`).
 */
function resolveSiteRoot() {
  const packed = path.join(__dirname, 'dist');
  if (fs.existsSync(path.join(packed, 'index.html'))) return packed;
  const repo = path.join(__dirname, '..', 'dist');
  if (fs.existsSync(path.join(repo, 'index.html'))) return repo;
  return packed;
}

async function bootstrap() {
  await app.whenReady();

  registerFileProtocol();

  const root = resolveSiteRoot();
  const verbose = Boolean(process.env.WA_VERBOSE);
  try {
    const agent = await resolveUpstreamAgent();
    if (verbose) process.stdout.write('[agent] step: proxy resolved\n');
    localServer = await startServer({ root, agent });
    localOrigin = `http://127.0.0.1:${localServer.port}`;
    if (verbose) process.stdout.write(`[agent] step: server on ${localOrigin}\n`);
  } catch (error) {
    console.error('[agent] local server failed:', error && (error.code || error.message));
    dialog.showErrorBox(
      APP_NAME,
      `本地界面服务启动失败。\n\n${error && error.message ? error.message : error}\n\n可能是端口被占用，关闭重复的 wetoken agent 后重试。`
    );
    app.quit();
    return;
  }

  createWindow();
  wireCodex(localOrigin);
  if (verbose) process.stdout.write('[agent] step: window created\n');

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}

process.on('uncaughtException', (error) => {
  console.error('[agent] uncaught:', error && error.stack ? error.stack : error);
});
process.on('unhandledRejection', (reason) => {
  console.error('[agent] unhandled rejection:', reason);
});

app.on('child-process-gone', (_event, details) => {
  console.error('[agent] child process gone:', details.type, details.reason, details.exitCode);
});

app.on('window-all-closed', () => {
  // A desktop client closes when its window closes, on every platform.
  app.quit();
});

app.on('before-quit', async () => {
  if (codex) {
    const engine = codex;
    codex = null;
    try {
      await engine.stop();
    } catch {
      /* the process is going away anyway */
    }
  }
  if (localServer) {
    const closing = localServer;
    localServer = null;
    try {
      await closing.close();
    } catch {
      /* the process is going away anyway */
    }
  }
});
