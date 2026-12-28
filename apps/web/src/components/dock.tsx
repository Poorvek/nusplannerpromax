import { Link } from '@tanstack/react-router';
import { GripVertical } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { edges, position, type Edge } from '@/lib/appearance';
import { DockPreview, type Destination } from './dock-preview';
import { destinations } from './navigation';

export function nearestEdge(x: number, y: number, width: number, height: number): Edge {
  if (height - y <= Math.min(x, width - x)) return 'bottom';
  return x < width / 2 ? 'left' : 'right';
}

export function Dock({ edge }: { edge: Edge }) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const moved = useRef(false);
  const [drag, setDrag] = useState<{ x: number; y: number; target: Edge } | null>(null);
  const [preview, setPreview] = useState<Destination | null>(null);
  const timer = useRef<number | undefined>(undefined);
  function clear() {
    window.clearTimeout(timer.current);
    setPreview(null);
  }
  function show(page: Destination) {
    clear();
    if (!start.current) timer.current = window.setTimeout(() => setPreview(page), 3000);
  }
  function cancel() {
    start.current = null;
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
    {drag && <div aria-hidden className="dock-target" data-edge={drag.target}>Drop {drag.target}</div>}
    <nav aria-label="Main" className="planner-dock" data-edge={edge} data-dragging={!!drag}
      style={drag ? { transform: 'translate(' + drag.x + 'px,' + drag.y + 'px)' } : undefined}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        clear();
        moved.current = false;
        start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        // Keep the original link as the click target until the drag threshold is crossed.
        (e.target as Element).closest('a,button,nav')?.setPointerCapture(e.pointerId);
      }}
      onPointerMove={move}
      onPointerCancel={cancel}
      onLostPointerCapture={(e) => {
        if (e.target === e.currentTarget && start.current?.id === e.pointerId) cancel();
      }}
      onPointerUp={(e) => {
        if (start.current?.id !== e.pointerId) return;
        if (moved.current) position.set(nearestEdge(e.clientX, e.clientY, innerWidth, innerHeight));
        cancel();
      }}
      onClickCapture={(e) => {
        if (moved.current && e.detail) { e.preventDefault(); e.stopPropagation(); }
        clear();
      }}>
      <button type="button" aria-label={'Move dock, currently ' + edge} title="Drag to an edge or click to move"
        onClick={() => position.set(edges[(edges.indexOf(edge) + 1) % edges.length]!)}>
        <GripVertical className="size-5" aria-hidden />
      </button>
      {destinations.map((page) => (
        <Link key={page.to} to={page.to} draggable={false} aria-label={page.label} activeOptions={{ exact: page.to === '/' }}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse' && !e.buttons) show(page); }}
          onPointerLeave={clear} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) show(page); }} onBlur={clear}>
          <page.icon aria-hidden />
          <span>{page.short}</span>
        </Link>
      ))}
      {preview && <DockPreview page={preview} />}
    </nav>
  </>;
}
