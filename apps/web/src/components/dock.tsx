import { Link } from '@tanstack/react-router';
import { GripVertical } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useMedia } from '@/lib/hooks';
import { isHover } from '@/lib/hover';
import { useTourOpen } from '@/features/tour/tour-store';
import { canGlass, closest, useDockLens } from './dock-lens';
import { useDockVisibility } from './use-dock-visibility';
import { dockMode, dockLock, edges, position, type Edge } from '@/lib/appearance';
import { DockPreview, type Destination } from './dock-preview';
import { dockPages } from './navigation';

export function nearestEdge(x: number, y: number, width: number, height: number): Edge {
  if (y < Math.min(x, width - x, height - y)) return 'top';
  if (height - y <= Math.min(x, width - x)) return 'bottom';
  return x < width / 2 ? 'left' : 'right';
}

/** True while scrolling down the page. Scrolling up, or reaching the top, brings the full dock back. */
function useScrolledDown(on: boolean) {
  const [down, setDown] = useState(false);
  useEffect(() => {
    if (!on) return setDown(false);
    // Kept within the page, so iPhones bouncing at either end don't count as a change of direction.
    const at = () => Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight));
    let from = at();
    const scroll = () => {
      const y = at();
      if (y < 24) setDown(false);
      else if (Math.abs(y - from) < 10) return;
      else setDown(y > from);
      from = y;
    };
    window.addEventListener('scroll', scroll, { passive: true });
    return () => window.removeEventListener('scroll', scroll);
  }, [on]);
  return down;
}

export function Dock({ edge }: { edge: Edge }) {
  // Phones keep the dock at the bottom and always on screen, like a tab bar.
  const wide = useMedia('(min-width: 768px)');
  const locked = dockLock.useValue() === 'locked' || !wide;
  const touring = useTourOpen();
  const small = useScrolledDown(!wide && !touring);
  const visibility = useDockVisibility(edge, dockMode.useValue() === 'auto' && wide && !touring);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const moved = useRef(false);
  const nav = useRef<HTMLElement>(null);
  const lens = useDockLens(nav);
  /** A finger sliding along a phone's dock to pick a tab. */
  const slide = useRef<{ id: number; x: number; y: number; pressed: HTMLElement } | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number; target: Edge } | null>(null);
  const [preview, setPreview] = useState<Destination | null>(null);
  const timer = useRef<number | undefined>(undefined);
  function clear() {
    window.clearTimeout(timer.current);
    setPreview(null);
  }
  function show(page: Destination) {
    clear();
    if (!start.current) timer.current = window.setTimeout(() => setPreview(page), 1000);
  }
  function cancel() {
    start.current = null;
    slide.current = null;
    lens.settle(null);
    setDrag(null);
    clear();
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) { if (e.key === 'Escape') cancel(); }
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', cancel);
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', cancel);
    };
  }, []);
  function move(e: PointerEvent<HTMLElement>) {
    if (slide.current?.id === e.pointerId) {
      if (!moved.current && Math.hypot(e.clientX - slide.current.x, e.clientY - slide.current.y) < 6) return;
      if (!moved.current) e.currentTarget.setPointerCapture(e.pointerId);
      moved.current = true;
      lens.hold(e.clientX, e.clientY, slide.current.pressed);
      return;
    }
    const origin = start.current;
    if (!origin || origin.id !== e.pointerId) return;
    const x = e.clientX - origin.x;
    const y = e.clientY - origin.y;
    if (!moved.current && Math.hypot(x, y) < 6) return;
    if (!moved.current) e.currentTarget.setPointerCapture(e.pointerId);
    moved.current = true;
    setDrag({ x, y, target: nearestEdge(e.clientX, e.clientY, innerWidth, innerHeight) });
  }
  return <>
    <svg aria-hidden width="0" height="0" className="absolute pointer-events-none">
      <filter id="dock-glass" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".024" numOctaves="1" result="ripple" />
        <feDisplacementMap in="SourceGraphic" in2="ripple" scale="14" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
    {visibility.asleep && <button type="button" className="dock-reveal" data-edge={edge}
      aria-label="Show dock" onPointerEnter={(e) => { if (isHover(e)) visibility.wake(); }}
      onClick={visibility.wake} />}
    {drag && <div aria-hidden className="dock-target" data-edge={drag.target}>Drop {drag.target}</div>}
    <nav ref={nav} aria-label="Main" className="planner-dock" data-gliding={lens.gliding} data-edge={edge} data-dragging={!!drag}
      data-asleep={visibility.asleep} data-locked={locked} data-small={small}
      onPointerEnter={(e) => { if (isHover(e)) visibility.over(true); }}
      onPointerLeave={() => visibility.over(false)}
      onFocus={(e) => visibility.focus(e.target.matches(':focus-visible'))}
      onKeyDown={() => visibility.focus(true)}
      onBlur={() => visibility.focus(false)}
      style={drag ? { transform: 'translate(' + drag.x + 'px,' + drag.y + 'px)' } : undefined}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        clear();
        visibility.press();
        moved.current = false;
        const pressed = (e.target as Element).closest<HTMLElement>('a');
        if (!wide && pressed && canGlass()) {
          slide.current = { id: e.pointerId, x: e.clientX, y: e.clientY, pressed };
          lens.hold(e.clientX, e.clientY, pressed);
        }
        if (locked) return;
        start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        // Keep the original link as the click target until the drag threshold is crossed.
        (e.target as Element).closest('a,button,nav')?.setPointerCapture(e.pointerId);
      }}
      onPointerMove={move}
      onPointerCancel={cancel}
      onLostPointerCapture={(e) => {
        if (e.target === e.currentTarget && (start.current ?? slide.current)?.id === e.pointerId) cancel();
      }}
      onPointerUp={(e) => {
        if (slide.current?.id === e.pointerId) {
          const box = e.currentTarget.getBoundingClientRect();
          const links = [...e.currentTarget.querySelectorAll<HTMLElement>(':scope > a')];
          const to = moved.current ? closest(links, { x: e.clientX - box.left, y: e.clientY - box.top }) : slide.current.pressed;
          slide.current = null;
          lens.settle(to);
          // Safari takes a tap that makes the bubble appear for a hover, and sends no click. So the tab is opened here,
          // and the browser's own click, where there is one, is ignored.
          if (moved.current || e.pointerType !== 'mouse') {
            moved.current = true;
            window.setTimeout(() => (moved.current = false), 400);
            to?.click();
          }
          return;
        }
        if (start.current?.id !== e.pointerId) return;
        if (moved.current) position.set(nearestEdge(e.clientX, e.clientY, innerWidth, innerHeight));
        cancel();
      }}
      onClickCapture={(e) => {
        if (moved.current && e.detail) { e.preventDefault(); e.stopPropagation(); }
        clear();
      }}>
      {lens.glass}
      {!locked && <button type="button" aria-label={'Move dock, currently ' + edge} title="Drag to an edge or click to move"
        onClick={() => position.set(edges[(edges.indexOf(edge) + 1) % edges.length]!)}>
        <GripVertical className="size-5" aria-hidden />
      </button>}
      {dockPages.map((page) => (
        <Link key={page.to} to={page.to} draggable={false} aria-label={page.label} activeOptions={{ exact: page.to === '/' }}
          onPointerEnter={(e) => { if (isHover(e) && !e.buttons) show(page); }}
          onPointerLeave={clear} onFocus={(e) => { if (!window.matchMedia?.('(hover: none)').matches && e.currentTarget.matches(':focus-visible')) show(page); }} onBlur={clear}>
          <page.icon aria-hidden />
          <span>{page.short}</span>
        </Link>
      ))}
      {!visibility.asleep && preview && <DockPreview page={preview} />}
    </nav>
  </>;
}
