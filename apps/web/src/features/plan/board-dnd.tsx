import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { placeCourse, type Plan } from '@plannerpromax/domain';
import { GripVertical } from 'lucide-react';
import { useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { plans } from '@/lib/plans';
import { cn } from '@/lib/utils';

/** Drag ids are `module:<id>` or `slot:<id>`; drop ids are `sem:<semester id>`. */
export type DragId = `module:${string}` | `slot:${string}`;

/** Mouse and pen drags start from anywhere on a row; touch uses a press-and-hold instead so scrolling still works. */
class MouseOrPenSensor extends PointerSensor {
  static override activators = [
    {
      eventName: 'onPointerDown' as const,
      handler: ({ nativeEvent: e }: ReactPointerEvent) => e.isPrimary && e.button === 0 && e.pointerType !== 'touch',
    },
  ];
}

/** Set when a drag ends, so the click that follows does not open the module. */
let lastDragEnd = 0;
export const justDragged = () => Date.now() - lastDragEnd < 300;

/**
 * Wraps the board so modules and elective spaces can be dragged between semesters.
 * Mouse drags start after a few pixels and touch drags after a short press, so a plain tap still opens the module.
 */
export function BoardDnd({ plan, semLabel, onMessage, children }: { plan: Plan; semLabel: (id: string) => string; onMessage: (m: string) => void; children: ReactNode }) {
  const sensors = useSensors(
    useSensor(MouseOrPenSensor, { activationConstraint: { distance: 5 } }),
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
    lastDragEnd = Date.now();
    const target = e.over?.id ? String(e.over.id).replace(/^sem:/, '') : null;
    if (!target) return;
    const [kind, key] = String(e.active.id).split(':') as ['module' | 'slot', string];
    if (kind === 'module') {
      const m = plan.modules.find((x) => x.id === key);
      if (!m || m.sem === target) return;
      if (plan.modules.some((x) => x.id !== m.id && x.code === m.code && x.sem === target)) return onMessage(`${m.code} is already in ${semLabel(target)}.`);
      await plans.update(plan.id, `Moved ${m.code}`, (d) => {
        const x = d.modules.find((y) => y.id === key);
        if (!x) return;
        placeCourse(x, target, d.exchangeSems, d.exchangeHosts);
        delete x.assumed;
      });
      onMessage(`Moved ${m.code} to ${semLabel(target)}.`);
    } else {
      const s = plan.slots.find((x) => x.id === key);
      if (!s || s.sem === target) return;
      await plans.update(plan.id, `Moved ${s.label}`, (d) => {
        const x = d.slots.find((y) => y.id === key);
        if (!x) return;
        // The internship's details (grade, company) live by semester, so they move with its space.
        const last = !d.slots.some((o) => o !== x && o.kind === 'internship' && o.sem === x.sem);
        if (x.kind === 'internship' && last) for (const i of d.internships) if (i.sem === x.sem) i.sem = target;
        x.sem = target;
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
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      role="presentation"
      tabIndex={-1}
      title="Drag to another semester"
      className={cn('group/drag relative cursor-grab touch-manipulation select-none active:cursor-grabbing', isDragging && 'opacity-40')}
    >
      <GripVertical
        aria-hidden
        className="pointer-events-none absolute -left-3 top-1/2 hidden size-3.5 -translate-y-1/2 text-muted opacity-0 transition-opacity group-hover/drag:opacity-100 md:block"
      />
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
