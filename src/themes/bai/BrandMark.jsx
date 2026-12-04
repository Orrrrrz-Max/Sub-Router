import React, { useId } from 'react';

/**
 * The site mark: a rounded tile with a rainbow-stroked W.
 *
 * Kept inline rather than as an <img> so the header, drawer and footer can
 * render it without extra requests, and so the gradient id can stay unique —
 * three copies of the same id in one document makes the fill fall back to none
 * in some browsers.
 */
export default function BrandMark({ className = '', title }) {
  const gradientId = `mark-rainbow-${useId().replace(/[:]/g, '')}`;

  return (
    <svg
      viewBox="0 0 512 512"
      className={className}
      role={title ? 'img' : 'presentation'}
      aria-hidden={title ? undefined : 'true'}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#EF4444" />
          <stop offset="0.25" stopColor="#F97316" />
          <stop offset="0.5" stopColor="#22C55E" />
          <stop offset="0.75" stopColor="#3B82F6" />
          <stop offset="1" stopColor="#A855F7" />
        </linearGradient>
      </defs>
      <rect x="40" y="40" width="432" height="432" rx="108" fill="#ffffff" />
      <rect
        x="40"
        y="40"
        width="432"
        height="432"
        rx="108"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="18"
      />
      <path
        d="M136 168 L184 356 L256 224 L328 356 L376 168"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="46"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
