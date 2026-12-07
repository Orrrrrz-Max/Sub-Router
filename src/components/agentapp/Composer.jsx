import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, Cpu, Paperclip, Plus, Square } from 'lucide-react';
import { AttachChips } from '../chat/Attach';
import ModelMenu from './ModelMenu';

/**
 * The floating composer. Mirrors the reference app: a single rounded card with
 * a plus on the left, the input in the middle, a round send key on the right,
 * and a quiet footer row carrying the model picker.
 */
export default function Composer({
  t,
  attachT,
  value,
  onChange,
  onSend,
  busy,
  onStop,
  model,
  models,
  onModel,
  attachments,
  reading,
  disabled,
  sendMode,
  autoFocus,
  onNotice,
}) {
  const taRef = useRef(null);
  const fileRef = useRef(null);
  const [focus, setFocus] = useState(false);
  const [drag, setDrag] = useState(false);
  const [menu, setMenu] = useState(false);

  const items = attachments?.items || [];
  const ready = items.filter((a) => a.status === 'ready');
  const canSend = Boolean(value.trim() || ready.length) && !busy && !reading && !disabled;

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(200, el.scrollHeight)}px`;
  }, [value]);

  useEffect(() => {
    if (autoFocus) taRef.current?.focus();
  }, [autoFocus]);

  const modelLabel =
    models.find((m) => m.id === model)?.label || model || t('emptyModels');

  const onPaste = (e) => {
    const files = Array.from(e.clipboardData?.files || []);
    if (!files.length) return;
    e.preventDefault();
    onNotice?.(null);
    attachments?.addFiles?.(files);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDrag(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length) attachments?.addFiles?.(files);
  };

  return (
    <div
      className={`wa-composer${focus ? ' is-focus' : ''}${drag ? ' is-drag' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!drag) setDrag(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false);
      }}
      onDrop={onDrop}
    >
      {items.length > 0 && (
        <div style={{ padding: '8px 8px 0' }}>
          <AttachChips items={items} onRemove={attachments?.removeOne} t={attachT || t} />
        </div>
      )}

      <div className="wa-composer__row">
        <button
          type="button"
          className="wa-btn wa-plus"
          onClick={() => fileRef.current?.click()}
          title={t('addFile')}
          aria-label={t('addFile')}
        >
          <Plus size={16} />
        </button>
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            if (files.length) attachments?.addFiles?.(files);
            e.target.value = '';
          }}
        />
        <textarea
          ref={taRef}
          className="wa-input"
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onPaste={onPaste}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            const mod = e.metaKey || e.ctrlKey;
            const wantsSend = sendMode === 'mod' ? mod : !mod;
            if (!wantsSend) return;
            e.preventDefault();
            if (canSend) onSend();
          }}
          placeholder={t('placeholder')}
          aria-label={t('placeholder')}
        />
        <button
          type="button"
          className={`wa-btn wa-send${busy ? ' is-stop' : canSend ? ' is-ready' : ''}`}
          onClick={busy ? onStop : onSend}
          disabled={!busy && !canSend}
          title={busy ? t('stop') : t('send')}
          aria-label={busy ? t('stop') : t('send')}
        >
          {busy ? <Square size={12} fill="currentColor" /> : <ArrowUp size={16} />}
        </button>
      </div>

      <div className="wa-composer__foot">
        <button
          type="button"
          className="wa-chip"
          onClick={() => fileRef.current?.click()}
          title={t('addFile')}
        >
          <Paperclip size={13} />
          <span>{t('addFile')}</span>
        </button>
        {items.length > 0 && <span className="wa-filecount">{items.length}/6</span>}
        <span className="wa-spacer" />
        <span className="wa-hint-desktop" style={{ marginRight: 4 }}>
          {(sendMode === 'mod' ? 'Ctrl + Enter' : t('sendHint'))}
        </span>
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className="wa-btn wa-chip is-model"
            onClick={() => setMenu((v) => !v)}
            aria-haspopup="listbox"
            aria-expanded={menu}
            title={t('pickModel')}
          >
            <Cpu size={13} />
            <span>{modelLabel}</span>
            <ChevronDown size={13} />
          </button>
          <ModelMenu
            open={menu}
            onClose={() => setMenu(false)}
            models={models}
            value={model}
            onPick={onModel}
            t={t}
          />
        </div>
      </div>
    </div>
  );
}
