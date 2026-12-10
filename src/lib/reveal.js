import { useEffect } from 'react';

/* Scroll-reveal for marketing pages.
   Elements marked `data-reveal` inside `rootRef` get `is-in` once they enter
   the viewport (one-shot). The root only receives `reveal-ready` after this
   effect runs, so without JS - or before hydration - nothing is hidden.
   Stagger with an inline `--reveal-delay` custom property. */
export function useReveal(rootRef, deps = []) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const items = Array.from(root.querySelectorAll('[data-reveal]'));
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduce || typeof IntersectionObserver === 'undefined') {
      items.forEach((el) => el.classList.add('is-in'));
      return undefined;
    }

    root.classList.add('reveal-ready');
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    items.forEach((el) => {
      if (!el.classList.contains('is-in')) io.observe(el);
    });

    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export default useReveal;
