import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Search } from 'lucide-react';

/**
 * Model dropdown anchored to a chip. Lists what the site actually serves —
 * `/api/dist/site/models`, filtered to enabled chat models by the caller.
 */
export default function ModelMenu({ open, onClose, models, value, onPick, t, align = 'right' }) {
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return undefined;
    }
    const id = setTimeout(() => inputRef.current?.focus(), 20);
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) onClose();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(id);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) => m.id.toLowerCase().includes(q) || (m.label || '').toLowerCase().includes(q),
    );
  }, [models, query]);

  if (!open) return null;

  return (
    <div
      ref={boxRef}
      className="wa-menu"
      style={align === 'right' ? { right: 0, bottom: 'calc(100% + 6px)' } : { left: 0, bottom: 'calc(100% + 6px)' }}
      role="listbox"
      aria-label={t('pickModel')}
    >
      <div className="wa-menu__search">
        <Search size={13} />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('modelSearch')}
          aria-label={t('modelSearch')}
        />
      </div>
      <div className="wa-menu__list">
        {filtered.length === 0 && <div className="wa-menu__empty">{t('emptyModels')}</div>}
        {filtered.map((model) => (
          <button
            key={model.id}
            type="button"
            role="option"
            aria-selected={model.id === value}
            className={`wa-btn wa-menu__item${model.id === value ? ' is-on' : ''}`}
            onClick={() => {
              onPick(model.id);
              onClose();
            }}
          >
            <span className="name">{model.label || model.id}</span>
            {model.id === value && <Check size={13} />}
          </button>
        ))}
      </div>
    </div>
  );
}
