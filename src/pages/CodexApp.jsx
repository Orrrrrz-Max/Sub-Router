import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  FolderOpen,
  Loader2,
  MessageSquarePlus,
  PanelLeft,
  Settings2,
  Square,
  Terminal,
  Check,
  X,
  FilePlus2,
  FileMinus2,
  FilePenLine,
  Search,
  Sparkles,
} from 'lucide-react';
import MarkdownLite from '../components/agentapp/MarkdownLite';
import CodexComposer from '../components/codex/CodexComposer';
import CodexSettings from '../components/codex/CodexSettings';
import { getSiteModels } from '../api';
import '../styles/agentapp.css';
import '../styles/codex.css';

/**
 * wetoken agent — Codex 引擎界面。
 *
 * 这里不实现任何 agent 逻辑：真正的 Codex CLI（app-server 协议）在主进程里跑，
 * 本文件只负责把它的 thread/turn/item 事件流映射成可读的时间线。
 */

const bridge = () => window.wetokenCodex;

const cx = (...parts) => parts.filter(Boolean).join(' ');

const EFFORT_LABEL = { low: '低', medium: '中', high: '高', xhigh: '极高' };
const SANDBOX_LABEL = {
  'read-only': '只读',
  'workspace-write': '可写工作区',
  'danger-full-access': '完全访问',
};
const APPROVAL_LABEL = { never: '不询问', 'on-request': '按需询问', 'on-failure': '失败时询问', untrusted: '全部询问' };

const STATUS_LABEL = { inProgress: '运行中', completed: '完成', failed: '失败', declined: '已拒绝' };

function basenameParts(p) {
  if (!p) return { name: '未选择工作区', dir: '' };
  const parts = String(p).split(/[\\/]+/).filter(Boolean);
  return { name: parts[parts.length - 1] || p, dir: p };
}

function relTime(ts) {
  if (!ts) return '';
  const ms = ts > 1e12 ? ts : ts * 1000;
  const delta = Date.now() - ms;
  if (delta < 60_000) return '刚刚';
  if (delta < 3_600_000) return `${Math.floor(delta / 60_000)} 分钟前`;
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)} 小时前`;
  const d = new Date(ms);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

/* ── 时间线 ─────────────────────────────────────────────────────────────── */

function ReasoningBlock({ item, live }) {
  const summary = Array.isArray(item.summary) ? item.summary.map((s) => s?.text || '').join('\n') : '';
  const [open, setOpen] = useState(false);
  if (!summary.trim() && !live) return null;
  return (
    <div className={cx('cx-think', live && 'is-live')}>
      <button type="button" className="cx-think__head" onClick={() => setOpen((v) => !v)}>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <Sparkles size={13} />
        <span>{live ? '思考中…' : '思考过程'}</span>
      </button>
      {(open || live) && <div className="cx-think__body">{summary || '…'}</div>}
    </div>
  );
}

function CommandBlock({ item }) {
  const command = Array.isArray(item.command) ? item.command.join(' ') : String(item.command || '');
  const status = item.status || 'inProgress';
  const output = item.aggregatedOutput || '';
  const [open, setOpen] = useState(status !== 'completed');
  return (
    <div className={cx('cx-tool', `is-${status}`)}>
      <button type="button" className="cx-tool__head" onClick={() => setOpen((v) => !v)}>
        <Terminal size={14} />
        <code className="cx-tool__cmd" title={command}>
          {command}
        </code>
        <span className={cx('cx-chip', status === 'failed' && 'is-bad', status === 'inProgress' && 'is-live')}>
          {status === 'inProgress' && <Loader2 size={11} className="cx-spin" />}
          {STATUS_LABEL[status] || status}
        </span>
      </button>
      {open && (
        <div className="cx-tool__body">
          {output ? <pre className="cx-out">{output}</pre> : <div className="cx-out is-empty">等待输出…</div>}
          {item.exitCode !== null && item.exitCode !== undefined && (
            <div className="cx-tool__foot">
              exit {item.exitCode}
              {item.durationMs ? ` · ${(item.durationMs / 1000).toFixed(1)}s` : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function diffTone(line) {
  if (line.startsWith('+++') || line.startsWith('---')) return 'meta';
  if (line.startsWith('@@')) return 'hunk';
  if (line.startsWith('+')) return 'add';
  if (line.startsWith('-')) return 'del';
  return '';
}

function ChangeBlock({ item }) {
  const changes = Array.isArray(item.changes) ? item.changes : [];
  const [open, setOpen] = useState(false);
  const totals = changes.reduce(
    (acc, change) => {
      for (const line of String(change.diff || '').split('\n')) {
        if (line.startsWith('+') && !line.startsWith('+++')) acc.add += 1;
        if (line.startsWith('-') && !line.startsWith('---')) acc.del += 1;
      }
      return acc;
    },
    { add: 0, del: 0 },
  );
  const Icon = changes[0]?.kind?.type === 'add' ? FilePlus2 : changes[0]?.kind?.type === 'delete' ? FileMinus2 : FilePenLine;
  return (
    <div className={cx('cx-tool', 'is-change', item.status === 'failed' && 'is-failed')}>
      <button type="button" className="cx-tool__head" onClick={() => setOpen((v) => !v)}>
        <Icon size={14} />
        <span className="cx-tool__files">
          {changes.length === 1 ? changes[0].path : `${changes.length} 个文件`}
        </span>
        <span className="cx-diffstat">
          <b className="is-add">+{totals.add}</b>
          <b className="is-del">−{totals.del}</b>
        </span>
      </button>
      {open && (
        <div className="cx-tool__body">
          {changes.map((change, index) => (
            <div key={index} className="cx-diff">
              <div className="cx-diff__name">{change.path}</div>
              <pre className="cx-diff__body">
                {String(change.diff || '')
                  .split('\n')
                  .map((line, i) => (
                    <div key={i} className={cx('cx-diff__line', diffTone(line) && `is-${diffTone(line)}`)}>
                      {line || ' '}
                    </div>
                  ))}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SearchBlock({ item }) {
  return (
    <div className="cx-tool is-search">
      <div className="cx-tool__head cx-tool__head--static">
        <Search size={14} />
        <span className="cx-tool__files">{item.query || '网页搜索'}</span>
      </div>
    </div>
  );
}

function PlanBlock({ item }) {
  return (
    <div className="cx-plan">
      <div className="cx-plan__title">计划</div>
      <div className="cx-plan__body">
        <MarkdownLite text={String(item.text || '')} t={(s) => s} />
      </div>
    </div>
  );
}

function UnknownBlock({ item }) {
  return (
    <div className="cx-tool is-plain">
      <div className="cx-tool__head cx-tool__head--static">
        <Terminal size={14} />
        <span className="cx-tool__files">{item.type}</span>
      </div>
    </div>
  );
}

function Item({ item, live }) {
  switch (item.type) {
    case 'userMessage': {
      const text = (item.content || []).map((part) => part?.text || '').join('\n');
      return (
        <div className="cx-msg is-user">
          <div className="cx-msg__body">{text}</div>
        </div>
      );
    }
    case 'agentMessage':
      return (
        <div className="cx-msg is-agent">
          <MarkdownLite text={item.text || ''} t={(s) => s} />
          {live && <span className="cx-caret" />}
        </div>
      );
    case 'reasoning':
      return <ReasoningBlock item={item} live={live} />;
    case 'commandExecution':
      return <CommandBlock item={item} />;
    case 'fileChange':
      return <ChangeBlock item={item} />;
    case 'mcpToolCall':
      return (
        <div className="cx-tool is-mcp">
          <div className="cx-tool__head cx-tool__head--static">
            <Terminal size={14} />
            <span className="cx-tool__files">
              {item.server ? `${item.server} · ` : ''}
              {item.tool}
            </span>
            <span className="cx-chip">{item.status === 'failed' ? '失败' : '完成'}</span>
          </div>
        </div>
      );
    case 'webSearch':
      return <SearchBlock item={item} />;
    case 'plan':
      return <PlanBlock item={item} />;
    default:
      return <UnknownBlock item={item} />;
  }
}

/* ── 审批条 ─────────────────────────────────────────────────────────────── */

function ApprovalBar({ approval, onAnswer }) {
  const params = approval.params || {};
  const isPatch = approval.method === 'item/fileChange/requestApproval' || approval.method === 'applyPatchApproval';
  const command = params.command || '';
  return (
    <div className="cx-approval">
      <div className="cx-approval__text">
        <b>{isPatch ? '需要写入文件' : '需要执行命令'}</b>
        {(command || params.reason) && <code title={command || params.reason}>{command || params.reason}</code>}
      </div>
      <div className="cx-approval__actions">
        <button type="button" className="cx-btn is-primary" onClick={() => onAnswer(approval.id, 'accept')}>
          允许
        </button>
        <button type="button" className="cx-btn" onClick={() => onAnswer(approval.id, 'acceptForSession')}>
          本会话允许
        </button>
        <button type="button" className="cx-btn is-quiet" onClick={() => onAnswer(approval.id, 'decline')}>
          拒绝
        </button>
      </div>
    </div>
  );
}

/* ── 侧栏线程 ────────────────────────────────────────────────────────────── */

function ThreadRail({ threads, activeId, onPick, onNew, settings, onSettings, hidden, onHide }) {
  const groups = useMemo(() => {
    const today = [];
    const earlier = [];
    for (const thread of threads) {
      const ts = thread.updatedAt || thread.createdAt || 0;
      const ms = ts > 1e12 ? ts : ts * 1000;
      (Date.now() - ms < 86_400_000 ? today : earlier).push(thread);
    }
    return [
      ['今天', today],
      ['更早', earlier],
    ].filter(([, list]) => list.length);
  }, [threads]);

  const { name, dir } = basenameParts(settings?.cwd);

  return (
    <aside className={cx('cx-rail', hidden && 'is-hidden')}>
      <div className="cx-rail__top">
        <div className="cx-brand">
          <span className="cx-brand__mark">W</span>
          <span className="cx-brand__name">wetoken</span>
          <span className="cx-brand__tag">CODEX</span>
        </div>
        <button type="button" className="cx-icon" title="收起侧栏" onClick={onHide}>
          <PanelLeft size={16} />
        </button>
      </div>

      <button type="button" className="cx-new" onClick={onNew}>
        <MessageSquarePlus size={15} />
        新对话
      </button>

      <div className="cx-rail__list">
        {groups.length === 0 && <div className="cx-rail__empty">还没有对话</div>}
        {groups.map(([label, list]) => (
          <div key={label} className="cx-group">
            <div className="cx-group__label">{label}</div>
            {list.map((thread) => (
              <button
                key={thread.id}
                type="button"
                className={cx('cx-thread', thread.id === activeId && 'is-active')}
                onClick={() => onPick(thread.id)}
                title={thread.preview || ''}
              >
                <span className="cx-thread__title">{thread.name || thread.preview || '新对话'}</span>
                <span className="cx-thread__time">{relTime(thread.updatedAt || thread.createdAt)}</span>
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="cx-rail__foot">
        <button type="button" className="cx-workspace" onClick={onSettings}>
          <FolderOpen size={14} />
          <span className="cx-workspace__name">{name}</span>
        </button>
        <div className="cx-workspace__path" title={dir}>
          {dir}
        </div>
        <button type="button" className="cx-rail__settings" onClick={onSettings}>
          <Settings2 size={14} /> 设置
        </button>
      </div>
    </aside>
  );
}

/* ── 主页面 ─────────────────────────────────────────────────────────────── */

export default function CodexApp() {
  const desktop = Boolean(bridge());
  const [theme] = useState(() => {
    try {
      return localStorage.getItem('wa_theme_v1') || 'system';
    } catch {
      return 'system';
    }
  });
  const themeAttr = theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : undefined;

  const [status, setStatus] = useState(null);
  const [settings, setSettings] = useState(null);
  const [threads, setThreads] = useState([]);
  const [threadId, setThreadId] = useState('');
  const [items, setItems] = useState([]);
  const [running, setRunning] = useState(false);
  const [turnId, setTurnId] = useState('');
  const [approvals, setApprovals] = useState([]);
  const [usage, setUsage] = useState(null);
  const [notice, setNotice] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [railHidden, setRailHidden] = useState(false);
  const [models, setModels] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);

  const threadRef = useRef(null);
  const stickRef = useRef(true);

  /* 事件 → 时间线 */
  const applyNotification = useCallback((method, params) => {
    if (method === 'item/started' || method === 'item/completed') {
      const item = params.item;
      if (!item) return;
      setItems((prev) => {
        const index = prev.findIndex((x) => x.id === item.id);
        if (index === -1) return [...prev, item];
        const next = prev.slice();
        next[index] = { ...prev[index], ...item };
        return next;
      });
      return;
    }
    if (method === 'item/agentMessage/delta') {
      setItems((prev) =>
        prev.map((x) => (x.id === params.itemId ? { ...x, text: (x.text || '') + (params.delta || '') } : x)),
      );
      return;
    }
    if (method === 'item/reasoning/summaryTextDelta' || method === 'item/reasoning/textDelta') {
      const field = method.endsWith('summaryTextDelta') ? 'summary' : 'content';
      setItems((prev) =>
        prev.map((x) => {
          if (x.id !== params.itemId) return x;
          const list = Array.isArray(x[field]) ? x[field].slice() : [];
          const last = list.pop() || { text: '' };
          return { ...x, [field]: [...list, { ...last, text: (last.text || '') + (params.delta || '') }] };
        }),
      );
      return;
    }
    if (method === 'item/commandExecution/outputDelta') {
      setItems((prev) =>
        prev.map((x) =>
          x.id === params.itemId ? { ...x, aggregatedOutput: (x.aggregatedOutput || '') + (params.delta || '') } : x,
        ),
      );
      return;
    }
    if (method === 'item/fileChange/patchUpdated') {
      setItems((prev) =>
        prev.map((x) => (x.id === params.itemId ? { ...x, changes: params.changes || x.changes } : x)),
      );
      return;
    }
    if (method === 'turn/started') {
      setRunning(true);
      setTurnId(params.turn?.id || '');
      return;
    }
    if (method === 'turn/completed') {
      setRunning(false);
      setTurnId('');
      setApprovals([]);
      setReloadKey((n) => n + 1);
      return;
    }
    if (method === 'thread/tokenUsage/updated') {
      const bucket = params.tokenUsage || {};
      setUsage(bucket.total || bucket.last || params.usage || null);
      return;
    }
    if (method === 'thread/name/updated') {
      setThreads((prev) => prev.map((t) => (t.id === params.threadId ? { ...t, name: params.name } : t)));
    }
  }, []);

  useEffect(() => {
    if (!desktop) return undefined;
    const off = bridge().onEvent((event) => {
      if (event.type === 'notification') {
        applyNotification(event.method, event.params || {});
        return;
      }
      if (event.type === 'approval') {
        setApprovals((prev) => [...prev.filter((x) => x.id !== event.id), event]);
        return;
      }
      if (event.type === 'notice' && event.code === 'sandbox-fallback') {
        setNotice({
          kind: 'warn',
          text: '本机未启用 Windows 沙箱，「可写工作区」无法生效，已改用不隔离执行；命令不再逐条确认，需要把握请在设置里改成「每一处都询问」。',
        });
        return;
      }
      if (event.type === 'engine') {
        setStatus((prev) => ({ ...(prev || {}), running: event.state === 'ready', error: event.message || '' }));
        if (event.state === 'error') setNotice({ kind: 'error', text: event.message });
      }
    });
    bridge()
      .status()
      .then((res) => setStatus(res?.data || null))
      .catch(() => {});
    bridge()
      .settings()
      .then((res) => setSettings(res?.data || null))
      .catch(() => {});
    return off;
  }, [desktop, applyNotification]);

  useEffect(() => {
    if (!desktop) return;
    getSiteModels()
      .then((res) => {
        const list = Array.isArray(res?.data?.data) ? res.data.data : [];
        setModels(
          list
            .filter((m) => m?.enabled !== false && (!m.category || m.category === 'chat'))
            .map((m) => ({ id: m.model_name || m.id, label: m.display_name || m.model_name || m.id })),
        );
      })
      .catch(() => setModels([]));
  }, [desktop]);

  const refreshThreads = useCallback(
    async (cwd) => {
      if (!desktop) return;
      const res = await bridge().listThreads({ cwd });
      setThreads([...(res?.data || [])].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
    },
    [desktop],
  );

  useEffect(() => {
    if (!settings) return;
    refreshThreads(settings.cwd);
  }, [settings, refreshThreads, reloadKey]);

  const hydrate = useCallback(async (id) => {
    const res = await bridge().readThread(id);
    const thread = res?.data;
    if (!thread) return;
    const flat = (thread.turns || []).flatMap((turn) => turn.items || []);
    setItems(flat);
    setThreadId(id);
    const state = thread.status?.type || thread.status || 'idle';
    setRunning(state === 'running' || state === 'inProgress' || state === 'active');
  }, []);

  const newThread = useCallback(async () => {
    if (!settings) return;
    if (running) {
      setNotice({ kind: 'warn', text: '当前回合还在运行，先停止再新建' });
      return;
    }
    setItems([]);
    setThreadId('');
    setUsage(null);
    setApprovals([]);
  }, [settings, running]);

  const pickThread = useCallback(
    async (id) => {
      if (running) {
        setNotice({ kind: 'warn', text: '当前回合还在运行，先停止再切换' });
        return;
      }
      try {
        await bridge().resumeThread(id);
        await hydrate(id);
      } catch (error) {
        setNotice({ kind: 'error', text: error.message });
      }
    },
    [running, hydrate],
  );

  const send = useCallback(
    async (text) => {
      if (!text.trim() || running) return;
      setNotice(null);
      try {
        let id = threadId;
        if (!id) {
          const created = await bridge().startThread({
            cwd: settings?.cwd,
            model: settings?.model,
            effort: settings?.effort,
            approvalPolicy: settings?.approvalPolicy,
            sandbox: settings?.sandbox,
          });
          id = created?.data?.id;
          if (!id) throw new Error('无法创建会话');
          setThreadId(id);
        }
        setRunning(true);
        await bridge().startTurn({ threadId: id, text, model: settings?.model, effort: settings?.effort });
        refreshThreads(settings?.cwd);
      } catch (error) {
        setRunning(false);
        setNotice({ kind: 'error', text: error.message || String(error) });
      }
    },
    [threadId, running, settings, refreshThreads],
  );

  const stop = useCallback(async () => {
    if (!turnId) return;
    try {
      await bridge().interrupt({ threadId, turnId });
    } catch (error) {
      setNotice({ kind: 'error', text: error.message });
    }
  }, [threadId, turnId]);

  const answer = useCallback(async (id, decision) => {
    setApprovals((prev) => prev.filter((x) => x.id !== id));
    await bridge().respond(id, decision);
  }, []);

  const saveSettings = useCallback(async (patch) => {
    const res = await bridge().saveSettings(patch);
    if (res?.data) setSettings(res.data);
    if (patch?.cwd !== undefined) {
      setItems([]);
      setThreadId('');
    }
    return res;
  }, []);

  // 首次运行时账号里通常已经有一个启用的令牌，直接拿来用，省得手动复制。
  // 首次运行时把模型对齐到站点实际有的模型，别拿一个不存在的默认值去打接口。
  useEffect(() => {
    if (!desktop || !settings || !models.length || settings.modelTouched) return;
    if (models.some((m) => m.id === settings.model)) return;
    // 优先挑明显是编码模型的条目，别一上来就选中一个只会闲聊的小模型。
    const preferred = models.find((m) => /codex|gpt-5|claude|sonnet|opus/i.test(m.id)) || models[0];
    saveSettings({ model: preferred.id, modelTouched: true });
  }, [models, settings, desktop, saveSettings]);

  useEffect(() => {
    if (!desktop || !settings || settings.apiKey) return;
    let alive = true;
    import('../api')
      .then(({ getTokens }) => getTokens())
      .then((res) => {
        if (!alive) return;
        const list = res?.data?.data || [];
        const usable = list.find((tk) => tk.status === 1 && tk.key);
        if (!usable) return;
        const raw = String(usable.key);
        return saveSettings({ apiKey: raw.startsWith('sk-') ? raw : `sk-${raw}` });
      })
      .catch(() => {
        /* 未登录或接口不可用：留给设置面板手动填 */
      });
    return () => {
      alive = false;
    };
  }, [desktop, settings, saveSettings]);


  /* 自动贴底 */
  const onScroll = () => {
    const node = threadRef.current;
    if (!node) return;
    stickRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80;
  };
  useEffect(() => {
    const node = threadRef.current;
    if (node && stickRef.current) node.scrollTop = node.scrollHeight;
  }, [items, approvals]);

  if (!desktop) {
    return (
      <div className="cx-root cx-root--web" data-theme={themeAttr}>
        <div className="cx-gate">
          <h1>Codex 引擎只在桌面版里运行</h1>
          <p>网页版没有本地进程，装好桌面应用后打开就是这套界面。</p>
        </div>
      </div>
    );
  }

  const { dir } = basenameParts(settings?.cwd);
  const modelLabel = models.find((m) => m.id === settings?.model)?.label || settings?.model || '';

  return (
    <div className="cx-root" data-theme={themeAttr}>
      <ThreadRail
        threads={threads}
        activeId={threadId}
        onPick={pickThread}
        onNew={newThread}
        settings={settings}
        onSettings={() => setSettingsOpen(true)}
        hidden={railHidden}
        onHide={() => setRailHidden(true)}
      />

      <main className="cx-main">
        <header className="cx-top">
          {railHidden && (
            <button type="button" className="cx-icon" title="展开侧栏" onClick={() => setRailHidden(false)}>
              <PanelLeft size={16} />
            </button>
          )}
          <div className="cx-top__where" title={dir}>
            <span className="cx-top__dot" />
            {basenameParts(settings?.cwd).name}
          </div>
          <div className="cx-top__right">
            <button type="button" className="cx-pill" onClick={() => setSettingsOpen(true)}>
              {modelLabel || '模型'}
              <ChevronDown size={13} />
            </button>
            {running && (
              <button type="button" className="cx-btn is-stop" onClick={stop}>
                <Square size={12} /> 停止
              </button>
            )}
          </div>
        </header>

        <div className="cx-scroll" ref={threadRef} onScroll={onScroll}>
          {items.length === 0 ? (
            <div className="cx-empty">
              <div className="cx-empty__aurora" />
              <h1>让 Codex 动手改点什么</h1>
              <p>它会在你选定的工作区里读文件、跑命令、写补丁，关键一步先问你。</p>
              <div className="cx-empty__hints">
                <span>{APPROVAL_LABEL[settings?.approvalPolicy] || '按需询问'}</span>
                <span>{SANDBOX_LABEL[settings?.sandbox] || '可写工作区'}</span>
                <span>{EFFORT_LABEL[settings?.effort] || '中'}强度</span>
              </div>
            </div>
          ) : (
            <div className="cx-timeline">
              {items.map((item, index) => (
                <Item
                  key={item.id || index}
                  item={item}
                  live={running && index === items.length - 1 && item.type !== 'userMessage'}
                />
              ))}
              {running && !items.some((x) => x.type === 'commandExecution' && x.status === 'inProgress') && (
                <div className="cx-working">
                  <Loader2 size={13} className="cx-spin" /> Codex 正在处理
                </div>
              )}
            </div>
          )}
        </div>

        <div className="cx-bottom">
          {notice && (
            <div className={cx('cx-notice', `is-${notice.kind || 'error'}`)}>
              <span>{notice.text}</span>
              <button type="button" className="cx-icon" onClick={() => setNotice(null)}>
                <X size={13} />
              </button>
            </div>
          )}
          {approvals.length > 0 && <ApprovalBar approval={approvals[0]} onAnswer={answer} />}
          <CodexComposer
            models={models}
            settings={settings}
            running={running}
            waiting={approvals.length > 0}
            onSend={send}
            onStop={stop}
            onSettings={() => setSettingsOpen(true)}
          />
          <div className="cx-usage">
            {usage ? (
              <span>
                {usage.input_tokens ?? usage.inputTokens ?? 0} in · {usage.output_tokens ?? usage.outputTokens ?? 0} out
              </span>
            ) : (
              <span>{status?.version ? `codex ${status.version.split('/')[1] || ''}` : '本地引擎'}</span>
            )}
            <span className="cx-usage__sep">·</span>
            <span>Enter 发送，Shift + Enter 换行</span>
          </div>
        </div>
      </main>

      {settingsOpen && (
        <CodexSettings
          settings={settings}
          models={models}
          status={status}
          onClose={() => setSettingsOpen(false)}
          onSave={saveSettings}
        />
      )}
    </div>
  );
}
