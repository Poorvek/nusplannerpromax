import { DndContext, DragOverlay, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import type { Plan } from '@plannermax/domain';
import { GripVertical } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { plans } from '@/lib/plans';
import { cn } from '@/lib/utils';

/** Drag ids are `module:<id>` or `slot:<id>`; drop ids are `sem:<semester id>`. */
export type DragId = `module:${string}` | `slot:${string}`;

/**
 * Wraps the board so modules and elective spaces can be dragged between semesters.
 * Mouse drags start after a few pixels and touch drags after a short press, so a plain tap still opens the module.
 */
export function BoardDnd({ plan, semLabel, onMessage, children }: { plan: Plan; semLabel: (id: string) => string; onMessage: (m: string) => void; children: ReactNode }) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 220, tolerance: 8 },
    }),
  );
  const [active, setActive] = useState<string | null>(null);

  function labelFor(id: string) {
    const [kind, key] = id.split(':') as ['module' | 'slot', string];
    if (kind === 'module') return plan.modules.find((m) => m.id === key)?.code ?? '';
    return plan.slots.find((s) => s.id === key)?.label ?? '';
  }

  async function onDragEnd(e: DragEndEvent) {
    setActive(null);
    const target = e.over?.id ? String(e.over.id).replace(/^sem:/, '') : null;
    if (!target) return;
    const [kind, key] = String(e.active.id).split(':') as ['module' | 'slot', string];
    if (kind === 'module') {
      const m = plan.modules.find((x) => x.id === key);
      if (!m || m.sem === target) return;
      await plans.update(plan.id, `Moved ${m.code}`, (d) => {
        const x = d.modules.find((y) => y.id === key);
        if (!x) return;
        x.sem = target;
        x.placement = 'manual';
        x.placementNote = '';
        x.split = null;
      });
      onMessage(`Moved ${m.code} to ${semLabel(target)}.`);
    } else {
      const s = plan.slots.find((x) => x.id === key);
      if (!s || s.sem === target) return;
      await plans.update(plan.id, `Moved ${s.label}`, (d) => {
        const x = d.slots.find((y) => y.id === key);
        if (x) x.sem = target;
      });
      onMessage(`Moved ${s.label} to ${semLabel(target)}.`);
    }
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e: DragStartEvent) => setActive(String(e.active.id))}
      onDragCancel={() => setActive(null)}
      onDragEnd={(e) => void onDragEnd(e)}
      accessibility={{
        announcements: {
          onDragStart: ({ active: a }) => `Picked up ${labelFor(String(a.id))}.`,
          onDragOver: ({ over }) => (over ? `Over ${semLabel(String(over.id).replace(/^sem:/, ''))}.` : 'Not over a semester.'),
          onDragEnd: ({ over }) => (over ? `Dropped in ${semLabel(String(over.id).replace(/^sem:/, ''))}.` : 'Dropped.'),
          onDragCancel: () => 'Move cancelled.',
        },
      }}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {active && (
          <div className="flex min-h-11 items-center gap-2 rounded-[10px] border border-accent bg-surface px-3 py-2 text-[13px] font-semibold shadow-lg">
            <GripVertical className="size-4 text-muted" aria-hidden />
            {labelFor(active)}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

export function Draggable({ id, disabled, children }: { id: DragId; disabled?: boolean; children: ReactNode }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
    id,
    disabled,
  });
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} role="presentation" tabIndex={-1} className={cn('touch-manipulation', isDragging && 'opacity-40')}>
      {children}
    </div>
  );
}

export function DropSemester({ id, className, children, label }: { id: string; className?: string; children: ReactNode; label: string }) {
  const { setNodeRef, isOver, active } = useDroppable({ id: `sem:${id}` });
  return (
    <section ref={setNodeRef} aria-label={label} className={cn(className, active && 'transition-colors', isOver && 'border-accent! bg-accent-soft!')}>
      {children}
    </section>
  );
}
