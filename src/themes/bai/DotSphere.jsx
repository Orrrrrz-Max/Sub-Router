import React, { useEffect, useRef } from 'react';

/**
 * Halftone dot sphere — the faint grey globe sitting behind the
 * second narrative block on b.ai. Points are distributed with a
 * Fibonacci lattice so spacing stays even, then faded by depth.
 */
export default function DotSphere({ className = '', dotCount = 1500 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const points = [];
    const N = dotCount;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i += 1) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * golden;
      points.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r });
    }

    let raf = 0;
    let angle = 0;
    let last = 0;
    let visible = true;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      if (!reduce && visible) angle += dt * 0.08;

      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.min(w, h) * 0.45;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        const x = p.x * cos - p.z * sin;
        const z = p.x * sin + p.z * cos;
        const depth = (z + 1) / 2;
        if (depth < 0.06) continue;
        const alpha = 0.015 + Math.pow(depth, 2.3) * 0.38;
        const size = 0.5 + depth * 1.5;
        ctx.fillStyle = `rgba(17, 19, 24, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx + x * R, cy + p.y * R, size, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };

    resize();
    raf = requestAnimationFrame(draw);

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
      },
      { threshold: 0 },
    );
    io.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [dotCount]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
