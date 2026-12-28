import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
} from 'lucide-react';

async function copyText(value) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
}

export function CopyButton({ value, label, compact = false }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await copyText(value);
      setCopied(true);
      toast.success(t('docs.common.copied'));
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error(t('docs.common.copyFailed'));
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={label || t('docs.common.copy')}
      aria-label={label || t('docs.common.copy')}
      className={`docs-copy-button inline-flex shrink-0 items-center justify-center rounded-md border border-page-divider text-page-muted transition-colors hover:bg-page-surface-hover hover:text-page ${
        compact ? 'h-7 w-7' : 'h-8 w-8'
      }`}
    >
      {copied ? (
        <Check className="h-4 w-4 text-page-success" aria-hidden="true" />
      ) : (
        <Copy className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}

/**
 * Titled read-only code block used by the request/response examples.
 * Any HTML-looking text inside `value` is rendered as text, never as markup.
 */
export function ExampleField({ label, value, copyLabel }) {
  const { t } = useTranslation();
  if (!value) return null;
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-page-divider bg-page-inset">
      <div className="flex items-center justify-between gap-2 border-b border-page-divider px-3 py-1.5">
        <span className="truncate text-[11px] font-medium text-page-muted">{label}</span>
        <CopyButton value={value} compact label={`${copyLabel || t('docs.common.copy')}: ${label}`} />
      </div>
      <pre className="max-h-[360px] overflow-auto p-3 font-mono text-[11px] leading-5 text-page-secondary">
        <code>{value}</code>
      </pre>
    </div>
  );
}

/**
 * Deployment template card (Vite / Vercel / Nginx) with a copy button.
 * Any HTML-looking text inside `code` is rendered as text, never as markup.
 */
export function TemplateBlock({ title, code, language }) {
  const { t } = useTranslation();
  return (
    <div className="docs-code-block min-w-0 overflow-hidden rounded-lg border border-page-divider bg-page-inset">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-page-divider px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Code2 className="h-4 w-4 shrink-0 text-page-link" aria-hidden="true" />
          <span className="truncate text-xs font-semibold text-page-label">{title}</span>
          {language && (
            <span className="hidden rounded bg-page-surface px-1.5 py-0.5 font-mono text-[10px] uppercase text-page-muted sm:inline">
              {language}
            </span>
          )}
        </div>
        <CopyButton value={code} label={t('docs.common.copy')} />
      </div>
      <pre className="max-h-[34rem] overflow-auto p-3 font-mono text-[11px] leading-5 text-page-secondary sm:p-4 sm:text-xs sm:leading-6">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function Section({ id, icon: Icon, eyebrow, title, description, action, children }) {
  return (
    <section id={id} className="docs-section scroll-mt-24 border-b border-page-divider py-10 last:border-b-0 sm:py-12">
      <div className="docs-section-heading mb-7 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="docs-section-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-page-divider bg-page-surface text-page-link">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            {eyebrow && <p className="text-[11px] font-bold uppercase text-page-link">{eyebrow}</p>}
            <h2 className={`${eyebrow ? 'mt-1' : ''} text-xl font-bold text-page sm:text-2xl`}>{title}</h2>
            {description && (
              <p className="mt-2 max-w-3xl text-sm leading-6 text-page-secondary">{description}</p>
            )}
          </div>
        </div>
        {action && <div className="shrink-0 sm:pt-1">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export function Callout({ icon: Icon = CheckCircle2, title, children, tone = 'info' }) {
  const tones = {
    info: 'border-page-divider bg-page-surface text-page-link',
    success: 'border-page-divider bg-page-surface text-page-success',
    warning: 'border-page-divider bg-page-surface text-page-warning',
    danger: 'border-page-divider bg-page-surface text-page-danger',
  };

  return (
    <div className={`docs-callout docs-callout--${tone} flex gap-3 rounded-lg border p-4 ${tones[tone] || tones.info}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        {title && <p className="text-sm font-semibold text-page">{title}</p>}
        <div className={`${title ? 'mt-1' : ''} text-xs leading-5 text-page-secondary`}>{children}</div>
      </div>
    </div>
  );
}

export function methodTone(method) {
  switch (String(method || '').toUpperCase()) {
    case 'GET':
      return 'bg-page-success/10 text-page-success';
    case 'POST':
      return 'bg-brand-500/10 text-page-link';
    case 'PUT':
    case 'PATCH':
      return 'bg-page-warning/10 text-page-warning';
    default:
      return 'bg-page-danger/10 text-page-danger';
  }
}

export function MethodBadge({ method, large = false }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded font-mono font-bold ${methodTone(method)} ${
        large ? 'px-2 py-1 text-xs font-semibold' : 'px-1.5 py-0.5 text-[10px]'
      }`}
    >
      {method}
    </span>
  );
}
