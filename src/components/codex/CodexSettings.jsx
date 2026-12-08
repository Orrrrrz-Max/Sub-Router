import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  Cpu,
  FolderOpen,
  KeyRound,
  Keyboard,
  Loader2,
  Palette,
  Plug,
  Settings2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { getTokens } from '../../api';

/**
 * 设置面板。
 *
 * 尺寸与结构照抄 Codex 桌面端（webview/assets 里的 .settings-dialog）：
 *   width  min(92vw, 1200px)
 *   height min(85dvh, 784px)
 *   radius --radius-3xl = 1.25rem
 *   侧栏   min(33.333%, clamp(240px, 275px, min(520px, 100vw - 320px)))
 *   内容   --padding-panel = 24px
 *   标题   --text-heading-app = 28px / 400 / 1.25
 *   行     --height-token-settings-row = 4rem，padding-inline 16px，
 *          @lg 时标签列 8rem、gap 24px
 *   分组   分隔 --settings-section-gap
 *   遮罩   #0000002e + blur(3px)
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

const ROWS = [
  {
    id: 'general',
    label: '通用',
    desc: '工作区、启动行为与本机数据',
    icon: Settings2,
    group: '应用',
  },
  {
    id: 'appearance',
    label: '外观',
    desc: '主题、字号与动效',
    icon: Palette,
    group: '应用',
  },
  {
    id: 'notifications',
    label: '通知',
    desc: '回合结束时如何提醒你',
    icon: Bell,
    group: '应用',
  },
  {
    id: 'keyboard',
    label: '键盘快捷键',
    desc: '常用操作的按键',
    icon: Keyboard,
    group: '应用',
  },
  {
    id: 'agent',
    label: '智能体',
    desc: '模型、推理强度、审批与沙箱',
    icon: Cpu,
    group: '智能体',
  },
  {
    id: 'mcp',
    label: 'MCP 服务器',
    desc: '外接工具与数据源',
    icon: Plug,
    group: '智能体',
  },
  {
    id: 'connection',
    label: '连接',
    desc: '接口地址与访问密钥',
    icon: SlidersHorizontal,
    group: '智能体',
  },
];

const SHORTCUTS = [
  ['新建对话', 'Ctrl N'],
  ['搜索对话', 'Ctrl K'],
  ['打开设置', 'Ctrl ,'],
  ['发送消息', 'Enter'],
  ['换行', 'Shift Enter'],
  ['中断当前回合', 'Esc'],
];

function Segmented({ value, options, onChange }) {
  return (
    <div className="cx-seg" role="group">
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          className={value === id ? 'is-on' : undefined}
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={checked ? 'cx-switch is-on' : 'cx-switch'}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

function Field({ label, desc, children }) {
  return (
    <div className="cx-set__row">
      <div className="cx-set__label">
        <b>{label}</b>
        {desc ? <span>{desc}</span> : null}
      </div>
      <div className="cx-set__control">{children}</div>
    </div>
  );
}

function Select({ value, options, onChange, width = 168 }) {
  return (
    <span className="cx-set__selectwrap" style={{ width }}>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </span>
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

  const commit = () => {
    if (draft !== (value || '')) onCommit(draft);
  };

  return (
    <input
      className="cx-set__input"
      style={width ? { width } : undefined}
      type={type}
      value={draft}
      placeholder={placeholder}
      spellCheck={false}
      onFocus={() => setFocused(true)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        }
      }}
    />
  );
}

export default function CodexSettings({
  settings,
  models,
  status,
  ui,
  onClose,
  onSave,
  onSaveUi,
}) {
  const [section, setSection] = useState('general');
  const [query, setQuery] = useState('');
  const [pulling, setPulling] = useState(false);
  const [hint, setHint] = useState('');
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState(null);
  const panelRef = useRef(null);

  /* 引擎字段走主进程，界面字段走本地存储 */
  const patch = useCallback((next) => onSave(next), [onSave]);
  const patchUi = useCallback((next) => onSaveUi(next), [onSaveUi]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = needle
      ? ROWS.filter((row) => `${row.label}${row.desc}`.toLowerCase().includes(needle))
      : ROWS;
    const order = [];
    const map = new Map();
    for (const row of list) {
      if (!map.has(row.group)) {
        map.set(row.group, []);
        order.push(row.group);
      }
      map.get(row.group).push(row);
    }
    return order.map((name) => ({ name, rows: map.get(name) }));
  }, [query]);

  const active = ROWS.find((row) => row.id === section) || ROWS[0];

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
      setCheck({
        ok: res.ok,
        detail: `${res.status} · ${Date.now() - started}ms`,
      });
    } catch (error) {
      setCheck({ ok: false, detail: error?.message || '请求失败' });
    } finally {
      setChecking(false);
    }
  };

  const body = (() => {
    if (section === 'general') {
      return (
        <>
          <section className="cx-set__section">
            <Field label="工作区" desc="Codex 只在这个目录及其子目录里读写文件、执行命令。">
              <button type="button" className="cx-set__path" onClick={pickFolder} title={settings?.cwd}>
                <span>{settings?.cwd || '未选择目录'}</span>
                <FolderOpen size={14} />
              </button>
            </Field>
          </section>
          <section className="cx-set__section">
            <div className="cx-set__section-title">本机</div>
            <Field
              label="引擎"
              desc={
                status?.available
                  ? status?.version
                    ? `codex ${status.version}`
                    : 'codex 可执行文件已找到'
                  : '未检测到 codex 引擎，界面能用但发不出请求'
              }
            >
              <span className={status?.available ? 'cx-set__ok' : 'cx-set__bad'}>
                {status?.available ? '已就绪' : '不可用'}
              </span>
            </Field>
            <Field
              label="Windows 沙箱"
              desc={
                status?.sandbox === 'ready'
                  ? '已配置，可写工作区可正常生效'
                  : '未配置，可写工作区会降级为不隔离执行'
              }
            >
              <span className={status?.sandbox === 'ready' ? 'cx-set__ok' : 'cx-set__warn'}>
                {status?.sandbox === 'ready' ? '已就绪' : '未启用'}
              </span>
            </Field>
            <Field label="数据目录" desc={status?.codexHome || ''}>
              <button
                type="button"
                className="cx-set__ghost"
                onClick={() => window.wetokenCodex?.openFolder?.(status?.codexHome)}
              >
                打开
              </button>
            </Field>
          </section>
        </>
      );
    }

    if (section === 'appearance') {
      return (
        <section className="cx-set__section">
          <div className="cx-set__section-title">主题</div>
          <Field label="外观模式" desc="跟随系统会随 Windows 的浅色/深色设置切换。">
            <Segmented
              value={ui.theme}
              options={[
                ['system', '跟随系统'],
                ['light', '浅色'],
                ['dark', '深色'],
              ]}
              onChange={(value) => patchUi({ theme: value })}
            />
          </Field>
          <div className="cx-set__section-title">排版</div>
          <Field label="界面字号" desc="侧栏、按钮与设置本身都跟着变。">
            <Select
              value={ui.fontSize}
              options={FONT_STEPS.map((size) => [size, size.replace('px', '')])}
              onChange={(value) => patchUi({ fontSize: value })}
              width={88}
            />
          </Field>
          <Field label="代码字号" desc="代码块、diff 与终端输出。">
            <Select
              value={ui.codeSize}
              options={CODE_STEPS.map((size) => [size, size.replace('px', '')])}
              onChange={(value) => patchUi({ codeSize: value })}
              width={88}
            />
          </Field>
          <div className="cx-set__section-title">动效</div>
          <Field label="减少动态效果" desc="关闭渐入、呼吸光与展开动画。">
            <Switch
              label="减少动态效果"
              checked={ui.reduceMotion}
              onChange={(value) => patchUi({ reduceMotion: value })}
            />
          </Field>
          <Field label="侧栏半透明" desc="窗口背景会透出一点点，仅桌面版生效。">
            <Switch
              label="侧栏半透明"
              checked={ui.translucent}
              onChange={(value) => patchUi({ translucent: value })}
            />
          </Field>
        </section>
      );
    }

    if (section === 'notifications') {
      return (
        <section className="cx-set__section">
          <div className="cx-set__section-title">提醒</div>
          <Field label="回合完成时提醒" desc="窗口不在前台时，用系统通知告诉你结果好了。">
            <Switch
              label="回合完成时提醒"
              checked={ui.notifyDone}
              onChange={(value) => patchUi({ notifyDone: value })}
            />
          </Field>
          <Field label="需要你确认时提醒" desc="Codex 停在审批那一步时优先提醒。">
            <Switch
              label="需要你确认时提醒"
              checked={ui.notifyApproval}
              onChange={(value) => patchUi({ notifyApproval: value })}
            />
          </Field>
          <Field label="提示音" desc="通知时播放一声短音。">
            <Switch
              label="提示音"
              checked={ui.sound}
              onChange={(value) => patchUi({ sound: value })}
            />
          </Field>
        </section>
      );
    }

    if (section === 'keyboard') {
      return (
        <section className="cx-set__section">
          {SHORTCUTS.map(([name, keys]) => (
            <div className="cx-set__row" key={name}>
              <div className="cx-set__label">
                <b>{name}</b>
              </div>
              <div className="cx-set__control">
                <kbd className="cx-set__kbd">{keys}</kbd>
              </div>
            </div>
          ))}
        </section>
      );
    }

    if (section === 'agent') {
      return (
        <>
          <section className="cx-set__section">
            <div className="cx-set__section-title">模型</div>
            <Field label="默认模型" desc="新对话使用的模型，可在输入框上方临时改。">
              <Select
                value={settings?.model || ''}
                options={
                  models.length
                    ? models.map((model) => [model.id, model.label || model.id])
                    : [[settings?.model || 'gpt-5-codex', settings?.model || 'gpt-5-codex']]
                }
                onChange={(value) => patch({ model: value, modelTouched: true })}
                width={196}
              />
            </Field>
            <Field label="推理强度" desc="越高越慢，复杂改动更稳。">
              <Select
                value={settings?.effort || 'medium'}
                options={EFFORTS}
                onChange={(value) => patch({ effort: value })}
                width={140}
              />
            </Field>
          </section>
          <section className="cx-set__section">
            <div className="cx-set__section-title">权限</div>
            <Field label="审批策略" desc="决定它在动手前是否先问你。">
              <Select
                value={settings?.approvalPolicy || 'on-request'}
                options={APPROVALS}
                onChange={(value) => patch({ approvalPolicy: value })}
                width={196}
              />
            </Field>
            <Field label="沙箱" desc="限制它能碰到的文件范围。">
              <Select
                value={settings?.sandbox || 'workspace-write'}
                options={SANDBOXES}
                onChange={(value) => patch({ sandbox: value })}
                width={196}
              />
            </Field>
            <Field label="联网搜索" desc="允许它查网页补上下文，写进 config.toml 的 web_search。">
              <Segmented
                value={settings?.webSearch || 'off'}
                options={[
                  ['off', '关'],
                  ['cached', '缓存'],
                  ['live', '实时'],
                ]}
                onChange={(value) => patch({ webSearch: value })}
              />
            </Field>
          </section>
        </>
      );
    }

    if (section === 'mcp') {
      const servers = Array.isArray(settings?.mcpServers) ? settings.mcpServers : [];
      return (
        <section className="cx-set__section">
          <div className="cx-set__section-title">已配置</div>
          {servers.length === 0 ? (
            <div className="cx-set__blank">
              <p>还没有接入任何 MCP 服务器。</p>
              <span>在 config.toml 的 [mcp_servers.*] 里填上命令，重启后这里会列出来。</span>
            </div>
          ) : (
            servers.map((server) => (
              <div className="cx-set__row" key={server.name}>
                <div className="cx-set__label">
                  <b>{server.name}</b>
                  <span>{server.command || server.url || ''}</span>
                </div>
                <div className="cx-set__control">
                  <span className="cx-set__ok">已连接</span>
                </div>
              </div>
            ))
          )}
          <Field label="配置文件" desc={status?.codexHome ? `${status.codexHome}\\config.toml` : ''}>
            <button
              type="button"
              className="cx-set__ghost"
              onClick={() => window.wetokenCodex?.openFolder?.(status?.codexHome)}
            >
              打开目录
            </button>
          </Field>
        </section>
      );
    }

    return (
      <>
        <section className="cx-set__section">
          <div className="cx-set__section-title">接口</div>
          <Field label="接口地址" desc="默认走本机转发，只改这里会立刻重启引擎。">
            <DraftInput
              value={settings?.baseUrl}
              onCommit={(next) => patch({ baseUrl: next })}
              width={260}
            />
          </Field>
          <Field label="访问密钥" desc="等同于账号额度，别外发。">
            <div className="cx-set__inline">
              <DraftInput
                value={settings?.apiKey}
                onCommit={(next) => patch({ apiKey: next })}
                type="password"
                placeholder="sk-…"
                width={208}
              />
              <button type="button" className="cx-set__ghost" onClick={pullKey} disabled={pulling}>
                {pulling ? <Loader2 size={13} className="cx-spin" /> : <KeyRound size={13} />} 读取
              </button>
            </div>
          </Field>
          <Field
            label="连通性"
            desc={check ? check.detail : '用当前地址和密钥请求一次模型列表。'}
          >
            <button type="button" className="cx-set__ghost" onClick={testConnection} disabled={checking}>
              {checking ? <Loader2 size={13} className="cx-spin" /> : null}
              {check ? (check.ok ? '通过' : '重试') : '测试'}
            </button>
          </Field>
          {hint ? <p className="cx-set__hint">{hint}</p> : null}
        </section>
      </>
    );
  })();

  return (
    <div className="cx-set" role="dialog" aria-modal="true" aria-label="设置">
      <div className="cx-set__backdrop" onClick={onClose} />
      <div className="cx-set__panel" ref={panelRef}>
        <aside className="cx-set__side">
          <div className="cx-set__side-head">
            <h2>设置</h2>
            <button type="button" className="cx-icon" onClick={onClose} title="关闭">
              <X size={16} />
            </button>
          </div>
          <div className="cx-set__search">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索设置"
              spellCheck={false}
            />
          </div>
          <nav className="cx-set__nav">
            {groups.map((group) => (
              <div className="cx-set__group" key={group.name}>
                <div className="cx-set__group-title">{group.name}</div>
                {group.rows.map((row) => {
                  const Icon = row.icon;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      className={section === row.id ? 'cx-set__item is-active' : 'cx-set__item'}
                      onClick={() => setSection(row.id)}
                    >
                      <Icon size={15} />
                      {row.label}
                      {section === row.id ? <Check size={13} className="cx-set__tick" /> : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        <div className="cx-set__main">
          <header className="cx-set__head">
            <h1>{active.label}</h1>
            <p>{active.desc}</p>
          </header>
          <div className="cx-set__body">{body}</div>
        </div>
      </div>
    </div>
  );
}
