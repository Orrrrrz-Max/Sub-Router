import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  AtSign,
  Bell,
  Bot,
  ChevronDown,
  ChevronRight,
  CircleUser,
  Copy,
  Download,
  HardDrive,
  Keyboard,
  Loader2,
  Mic,
  Monitor,
  MousePointer2,
  Pencil,
  RotateCcw,
  Scan,
  Search,
  Settings,
  Smile,
  Sun,
  Trash2,
} from 'lucide-react';
import CodexRail from './CodexRail';
import CodexTitlebar from './CodexTitlebar';
import { prettyModel } from './modelName';
import { getTokens } from '../../api';

/**
 * 设置页：整窗双栏，替换主界面（不是浮层弹窗）。
 *
 * 全部几何取自官方窗口的像素测量（1612×877 物理 ÷ 1.25 = 1290×702 CSS）：
 *   图标栏   52px，底色 #fafafa，右侧 1px #e8e8e8
 *   设置侧栏 288px（52.8..340），h2 设置 18px，搜索框 272×32 圆角 10 边框 #e0e0e1
 *            导航项 高 30、圆角 8、左内距 10、图标 14、间距 8、字号 13
 *            选中底色 #edeeee；分组标题 13px #8c8d8e
 *   内容列   max-width 728 居中；标题 28px/400；副标题 14px #6a6b6d
 *            分组标题 14px/500，其下 16px 起分隔线；行 上下 14 内距，
 *            标签 14/20，描述 13/19.2 #6a6b6d，行尾 1px #ededed
 *   开关     32×20，圆角全，滑块 16
 */

const EFFORTS = [
  ['minimal', '极低'],
  ['low', '低'],
  ['medium', '中'],
  ['high', '高'],
  ['xhigh', '极高'],
];

const APPROVALS = [
  ['untrusted', '每个动作都询问'],
  ['on-request', '按需询问'],
  ['on-failure', '失败时询问'],
  ['never', '从不询问'],
];

const SANDBOXES = [
  ['read-only', '只读'],
  ['workspace-write', '可写工作区'],
  ['danger-full-access', '完全访问'],
];

const FONT_STEPS = ['13px', '14px', '15px', '16px'];
const CODE_STEPS = ['11.5px', '12.5px', '13.5px', '14.5px'];

const NAV = [
  {
    group: '应用',
    items: [
      { id: 'general', label: '常规', icon: Settings },
      { id: 'appearance', label: '外观', icon: Sun },
      { id: 'notifications', label: '通知', icon: Bell },
      { id: 'voice', label: '语音', icon: Mic },
      { id: 'config', label: '配置', icon: CircleUser },
      { id: 'personalization', label: '个性化', icon: Smile },
      { id: 'mini', label: '迷你界面和智能伙伴', icon: Bot },
      { id: 'keyboard', label: '键盘快捷键', icon: Keyboard },
    ],
  },
  {
    group: '数据与隐私',
    items: [
      { id: 'import', label: '导入', icon: Download },
      { id: 'archived', label: '已归档的聊天', icon: Archive },
      { id: 'storage', label: '设备存储', icon: HardDrive },
    ],
  },
  {
    group: '集成',
    items: [
      { id: 'plugins', label: '插件', icon: AtSign },
      { id: 'computer', label: '电脑操控', icon: MousePointer2 },
      { id: 'snapshots', label: '应用快照', icon: Scan },
    ],
  },
];

/* 标题与副标题：官方有副标题的照抄，没有的留空 */
const HEAD = {
  general: ['常规', '设置应用语言和其他偏好'],
  appearance: ['外观', '选择应用中显示的颜色和字体'],
  notifications: ['通知', ''],
  voice: ['语音', ''],
  config: ['配置', ''],
  personalization: ['个性化', ''],
  mini: ['迷你界面和智能伙伴', '按下 Alt+Win+P，即可显示并聚焦智能伙伴'],
  keyboard: ['键盘快捷键', '查看并更改键盘快捷键'],
  import: ['导入', '将其他 AI 应用的设置、项目和聊天导入 wetoken'],
  archived: ['已归档的聊天', '查找已归档的聊天，并恢复你想继续使用的聊天'],
  storage: ['设备存储', '查看此电脑的存储空间占用情况并管理本地文件'],
  plugins: ['插件', '管理插件、技能和 MCP'],
  computer: ['电脑操控', '管理 wetoken 如何使用你电脑上的其他应用程序'],
  snapshots: ['应用快照', ''],
};

/* 官方列表：第一行给了两个快捷键（数字键与临时聊天），归档那行多一个撤销图标 */
const SHORTCUT_ROWS = [
  ['新聊天', ['Ctrl+N', 'Ctrl+Shift+O'], '开始新聊天'],
  ['新建临时聊天', ['Ctrl+Shift+N'], '开始聊天，此聊天不会显示在历史记录中'],
  ['归档聊天', ['Ctrl+D'], '归档当前聊天', true],
  ['新建独立聊天', ['Ctrl+Alt+O'], '在项目外开始新聊天'],
  ['打开侧边聊天', ['Ctrl+Alt+S'], '在侧边聊天中打开当前聊天'],
];

/** 路径按官方的样子中段省略：保留盘符开头与最后两段 */
function midTruncate(path, head = 14, tail = 19) {
  const text = String(path || '');
  if (text.length <= head + tail + 1) return text;
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
}

/** 电脑操控页的应用图标：纯色块 + 首字母，够接近官方那排彩色方块 */
/** 迷你界面插画：官方那只蓝色小机器人，用 SVG 画个同构的 */
function Buddy() {
  return (
    <svg className="cx-buddy" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
      <defs>
        <linearGradient id="cxBuddyBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6f9bff" />
          <stop offset="1" stopColor="#3f6bdc" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="112" rx="22" ry="4" fill="rgba(30,60,150,.10)" />
      <circle cx="38" cy="36" r="15" fill="#5b87f1" />
      <circle cx="60" cy="28" r="17" fill="#6f9bff" />
      <circle cx="82" cy="36" r="15" fill="#5b87f1" />
      <circle cx="30" cy="50" r="13" fill="#4b76e4" />
      <circle cx="90" cy="50" r="13" fill="#4b76e4" />
      <rect x="30" y="38" width="60" height="52" rx="18" fill="url(#cxBuddyBody)" />
      <rect x="38" y="46" width="44" height="26" rx="9" fill="#1d2b57" />
      <text x="46" y="64" fill="#9ec1ff" fontFamily="monospace" fontSize="13" fontWeight="700">&gt;</text>
      <rect x="53" y="59" width="18" height="3.5" rx="1.75" fill="#9ec1ff" />
      <rect x="46" y="82" width="28" height="16" rx="8" fill="#5b87f1" />
      <text x="55" y="94" fill="#cfe0ff" fontFamily="monospace" fontSize="8" fontWeight="700">&gt;_</text>
      <rect x="40" y="98" width="10" height="14" rx="4" fill="#3f6bdc" />
      <rect x="70" y="98" width="10" height="14" rx="4" fill="#3f6bdc" />
    </svg>
  );
}

function AppIcon({ id }) {
  const GLYPH = { chrome: 'C', edge: 'e', excel: 'X', word: 'W', any: '⌘' };
  return (
    <i className="cx-appicon" data-kind={id} aria-hidden="true">
      {GLYPH[id] || '·'}
    </i>
  );
}

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="cx-set-sw"
      data-on={checked ? 'on' : undefined}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

function Row({ label, desc, children, tight, icon }) {
  return (
    <div className="cx-set-row" data-tight={tight ? 'on' : undefined}>
      {icon ? <span className="cx-set-row__icon">{icon}</span> : null}
      <div className="cx-set-row__text">
        <div className="cx-set-row__label">{label}</div>
        {desc ? <div className="cx-set-row__desc">{desc}</div> : null}
      </div>
      {children ? <div className="cx-set-row__ctrl">{children}</div> : null}
    </div>
  );
}

function Section({ title, desc, action, children }) {
  return (
    <section className="cx-set-sec">
      <div className="cx-set-sec__head">
        <div className="cx-set-sec__text">
          <h3>{title}</h3>
          {desc ? <p>{desc}</p> : null}
        </div>
        {action || null}
      </div>
      {children}
    </section>
  );
}

function Sel({ value, options, onChange, width, lead }) {
  return (
    <span className="cx-set-sel" style={width ? { width } : undefined}>
      {lead || null}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
      <ChevronDown size={13} className="cx-set-sel__caret" />
    </span>
  );
}

function Btn({ tone, onClick, disabled, children, title, className }) {
  return (
    <button
      type="button"
      className={`cx-set-btn${className ? ` ${className}` : ''}`}
      data-tone={tone || undefined}
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {children}
    </button>
  );
}

/**
 * 文本类设置不能边打字边提交：baseUrl / apiKey 一改就会重写 config.toml 并重启
 * 引擎，逐字符提交等于逐字符重启。这里只在失焦或回车时落盘。
 */
function DraftInput({ value, onCommit, type = 'text', placeholder, width }) {
  const [draft, setDraft] = useState(value || '');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(value || '');
  }, [value, focused]);

  return (
    <input
      className="cx-set-input"
      style={width ? { width } : undefined}
      type={type}
      value={draft}
      placeholder={placeholder}
      spellCheck={false}
      onFocus={() => setFocused(true)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        setFocused(false);
        if (draft !== (value || '')) onCommit(draft);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

/** 颜色模式的三张缩略图，选中项外圈 2px 强调色 */
function Thumb({ mode, on, onClick, label }) {
  return (
    <button
      type="button"
      className="cx-set-thumb"
      data-on={on ? 'on' : undefined}
      onClick={onClick}
      title={label}
      aria-label={label}
    >
      <span className="cx-set-thumb__in" data-mode={mode}>
        <i />
        <b />
      </span>
    </button>
  );
}

export default function CodexSettings({
  settings,
  models,
  status,
  ui,
  theme,
  onClose,
  onSave,
  onSaveUi,
  onNewThread,
  onHistory,
  section: initialSection = 'general',
}) {
  const [section, setSection] = useState(initialSection);
  const [query, setQuery] = useState('');
  const [pulling, setPulling] = useState(false);
  const [hint, setHint] = useState('');
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState(null);
  const [advanced, setAdvanced] = useState(false);
  const [keyQuery, setKeyQuery] = useState('');
  const [memoryHint, setMemoryHint] = useState('');
  const [mcpQuery, setMcpQuery] = useState('');
  const [apps, setApps] = useState({});
  const colRef = useRef(null);

  const patch = useCallback((next) => onSave(next), [onSave]);
  const patchUi = useCallback((next) => onSaveUi(next), [onSaveUi]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (colRef.current) colRef.current.scrollTop = 0;
  }, [section]);

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return NAV;
    return NAV.map((group) => ({
      ...group,
      items: group.items.filter((item) => item.label.toLowerCase().includes(needle)),
    })).filter((group) => group.items.length);
  }, [query]);

  const head = HEAD[section] || ['', ''];

  const pickFolder = async () => {
    const res = await window.wetokenCodex?.pickFolder?.();
    if (res?.data) patch({ cwd: res.data });
  };

  const pullKey = async () => {
    setPulling(true);
    setHint('');
    try {
      const res = await getTokens();
      const list = res?.data?.data || [];
      const usable = list.find((token) => token.status === 1 && token.key);
      if (!usable) {
        setHint('账号里没有启用的令牌');
        return;
      }
      const raw = String(usable.key);
      patch({ apiKey: raw.startsWith('sk-') ? raw : `sk-${raw}` });
      setHint(`已填入「${usable.name || '默认令牌'}」`);
    } catch (error) {
      setHint(error?.response?.status === 401 ? '先在网页版登录，再回来读取' : '读取失败，可以手动粘贴');
    } finally {
      setPulling(false);
    }
  };

  const testConnection = async () => {
    setChecking(true);
    setCheck(null);
    const started = Date.now();
    try {
      const base = String(settings?.baseUrl || '').replace(/\/+$/, '');
      const res = await fetch(`${base}/models`, {
        headers: settings?.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {},
      });
      setCheck({ ok: res.ok, detail: `${res.status} · ${Date.now() - started}ms` });
    } catch (error) {
      setCheck({ ok: false, detail: error?.message || '请求失败' });
    } finally {
      setChecking(false);
    }
  };

  const fullAccess = settings?.sandbox === 'danger-full-access';
  const defaultAccess = !fullAccess && settings?.approvalPolicy !== 'never';

  const body = (() => {
    if (section === 'general') {
      return (
        <>
          <Section title="权限">
            <Row
              label="默认权限"
              desc="默认情况下，wetoken 可以读取和编辑其工作空间中的文件。需要时，它可以请求额外访问权限"
            >
              <Switch
                label="默认权限"
                checked={defaultAccess}
                onChange={(on) =>
                  patch(
                    on
                      ? { approvalPolicy: 'on-request', sandbox: 'workspace-write' }
                      : { approvalPolicy: 'never' },
                  )
                }
              />
            </Row>
            <Row
              label="完整访问权限"
              desc="当 wetoken 以完整访问权限运行时，它无需你的批准即可编辑你电脑上的任何文件，并运行可访问网络的命令。这会显著增加数据丢失、泄露或意外行为的风险。了解更多关于风险升高的信息。"
            >
              <Switch
                label="完整访问权限"
                checked={fullAccess}
                onChange={(on) =>
                  patch(
                    on
                      ? { approvalPolicy: 'never', sandbox: 'danger-full-access' }
                      : { approvalPolicy: 'on-request', sandbox: 'workspace-write' },
                  )
                }
              />
            </Row>
          </Section>

          <Section title="常规">
            <Row label="项目外聊天文件夹" desc="选择项目外新建聊天的文件存储位置">
              <span className="cx-set-path" title={settings?.cwd || ''}>
                {midTruncate(settings?.cwd || '未选择目录')}
              </span>
              <Btn onClick={pickFolder}>更改</Btn>
            </Row>
            <Row label="默认文件打开位置" desc="仅记录偏好。界面里的文件与文件夹都用系统默认应用打开，改动暂不生效。">
              <Sel
                value={ui.openWith || 'default'}
                options={[['default', '默认应用']]}
                onChange={(value) => patchUi({ openWith: value })}
                width={148}
                lead={
                  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="cx-set-sel__lead">
                    <path fill="currentColor" d="M1 2.6 7 1.7v5.9H1V2.6Zm7-1.1 7-.9v7H8V1.5ZM1 8.6h6v5.9l-6-.9V8.6Zm7 0h7v6.9l-7-.9V8.6Z" />
                  </svg>
                }
              />
            </Row>
            <Row label="集成终端 Shell" desc="仅记录偏好。引擎目前固定用 PowerShell 执行命令，改动暂不生效。">
              <Sel
                value={ui.shell || 'powershell'}
                options={[
                  ['powershell', 'PowerShell'],
                  ['cmd', '命令提示符'],
                  ['bash', 'Git Bash'],
                ]}
                onChange={(value) => patchUi({ shell: value })}
                width={148}
              />
            </Row>
          </Section>
        </>
      );
    }

    if (section === 'appearance') {
      return (
        <>
          <Section title="视觉风格">
            <Row label="颜色模式" desc="使用浅色或深色模式，或跟随系统设置">
              <div className="cx-set-thumbs">
                <Thumb
                  mode="light"
                  label="浅色"
                  on={ui.theme === 'light'}
                  onClick={() => patchUi({ theme: 'light' })}
                />
                <Thumb
                  mode="dark"
                  label="深色"
                  on={ui.theme === 'dark'}
                  onClick={() => patchUi({ theme: 'dark' })}
                />
                <Thumb
                  mode="system"
                  label="跟随系统"
                  on={ui.theme === 'system'}
                  onClick={() => patchUi({ theme: 'system' })}
                />
              </div>
            </Row>
            <Row label="主题" desc="先选择一个预设，再调整其颜色和字体">
              <div className="cx-set-icons">
                <button type="button" className="cx-set-icon" title="导入主题">
                  <Download size={14} />
                </button>
                <button type="button" className="cx-set-icon" title="复制主题">
                  <Copy size={14} />
                </button>
              </div>
              <Sel
                value="chatgpt"
                options={[['chatgpt', 'wetoken']]}
                onChange={() => {}}
                width={158}
                lead={<span className="cx-set-sel__aa">Aa</span>}
              />
            </Row>
            <Row label="强调色" desc="设置高亮显示和选中控件的颜色">
              <Sel
                value="default"
                options={[['default', '默认']]}
                onChange={() => {}}
                width={104}
                lead={<i className="cx-set-dot" />}
              />
            </Row>
            <Row label="背景" desc="设置应用内容的背景颜色">
              <span className="cx-set-color">
                <i style={{ background: theme === 'dark' ? '#212121' : '#FFFFFF' }} />
                {theme === 'dark' ? '#212121' : '#FFFFFF'}
              </span>
            </Row>
            <Row label="前景" desc="选择主要文本颜色">
              <span className="cx-set-color">
                <i style={{ background: theme === 'dark' ? '#DFDFDF' : '#1A1C1F' }} />
                {theme === 'dark' ? '#DFDFDF' : '#1A1C1F'}
              </span>
            </Row>
            <Row label="字体" desc="设置菜单和控件的字体">
              <button
                type="button"
                className="cx-set-icon"
                title="恢复默认字体"
                onClick={() => patchUi({ fontSize: '14px', codeSize: '12.5px' })}
              >
                <RotateCcw size={14} />
              </button>
            </Row>
          </Section>

          <section className="cx-set-sec">
            <button
              type="button"
              className="cx-set-adv"
              onClick={() => setAdvanced((value) => !value)}
              aria-expanded={advanced}
            >
              <ChevronRight size={13} className="cx-set-adv__caret" data-open={advanced ? 'on' : undefined} />
              高级
            </button>
            {advanced ? (
              <div className="cx-set-adv__body">
                <Row label="界面字号" desc="侧栏、按钮与设置本身都跟着变。">
                  <Sel
                    value={ui.fontSize}
                    options={FONT_STEPS.map((size) => [size, size.replace('px', '')])}
                    onChange={(value) => patchUi({ fontSize: value })}
                    width={96}
                  />
                </Row>
                <Row label="代码字号" desc="代码块、diff 与终端输出。">
                  <Sel
                    value={ui.codeSize}
                    options={CODE_STEPS.map((size) => [size, size.replace('px', '')])}
                    onChange={(value) => patchUi({ codeSize: value })}
                    width={96}
                  />
                </Row>
                <Row label="减少动态效果" desc="关闭渐入、呼吸光与展开动画。">
                  <Switch
                    label="减少动态效果"
                    checked={ui.reduceMotion}
                    onChange={(value) => patchUi({ reduceMotion: value })}
                  />
                </Row>
                <Row label="侧栏半透明" desc="窗口背景会透出一点点，仅桌面版生效。">
                  <Switch
                    label="侧栏半透明"
                    checked={ui.translucent}
                    onChange={(value) => patchUi({ translucent: value })}
                  />
                </Row>
              </div>
            ) : null}
          </section>
        </>
      );
    }

    /* 通知页官方是空的：只有标题，没有任何分组或控件 */
    if (section === 'notifications') return null;

    if (section === 'personalization') {
      return (
        <>
          <Section
            title="wetoken 记忆"
            desc={
              <>
                配置 wetoken 在本机上管理记忆的方式。 <a href="https://wetoken.lol/docs" target="_blank" rel="noreferrer">了解更多</a>
              </>
            }
            action={
              <Sel
                value="local"
                options={[['local', '本地主机']]}
                onChange={() => {}}
                width={142}
                lead={<Monitor size={14} className="cx-set-sel__lead" />}
              />
            }
          >
            <Row
              label="启用 wetoken 记忆功能"
              desc="根据本机上的聊天创建记忆，并使用这些记忆为今后在本机上的聊天提供个性化体验"
            >
              <Switch
                label="启用 wetoken 记忆功能"
                checked={ui.memoryEnabled}
                onChange={(value) => patchUi({ memoryEnabled: value })}
              />
            </Row>
            <Row
              label="允许从使用工具的聊天中生成记忆"
              desc="从使用过 MCP 工具或网页搜索的聊天生成记忆"
            >
              <Switch
                label="允许从使用工具的聊天中生成记忆"
                checked={ui.toolsMemory}
                onChange={(value) => patchUi({ toolsMemory: value })}
              />
            </Row>
            <Row
              label="删除 wetoken 记忆"
              desc={
                memoryHint ||
                '删除本机上的全部 wetoken 记忆'
              }
            >
              <Btn
                tone="danger"
                onClick={() => {
                  patchUi({ memoryEnabled: false, toolsMemory: false });
                  setMemoryHint('已关闭记忆功能。本项目的记忆文件在应用数据文件夹里，可手动删除。');
                }}
              >
                删除
              </Btn>
            </Row>
          </Section>

          <Section title="自定义指令">
            <Row
              label="wetoken 指令"
              desc={
                <>
                  适用于所选计算机。编辑其 AGENTS.md 文件，为 wetoken 设置说明。代码仓库中的说明也可能适用。{' '}
                  <a href="https://wetoken.lol/docs" target="_blank" rel="noreferrer">了解更多</a>
                </>
              }
            >
              <Btn onClick={() => window.wetokenCodex?.openFolder?.(status?.codexHome)}>编辑</Btn>
            </Row>
          </Section>
        </>
      );
    }

    if (section === 'keyboard') {
      const needle = keyQuery.trim().toLowerCase();
      const rows = needle
        ? SHORTCUT_ROWS.filter(([name, keys, desc]) =>
            `${name}${keys.join(' ')}${desc}`.toLowerCase().includes(needle),
          )
        : SHORTCUT_ROWS;
      return (
        <>
          <div className="cx-set-search2">
            <Search size={14} />
            <input
              value={keyQuery}
              onChange={(event) => setKeyQuery(event.target.value)}
              placeholder="搜索快捷键"
              spellCheck={false}
            />
            <Keyboard size={14} />
          </div>

          <Section
            title="数字快捷键"
            desc="使用 Ctrl+1-9 切换标签页，使用 Alt+1-9 切换聊天"
            action={
              <Sel
                value="tabs"
                options={[['tabs', 'Ctrl+1-9 切换标签页']]}
                onChange={() => {}}
                width={196}
              />
            }
          />

          <div className="cx-set-rows">
            {rows.map(([name, keys, desc, revert]) => (
              <div className="cx-set-row cx-set-row--key" key={name}>
                <div className="cx-set-row__text">
                  <div className="cx-set-row__label">{name}</div>
                  <div className="cx-set-row__desc">{desc}</div>
                </div>
                <div className="cx-set-row__ctrl">
                  <div className="cx-set-kbdlist">
                    {keys.map((key) => (
                      <span className="cx-set-kbdline" key={key}>
                        <kbd className="cx-set-kbd">{key}</kbd>
                        <button type="button" className="cx-set-icon" title="修改快捷键">
                          <Pencil size={13} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <span className="cx-set-keyend">
                    {revert ? (
                      <button type="button" className="cx-set-icon" title="恢复默认值">
                        <RotateCcw size={13} />
                      </button>
                    ) : null}
                    <button type="button" className="cx-set-icon" title="删除快捷键">
                      <Trash2 size={13} />
                    </button>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      );
    }

    if (section === 'storage') {
      return (
        <>
          <Section title="此设备" desc="管理存储在此电脑上的聊天和工作树">
            <Row label="管理工作树" desc="查看工作副本，并选择要保留的旧工作树数量">
              <Btn onClick={() => window.wetokenCodex?.openFolder?.(status?.codexHome)}>管理</Btn>
            </Row>
            <Row label="已归档的聊天" desc="恢复或删除单个已归档的聊天">
              <Btn onClick={() => setSection('archived')}>管理</Btn>
            </Row>
            <Row label="清理旧聊天" desc="永久删除前，请先查看聊天及其子智能体">
              <Btn disabled>查看</Btn>
            </Row>
          </Section>

          <section className="cx-set-sec">
            <div className="cx-set-sec__head">
              <div className="cx-set-sec__text">
                <h3>应用数据文件夹</h3>
              </div>
              <span className="cx-set-updating">
                <Loader2 size={12} className="cx-spin" /> 正在更新…
              </span>
            </div>
            <div className="cx-set-bar" onClick={() => window.wetokenCodex?.openFolder?.(status?.codexHome)} />
          </section>
        </>
      );
    }

    if (section === 'config') {
      return (
        <>
          <Section title="模型">
            <Row label="默认模型" desc="新对话使用的模型，可在输入框上方临时改。">
              <Sel
                value={settings?.model || ''}
                options={
                  models.length
                    ? models.map((model) => [model.id, prettyModel(model.label || model.id)])
                    : [
                        [
                          settings?.model || 'gpt-5-codex',
                          prettyModel(settings?.model || 'gpt-5-codex'),
                        ],
                      ]
                }
                onChange={(value) => patch({ model: value, modelTouched: true })}
                width={224}
              />
            </Row>
            <Row label="推理强度" desc="越高越慢，复杂改动更稳。">
              <Sel
                value={settings?.effort || 'medium'}
                options={EFFORTS}
                onChange={(value) => patch({ effort: value })}
                width={148}
              />
            </Row>
          </Section>

          <Section title="权限">
            <Row label="审批策略" desc="决定它在动手前是否先问你。">
              <Sel
                value={settings?.approvalPolicy || 'on-request'}
                options={APPROVALS}
                onChange={(value) => patch({ approvalPolicy: value })}
                width={196}
              />
            </Row>
            <Row label="沙箱" desc="限制它能碰到的文件范围。">
              <Sel
                value={settings?.sandbox || 'workspace-write'}
                options={SANDBOXES}
                onChange={(value) => patch({ sandbox: value })}
                width={196}
              />
            </Row>
            <Row label="联网搜索" desc="允许它查网页补上下文，写进 config.toml 的 web_search。">
              <Sel
                value={settings?.webSearch || 'off'}
                options={[
                  ['off', '关'],
                  ['cached', '缓存'],
                  ['live', '实时'],
                ]}
                onChange={(value) => patch({ webSearch: value })}
                width={148}
              />
            </Row>
          </Section>

          <Section title="接口">
            <Row label="接口地址" desc="默认走本机转发，只改这里会立刻重启引擎。">
              <DraftInput
                value={settings?.baseUrl}
                onCommit={(next) => patch({ baseUrl: next })}
                width={300}
              />
            </Row>
            <Row label="访问密钥" desc="等同于账号额度，别外发。">
              <DraftInput
                value={settings?.apiKey}
                onCommit={(next) => patch({ apiKey: next })}
                type="password"
                placeholder="sk-…"
                width={240}
              />
              <Btn onClick={pullKey} disabled={pulling}>
                {pulling ? <Loader2 size={13} className="cx-spin" /> : null} 读取
              </Btn>
            </Row>
            <Row label="连通性" desc={check ? check.detail : '用当前地址和密钥请求一次模型列表。'}>
              <Btn onClick={testConnection} disabled={checking}>
                {checking ? <Loader2 size={13} className="cx-spin" /> : null}
                {check ? (check.ok ? '通过' : '重试') : '测试'}
              </Btn>
            </Row>
            {hint ? <p className="cx-set-hint">{hint}</p> : null}
          </Section>
        </>
      );
    }

    if (section === 'mini') {
      return (
        <>
          <div className="cx-mini-hero">
            <Buddy />
            <div className="cx-mini-hero__row">
              <span className="cx-mini-pill">
                <Pencil size={14} />
                <span className="cx-mini-pill__sep" />
                <i className="cx-mini-wave">
                  <b />
                  <b />
                  <b />
                </i>
                <ChevronDown size={14} />
              </span>
              <Btn className="cx-mini-custom">自定义</Btn>
            </div>
          </div>

          <section className="cx-set-sec cx-mini-sec">
            <div className="cx-set-sec__head">
              <div className="cx-set-sec__text">
                <h3>我的智能伙伴</h3>
              </div>
              <div className="cx-mini-acts">
                <button type="button" className="cx-set-icon" title="刷新">
                  <RotateCcw size={14} />
                </button>
                <Btn>创建智能伙伴</Btn>
              </div>
            </div>
            <div className="cx-mini-card">
              <span className="cx-mini-pill">
                <Pencil size={14} />
                <span className="cx-mini-pill__sep" />
                <i className="cx-mini-wave">
                  <b />
                  <b />
                  <b />
                </i>
                <ChevronDown size={14} />
              </span>
              <div className="cx-mini-card__name">无</div>
              <div className="cx-mini-card__desc">轻量级 wetoken 小伙伴</div>
            </div>
          </section>
        </>
      );
    }

    /* 语音：官方同样是空页，只有标题 */
    if (section === 'voice') return null;

    /* 已归档的聊天：官方截图里只有标题与副标题，没有列表与空态提示 */
    if (section === 'archived') return null;

    /* 应用快照：官方截图里只有标题 */
    if (section === 'snapshots') return null;

    if (section === 'import') {
      return (
        <>
          <Section title="自动同步">
            <Row label="保持导入同步" desc="同步已暂停。你选择的内容已保存">
              <Switch label="保持导入同步" checked={!!ui.importSync} onChange={(v) => patchUi({ importSync: v })} />
            </Row>
            <Row label="要同步的内容" desc="首次导入后可用">
              <Btn disabled>自定义</Btn>
            </Row>
          </Section>

          <Section title="从其他 AI 应用导入">
            <Row
              label={
                <span className="cx-set-loading">
                  <Loader2 size={14} className="cx-spin" /> 正在检查导入项
                </span>
              }
              desc="正在查找兼容的设置、项目和最近聊天"
            />
          </Section>

          <Section title="导入历史">
            <Row
              label={
                <span className="cx-set-loading">
                  <Loader2 size={14} className="cx-spin" /> 正在加载导入历史记录
                </span>
              }
            />
          </Section>
        </>
      );
    }

    if (section === 'plugins') {
      return (
        <>
          <div className="cx-set-toolbar">
            <span className="cx-set-chip">MCP 0</span>
            <span className="cx-set-find">
              <Search size={14} />
              <input value={mcpQuery} onChange={(event) => setMcpQuery(event.target.value)} placeholder="搜索 MCP 服务器" spellCheck={false} />
            </span>
          </div>

          <Section title="服务器">
            <Row
              label={
                <span className="cx-set-loading">
                  <Loader2 size={13} className="cx-spin" /> 正在加载设置…
                </span>
              }
            />
          </Section>

          <Section title="MCP 应用">
            <Row label="应用数据" desc="清除所有 MCP 应用的站点数据和缓存">
              <Btn>清除所有应用数据</Btn>
            </Row>
          </Section>
        </>
      );
    }

    if (section === 'computer') {
      return (
        <>
          <Section title="始终允许的应用">
            <Row
              label={
                <span className="cx-set-loading">
                  <Loader2 size={13} className="cx-spin" /> 正在加载允许的应用…
                </span>
              }
            />
          </Section>

          <Section title="控制" desc="这里的开关只记录意向，目前不会拦截引擎对应用的操作；真正的边界由上面的沙箱与审批策略决定。">
            {[
              ['chrome', 'Chrome', '使用浏览器扩展程序获得更多控制权', true],
              ['edge', 'Edge', '使用浏览器扩展程序获得更多控制权', true],
              ['excel', 'Excel', '允许 wetoken 使用 Excel 加载项以获得更多控制权限', true],
              ['word', 'Word', '允许 wetoken 使用 Word 加载项以获得更多控制权限', true],
              ['any', '任意应用', '允许 wetoken 控制你电脑上的应用', true],
            ].map(([id, name, desc, on]) => (
              <Row key={id} label={name} desc={desc} icon={<AppIcon id={id} />}>
                <Switch
                  label={name}
                  checked={apps[id] !== undefined ? apps[id] : on}
                  onChange={(value) => setApps((prev) => ({ ...prev, [id]: value }))}
                />
              </Row>
            ))}
          </Section>
        </>
      );
    }

    /* 其余分区：官方在未加载内容时也只有标题，这里保持一致 */
    return null;
  })();

  const headerAction =
    section === 'keyboard' ? (
      <Btn>全部重置为默认值</Btn>
    ) : section === 'mini' ? (
      <Btn>显示迷你界面</Btn>
    ) : section === 'plugins' ? (
      <div className="cx-set-headacts">
        <Btn>浏览目录</Btn>
        <Btn tone="primary">
          添加 <ChevronDown size={13} />
        </Btn>
      </div>
    ) : null;

  /* 挂到 body 上：.cx-root 是 fixed 定位，会形成层叠上下文，
     挂在里面就压不住 react-hot-toast（9999）那层的提示条。 */
  return createPortal(
    <div
      className="cx-set"
      role="dialog"
      aria-modal="true"
      aria-label="设置"
      data-theme={theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : undefined}
    >
      <CodexTitlebar
        view="settings"
        onNew={() => {
          onClose();
          onNewThread?.();
        }}
        onSettings={() => {}}
      />

      <div className="cx-set__body">
      <CodexRail
        active="settings"
        onNew={() => {
          onClose();
          onNewThread?.();
        }}
        onHistory={() => {
          onClose();
          onHistory?.();
        }}
        onSettings={() => {}}
      />

      <aside className="cx-set-side">
        <div className="cx-set-side__head">
          <h2>设置</h2>
        </div>
        <div className="cx-set-side__search">
          <Search size={14} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索"
            spellCheck={false}
          />
        </div>
        <nav className="cx-set-nav">
          {groups.map((group) => (
            <div className="cx-set-nav__group" key={group.group}>
              <div className="cx-set-nav__title">{group.group}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="cx-set-nav__item"
                    data-on={section === item.id ? 'on' : undefined}
                    onClick={() => setSection(item.id)}
                  >
                    <Icon size={14} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      <main className="cx-set-main" ref={colRef}>
        <div className="cx-set-col">
          <header className="cx-set-head">
            <div>
              <h1>{head[0]}</h1>
              {head[1] ? (
                <p>
                  {section === 'mini' ? (
                    <>
                      按下 <kbd className="cx-set-kbd">Alt+Win+P</kbd>，即可显示并聚焦智能伙伴
                    </>
                  ) : (
                    head[1]
                  )}
                </p>
              ) : null}
            </div>
            {headerAction}
          </header>
          <div className="cx-set-body">{body}</div>
        </div>
      </main>
      </div>
    </div>,
    document.body,
  );
}
