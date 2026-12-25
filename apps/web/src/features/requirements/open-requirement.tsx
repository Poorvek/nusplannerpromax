import { courseInfo, type CurriculumData } from '@plannerpromax/curriculum';
import { isFailed, newModule, type Plan, type Slot } from '@plannerpromax/domain';
import type { ModuleSummary } from '@plannerpromax/nusmods';
import { ChevronDown, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { savePlan } from '@/components/toaster';
import { Button } from '@/components/ui/button';
import { filterModules, type CategoryFilter } from '@/features/plan/course-filter';
import { cn, newId } from '@/lib/utils';

/** A requirement that still needs courses, with what is needed to offer some. */
export interface OpenRequirement {
  key: string;
  name: string;
  /** Empty spaces in the plan for it, earliest first. */
  spaces: Slot[];
  filters: CategoryFilter[];
  category: string;
  showAll: () => void;
  pickFor: (slot: Slot) => void;
}

interface Context {
  plan: Plan;
  data: CurriculumData | null;
  list: readonly ModuleSummary[] | null;
  year: number;
  /** Where a course goes when no space is waiting for it. */
  fallbackSem: string;
}

/** Shown at first; the rest are behind "Show all". */
const SHOWN = 5;

/** One expandable row: the requirement, then its suggestions and courses that count. */
export function OpenRequirementRow({ req, ctx, aside, defaultOpen = false }: { req: OpenRequirement; ctx: Context; aside: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 items-center gap-2 rounded-[10px] px-2 text-left text-[13px] hover:bg-canvas"
      >
        <span className="min-w-0 flex-1 font-medium">{req.name}</span>
        <span className="shrink-0 text-muted">{aside}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && <RequirementOptions req={req} ctx={ctx} />}
    </div>
  );
}

function RequirementOptions({ req, ctx }: { req: OpenRequirement; ctx: Context }) {
  const { plan, data, list, year, fallbackSem } = ctx;
  const inPlan = new Set(plan.modules.filter((m) => !isFailed(m)).map((m) => m.code));
  const suggested = req.spaces.filter((s) => s.suggest && !inPlan.has(s.suggest.code));
  const offered = new Set([...inPlan, ...suggested.map((s) => s.suggest!.code)]);
  const seen = new Set<string>();
  const all = list
    ? req.filters
        .flatMap((f) => filterModules(list, f, '', offered, 10_000))
        .filter((m) => !seen.has(m.moduleCode) && seen.add(m.moduleCode))
        .map((m) => ({ code: m.moduleCode, title: m.title }))
    : [];
  const shown = all.slice(0, SHOWN);

  const add = (code: string, title: string, units: number, space?: Slot) =>
    void savePlan(plan.id, `Added ${code} for ${req.name}`, (d) => {
      const fill = space ?? req.spaces.find((s) => !s.suggest && (s.codes.length === 0 || s.codes.includes(code)));
      d.modules.push(
        newModule({
          id: newId(),
          code,
          title,
          units,
          sem: fill?.sem ?? fallbackSem,
          category: fill?.category ?? req.category,
          programmes: fill?.programme ? [fill.programme] : [],
        }),
      );
      const x = fill && d.slots.find((y) => y.id === fill.id);
      if (x && x.units > units) x.units -= units;
      else if (x) d.slots = d.slots.filter((y) => y.id !== x.id);
    });

  return (
    <div className="flex flex-col gap-1.5 pb-2 pl-2">
      {suggested.map((s) => (
        <div key={s.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[10px] bg-canvas px-3 py-2 text-[13px]">
          <span className="flex min-w-0 flex-col max-sm:basis-full sm:flex-1">
            <span className="text-xs text-muted">{s.label} · Suggested</span>
            <span>
              <b>{s.suggest!.code}</b> <span className="text-muted">{s.suggest!.title}</span>
            </span>
          </span>
          <Button size="sm" variant="soft" aria-label={`Add ${s.suggest!.code} for ${s.label}`} onClick={() => add(s.suggest!.code, s.suggest!.title, s.suggest!.units, s)}>
            <Plus aria-hidden /> Add {s.suggest!.code}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => req.pickFor(s)}>
            Other options
          </Button>
        </div>
      ))}
      {shown.length > 0 && (
        <>
          <p className="m-0 mt-1 text-xs font-semibold uppercase tracking-wider text-muted">Courses that count</p>
          <ul className="m-0 flex list-none flex-col p-0" aria-label={`Courses for ${req.name}`}>
            {shown.map((c) => {
              const info = data ? courseInfo(data, c.code, year) : null;
              return (
                <li key={c.code} className="flex min-h-11 items-center gap-2 text-[13px]">
                  <span className="min-w-0 flex-1">
                    <b>{c.code}</b> <span className="text-muted">{c.title}</span>
                  </span>
                  <Button size="sm" variant="ghost" aria-label={`Add ${c.code}`} onClick={() => add(c.code, c.title || info?.t || '', info?.u ?? 4)}>
                    <Plus aria-hidden /> Add
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Button size="sm" className="self-start" onClick={req.showAll}>
        {all.length > shown.length ? `Show all ${all.length}` : 'Search courses'}
      </Button>
    </div>
  );
}
