import { placeCourse, type Plan, type PlanModule } from '@plannerpromax/domain';
import * as Popover from '@radix-ui/react-popover';
import { MoreHorizontal } from 'lucide-react';
import { useRef, useState } from 'react';
import { savePlan, toast } from '@/components/toaster';
import { SemesterPicker } from '@/components/ui/pickers';
import { usePlan } from '@/lib/plan-context';

export function CourseActions({ course, onReplace }: { course: PlanModule; onReplace: () => void }) {
  const { plan, semesters } = usePlan();
  const [mode, setMode] = useState<'menu' | 'move' | 'remove' | null>(null);
  const replacing = useRef(false);
  const { code, sem, id } = course;
  const hidden = plan.timetable[sem]?.hidden?.includes(code);
  const item = 'flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-canvas';
  const commit = async (label: string, edit: (draft: Plan) => void) => {
    setMode(null);
    if (await savePlan(plan.id, label, edit)) toast(label);
  };
  return (
    <Popover.Root open={!!mode} onOpenChange={(open) => setMode(open ? 'menu' : null)}>
      <Popover.Trigger type="button" aria-label={'Actions for ' + code}
        onPointerDown={(e) => e.stopPropagation()}
        className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink sm:size-9">
        <MoreHorizontal className="size-4" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={4} collisionPadding={12} aria-label={code + ' actions'}
          onPointerDown={(e) => e.stopPropagation()}
          onCloseAutoFocus={(event) => {
            if (replacing.current) {
              event.preventDefault();
              replacing.current = false;
              onReplace();
            }
          }}
          className="course-actions z-[60] flex max-h-[var(--radix-popover-content-available-height)] w-72 max-w-[calc(100vw-24px)] flex-col overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-lg">
          {mode === 'menu' && <>
            {!course.split && <button autoFocus type="button" className={item} onClick={() => setMode('move')}>Move to semester</button>}
            <button type="button" className={item} onClick={() => { replacing.current = true; setMode(null); }}>Replace course</button>
            {!course.exchange && !course.split && (
              <button type="button" className={item} onClick={() => void commit((hidden ? 'Showed ' : 'Hid ') + code + ' on timetable', (draft) => {
                const entry = (draft.timetable[sem] ??= { modules: {} });
                const rest = (entry.hidden ?? []).filter((c) => c !== code);
                entry.hidden = hidden ? rest : [...rest, code];
              })}>{hidden ? 'Show on timetable' : 'Hide from timetable'}</button>
            )}
            <button type="button" className={item + ' text-bad'} onClick={() => setMode('remove')}>Remove from plan…</button>
          </>}
          {mode === 'move' && <>
            <b className="mb-2 text-sm">Move {code}</b>
            <SemesterPicker label={'Move ' + code} semesters={semesters} value={sem} onChange={(dest) => {
              if (dest === sem) return setMode(null);
              void commit('Moved ' + code + ' to ' + dest, (draft) => {
                const target = draft.modules.find((m) => m.id === id);
                if (!target) throw new Error('Course no longer in plan.');
                placeCourse(target, dest, draft.exchangeSems, draft.exchangeHosts);
                delete target.assumed;
              });
            }} />
          </>}
          {mode === 'remove' && <>
            <p className="m-0 px-3 py-2 text-sm">Remove <b>{code}</b> and its grades from your plan?</p>
            <button type="button" className={item + ' text-bad'} onClick={() => void commit('Removed ' + code, (draft) => {
              draft.modules = draft.modules.filter((m) => m.id !== id);
            })}>Remove {code}</button>
          </>}
          {mode && mode !== 'menu' && <button type="button" autoFocus className={item} onClick={() => setMode('menu')}>Back</button>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
