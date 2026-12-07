import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, FileText, FileType2, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { MAX_FILES, readAttachment } from '../../lib/attachments';

const ERR_KEY = {
  tooLarge: 'chat.attachTooLarge',
  unsupported: 'chat.attachUnsupported',
  empty: 'chat.attachEmpty',
  noText: 'chat.attachNoText',
  readFailed: 'chat.attachReadFailed',
};

export const attachErrorKey = (code) => ERR_KEY[code] || ERR_KEY.readFailed;

export const formatSize = (bytes) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
};

const iconFor = (a) => {
  if (a.kind === 'image') return ImageIcon;
  if (a.docKind === 'sheet' || /^(xlsx|xlsm|xls|ods)$/.test(a.ext)) {
    return FileSpreadsheet;
  }
  if (a.docKind === 'pdf' || a.docKind === 'docx') return FileType2;
  return FileText;
};

/** Composer chips: one row per file, removable, with its own read state. */
export function AttachChips({ items, onRemove, t }) {
  if (!items.length) return null;
  return (
    <div className="chat-files">
      {items.map((a) => {
        const Icon = iconFor(a);
        const meta =
          a.status === 'reading'
            ? t('chat.attachReading')
            : a.status === 'error'
              ? t(attachErrorKey(a.code))
              : a.kind === 'image'
                ? `${a.width}×${a.height} · ${formatSize(a.size)}`
                : [
                    formatSize(a.size),
                    t('chat.attachChars', { n: a.chars }),
                    a.truncated ? t('chat.attachTruncated') : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');
        return (
          <div
            key={a.id}
            className={`chat-file ${a.status === 'error' ? 'is-error' : ''}`}
            title={a.name}
          >
            <span className="chat-file__ico">
              {a.kind === 'image' && a.dataUrl ? (
                <img src={a.dataUrl} alt="" />
              ) : a.status === 'reading' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                Icon && <Icon className="h-3.5 w-3.5" />
              )}
            </span>
            <span className="chat-file__text">
              <strong>{a.name}</strong>
              <em>{meta}</em>
            </span>
            {onRemove && (
              <button
                type="button"
                className="chat-file__x"
                onClick={() => onRemove(a.id)}
                aria-label={t('chat.attachRemove')}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Attachment state for the composer. Reading is sequential on purpose: a
 * handful of PDFs parsed in parallel freezes the input box.
 */
export function useAttachments(t, onError) {
  const [items, setItems] = useState([]);
  const [reading, setReading] = useState(0);
  const itemsRef = useRef(items);
  const inputRef = useRef(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const addFiles = useCallback(
    async (list) => {
      const files = Array.from(list || []);
      if (!files.length) return;
      const room = MAX_FILES - itemsRef.current.length;
      if (room <= 0) {
        onError?.(t('chat.attachMax', { n: MAX_FILES }));
        return;
      }
      const accepted = files.slice(0, room);
      if (files.length > room) onError?.(t('chat.attachMax', { n: MAX_FILES }));

      const pending = accepted.map((file) => ({
        id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        size: file.size,
        ext: (file.name.split('.').pop() || '').toLowerCase(),
        status: 'reading',
      }));
      setItems((prev) => {
        if (prev.length >= MAX_FILES) return prev;
        const roomLeft = MAX_FILES - prev.length;
        const next = [...prev, ...pending.slice(0, roomLeft)];
        itemsRef.current = next;
        return next;
      });
      setReading((n) => n + accepted.length);

      for (let i = 0; i < accepted.length; i += 1) {
        const read = await readAttachment(accepted[i]);
        const id = pending[i].id;
        setItems((prev) => {
          const next = prev.map((x) => (x.id === id ? { ...read, id } : x));
          itemsRef.current = next;
          return next;
        });
        if (read.status === 'error') onError?.(t(attachErrorKey(read.code)));
        setReading((n) => Math.max(0, n - 1));
      }
    },
    [onError, t],
  );

  const removeOne = useCallback((id) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const clearAll = useCallback(() => setItems([]), []);

  const openPicker = useCallback(() => inputRef.current?.click(), []);

  return { items, reading, addFiles, removeOne, clearAll, openPicker, inputRef };
}
