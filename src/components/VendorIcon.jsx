import React from 'react';

/*
 * Vendor marks come from the backend's `vendor_icon` field, whose values are
 * @lobehub/icons component names ("Claude.Color", "OpenAI", …).
 *
 * The SVGs are vendored under ./vendor-icons (MIT, see LICENSE.md there) rather
 * than imported from the package: @lobehub/icons' root entry pulls in
 * @lobehub/ui, which wants React 19 while this app runs React 18.
 */
import OpenAI from './vendor-icons/OpenAI/components/Mono.mjs';
import Gemini from './vendor-icons/Gemini/components/Color.mjs';
import Claude from './vendor-icons/Claude/components/Color.mjs';
import Zhipu from './vendor-icons/Zhipu/components/Color.mjs';
import DeepSeek from './vendor-icons/DeepSeek/components/Color.mjs';
import Qwen from './vendor-icons/Qwen/components/Color.mjs';
import XAI from './vendor-icons/XAI/components/Mono.mjs';
import Moonshot from './vendor-icons/Moonshot/components/Mono.mjs';
import Minimax from './vendor-icons/Minimax/components/Color.mjs';
import Kling from './vendor-icons/Kling/components/Color.mjs';
import Spark from './vendor-icons/Spark/components/Color.mjs';
import Doubao from './vendor-icons/Doubao/components/Color.mjs';
import Meta from './vendor-icons/Meta/components/Color.mjs';
import XiaomiMiMo from './vendor-icons/XiaomiMiMo/components/Mono.mjs';
import Hunyuan from './vendor-icons/Hunyuan/components/Color.mjs';
import WorkBuddy from './vendor-icons/WorkBuddy/components/Color.mjs';
import Mistral from './vendor-icons/Mistral/components/Color.mjs';

const BASE_ICONS = {
  OpenAI,
  Gemini,
  Claude,
  Zhipu,
  DeepSeek,
  Qwen,
  XAI,
  Moonshot,
  Minimax,
  Kling,
  Spark,
  Doubao,
  Meta,
  XiaomiMiMo,
  Hunyuan,
  WorkBuddy,
  Mistral,
};

function resolve(icon) {
  if (!icon) return null;
  return BASE_ICONS[String(icon).split('.')[0]] || null;
}

/** True when the backend named a mark we actually have. */
export function hasVendorIcon(icon) {
  return Boolean(resolve(icon));
}

export default function VendorIcon({ icon, name = '', size = 18, className = '' }) {
  const Icon = resolve(icon);

  if (Icon) {
    return <Icon size={size} className={className} aria-hidden="true" />;
  }

  // Unknown vendor: fall back to an initial tile so rows stay aligned.
  const initial = String(name || '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <span
      className={`inline-grid shrink-0 place-items-center rounded-md border border-[var(--page-card-border)] bg-[color:var(--page-select-bg)] text-[10px] font-semibold leading-none text-[var(--page-text-secondary)] ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}
