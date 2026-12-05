import React, { useEffect, useRef, useState } from 'react';

/**
 * Typed logo wordmark.
 *
 * b.ai types its wordmark out one character at a time: the stem grows from
 * the left, holds, retracts, and types again. This component reproduces that
 * rhythm on the hand-drawn wetoken PNG instead of on live text.
 *
 * The PNG is a connected script, so there is no true whitespace between
 * letters. Every value in CUTS is the thinnest ink column between two
 * letters, measured on the 2016×526 source. At the rendered width
 * (176–304 CSS px, i.e. 0.09–0.15× scale) the residual sliver of the
 * neighbouring stroke stays under 3px and reads as a natural join.
 */
const NATURAL_WIDTH = 2016;
const CUTS = [322, 650, 848, 1077, 1446, 1660];
/** Reveal fraction of the image width for 1..7 visible letters. */
const STOPS = [...CUTS.map((x) => x / NATURAL_WIDTH), 1];

const TYPE_MS = 105;
const DELETE_MS = 60;
const HOLD_FULL_MS = 2600;
const HOLD_STEM_MS = 760;

export default function LogoWordmark({
  src,
  alt = '',
  className = '',
  loop = true,
}) {
  const [count, setCount] = useState(1);
  const [phase, setPhase] = useState('hold');
  const [entered, setEntered] = useState(false);
  const reduced = useRef(false);

  useEffect(() => {
    reduced.current = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    );
    if (reduced.current) {
      setCount(STOPS.length);
      setEntered(true);
      return undefined;
    }
    const id = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (reduced.current) return undefined;

    const full = count >= STOPS.length;
    let timer;

    if (phase === 'hold') {
      if (full && !loop) return undefined;
      timer = setTimeout(
        () => setPhase(full ? 'delete' : 'type'),
        full ? HOLD_FULL_MS : HOLD_STEM_MS,
      );
    } else if (phase === 'type') {
      if (full) {
        setPhase('hold');
      } else {
        timer = setTimeout(() => setCount((c) => c + 1), TYPE_MS);
      }
    } else if (count <= 1) {
      setPhase('hold');
    } else {
      timer = setTimeout(() => setCount((c) => c - 1), DELETE_MS);
    }

    return () => clearTimeout(timer);
  }, [phase, count, loop]);

  const index = Math.min(Math.max(count, 1), STOPS.length) - 1;
  const reveal = STOPS[index];

  return (
    <span
      className={`bai-logo-type ${entered ? 'is-entered' : ''} ${className}`}
      role="img"
      aria-label={alt}
    >
      <img
        src={src}
        alt=""
        aria-hidden="true"
        width={2016}
        height={526}
        draggable={false}
        className="bai-hero__logo"
        style={{
          clipPath: `inset(0 ${((1 - reveal) * 100).toFixed(3)}% 0 0)`,
          // Keep the visible part centred: the revealed run starts at the
          // left edge of the image, so the image has to slide right by half
          // of the hidden width for that run to sit on the hero's axis.
          transform: `translateX(${((1 - reveal) * 50).toFixed(3)}%)`,
        }}
      />
    </span>
  );
}
