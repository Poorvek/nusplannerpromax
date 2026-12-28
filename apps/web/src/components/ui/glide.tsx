import { useLayoutEffect, useRef } from 'react';

/** Measure both controls after layout so scrolling and translated labels need no fixed offsets. */
export function useGlide(value: string | null | undefined) {
  const marker = useRef<HTMLSpanElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const line = marker.current;
    const from = previous.current;
    const to = line?.parentElement ?? null;
    previous.current = to;
    if (!line?.animate || !from?.isConnected || !to || from === to ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    if (!b.width || !a.width) return;
    const animation = line.animate([
      { transform: `translate(${a.left - b.left}px, ${a.bottom - b.bottom}px) scaleX(${a.width / b.width})` },
      { transform: 'none' },
    ], { duration: 180, easing: 'cubic-bezier(.22,.7,.2,1)' });
    return () => animation.cancel();
  }, [value]);
  return <span ref={marker} aria-hidden className="pointer-events-none absolute inset-x-1 bottom-0 h-0.5 origin-left rounded-full bg-accent" />;
}
