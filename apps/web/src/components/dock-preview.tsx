import { requirementProgress } from '@plannerpromax/curriculum';
import { semesterLoad, unitBreakdown } from '@plannerpromax/domain';
import { nextKeyDate, shortDate } from '@/features/explore/key-dates';
import { BreakdownBar } from '@/features/overview/unit-breakdown';
import { useCurriculum } from '@/lib/curriculum';
import { usePlan } from '@/lib/plan-context';
import type { dockPages } from './navigation';

export type Destination = typeof dockPages[number];

// Render read-only excerpts so hovering never mounts another route or records a visit.
export function DockPreview({ page }: { page: Destination }) {
  const { plan, semesters } = usePlan();
  const curriculum = useCurriculum();
  const current = semesters.find((s) => s.id === plan.currentSem);
  const courses = plan.modules.filter((m) => m.sem === plan.currentSem);
  const Icon = page.icon;
  function contents() {
    switch (page.to) {
      case '/':
        return <>
          <b>{current?.label} · {semesterLoad(plan, plan.currentSem)}u</b>
          <span>{courses.map((m) => m.code).slice(0, 4).join(' · ') || 'No courses scheduled'}</span>
        </>;
      case '/plan':
        return <div className="grid grid-cols-2 gap-2">
          {semesters.filter((s) => s.year === current?.year && s.type !== 3).map((s) => (
            <div key={s.id} className="flex flex-col gap-1 rounded-lg bg-accent-soft p-2">
              <b>{s.label}</b>
              {plan.modules.filter((m) => m.sem === s.id).slice(0, 2).map((m) => <span key={m.id}>{m.code}</span>)}
              <span>{semesterLoad(plan, s.id)}u</span>
            </div>
          ))}
        </div>;
      case '/requirements': {
        const req = curriculum.status === 'ready' ? requirementProgress(curriculum.data, plan) : null;
        const target = req?.total.target ?? plan.combination?.totalUnits ?? null;
        const units = unitBreakdown(plan, semesters, target, new Set(req?.unneeded));
        return <>
          <b>{req?.degree.programmeName ?? plan.name}</b>
          {target && <BreakdownBar target={target} values={units} />}
          <span>{units.done}{target ? ' of ' + target : ''}u done · {units.toPick}u to pick</span>
        </>;
      }
      case '/exchange':
        return <>
          <b>{plan.exchangeSems.map((id) => plan.exchangeHosts[id] || id).join(' · ') || 'No exchange planned'}</b>
          <span>{plan.internships.length ? plan.internships.map((i) => i.name).join(' · ') : 'No internships planned'}</span>
        </>;
      case '/settings':
        return <span>Appearance, backups and feedback</span>;
      case '/explore': {
        const next = nextKeyDate(plan, semesters, new Date());
        return next ? <><b>{shortDate(next.date)}</b><span>{next.title}</span></> : <span>Key dates and what-if scenarios</span>;
      }
    }
  }
  return <div className="dock-preview" role="tooltip">
    <div className="flex items-center gap-2 text-sm font-semibold text-accent"><Icon className="size-4" aria-hidden />{page.label}</div>
    {contents()}
  </div>;
}
