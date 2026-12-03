import React, { useEffect, useRef } from 'react';
import { LAND_MASK, MASK_W, MASK_H, LAT_TOP, LAT_BOT } from './landMask';

// Hub pairs, in [lon, lat]. Purely decorative, echoing b.ai's trade routes.
const ARCS = [
  [[-74, 40.7], [2.35, 48.85]],
  [[2.35, 48.85], [103.8, 1.35]],
  [[103.8, 1.35], [-0.13, 51.5]],
  [[-0.13, 51.5], [-122.4, 37.8]],
  [[-122.4, 37.8], [-74, 40.7]],
  [[2.35, 48.85], [37.6, 55.75]],
  [[103.8, 1.35], [139.7, 35.7]],
  [[-74, 40.7], [-46.6, -23.5]],
  [[37.6, 55.75], [103.8, 1.35]],
  [[-0.13, 51.5], [-46.6, -23.5]],
];

/**
 * Dotted world map — continents rasterised from Natural Earth 110m into a
 * character mask at build time, plus a handful of great-circle-ish arcs
 * that fade in and out on a loop.
 */
export default function DotMap({ className = '' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');

    let raf = 0;
    let w = 0;
    let h = 0;
    let start = 0;
    let visible = true;

    const project = (lon, lat) => [
      ((lon + 180) / 360) * w,
      ((LAT_TOP - lat) / (LAT_TOP - LAT_BOT)) * h,
    ];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now) => {
      if (!start) start = now;
      const t = (now - start) / 1000;

      ctx.clearRect(0, 0, w, h);

      /* continents */
      const stepX = w / MASK_W;
      const stepY = h / MASK_H;
      const radius = Math.max(0.55, Math.min(stepX, stepY) * 0.34);
      ctx.fillStyle = 'rgba(17, 19, 24, 0.18)';
      for (let r = 0; r < MASK_H; r += 1) {
        const row = LAND_MASK[r];
        for (let c = 0; c < MASK_W; c += 1) {
          if (row[c] !== '#') continue;
          ctx.beginPath();
          ctx.arc(c * stepX + stepX / 2, r * stepY + stepY / 2, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      /* arcs */
      if (!visible) {
        raf = requestAnimationFrame(draw);
        return;
      }
      ARCS.forEach((pair, index) => {
        const [x1, y1] = project(pair[0][0], pair[0][1]);
        const [x2, y2] = project(pair[1][0], pair[1][1]);
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2 - Math.abs(x2 - x1) * 0.28 - 18;
        const phase = (t * 0.22 + index * 0.17) % 1;
        const head = Math.min(1, phase * 1.6);
        const tail = Math.max(0, phase * 1.6 - 0.55);

        ctx.save();
        ctx.strokeStyle = 'rgba(17, 19, 24, 0.38)';
        ctx.lineWidth = 0.9;
        ctx.setLineDash([2.2, 2.6]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(mx, my, x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);

        // travelling head
        const p = head;
        const px = (1 - p) * (1 - p) * x1 + 2 * (1 - p) * p * mx + p * p * x2;
        const py = (1 - p) * (1 - p) * y1 + 2 * (1 - p) * p * my + p * p * y2;
        if (head > tail) {
          ctx.fillStyle = 'rgba(17, 19, 24, 0.85)';
          ctx.beginPath();
          ctx.arc(px, py, 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });

      raf = requestAnimationFrame(draw);
    };

    resize();
    raf = requestAnimationFrame(draw);

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 });
    io.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
