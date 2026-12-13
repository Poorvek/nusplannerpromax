import { useCallback, useEffect, useRef, useState } from 'react';
import { formatGpa } from '@/lib/utils';
import { easeOutCubic } from './gpa-chart-math';

export const prefersReducedMotion = () => typeof window === 'undefined' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Turns true once the element scrolls into view, and stays true. Immediately true without motion or IntersectionObserver. */
export function useRevealOnce(): [(el: Element | null) => void, boolean] {
  const [revealed, setRevealed] = useState(() => prefersReducedMotion() || typeof IntersectionObserver === 'undefined');
  const observer = useRef<IntersectionObserver | null>(null);
  const ref = useCallback(
    (el: Element | null) => {
      observer.current?.disconnect();
      observer.current = null;
      if (!el || revealed) return;
      observer.current = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setRevealed(true);
            observer.current?.disconnect();
          }
        },
        { threshold: 0.35 },
      );
      observer.current.observe(el);
    },
    [revealed],
  );
  useEffect(() => () => observer.current?.disconnect(), []);
  return [ref, revealed];
}

/** A GPA that counts up from 0 once `play` is true. */
export function CountUp({ value, play, duration = 800 }: { value: number | null; play: boolean; duration?: number }) {
  const instant = prefersReducedMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!play || value === null || instant) return;
    const start = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      setShown(value * easeOutCubic(t));
      if (t < 1) raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [play, value, duration, instant]);
  if (value === null || instant) return <>{formatGpa(value)}</>;
  return <span className="tabular-nums">{formatGpa(play ? shown : 0)}</span>;
}
