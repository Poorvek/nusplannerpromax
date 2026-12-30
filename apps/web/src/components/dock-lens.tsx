import { useRouterState } from '@tanstack/react-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { dockPages } from './navigation';

type Point = { x: number; y: number };

/** How long the glass stays up after a tap, so it is seen crossing the dock. */
const LINGER = 240;
const media = (query: string) => window.matchMedia?.(query).matches ?? false;
const active = (nav: HTMLElement) => nav.querySelector<HTMLElement>(':scope > a.active');

/**
 * The glass bubble that carries the highlight from one tab to the next. It only exists while moving: at rest the active
 * tab's own background shows. The page is seen through a hole cut in the dock, and a second set of icons inside the
 * bubble is drawn larger, as Safari cannot bend what is behind an element.
 */
export function useDockLens(nav: RefObject<HTMLElement | null>) {
  const [on, setOn] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const copies = useRef<HTMLDivElement>(null);
  const last = useRef<HTMLElement | null>(null);
  const m = useRef({ x: 0, y: 0, w: 0, h: 0, vx: 0, vy: 0, lift: 0, until: 0, running: false, finger: null as Point | null, to: null as HTMLElement | null });

  const start = useCallback((from: HTMLElement) => {
    if (m.current.running) return;
    const { offsetLeft, offsetTop, offsetWidth: w, offsetHeight: h } = from;
    Object.assign(m.current, { x: offsetLeft + w / 2, y: offsetTop + h / 2, w, h, vx: 0, vy: 0, lift: 0, running: true });
    setOn(true);
  }, []);

  /** Follows a finger. */
  const hold = useCallback(
    (clientX: number, clientY: number, pressed: HTMLElement) => {
      const el = nav.current!;
      const box = el.getBoundingClientRect();
      m.current.finger = { x: clientX - box.left - el.clientLeft, y: clientY - box.top - el.clientTop };
      start(active(el) ?? pressed);
    },
    [nav, start],
  );
  /** Lets go, to settle on a tab. */
  const settle = useCallback((to: HTMLElement | null) => {
    if (!m.current.finger) return;
    Object.assign(m.current, { finger: null, to, until: performance.now() + LINGER });
  }, []);

  // Another page opened, from here or anywhere else in the app.
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    const from = last.current;
    const to = nav.current && active(nav.current);
    last.current = to;
    if (!to || from === to) return;
    m.current.to = to;
    if (!from?.offsetWidth || media('(prefers-reduced-motion: reduce)') || !canGlass()) return;
    m.current.until = performance.now() + LINGER;
    start(from);
  }, [path, nav, start]);

  useLayoutEffect(() => {
    const el = nav.current;
    if (!on || !el) return;
    const s = m.current;
    const still = media('(prefers-reduced-motion: reduce)');
    const links = [...el.querySelectorAll<HTMLElement>(':scope > a')];
    let frame = 0;
    let then = performance.now();

    function draw() {
      const { x, y, lift } = s;
      const stretch = (v: number) => Math.min(24, Math.abs(v) * 0.027) * lift;
      const w = s.w + lift * 24 + stretch(s.vx) - stretch(s.vy) * 0.3;
      const h = s.h + lift * 16 + stretch(s.vy) - stretch(s.vx) * 0.3;
      const [left, top] = [x - w / 2, y - h / 2];
      const r = Math.min(w, h) / 2;
      const style = lens.current!.style;
      style.width = `${w}px`;
      style.height = `${h}px`;
      style.transform = `translate(${left}px, ${top}px)`;
      style.setProperty('--lift', lift.toFixed(3));
      // As round as a tab at rest, and a full pill once up.
      const radius = Math.min(r, parseFloat(getComputedStyle(links[0]!).borderTopLeftRadius || '0') * (1 - lift) + r * lift);
      style.borderRadius = `${radius}px`;

      const icons = copies.current!;
      icons.style.transformOrigin = `${x}px ${y}px`;
      icons.style.transform = `translate(${-left}px, ${-top}px) scale(${1 + 0.18 * lift})`;
      links.forEach((link, i) => {
        const copy = icons.children[i] as HTMLElement;
        copy.style.left = `${link.offsetLeft}px`;
        copy.style.top = `${link.offsetTop}px`;
        copy.style.width = `${link.offsetWidth}px`;
        copy.style.height = `${link.offsetHeight}px`;
        link.style.clipPath = hole(left - link.offsetLeft, top - link.offsetTop, w, h, radius);
      });
      // The surface also covers the dock's 1px border, so it starts that much earlier.
      surface.current!.style.clipPath = hole(left + 1, top + 1, w, h, radius);
    }

    function step(now: number) {
      const to = s.to?.isConnected ? s.to : active(el!);
      const near = s.finger ? closest(links, s.finger) : to;
      if (!near) return setOn(false);
      const [first, final] = [links[0]!, links.at(-1)!];
      const target = s.finger
        ? {
            x: Math.max(first.offsetLeft + first.offsetWidth / 2, Math.min(final.offsetLeft + final.offsetWidth / 2, s.finger.x)),
            y: Math.max(first.offsetTop + first.offsetHeight / 2, Math.min(final.offsetTop + final.offsetHeight / 2, s.finger.y)),
          }
        : { x: near.offsetLeft + near.offsetWidth / 2, y: near.offsetTop + near.offsetHeight / 2 };
      const up = s.finger !== null || now < s.until;
      const [pull, drag] = s.finger ? [1400, 62] : [420, 29];
      // Small fixed steps, so it moves the same on 60 and 120 Hz screens.
      let left = Math.min(0.05, (now - then) / 1000);
      then = now;
      for (; left > 0; left -= 0.004) {
        const dt = Math.min(0.004, left);
        s.vx += (pull * (target.x - s.x) - drag * s.vx) * dt;
        s.vy += (pull * (target.y - s.y) - drag * s.vy) * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.lift += ((up ? 1 : 0) - s.lift) * 12 * dt;
        s.w += (near.offsetWidth - s.w) * 14 * dt;
        s.h += (near.offsetHeight - s.h) * 14 * dt;
      }
      if (still) Object.assign(s, { ...target, vx: 0, vy: 0, w: near.offsetWidth, h: near.offsetHeight, lift: up && s.finger ? 1 : 0 });
      if (!up && s.lift < 0.015 && Math.hypot(target.x - s.x, target.y - s.y) < 0.4 && Math.hypot(s.vx, s.vy) < 6) return setOn(false);
      draw();
      frame = requestAnimationFrame(step);
    }
    draw();
    frame = requestAnimationFrame(step);
    const behind = surface.current;
    return () => {
      cancelAnimationFrame(frame);
      s.running = false;
      s.finger = null;
      if (behind) behind.style.clipPath = '';
      links.forEach((link) => (link.style.clipPath = ''));
    };
  }, [on, nav]);

  return {
    hold,
    settle,
    gliding: on,
    glass: (
      <>
        <div ref={surface} aria-hidden className="dock-surface" />
        {on && (
          <div ref={lens} aria-hidden className="dock-lens">
            <div ref={copies} className="absolute inset-0">
              {dockPages.map((page) => (
                <a key={page.to}>
                  <page.icon />
                  <span>{page.short}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </>
    ),
  };
}

/** See-through glass is off for students who ask for solid surfaces or high contrast. */
export const canGlass = () => !media('(prefers-reduced-transparency: reduce)') && !media('(forced-colors: active)');

/** The tab under a point, or the nearest one. */
export function closest(links: HTMLElement[], { x, y }: Point): HTMLElement | null {
  const away = (l: HTMLElement) => Math.hypot(l.offsetLeft + l.offsetWidth / 2 - x, l.offsetTop + l.offsetHeight / 2 - y);
  return links.reduce<HTMLElement | null>((best, l) => (best && away(best) <= away(l) ? best : l), null);
}

/** Everything except a rounded box, as a clip-path. */
function hole(x: number, y: number, w: number, h: number, r: number): string {
  const n = (v: number) => v.toFixed(2);
  const arc = (dx: number, dy: number) => `a${n(r)} ${n(r)} 0 0 1 ${n(dx)} ${n(dy)}`;
  return `path(evenodd, "M-60 -60H2000V2000H-60Z M${n(x + r)} ${n(y)}h${n(w - 2 * r)}${arc(r, r)}v${n(h - 2 * r)}${arc(-r, r)}h${n(2 * r - w)}${arc(-r, -r)}v${n(2 * r - h)}${arc(r, -r)}Z")`;
}
