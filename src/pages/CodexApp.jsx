import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Bell,
  ChevronDown,
  ChevronRight,
  Copy,
  FolderOpen,
  Loader2,
  SquarePen,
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
  Clock,
  Ellipsis,
  SlidersHorizontal,
  PanelRight,
} from 'lucide-react';
import MarkdownLite from '../components/agentapp/MarkdownLite';
import CodexComposer from '../components/codex/CodexComposer';
import CodexRail from '../components/codex/CodexRail';
import CodexTitlebar from '../components/codex/CodexTitlebar';
import CodexSettings from '../components/codex/CodexSettings';
import { prettyModel } from '../components/codex/modelName';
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

/* ── 界面偏好 ─────────────────────────────────────────────────────────────
   只影响观感，不进引擎配置；引擎那边认的是 baseUrl / model / approval /
   sandbox / effort，存在主进程里。 */
const PREFS_KEY = 'wa_codex_ui_v1';
const PREFS_DEFAULT = {
  theme: 'system',
  fontSize: '14px',
  codeSize: '12.5px',
  reduceMotion: false,
  translucent: false,
  notifyDone: true,
  notifyApproval: true,
  sound: false,
  openWith: 'default',
  shell: 'powershell',
  memoryEnabled: false,
  toolsMemory: true,
};

function readPrefs() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {};
  } catch {
    stored = {};
  }
  if (!stored.theme) {
    try {
      const legacy = localStorage.getItem('wa_theme_v1');
      if (legacy) stored.theme = legacy;
    } catch {
      /* 忽略 */
    }
  }
  return { ...PREFS_DEFAULT, ...stored };
}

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

/** 通用工具行：除了命令与文件改动，Codex 其余工具调用都长这样。 */
function ToolLine({ item, icon, label, detail, status, children }) {
  const [open, setOpen] = useState(false);
  const failed = status === 'failed' || status === 'error' || item.success === false;
  return (
    <div className={cx('cx-tool', 'is-plain', failed && 'is-failed')}>
      <button type="button" className="cx-tool__head" onClick={() => setOpen((v) => !v)}>
        {icon || <Terminal size={14} />}
        <span className="cx-tool__files">{label}</span>
        {detail && <span className="cx-tool__meta">{detail}</span>}
        <span className="cx-chip">{failed ? '失败' : status === 'running' || status === 'inProgress' ? '进行中' : '完成'}</span>
        {children && (open ? <ChevronDown size={13} className="cx-tool__caret is-open" /> : <ChevronRight size={13} className="cx-tool__caret" />)}
      </button>
      {children && open && <div className="cx-tool__body">{children}</div>}
    </div>
  );
}

/** 上下文压缩、审阅模式切换这类“不是消息也不是工具”的节点。 */
function DividerBlock({ text, tone }) {
  return (
    <div className={cx('cx-divider', tone && `is-${tone}`)}>
      <span className="cx-divider__line" />
      <span className="cx-divider__text">{text}</span>
      <span className="cx-divider__line" />
    </div>
  );
}

function ImageBlock({ src, caption, pending }) {
  const [broken, setBroken] = useState(false);
  return (
    <figure className="cx-image">
      {src && !broken ? (
        <img src={src} alt={caption || ''} onError={() => setBroken(true)} />
      ) : (
        <div className="cx-image__missing">{pending ? '图片生成中…' : caption || '图片不可用'}</div>
      )}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** 把本地路径变成 renderer 能加载的 URL（走 main 注册的自定义协议）。 */
const fileUrl = (p) => (p ? `wetoken-file://local/${String(p).replace(/\\/g, '/').replace(/^\/+/, '')}` : '');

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
    case 'plan':
      return <PlanBlock item={item} />;
    case 'webSearch':
      return <SearchBlock item={item} />;
    case 'mcpToolCall':
      return (
        <ToolLine
          item={item}
          label={`${item.server ? `${item.server} · ` : ''}${item.tool || 'MCP'}`}
          detail={item.durationMs ? `${(item.durationMs / 1000).toFixed(1)}s` : ''}
          status={item.status}
        >
          {item.arguments && <pre className="cx-pre">{JSON.stringify(item.arguments, null, 2)}</pre>}
          {item.error && <pre className="cx-pre is-error">{String(item.error)}</pre>}
          {item.result !== undefined && <pre className="cx-pre">{JSON.stringify(item.result, null, 2)}</pre>}
        </ToolLine>
      );
    case 'dynamicToolCall':
      return (
        <ToolLine
          item={item}
          label={`${item.namespace ? `${item.namespace}.` : ''}${item.tool || 'tool'}`}
          detail={item.durationMs ? `${(item.durationMs / 1000).toFixed(1)}s` : ''}
          status={item.success === false ? 'failed' : item.status}
        >
          {item.arguments && <pre className="cx-pre">{JSON.stringify(item.arguments, null, 2)}</pre>}
        </ToolLine>
      );
    case 'collabAgentToolCall':
      return (
        <ToolLine
          item={item}
          label={`协作 · ${item.tool || 'agent'}`}
          detail={item.model ? prettyModel(item.model) : ''}
          status={item.status}
        >
          {item.prompt && <pre className="cx-pre">{item.prompt}</pre>}
        </ToolLine>
      );
    case 'subAgentActivity':
      return (
        <ToolLine item={item} label={`子任务 · ${item.agentPath || item.kind || 'agent'}`} detail={item.model ? prettyModel(item.model) : ''} status="completed" />
      );
    case 'functionCallOutput':
      return (
        <ToolLine item={item} label={`${item.namespace ? `${item.namespace}.` : ''}${item.name || '输出'}`} status="completed">
          <pre className="cx-pre">{typeof item.output === 'string' ? item.output : JSON.stringify(item.output, null, 2)}</pre>
        </ToolLine>
      );
    case 'hookPrompt':
      return (
        <ToolLine item={item} label="钩子" status="completed">
          {(item.fragments || []).map((fragment, index) => (
            <pre className="cx-pre" key={index}>{typeof fragment === 'string' ? fragment : JSON.stringify(fragment, null, 2)}</pre>
          ))}
        </ToolLine>
      );
    case 'imageView':
      return <ImageBlock src={fileUrl(item.path)} caption={item.path} />;
    case 'imageGeneration':
      return (
        <ImageBlock
          src={fileUrl(item.savedPath)}
          caption={item.revisedPrompt || item.failure || ''}
          pending={!item.savedPath && !item.failure}
        />
      );
    case 'contextCompaction':
      return <DividerBlock text="上下文已压缩" />;
    case 'enteredReviewMode':
      return <DividerBlock text={`进入审阅${item.review ? `：${item.review}` : ''}`} tone="review" />;
    case 'exitedReviewMode':
      return <DividerBlock text={`结束审阅${item.review ? `：${item.review}` : ''}`} tone="review" />;
    case 'sleep':
      return (
        <ToolLine
          item={item}
          icon={<Clock size={14} />}
          label="等待"
          detail={item.durationMs ? `${Math.round(item.durationMs / 1000)}s` : ''}
          status="completed"
        />
      );
    default:
      return <UnknownBlock item={item} />;
  }
}

/** 回合级的聚合 diff（`turn/diff/updated`），Codex 在改完一堆文件后给的总账。 */
function TurnDiffPanel({ diff }) {
  const [open, setOpen] = useState(false);
  if (!diff) return null;
  const lines = diff.split('\n');
  let add = 0;
  let del = 0;
  for (const line of lines) {
    if (line.startsWith('+') && !line.startsWith('+++')) add += 1;
    else if (line.startsWith('-') && !line.startsWith('---')) del += 1;
  }
  return (
    <div className="cx-diffbar">
      <button type="button" className="cx-diffbar__head" onClick={() => setOpen((v) => !v)}>
        <FilePenLine size={14} />
        <span>本轮改动</span>
        <b className="cx-plus">+{add}</b>
        <b className="cx-minus">−{del}</b>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>
      {open && (
        <pre className="cx-diff__body cx-diffbar__body">
          {lines.map((line, index) => (
            <div
              key={index}
              className={
                line.startsWith('+++') || line.startsWith('---')
                  ? 'cx-diff__line is-file'
                  : line.startsWith('+')
                    ? 'cx-diff__line is-add'
                    : line.startsWith('-')
                      ? 'cx-diff__line is-del'
                      : line.startsWith('@@')
                        ? 'cx-diff__line is-hunk'
                        : 'cx-diff__line'
              }
            >
              {line || ' '}
            </div>
          ))}
        </pre>
      )}
    </div>
  );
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
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const groups = useMemo(() => {
    const today = [];
    const earlier = [];
    const needle = query.trim().toLowerCase();
    const list0 = needle
      ? threads.filter((t) => `${t.name || ''} ${t.preview || ''}`.toLowerCase().includes(needle))
      : threads;
    for (const thread of list0) {
      const ts = thread.updatedAt || thread.createdAt || 0;
      const ms = ts > 1e12 ? ts : ts * 1000;
      (Date.now() - ms < 86_400_000 ? today : earlier).push(thread);
    }
    return [
      ['今天', today],
      ['更早', earlier],
    ].filter(([, list]) => list.length);
  }, [threads, query]);

  const { name, dir } = basenameParts(settings?.cwd);

  return (
    <aside className={cx('cx-rail', hidden && 'is-hidden')}>
      <div className="cx-rail__top">
        <button type="button" className="cx-brand" onClick={onSettings}>
          {/* wetoken 标志：彩虹渐变圆角方块 + 白色 W，与桌面图标同一套图形语言 */}
          <span className="cx-brand__mark" aria-hidden="true">
            <svg viewBox="0 0 20 20" width="18" height="18">
              <path
                d="M5.1 6.2 7.3 13.8 10 8.9 12.7 13.8 14.9 6.2"
                fill="none"
                stroke="#fff"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="cx-brand__name">wetoken</span>
          <ChevronDown size={14} />
        </button>
        <div className="cx-rail__acts">
          <button type="button" className="cx-icon" title="通知" onClick={onSettings}>
            <Bell size={15} />
          </button>
          <button
            type="button"
            className="cx-icon"
            title="搜索对话"
            onClick={() => setSearching((value) => !value)}
          >
            <Search size={15} />
          </button>
        </div>
      </div>

      {searching ? (
        <div className="cx-search">
          <Search size={14} />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onBlur={() => {
              if (!query.trim()) setSearching(false);
            }}
            placeholder="搜索对话"
            spellCheck={false}
          />
        </div>
      ) : null}

      <button type="button" className="cx-new" onClick={onNew}>
        <SquarePen size={16} />
        新聊天
      </button>
      {/*
        官方这颗按钮没有底色边框，就是一行 40px 的图标+文字，hover 才有浅灰。
      */}

      <div className="cx-rail__list">
        <div className="cx-group">
          <div className="cx-group__label">项目</div>
          <div className="cx-rail__empty">没有项目</div>
        </div>
        <div className="cx-group">
          <div className="cx-group__label">最近</div>
        </div>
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
              </button>
            ))}
          </div>
        ))}
      </div>
    </aside>
  );
}

/* ── 主页面 ─────────────────────────────────────────────────────────────── */

export default function CodexApp() {
  const desktop = Boolean(bridge());

  /* 桌面外壳里窗口标题固定为产品名：站点信息落地时会把 <title> 改成站点名 */
  useEffect(() => {
    if (!desktop) return undefined;
    const apply = () => {
      if (document.title !== 'wetoken agent') document.title = 'wetoken agent';
    };
    apply();
    const node = document.querySelector('title');
    const observer = node ? new MutationObserver(apply) : null;
    observer?.observe(node, { childList: true, characterData: true, subtree: true });
    return () => observer?.disconnect();
  }, [desktop]);

  /* 桌面外壳里窗口标题固定为产品名：站点信息落地时会把 <title> 改成站点名 */
  useEffect(() => {
    if (!desktop) return undefined;
    const apply = () => {
      if (document.title !== 'wetoken agent') document.title = 'wetoken agent';
    };
    apply();
    const node = document.querySelector('title');
    const observer = node ? new MutationObserver(apply) : null;
    observer?.observe(node, { childList: true, characterData: true, subtree: true });
    return () => observer?.disconnect();
  }, [desktop]);
  const [prefs, setPrefs] = useState(readPrefs);
  const theme = prefs.theme;
  const themeAttr = theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : undefined;
  /* 设置页要显示真实的背景/前景色值，跟随系统时得先解析成具体明暗 */
  const resolvedTheme =
    themeAttr ||
    (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light');

  const savePrefs = useCallback((patch) => {
    setPrefs((prev) => {
      const merged = { ...prev, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(merged));
        localStorage.setItem('wa_theme_v1', merged.theme);
      } catch {
        /* 隐私模式下写不进去也不影响本次会话 */
      }
      return merged;
    });
  }, []);

  const [status, setStatus] = useState(null);
  const [settings, setSettings] = useState(null);
  const [threads, setThreads] = useState([]);
  const [threadId, setThreadId] = useState('');
  const [items, setItems] = useState([]);
  const [running, setRunning] = useState(false);
  const [turnId, setTurnId] = useState('');
  const [turnDiff, setTurnDiff] = useState('');
  const [approvals, setApprovals] = useState([]);
  const [usage, setUsage] = useState(null);
  const [notice, setNotice] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('general');
  const [railHidden, setRailHidden] = useState(false);
  const [models, setModels] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);

  /* Ctrl+, 打开设置；Ctrl+N 新对话。输入框里不抢键。 */
  useEffect(() => {
    const onKey = (event) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      if (event.key === ',') {
        event.preventDefault();
        setSettingsOpen(true);
      } else if (event.key.toLowerCase() === 'n') {
        event.preventDefault();
        newThread();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // newThread 是稳定引用，但它在下方声明，交给运行时闭包即可
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      setTurnDiff('');
      return;
    }
    if (method === 'turn/diff/updated') {
      setTurnDiff(params.diff || '');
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

  /* 回合结束的桌面通知：只在窗口不在前台时发，和设置里的开关一致 */
  const wasRunning = useRef(false);
  useEffect(() => {
    const finished = wasRunning.current && !running;
    wasRunning.current = running;
    if (!finished || !prefs.notifyDone) return;
    if (typeof Notification === 'undefined') return;
    if (!document.hidden && document.hasFocus()) return;
    const fire = () => {
      try {
        const note = new Notification('wetoken agent', {
          body: '这一回合跑完了',
          silent: !prefs.sound,
        });
        note.onclick = () => window.focus();
      } catch {
        /* 系统关掉了通知权限就算了 */
      }
    };
    if (Notification.permission === 'granted') fire();
    else if (Notification.permission !== 'denied') Notification.requestPermission().then((p) => p === 'granted' && fire());
  }, [running, prefs.notifyDone, prefs.sound]);

  /* 需要确认时也要提醒：审批条一出现就发一次 */
  const hadApproval = useRef(false);
  useEffect(() => {
    const now = approvals.length > 0;
    const fresh = now && !hadApproval.current;
    hadApproval.current = now;
    if (!fresh || !prefs.notifyApproval) return;
    if (typeof Notification === 'undefined') return;
    if (!document.hidden && document.hasFocus()) return;
    const fire = () => {
      try {
        new Notification('wetoken agent', { body: '有一步在等你确认', silent: !prefs.sound });
      } catch {
        /* 同上 */
      }
    };
    if (Notification.permission === 'granted') fire();
    else if (Notification.permission !== 'denied') Notification.requestPermission().then((p) => p === 'granted' && fire());
  }, [approvals.length, prefs.notifyApproval, prefs.sound]);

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
    async (text, steer = false) => {
      if (!text.trim()) return;
      setNotice(null);
      // 运行中再按回车 = 插话：不打断当前回合，只是把新要求塞进它正在做的事里。
      if (steer && running) {
        if (!threadId || !turnId) return;
        try {
          await bridge().steer({ threadId, expectedTurnId: turnId, text });
        } catch (error) {
          setNotice({ kind: 'error', text: error.message || String(error) });
        }
        return;
      }
      if (running) return;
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
    [threadId, turnId, running, settings, refreshThreads],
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
    /* 自检时（WA_SKIP_AUTOKEY 由主进程传进 localStorage）不碰账号接口，
       否则每次截图都会尝试登录、并在未登录时弹“会话已过期”。 */
    if (!desktop || !settings || settings.apiKey) return;
    if (localStorage.getItem('wa_skip_autokey') === '1') return;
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
          <h1>wetoken 引擎只在桌面版里运行</h1>
          <p>网页版没有本地进程，装好桌面应用后打开就是这套界面。</p>
        </div>
      </div>
    );
  }

  const { dir } = basenameParts(settings?.cwd);
  /* 字号走变量，行高按 1.5 跟；官方正文就是 14/21 */
  /* 窗口标题栏（原生三键区）跟着主题走 */
  useEffect(() => {
    window.wetokenTitlebar?.theme?.(
      resolvedTheme === 'dark' ? '#181818' : '#fafafa',
      resolvedTheme === 'dark' ? '#d6d6d6' : '#5d5e60',
    );
  }, [resolvedTheme]);

  const threadTitle = threads.find((item) => item.id === threadId)?.name || '';

  const rootStyle = {
    '--cx-font-size': prefs.fontSize,
    '--cx-line': `${Math.round(parseFloat(prefs.fontSize) * 1.5)}px`,
    '--cx-code-size': prefs.codeSize,
  };

  return (
    <div
      className="cx-root"
      data-theme={themeAttr}
      data-motion={prefs.reduceMotion ? 'off' : undefined}
      data-translucent={prefs.translucent ? 'on' : undefined}
      style={rootStyle}
    >
      <CodexTitlebar
        view={settingsOpen ? 'settings' : 'chat'}
        onNew={newThread}
        onSettings={(tab) => {
          setSettingsTab(typeof tab === 'string' ? tab : 'general');
          setSettingsOpen(true);
        }}
        onHistory={() => setRailHidden((value) => !value)}
      />

      <div className="cx-body">
        <CodexRail
          active="chat"
          onNew={newThread}
          onHistory={() => setRailHidden(false)}
          onSettings={() => setSettingsOpen(true)}
        />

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

      <main className="cx-main" data-empty={items.length === 0 ? 'on' : undefined}>
        <header className="cx-top">
          {railHidden && (
            <button type="button" className="cx-icon" title="展开侧栏" onClick={() => setRailHidden(false)}>
              <PanelLeft size={16} />
            </button>
          )}
          <div className="cx-top__title">{threadTitle}</div>
          <div className="cx-top__right">
            <button type="button" className="cx-icon" title="更多">
              <Ellipsis size={16} />
            </button>
            <button type="button" className="cx-icon" title="调整" onClick={() => setSettingsOpen(true)}>
              <SlidersHorizontal size={16} />
            </button>
            <button type="button" className="cx-icon" title="面板" onClick={() => setRailHidden(true)}>
              <PanelRight size={16} />
            </button>
          </div>
        </header>

        <div className="cx-scroll" ref={threadRef} onScroll={onScroll}>
          {items.length === 0 ? null : (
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
                  <Loader2 size={13} className="cx-spin" /> wetoken 正在处理
                </div>
              )}
              {!running && <TurnDiffPanel diff={turnDiff} />}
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
        </div>
      </main>

      {settingsOpen && (
        <CodexSettings
          settings={settings}
          models={models}
          status={status}
          section={settingsTab}
          ui={prefs}
          theme={resolvedTheme}
          onSaveUi={savePrefs}
          onClose={() => setSettingsOpen(false)}
          onSave={saveSettings}
          onNewThread={newThread}
          onHistory={() => setSettingsOpen(false)}
        />
        )}
      </div>
    </div>
  );
}
