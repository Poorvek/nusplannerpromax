import { hostNames, mappingAt, type Plan, type PlanModule } from '@plannerpromax/domain';
import { Check, Minus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { fullSemester, nusName, STATUS_LABELS, USUAL_LOAD, type MappingStatus } from './exchange-check';

const fmt = (n: number) => String(Math.round(n * 100) / 100);

export interface UniversitySummary {
  name: string;
  rows: { m: PlanModule; hostCourse: string; status: MappingStatus; units: number; mapped: boolean }[];
  /** Courses and units with a host course that hasn't been rejected. */
  mapped: number;
  units: number;
  approved: number;
}

/** What each university covers of the NUS courses the student wants to clear on this exchange. */
export function compareUniversities(plan: Plan, sem: string, names: readonly string[]): UniversitySummary[] {
  const courses = plan.modules.filter((m) => m.sem === sem && m.exchange);
  return names.map((name) => {
    const rows = courses.map((m) => {
      const at = mappingAt(plan, m, name);
      const status = (at?.mappingStatus || 'draft') as MappingStatus;
      const hostCourse = at ? hostNames(at) : '';
      return { m, hostCourse, status, units: at?.units ?? m.units, mapped: status !== 'rejected' && (Boolean(hostCourse) || status !== 'draft') };
    });
    const ok = rows.filter((r) => r.mapped);
    return {
      name,
      rows,
      mapped: ok.length,
      units: ok.reduce((n, r) => n + r.units, 0),
      approved: ok.filter((r) => r.status === 'approved').reduce((n, r) => n + r.units, 0),
    };
  });
}

/** The shortlist side by side: the same NUS courses under each university, so gaps line up. */
export function CompareUniversities({
  plan,
  sem,
  names,
  countsAs,
  onOpen,
  onChoose,
  onClose,
  className,
}: {
  plan: Plan;
  sem: string;
  names: string[];
  countsAs: (category: string) => string;
  /** Opens one course's mapping at a university. */
  onOpen: (university: string, moduleId: string) => void;
  onChoose: (university: string) => void;
  onClose: () => void;
  className?: string;
}) {
  const list = compareUniversities(plan, sem, names);
  const host = plan.exchangeHosts[sem];
  const most = Math.max(...list.map((u) => u.units));
  const leads = list.filter((u) => u.units === most).length === 1;
  const total = list[0]?.rows.length ?? 0;
  const full = fullSemester(plan, sem);

  return (
    <Card aria-labelledby="compare-title" className={cn('flex flex-col gap-3 p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <CardTitle id="compare-title">Compare universities</CardTitle>
        <Button variant="ghost" onClick={onClose}>
          Back to mappings
        </Button>
      </div>
      {total === 0 ? (
        <p className="m-0 text-[13px] text-muted">Map a course first, then see which universities cover it.</p>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
          {list.map((u) => (
            <li key={u.name} aria-label={u.name} className={cn('flex min-w-0 flex-col gap-2.5 rounded-xl border p-3', u.name === host ? 'border-accent' : 'border-line')}>
              <div className="flex items-start justify-between gap-2">
                <b className="min-w-0 text-[13px] sm:line-clamp-2 sm:min-h-[2lh]">{u.name}</b>
                {leads && u.units > 0 && u.units === most && (
                  <Badge tone="good" className="shrink-0">
                    Most mapped
                  </Badge>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <p className="m-0 text-[13px]">
                  <b>
                    {fmt(u.units)}
                    {full && ` / ${USUAL_LOAD}`}u
                  </b>{' '}
                  <span className="text-muted">
                    · {u.mapped} of {total} mapped
                  </span>
                </p>
                <div aria-hidden className="flex h-1.5 overflow-hidden rounded-full bg-line">
                  <div className="bg-good" style={{ width: `${(u.approved / Math.max(full ? USUAL_LOAD : 1, most)) * 100}%` }} />
                  <div className="bg-accent" style={{ width: `${((u.units - u.approved) / Math.max(full ? USUAL_LOAD : 1, most)) * 100}%` }} />
                </div>
                <p className="m-0 text-xs text-muted">{fmt(u.approved)}u approved</p>
              </div>
              <ul aria-label={`Courses at ${u.name}`} className="m-0 flex list-none flex-col border-t border-line p-0 pt-1">
                {u.rows.map((r) => (
                  <li key={r.m.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(u.name, r.m.id)}
                      className="-mx-1.5 flex min-h-12 w-[calc(100%+12px)] items-center gap-2 rounded-lg px-1.5 py-1 text-left text-[13px] hover:bg-canvas"
                    >
                      {r.mapped ? (
                        <Check className={cn('size-4 shrink-0', r.status === 'approved' ? 'text-good' : 'text-accent')} aria-hidden />
                      ) : r.status === 'rejected' ? (
                        <X className="size-4 shrink-0 text-bad" aria-hidden />
                      ) : (
                        <Minus className="size-4 shrink-0 text-muted" aria-hidden />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">
                          <b>{nusName(r.m)}</b> <span className="text-xs text-muted">{countsAs(r.m.category)}</span>
                        </span>
                        <span className={cn('block truncate text-xs', r.mapped ? 'text-ink' : 'text-muted')}>
                          {r.hostCourse || (r.mapped ? 'No host course yet' : 'Not mapped')}
                          {(r.mapped || r.status === 'rejected') && ` · ${STATUS_LABELS[r.status]}`}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {u.name === host ? (
                <p className="m-0 mt-auto flex min-h-10 items-center justify-center gap-1.5 text-[13px] font-medium text-accent">
                  <Check className="size-4" aria-hidden /> Your pick
                </p>
              ) : (
                <Button className="mt-auto" onClick={() => onChoose(u.name)} aria-label={`Choose ${u.name}`}>
                  Choose
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
