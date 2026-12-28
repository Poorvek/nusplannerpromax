import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type KeyboardCoordinateGetter } from '@dnd-kit/core';
import { ArrowDown, ArrowUp, GripVertical, PanelsTopLeft } from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { useMedia } from '@/lib/hooks';
import { cn } from '@/lib/utils';

const labels = {
  safety: 'Backup and installation', dates: 'Upcoming dates', timetable: 'Timetable',
  progress: 'Degree progress', gpa: 'GPA', su: 'S/U allowance',
};
type Id = keyof typeof labels;
const defaults = Object.keys(labels) as Id[];
const grouped: Id[] = ['progress', 'gpa', 'su'];

function readOrder(key: string): Id[] {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(stored)) return [...new Set<Id>([...stored.filter((id) => defaults.includes(id)), ...defaults])];
  } catch { /* Use the default order if browser storage is unavailable. */ }
  return defaults;
}

// Step by the actual row spacing, including when a long label wraps on a phone.
const rowCoordinates: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  if (event.code !== 'ArrowUp' && event.code !== 'ArrowDown') return;
  event.preventDefault();
  const id = context.over?.id ?? context.active?.id;
  const rows = Array.from(context.droppableRects.keys()).sort((a, b) => context.droppableRects.get(a)!.top - context.droppableRects.get(b)!.top);
  if (!id) return;
  const next = rows[rows.indexOf(id) + (event.code === 'ArrowDown' ? 1 : -1)];
  const from = context.droppableRects.get(id);
  const to = next && context.droppableRects.get(next);
  if (from && to) return { x: currentCoordinates.x, y: currentCoordinates.y + to.top - from.top };
};

function Row({ id, index, ids, move }: { id: Id; index: number; ids: Id[]; move: (from: Id, to: Id) => void }) {
  const drag = useDraggable({ id });
  const drop = useDroppable({ id });
  const offset = drag.transform;
  return (
    <li ref={drop.setNodeRef} className={cn('rounded-xl', drop.isOver && 'ring-2 ring-accent')}>
      <div ref={drag.setNodeRef} style={offset ? { transform: 'translateY(' + offset.y + 'px)' } : undefined}
        className={cn('flex items-center rounded-xl border border-line bg-surface text-sm', drag.isDragging && 'relative z-10 shadow-lg')}>
        <button type="button" className="grid size-11 shrink-0 touch-none cursor-grab place-items-center text-muted"
          {...drag.listeners} {...drag.attributes} aria-label={'Drag ' + labels[id]}>
          <GripVertical className="size-4" aria-hidden />
        </button>
        <span className="flex-1">{labels[id]}</span>
        {([-1, 1] as const).map((delta) => {
          const target = ids[index + delta];
          const Icon = delta === -1 ? ArrowUp : ArrowDown;
          return <button type="button" key={delta} disabled={!target} onClick={() => target && move(id, target)}
            className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-canvas disabled:opacity-25"
            aria-label={'Move ' + labels[id] + (delta === -1 ? ' up' : ' down')}>
            <Icon className="size-4" aria-hidden />
          </button>;
        })}
      </div>
    </li>
  );
}

export function HomeLayout({ planId, cards, summary, expanded, toggle }: {
  planId: string; cards: Record<Id, ReactNode>; summary: ReactNode; expanded: boolean; toggle: () => void;
}) {
  const key = 'plannerpromax:home-order:' + planId;
  const [order, setOrder] = useState(() => readOrder(key));
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: rowCoordinates }));
  const desktop = useMedia('(min-width: 768px)');
  const ids = order.filter((id) => cards[id] && !(id === 'dates' && desktop));
  const first = ids.find((id) => grouped.includes(id));
  function save(next: Id[], message: string) {
    setOrder(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setNotice(message);
    } catch { setNotice('Layout changed for this visit only.'); }
  }
  function move(from: Id, to: Id) {
    if (from === to || !ids.includes(from) || !ids.includes(to)) return;
    const next = order.filter((id) => id !== from);
    next.splice(order.indexOf(to), 0, from);
    save(next, labels[from] + ' moved to position ' + (ids.indexOf(to) + 1) + ' in the list.');
  }
  return <>
    <div className="flex flex-col gap-2">
      <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}
        className="glass-menu flex min-h-10 items-center gap-2 self-end rounded-xl px-3 text-[13px] font-medium">
        <PanelsTopLeft className="size-4" aria-hidden />{editing ? 'Done arranging' : 'Arrange cards'}
      </button>
      {editing && <Card className="flex flex-col gap-3 p-4">
        <p className="m-0 text-sm">Today and Next steps stay at the top. Drag a row or use the arrows. Reminders appear when relevant.</p>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
          if (over) move(active.id as Id, over.id as Id);
        }}>
          <ol aria-label="Home card order" className="m-0 flex list-none flex-col gap-1.5 p-0">
            {ids.map((id, index) => <Row key={id} id={id} index={index} ids={ids} move={move} />)}
          </ol>
        </DndContext>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span role="status">{notice}</span>
          <button type="button" className="min-h-10 font-semibold text-accent" onClick={() => save(defaults, 'Default layout restored.')}>Restore default order</button>
        </div>
      </Card>}
    </div>
    {ids.map((id) => <Fragment key={id}>
      {id === first && <button type="button" aria-expanded={expanded} onClick={toggle}
        className="flex min-h-11 items-center gap-1.5 text-sm font-semibold">{summary}</button>}
      {(!grouped.includes(id) || expanded) && cards[id]}
    </Fragment>)}
  </>;
}
