import React, { useEffect, useState } from 'react';
import { Check, Copy, Loader2, RotateCcw } from 'lucide-react';
import { AttachChips } from '../chat/Attach';
import MarkdownLite from './MarkdownLite';

function Waiting({ t }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 1100);
    return () => clearTimeout(id);
  }, []);
  return (
    <p className="wa-wait">
      <Loader2 size={13} />
      {slow ? t('thinking') : t('connecting')}
    </p>
  );
}

function AssistantMessage({ message, t, attachT, streaming, onRegenerate, canRegenerate }) {
  const [copied, setCopied] = useState(false);
  const pending = streaming && !message.content;

  const copy = () => {
    navigator.clipboard
      ?.writeText(message.content || '')
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      })
      .catch(() => {});
  };

  return (
    <div className="wa-msg is-bot">
      <span className="wa-msg__who">
        <img src="/wetoken-mark.svg" alt="" />
        {t('appName')}
      </span>

      {pending ? (
        <Waiting t={t} />
      ) : message.content ? (
        <div className="wa-msg__body">
          <MarkdownLite text={message.content} t={t} />
          {streaming && <span className="wa-caret" />}
        </div>
      ) : message.stopped ? (
        <p className="wa-wait" style={{ color: 'var(--wa-text-3)' }}>
          {t('stopped')}
        </p>
      ) : null}

      {message.error && <div className="wa-note">{message.error}</div>}

      {!streaming && (message.content || message.error) && (
        <div className="wa-msg__actions">
          {message.content && (
            <button type="button" className="wa-btn wa-msg__action" onClick={copy}>
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? t('copied') : t('copy')}
            </button>
          )}
          {canRegenerate && (
            <button type="button" className="wa-btn wa-msg__action" onClick={onRegenerate}>
              <RotateCcw size={12} />
              {t('regenerate')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function ChatView({ t, attachT, messages, busy, streamingId, onRegenerate }) {
  const lastAssistantIndex = messages.reduce(
    (found, message, index) => (message.role === 'assistant' ? index : found),
    -1,
  );

  return (
    <>
      {messages.map((message, index) => {
        if (message.role === 'user') {
          return (
            <div key={message.id} className="wa-msg is-user">
              <div className="wa-bubble">{message.content}</div>
              {message.attachments?.length > 0 && (
                <AttachChips items={message.attachments} t={attachT || t} />
              )}
            </div>
          );
        }
        return (
          <AssistantMessage
            key={message.id}
            message={message}
            t={t}
            attachT={attachT}
            streaming={busy && message.id === streamingId}
            onRegenerate={onRegenerate}
            canRegenerate={!busy && index === lastAssistantIndex}
          />
        );
      })}
    </>
  );
}
