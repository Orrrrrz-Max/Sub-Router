import React, { useEffect, useRef, useState } from 'react';

/**
 * b.ai types its wordmark out character by character with a 75ms width
 * transition, deletes it, then types it again. When the brand name ends in
 * ".AI" that suffix stays fixed and only the stem retypes — the exact
 * structure b.ai uses for Block.AI / Bank.AI / Brain.AI.
 */
export default function TypedWordmark({ name = 'B.AI', className = '' }) {
  const match = String(name).match(/(\.?AI)$/i);
  const suffix = match ? match[1] : '';
  const stem = suffix ? name.slice(0, name.length - suffix.length) : name;
  // Only the B.AI-shaped names animate (stem + fixed ".AI"). For an ordinary
  // brand name the loop would keep the hero showing half a word, so render it
  // whole and let the serif carry the identity instead.
  const animated = Boolean(suffix) && stem.length >= 2;

  const [count, setCount] = useState(stem.length);
  const [phase, setPhase] = useState('hold');
  const reduceRef = useRef(false);

  useEffect(() => {
    reduceRef.current =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceRef.current) {
      setCount(stem.length);
      setPhase('hold');
    }
  }, [stem.length]);

  useEffect(() => {
    if (reduceRef.current || !animated) return undefined;

    let timer;
    if (phase === 'hold') {
      timer = setTimeout(() => setPhase('delete'), 1900);
    } else if (phase === 'delete') {
      if (count <= 0) {
        setPhase('type');
      } else {
        timer = setTimeout(() => setCount((c) => c - 1), 55);
      }
    } else if (phase === 'type') {
      if (count >= stem.length) {
        setPhase('hold');
      } else {
        timer = setTimeout(() => setCount((c) => c + 1), 105);
      }
    }
    return () => clearTimeout(timer);
  }, [phase, count, stem.length, animated]);

  const visible = animated ? stem.slice(0, Math.min(count, stem.length)) : stem;

  return (
    <span
      className={`bai-wordmark ${className}`}
      role="img"
      aria-label={name}
    >
      <span aria-hidden="true">{visible}</span>
      {suffix && <span aria-hidden="true">{suffix}</span>}
    </span>
  );
}
