import { BEFORE_NUS, type Issue, type Plan, type Semester, type Slot } from '@plannerpromax/domain';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useUnneededSlots } from '@/lib/unneeded';
import { GuessBadge, IssueBadge, PlacementBadge, resultLabel } from './plan-items';

type Filter = 'all' | 'problems' | 'to-pick' | 'done';
type SortKey = 'sem' | 'code' | 'category';

/** Every course and open space as one sortable, filterable list. Rows stack into cards on phones. */
export function PlanList({
  plan,
  semesters,
  issues,
  onOpen,
  onPick,
}: {
  plan: Plan;
  semesters: Semester[];
  issues: Map<string, Issue[]>;
  onOpen: (id: string) => void;
  onPick: (slot: Slot) => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<SortKey>('sem');
  // Spaces the plan's courses already cover: never "to pick", shown as not needed under All (as on the board).
  const unneeded = useUnneededSlots();
  const pickable = (s: Slot) => s.kind !== 'internship' && !unneeded.has(s.id);
  const semIndex = (id: string | null) => (id ? semesters.findIndex((s) => s.id === id) : 999);
  const label = (id: string | null) => (id === BEFORE_NUS ? 'Before NUS' : id ? (semesters.find((s) => s.id === id)?.label ?? id) : 'No semester');
  const now = semIndex(plan.currentSem);
  // A space in a finished semester still needs the course that was taken, so it counts as to pick, as on Home.
  const past = (s: Slot) => s.sem !== null && semIndex(s.sem) >= 0 && semIndex(s.sem) < now;
  const toPick = (s: Slot) => pickable(s) && !(s.kind === 'exchange' && past(s));
  const gradeDue = (sem: string | null) => !plan.hideGpa && sem !== null && (semIndex(sem) < now || (semIndex(sem) === now && plan.gradesOut));

  const rows = useMemo(() => {
    const mods = plan.modules
      .filter((m) => (filter === 'problems' ? issues.has(m.id) : filter === 'done' ? m.final : filter === 'to-pick' ? false : true))
      .map((m) => ({ kind: 'module' as const, id: m.id, code: m.mappedAs || m.code, title: m.title, sem: m.sem, units: m.units, category: m.category, m }));
    const slots =
      filter === 'all' || filter === 'to-pick'
        ? plan.slots
            .filter((s) => filter === 'all' || toPick(s))
            .map((s) => ({ kind: 'slot' as const, id: s.id, code: '', title: s.label, sem: s.sem, units: s.units, category: s.category, s }))
        : [];
    const all = [...mods, ...slots];
    return all.sort((a, b) =>
      sort === 'code'
        ? (a.code || 'ZZZ').localeCompare(b.code || 'ZZZ')
        : sort === 'category'
          ? a.category.localeCompare(b.category) || semIndex(a.sem) - semIndex(b.sem)
          : semIndex(a.sem) - semIndex(b.sem) || a.code.localeCompare(b.code),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, issues, filter, sort, semesters, unneeded]);

  const filters: [Filter, string, number][] = [
    ['all', 'All', plan.modules.length + plan.slots.length],
    ['problems', 'Problems', issues.size],
    ['to-pick', 'To pick', plan.slots.filter(toPick).length],
    ['done', 'Completed', plan.modules.filter((m) => m.final).length],
  ];

  return (
    <Card className="flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Filter" className="flex flex-wrap gap-1.5">
          {filters.map(([value, text, count]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                'min-h-10 rounded-full border px-3 text-[13px] font-medium md:min-h-8',
                filter === value ? 'border-ink bg-ink text-inverse' : 'border-line-strong bg-surface',
              )}
            >
              {text} <span className={filter === value ? 'text-inverse/70' : 'text-muted'}>{count}</span>
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-[13px] text-muted">
          Sort by
          <select
            className="min-h-10 rounded-[9px] border border-line-strong bg-surface px-2 text-base text-ink md:min-h-8 md:text-[13px]"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
          >
            <option value="sem">Semester</option>
            <option value="code">Code</option>
            <option value="category">Requirement</option>
          </select>
        </label>
      </div>

      <div role="table" aria-label="Courses" className="flex flex-col">
        <div
          role="row"
          className="hidden grid-cols-[110px_minmax(0,1fr)_110px_70px_90px_120px] gap-3 border-b border-line px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-muted md:grid"
        >
          <span role="columnheader">Code</span>
          <span role="columnheader">Title</span>
          <span role="columnheader">Semester</span>
          <span role="columnheader">Units</span>
          <span role="columnheader">Counts as</span>
          <span role="columnheader">Status</span>
        </div>
        {rows.map((r) => (
          <button
            key={r.id}
            role="row"
            type="button"
            data-module={r.kind === 'module' ? r.id : undefined}
            data-sem={r.sem ?? undefined}
            onClick={() => (r.kind === 'module' ? onOpen(r.id) : pickable(r.s) && onPick(r.s))}
            className={cn(
              'grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 border-b border-line px-2 py-2.5 text-left text-[13px] last:border-0 hover:bg-canvas md:grid-cols-[110px_minmax(0,1fr)_110px_70px_90px_120px] md:items-center',
              r.kind === 'slot' && 'text-muted',
            )}
          >
            <span role="cell" className="font-semibold text-ink">
              {r.kind === 'slot' ? (r.s.kind === 'internship' ? 'Internship' : unneeded.has(r.s.id) ? 'Not needed' : past(r.s) ? 'Not filled in' : 'To pick') : r.code}
            </span>
            <span role="cell" className={cn('col-start-1 row-start-2 min-w-0 md:col-start-auto md:row-start-auto', r.kind === 'slot' && unneeded.has(r.s.id) && 'line-through')}>
              {r.title}
            </span>
            <span role="cell" className="col-start-2 row-start-1 text-right text-muted md:col-start-auto md:row-start-auto md:text-left">
              {label(r.sem)}
            </span>
            <span role="cell" className="col-start-2 row-start-2 text-right text-muted md:col-start-auto md:row-start-auto md:text-left">
              {r.units}u
            </span>
            <span role="cell" className="hidden text-muted md:block">
              {r.category}
            </span>
            <span role="cell" className="col-span-2 flex flex-wrap items-center gap-1.5 md:col-span-1">
              {r.kind === 'module' ? (
                <>
                  <IssueBadge issues={issues.get(r.id)} />
                  <PlacementBadge m={r.m} />
                  <GuessBadge m={r.m} />
                  {r.m.winter && <Badge>Winter exchange</Badge>}
                  {resultLabel(r.m, plan.hideGpa) && <Badge>{resultLabel(r.m, plan.hideGpa)}</Badge>}
                  {!r.m.final && !r.m.grade && gradeDue(r.sem) && <Badge tone="accent">No grade yet</Badge>}
                </>
              ) : !pickable(r.s) ? (
                r.s.kind !== 'internship' && <Badge>Covered</Badge>
              ) : past(r.s) ? (
                <Badge>Add what you took</Badge>
              ) : (
                <Badge tone="accent">Pick</Badge>
              )}
            </span>
          </button>
        ))}
        {rows.length === 0 && <p className="m-0 p-3 text-[13px] text-muted">Nothing here.</p>}
      </div>
    </Card>
  );
}
