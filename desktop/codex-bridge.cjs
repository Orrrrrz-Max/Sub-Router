'use strict';

/**
 * Codex engine bridge.
 *
 * The desktop app doesn't reimplement an agent loop: it ships the real Codex
 * CLI and speaks its `app-server` JSON-RPC protocol over stdio, exactly the way
 * the Codex desktop app does. Everything the model can do (shell, patches,
 * approvals, plans, MCP) is produced by Codex itself; this file only routes
 * frames between that process and the renderer.
 *
 * Two details are easy to get wrong and are the reason this is a module:
 *
 *   1. Codex 0.17x dropped `wire_api = "chat"`. A third-party relay must speak
 *      the Responses API, so the provider block is written with
 *      `wire_api = "responses"` and `requires_openai_auth = false` — without the
 *      latter Codex insists on a ChatGPT login before it will start a turn.
 *   2. Approval prompts are *server-initiated* JSON-RPC requests. They must be
 *      answered with the same request id, and with a decision string that
 *      differs between the v2 (`accept`) and legacy (`approved`) protocols.
 */

const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');

const VENDOR = path.join('vendor', 'x86_64-pc-windows-msvc');
const APPROVAL_METHODS = new Set([
  'item/commandExecution/requestApproval',
  'item/fileChange/requestApproval',
  'item/permissions/requestApproval',
  'applyPatchApproval',
  'execCommandApproval',
]);
const LEGACY_APPROVALS = new Set(['applyPatchApproval', 'execCommandApproval']);

function firstExisting(list) {
  for (const item of list) {
    try {
      if (item && fs.existsSync(item)) return item;
    } catch {
      /* an unreadable path is simply not a candidate */
    }
  }
  return null;
}

/** Newest codex.exe installed by the Codex desktop app, if the user has one. */
function installedCodex() {
  try {
    const base = path.join(process.env.LOCALAPPDATA || '', 'OpenAI', 'Codex', 'bin');
    if (!fs.existsSync(base)) return null;
    const dirs = fs
      .readdirSync(base, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()
      .reverse();
    for (const dir of dirs) {
      const exe = path.join(base, dir, 'codex.exe');
      if (fs.existsSync(exe)) return exe;
    }
  } catch {
    /* fall through */
  }
  return null;
}

function resolveBinary() {
  const dev = path.join(__dirname, '..', 'node_modules', '@openai', 'codex-win32-x64', VENDOR, 'bin', 'codex.exe');
  const packed = process.resourcesPath ? path.join(process.resourcesPath, 'codex', 'bin', 'codex.exe') : null;
  return firstExisting([
    process.env.WA_CODEX_EXE,
    packed,
    dev,
    installedCodex(),
  ]);
}

/** TOML literal strings keep Windows backslashes intact — no escaping needed. */
const lit = (value) => `'${String(value).replace(/'/g, "''")}'`;
const quote = (value) => `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

class CodexBridge extends EventEmitter {
  constructor({ userData, origin, documents, verbose = false, overrides = {} }) {
    super();
    this.userData = userData;
    this.documents = documents || userData;
    this.origin = origin;
    this.verbose = verbose;
    this.overrides = overrides;
    this.home = path.join(userData, 'codex');
    this.settingsPath = path.join(userData, 'codex-settings.json');
    this.logPath = path.join(userData, 'codex.log');
    this.child = null;
    this.buffer = '';
    this.nextId = 1;
    this.pending = new Map();
    this.approvals = new Map();
    this.ready = null;
    this.starting = null;
    this.lastError = '';
    this.sandboxState = 'unknown';
    this.sandboxSetupTried = false;
    this.sandboxSetupWaiter = null;
    this.sandboxSetupError = '';
  }

  /* ── settings ─────────────────────────────────────────────────────────── */

  readSettings() {
    const defaults = {
      baseUrl: `${this.origin}/v1`,
      apiKey: '',
      model: 'gpt-5-codex',
      effort: 'medium',
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      webSearch: 'off',
      cwd: '',
    };
    let stored = {};
    try {
      stored = JSON.parse(fs.readFileSync(this.settingsPath, 'utf8')) || {};
    } catch {
      stored = {};
    }
    const merged = { ...defaults, ...stored, ...this.overrides };
    // Never default to the home directory: Codex reads `<cwd>/.codex` as a
    // project config, and ~/.codex would then be parsed twice with the
    // project rules rejecting provider keys.
    if (!merged.cwd) merged.cwd = path.join(this.documents, 'wetoken agent');
    return merged;
  }

  saveSettings(patch) {
    const next = { ...this.readSettings(), ...patch };
    fs.mkdirSync(this.userData, { recursive: true });
    fs.writeFileSync(this.settingsPath, JSON.stringify(next, null, 2), 'utf8');
    this.writeConfig(next);
    // Provider credentials are read at spawn time, so a changed key or base URL
    // only takes effect after a restart. The rest is handled per request.
    const restart = Boolean(this.pending.size === 0) &&
      (patch.apiKey !== undefined || patch.baseUrl !== undefined || patch.model !== undefined ||
        patch.webSearch !== undefined);
    if (restart) this.restart();
    return next;
  }

  writeConfig(settings) {
    fs.mkdirSync(this.home, { recursive: true });
    const model = settings.model || 'gpt-5-codex';
    const lines = [
      '# Generated by wetoken agent — edits are overwritten on save.',
      `model = ${quote(model)}`,
      'model_provider = "wetoken"',
      `model_reasoning_effort = ${quote(settings.effort || 'medium')}`,
      `approval_policy = ${quote(settings.approvalPolicy || 'on-request')}`,
      `sandbox_mode = ${quote(settings.sandbox || 'workspace-write')}`,
    ];
    // web_search 是 config.toml 的顶层键：off / cached / live。必须落在
    // [model_providers.*] 之前，否则会被归到 provider 表里读不到。
    if (settings.webSearch && settings.webSearch !== 'off') {
      lines.push(`web_search = ${quote(settings.webSearch)}`);
    }
    lines.push(
      '',
      '[model_providers.wetoken]',
      'name = "wetoken"',
      `base_url = ${quote(settings.baseUrl)}`,
      'wire_api = "responses"',
      'requires_openai_auth = false',
    );
    if (settings.apiKey) lines.push(`experimental_bearer_token = ${quote(settings.apiKey)}`);
    if (settings.cwd) {
      lines.push('', `[projects.${lit(settings.cwd)}]`, 'trust_level = "trusted"');
    }
    // Codex persists this itself once the Windows sandbox is provisioned. It has
    // to survive a rewrite: without it `windowsSandbox/readiness` answers
    // `notConfigured` even on a provisioned machine, `workspace-write` silently
    // degrades to read-only, and we would downgrade to no isolation for nothing.
    lines.push('', '[windows]', 'sandbox = "unelevated"');
    fs.writeFileSync(path.join(this.home, 'config.toml'), lines.join('\n') + '\n', 'utf8');
  }

  /* ── process ──────────────────────────────────────────────────────────── */

  log(...parts) {
    const line = `[${new Date().toISOString()}] ${parts.join(' ')}\n`;
    try {
      fs.appendFileSync(this.logPath, line);
    } catch {
      /* logging must never break the engine */
    }
    if (this.verbose) process.stdout.write('[codex] ' + parts.join(' ') + '\n');
  }

  status() {
    // Resolve the path even before the first turn so the settings panel can
    // report a real answer instead of "engine not found".
    if (!this.binary) this.binary = resolveBinary();
    return {
      available: Boolean(this.binary),
      binary: this.binary || '',
      running: Boolean(this.child),
      codexHome: this.home,
      version: this.version || '',
      sandbox: this.sandboxState,
      error: this.lastError,
    };
  }

  async ensure() {
    if (this.ready) return this.ready;
    if (this.starting) return this.starting;

    const settings = this.readSettings();
    this.binary = this.binary || resolveBinary();
    if (!this.binary) {
      this.lastError = '未找到 codex 引擎，请重新安装应用';
      throw new Error(this.lastError);
    }
    this.writeConfig(settings);
    try {
      fs.mkdirSync(settings.cwd, { recursive: true });
    } catch {
      /* a chosen directory may be read-only; Codex will report it */
    }
    this.starting = this.spawnEngine(settings).finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  async spawnEngine(settings) {
    if (this.child) await this.stop();

    const binDir = path.dirname(this.binary);
    const env = {
      ...process.env,
      CODEX_HOME: this.home,
      // Nothing in the loop should wander through the user's proxy: the model
      // endpoint is our own local server, which already knows how to reach the
      // internet on this machine.
      NO_PROXY: '127.0.0.1,localhost,::1',
      no_proxy: '127.0.0.1,localhost,::1',
      RUST_LOG: process.env.WA_CODEX_LOG || 'error',
    };
    delete env.HTTP_PROXY;
    delete env.HTTPS_PROXY;
    delete env.http_proxy;
    delete env.https_proxy;
    env.PATH = `${binDir};${path.dirname(binDir)};${env.PATH || ''}`;

    this.log('spawn', this.binary, 'base', settings.baseUrl, 'model', settings.model);
    const child = spawn(this.binary, ['app-server'], {
      cwd: settings.cwd || this.userData,
      env,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.child = child;
    this.buffer = '';

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => this.onData(chunk));
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      const text = String(chunk).trim();
      if (text) this.log('stderr', text.slice(0, 400));
    });
    child.on('exit', (code, signal) => {
      this.log('exit', String(code), String(signal));
      this.child = null;
      this.ready = null;
      for (const { reject, timer } of this.pending.values()) {
        clearTimeout(timer);
        reject(new Error('codex 进程已退出'));
      }
      this.pending.clear();
      for (const item of this.approvals.values()) clearTimeout(item.timer);
      this.approvals.clear();
      this.emit('event', { type: 'engine', state: 'stopped', code, signal });
    });
    child.on('error', (error) => {
      this.lastError = error.message;
      this.log('spawn-error', error.message);
      this.emit('event', { type: 'engine', state: 'error', message: error.message });
    });

    const init = await this.rpc('initialize', {
      clientInfo: { name: 'wetoken_agent', title: 'wetoken agent', version: '0.2.0' },
      capabilities: { experimentalApi: true },
    }, 90000);
    this.version = String(init?.userAgent || '').split(' ')[0] || '';
    this.log('ready', this.version);
    this.ready = init;
    this.emit('event', { type: 'engine', state: 'ready', version: this.version, codexHome: this.home });
    await this.ensureSandbox();
    return init;
  }

  async restart() {
    this.ready = null;
    if (this.child) await this.stop();
  }

  async stop() {
    const child = this.child;
    this.child = null;
    this.ready = null;
    if (!child) return;
    try {
      child.stdin.end();
    } catch {
      /* already gone */
    }
    const done = new Promise((resolve) => child.once('exit', resolve));
    try {
      child.kill();
    } catch {
      /* Windows may refuse if it already died */
    }
    await Promise.race([done, new Promise((r) => setTimeout(r, 2500))]);
  }

  onData(chunk) {
    this.buffer += chunk;
    let index;
    while ((index = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        this.log('raw', line.slice(0, 200));
        continue;
      }
      this.onMessage(msg);
    }
  }

  onMessage(msg) {
    if (msg.id !== undefined && msg.method === undefined) {
      const waiter = this.pending.get(String(msg.id));
      if (!waiter) return;
      clearTimeout(waiter.timer);
      this.pending.delete(String(msg.id));
      if (msg.error) waiter.reject(new Error(msg.error.message || 'codex 调用失败'));
      else waiter.resolve(msg.result);
      return;
    }

    if (msg.id !== undefined && msg.method) {
      this.onServerRequest(msg);
      return;
    }

    if (msg.method) {
      if (msg.method === 'windowsSandbox/setupCompleted') {
        const params = msg.params || {};
        this.sandboxSetupError = params.success ? '' : String(params.error || '未知原因');
        const waiter = this.sandboxSetupWaiter;
        this.sandboxSetupWaiter = null;
        if (waiter) waiter();
      }
      if (this.verbose && !/delta$/.test(msg.method)) {
        this.log('event', msg.method);
      }
      // Warnings and errors are the only notifications whose payload explains a
      // stuck turn, so keep them in the log even when it is otherwise quiet.
      if (msg.method === 'warning' || /error/i.test(msg.method)) {
        this.log(msg.method, JSON.stringify(msg.params || {}).slice(0, 500));
      }
      this.emit('event', { type: 'notification', method: msg.method, params: msg.params || {} });
    }
  }

  onServerRequest(msg) {
    if (APPROVAL_METHODS.has(msg.method)) {
      const id = String(msg.id);
      // A renderer that never answers must not wedge the turn forever.
      const timer = setTimeout(() => this.respond(id, 'decline'), 5 * 60 * 1000);
      this.approvals.set(id, { method: msg.method, timer });
      this.emit('event', {
        type: 'approval',
        id,
        method: msg.method,
        params: msg.params || {},
        legacy: LEGACY_APPROVALS.has(msg.method),
      });
      return;
    }

    // Everything else is opt-in machinery this client doesn't surface yet;
    // answer empty so Codex doesn't hang waiting for a peer that never replies.
    this.log('unhandled server request', msg.method);
    this.write({ jsonrpc: '2.0', id: msg.id, result: {} });
  }

  write(payload) {
    if (!this.child) throw new Error('codex 未运行');
    this.child.stdin.write(JSON.stringify(payload) + '\n');
  }

  rpc(method, params, timeout = 30000) {
    if (!this.child) return Promise.reject(new Error('codex 未运行'));
    const id = String(this.nextId++);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} 超时`));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.write({ jsonrpc: '2.0', id, method, params });
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  respond(id, decision) {
    const entry = this.approvals.get(String(id));
    if (!entry) return false;
    clearTimeout(entry.timer);
    this.approvals.delete(String(id));
    const value = LEGACY_APPROVALS.has(entry.method || '')
      ? { approved: 'approved', accept: 'approved', acceptForSession: 'approved_for_session', decline: 'denied', cancel: 'abort' }[decision] || 'denied'
      : decision;
    try {
      this.write({ jsonrpc: '2.0', id: Number.isNaN(Number(id)) ? id : Number(id), result: { decision: value } });
    } catch (error) {
      this.log('respond failed', String(error));
      return false;
    }
    return true;
  }

  /* ── Windows 沙箱 ─────────────────────────────────────────────────────── */

  /**
   * `workspace-write` is enforced by Codex's Windows sandbox, which has to be
   * provisioned once and needs a low-privilege token. On a machine where that
   * never ran, Codex silently treats the workspace as read-only and refuses
   * every patch — the model then tells the user "this workspace is read-only",
   * which looks like our bug. So: check readiness, try a non-elevated setup
   * once, and if it still isn't ready fall back to full access with a notice.
   */
  async ensureSandbox() {
    if (process.platform !== 'win32') {
      this.sandboxState = 'ready';
      return this.sandboxState;
    }
    await this.probeSandbox();
    if (this.sandboxState === 'ready') return this.sandboxState;

    if (!this.sandboxSetupTried) {
      this.sandboxSetupTried = true;
      try {
        // `setupStart` only acknowledges the request; the real outcome arrives as
        // a `windowsSandbox/setupCompleted` notification. Waiting for it beats a
        // fixed sleep, which reported "not configured" on a merely slow setup.
        const done = new Promise((resolve) => {
          this.sandboxSetupWaiter = resolve;
        });
        await this.rpc('windowsSandbox/setupStart', { mode: 'unelevated' }, 20000);
        await Promise.race([done, new Promise((resolve) => setTimeout(resolve, 20000))]);
      } catch (error) {
        this.log('sandbox setup failed', String(error && error.message));
      } finally {
        this.sandboxSetupWaiter = null;
      }
    }

    for (let attempt = 0; attempt < 3 && this.sandboxState !== 'ready'; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await this.probeSandbox();
    }
    if (this.sandboxState !== 'ready' && this.sandboxSetupError) {
      this.log('sandbox setup error', this.sandboxSetupError);
    }
    return this.sandboxState;
  }

  async probeSandbox() {
    try {
      const result = await this.rpc('windowsSandbox/readiness', {}, 10000);
      this.sandboxState = result?.status || 'unknown';
    } catch {
      this.sandboxState = 'unknown';
    }
    this.log('sandbox', this.sandboxState);
    return this.sandboxState;
  }

  /** Downgrade an unusable workspace-write request so the agent can still edit. */
  effectiveSandbox(requested) {
    const want = requested || 'workspace-write';
    if (want === 'workspace-write' && this.sandboxState !== 'ready') {
      this.emit('event', {
        type: 'notice',
        code: 'sandbox-fallback',
        detail: this.sandboxState,
      });
      return 'danger-full-access';
    }
    return want;
  }

  /* ── thread / turn helpers ────────────────────────────────────────────── */

  async call(method, params) {
    await this.ensure();
    return this.rpc(method, params);
  }

  async listThreads({ cwd, limit = 40 } = {}) {
    const params = { limit, sortDirection: 'desc', currentAccountOnly: false };
    if (cwd) params.cwd = cwd;
    const result = await this.call('thread/list', params);
    return Array.isArray(result?.data) ? result.data : [];
  }

  async readThread(threadId) {
    const result = await this.call('thread/read', { threadId, includeTurns: true });
    return result?.thread || null;
  }

  async startThread({ cwd, model, effort, approvalPolicy, sandbox }) {
    const settings = this.readSettings();
    // The sandbox verdict only exists once the engine is up, so ask for it after
    // `ensure()` — otherwise a cold start reports "unknown" and downgrades a
    // perfectly provisioned workspace before Codex ever probed it.
    await this.ensure();
    const result = await this.call('thread/start', {
      cwd: cwd || settings.cwd,
      model: model || settings.model,
      modelProvider: 'wetoken',
      approvalPolicy: approvalPolicy || settings.approvalPolicy,
      sandbox: this.effectiveSandbox(sandbox || settings.sandbox),
    });
    return result?.thread || null;
  }

  async resumeThread(threadId) {
    const result = await this.call('thread/resume', { threadId });
    return result?.thread || null;
  }

  async startTurn({ threadId, text, model, effort }) {
    const settings = this.readSettings();
    const input = [{ type: 'text', text, text_elements: [] }];
    const params = { threadId, input };
    if (model || settings.model) params.model = model || settings.model;
    if (effort || settings.effort) params.effort = effort || settings.effort;
    const result = await this.call('turn/start', params);
    return result?.turn || null;
  }

  /**
   * 运行中插话：把新指令塞进正在跑的回合，不打断它。
   * `expectedTurnId` 是服务端的乐观并发检查——回合已经换了就必须失败，
   * 免得把话插到上一轮里。
   */
  async steer({ threadId, expectedTurnId, text }) {
    const input = [{ type: 'text', text, text_elements: [] }];
    return this.call('turn/steer', { threadId, expectedTurnId, input });
  }
}

module.exports = { CodexBridge, resolveBinary };
