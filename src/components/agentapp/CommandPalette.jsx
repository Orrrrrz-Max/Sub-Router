import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, MessageSquarePlus, Search, Settings } from 'lucide-react';
import { formatWhen } from './store';

/**
 * Ctrl/Cmd + K palette: jump to a chat, or fire the two actions that matter.
 * Arrow keys move, Enter opens, Escape closes — the contract people expect.
 */
export default function CommandPalette({ t, open, onClose, sessions, onPick, onNew, onSettings }) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setCursor(0);
      return;
    }
    const id = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(id);
  }, [open]);

  const actions = useMemo(
    () => [
      { id: 'new', label: t('newChat'), meta: 'Ctrl N', icon: MessageSquarePlus, run: onNew },
      { id: 'settings', label: t('settings'), meta: 'Ctrl ,', icon: Settings, run: onSettings },
    ],
    [t, onNew, onSettings],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = sessions
      .filter((s) => !q || String(s.title || '').toLowerCase().includes(q))
      .slice(0, 40)
      .map((s) => ({
        id: s.id,
        label: s.title || t('untitled'),
        meta: formatWhen(s.updatedAt || s.createdAt),
        icon: MessageSquare,
        run: () => onPick(s.id),
      }));
    const acts = q ? actions.filter((a) => a.label.toLowerCase().includes(q)) : actions;
    return [...acts, ...hits];
  }, [query, sessions, actions, t, onPick]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  if (!open) return null;

  const run = (row) => {
    row?.run?.();
    onClose();
  };

  return (
    <div
      className="wa-scrim"
      role="presentation"
      style={{ alignItems: 'start' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="wa-palette" role="dialog" aria-modal="true" aria-label={t('search')}>
        <div className="wa-palette__input">
          <Search size={15} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setCursor((c) => (rows.length ? (c + 1) % rows.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setCursor((c) => (rows.length ? (c - 1 + rows.length) % rows.length : 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                run(rows[cursor]);
              }
            }}
          />
          <span className="wa-kbd">Esc</span>
        </div>

        <div className="wa-palette__list">
          {rows.length === 0 && <div className="wa-menu__empty">{t('searchEmpty')}</div>}
          {rows.map((row, index) => {
            const Icon = row.icon || MessageSquare;
            return (
              <button
                key={row.id}
                type="button"
                className={`wa-btn wa-palette__item${index === cursor ? ' is-on' : ''}`}
                onMouseEnter={() => setCursor(index)}
                onClick={() => run(row)}
              >
                <Icon size={14} style={{ color: 'var(--wa-text-3)' }} />
                <span className="label">{row.label}</span>
                <span className="meta">{row.meta}</span>
              </button>
            );
          })}
        </div>

        <div className="wa-palette__foot">
          <span>↑↓</span>
          <span>↵</span>
          <span>Esc</span>
        </div>
      </div>
    </div>
  );
}
