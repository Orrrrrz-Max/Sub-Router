import React, { useState } from 'react';
import { Check, FolderOpen, KeyRound, Loader2, X } from 'lucide-react';
import { getTokens } from '../../api';

const EFFORTS = [
  ['low', '低 — 快'],
  ['medium', '中 — 平衡'],
  ['high', '高 — 深度'],
  ['xhigh', '极高 — 最慢'],
];
const APPROVALS = [
  ['on-request', '按需询问（推荐）'],
  ['never', '不询问，直接执行'],
  ['on-failure', '失败时才询问'],
  ['untrusted', '每一处都询问'],
];
const SANDBOXES = [
  ['workspace-write', '可写工作区（推荐）'],
  ['read-only', '只读，不改文件'],
  ['danger-full-access', '完全访问，沙箱外执行'],
];

export default function CodexSettings({ settings, models, status, onClose, onSave }) {
  const [draft, setDraft] = useState(() => ({ ...(settings || {}) }));
  const [saving, setSaving] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [hint, setHint] = useState('');

  const set = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }));

  const pickFolder = async () => {
    const res = await window.wetokenCodex.pickFolder();
    if (res?.data) set('cwd', res.data);
  };

  const pullKey = async () => {
    setPulling(true);
    setHint('');
    try {
      const res = await getTokens();
      const list = res?.data?.data || [];
      const usable = list.find((tk) => tk.status === 1 && tk.key);
      if (!usable) {
        setHint('账号里没有启用的令牌，去「密钥」页建一个');
        return;
      }
      const raw = String(usable.key);
      set('apiKey', raw.startsWith('sk-') ? raw : `sk-${raw}`);
      setHint(`已填入令牌「${usable.name || '默认'}」`);
    } catch (error) {
      setHint(error?.response?.status === 401 ? '还没登录，先在网页版登录再回来' : '读取失败，手动粘贴即可');
    } finally {
      setPulling(false);
    }
  };

  const commit = async () => {
    setSaving(true);
    try {
      await onSave({
        cwd: draft.cwd,
        model: draft.model,
        effort: draft.effort,
        approvalPolicy: draft.approvalPolicy,
        sandbox: draft.sandbox,
        baseUrl: draft.baseUrl,
        apiKey: draft.apiKey,
        modelTouched: true,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cx-modal" role="dialog" aria-modal="true">
      <div className="cx-modal__panel">
        <div className="cx-modal__head">
          <h2>Codex 设置</h2>
          <button type="button" className="cx-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="cx-modal__body">
          <section className="cx-field">
            <label>工作区</label>
            <div className="cx-path">
              <span title={draft.cwd}>{draft.cwd || '未选择'}</span>
              <button type="button" className="cx-btn" onClick={pickFolder}>
                <FolderOpen size={13} /> 选择
              </button>
            </div>
            <p className="cx-hint">Codex 只在这个目录及其子目录里读写。换目录会新开一个会话。</p>
          </section>

          <section className="cx-field">
            <label>模型</label>
            <div className="cx-row">
              <select className="cx-select" value={draft.model || ''} onChange={(e) => set('model', e.target.value)}>
                {models.length === 0 && <option value={draft.model || ''}>{draft.model || '加载中…'}</option>}
                {models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.label}
                  </option>
                ))}
                {draft.model && !models.some((m) => m.id === draft.model) && (
                  <option value={draft.model}>{draft.model}</option>
                )}
              </select>
              <select className="cx-select" value={draft.effort || 'medium'} onChange={(e) => set('effort', e.target.value)}>
                {EFFORTS.map(([id, label]) => (
                  <option key={id} value={id}>
                    强度 {label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className="cx-field">
            <label>审批与沙箱</label>
            <select
              className="cx-select"
              value={draft.approvalPolicy || 'on-request'}
              onChange={(e) => set('approvalPolicy', e.target.value)}
            >
              {APPROVALS.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <select className="cx-select" value={draft.sandbox || 'workspace-write'} onChange={(e) => set('sandbox', e.target.value)}>
              {SANDBOXES.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </section>

          <section className="cx-field">
            <label>接口</label>
            <input
              className="cx-input-text"
              value={draft.baseUrl || ''}
              onChange={(e) => set('baseUrl', e.target.value)}
              spellCheck={false}
            />
            <div className="cx-row">
              <input
                className="cx-input-text"
                type="password"
                placeholder="sk-…"
                value={draft.apiKey || ''}
                onChange={(e) => set('apiKey', e.target.value)}
                spellCheck={false}
              />
              <button type="button" className="cx-btn" onClick={pullKey} disabled={pulling}>
                {pulling ? <Loader2 size={13} className="cx-spin" /> : <KeyRound size={13} />} 从账号读取
              </button>
            </div>
            {hint && <p className="cx-hint">{hint}</p>}
            <p className="cx-hint">接口地址默认走本地转发，改动需重开应用；密钥等价于账号额度，别外发。</p>
          </section>

          <section className="cx-field">
            <label>引擎</label>
            <div className="cx-engine">
              <span className={status?.available ? 'is-ok' : 'is-bad'}>
                {status?.available ? `${status.version || 'codex'} 已就绪` : '未找到 codex 引擎'}
              </span>
              <span className={status?.sandbox === 'ready' ? 'is-ok' : 'is-warn'}>
                Windows 沙箱：{status?.sandbox === 'ready' ? '已就绪' : '未启用（可写工作区会降级为不隔离执行）'}
              </span>
              <code title={status?.codexHome}>{status?.codexHome || ''}</code>
            </div>
          </section>
        </div>

        <div className="cx-modal__foot">
          <button type="button" className="cx-btn is-quiet" onClick={onClose}>
            取消
          </button>
          <button type="button" className="cx-btn is-primary" onClick={commit} disabled={saving}>
            {saving ? <Loader2 size={13} className="cx-spin" /> : <Check size={13} />} 保存
          </button>
        </div>
      </div>
    </div>
  );
}
