import { inCourseSet, type ResolvedDegree } from '@plannerpromax/curriculum';
import { earnsNothing, isDone, type Plan, type Semester } from '@plannerpromax/domain';
import { Card, CardTitle } from '@/components/ui/card';
import type { CategoryFilter } from '@/features/plan/course-filter';

export function majorBaskets(degree: ResolvedDegree, plan: Plan, semesters: Semester[]) {
  const categories = degree.requirements.find((r) => r.units && r.categories.includes('CORE'))?.categories;
  if (!categories) return [];
  const courses = plan.modules.filter((m) => categories.includes(m.category) && !earnsNothing(m));
  return (degree.majorRules?.atLeast ?? []).map((rule) => {
    const matches = courses.filter((m) => inCourseSet(rule, m.code));
    const total = matches.reduce((n, m) => n + m.units, 0);
    const done = matches.reduce((n, m) => n + (isDone(m, plan, semesters) ? m.units : 0), 0);
    const filter: CategoryFilter = {
      label: rule.name, hint: rule.name, category: 'CORE', browse: true,
      test: (code) => inCourseSet(rule, code),
    };
    return { rule, total, done, filter };
  });
}

export function MajorBaskets({ degree, plan, semesters, choose }: {
  degree: ResolvedDegree;
  plan: Plan;
  semesters: Semester[];
  choose: (filter: CategoryFilter, codes: string[]) => void;
}) {
  const rows = majorBaskets(degree, plan, semesters);
  if (!rows.length) return null;
  return (
    <Card aria-labelledby="major-baskets" className="flex flex-col gap-2">
      <CardTitle id="major-baskets">Major course groups</CardTitle>
      <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full bg-good" /> Done
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full bg-accent" /> Planned
        </span>
        <span>A course can count in more than one group.</span>
      </p>
      <div className="grid gap-x-6 sm:grid-cols-2">
        {rows.map(({ rule, total, done, filter }) => (
          <div key={rule.name} className="flex flex-col justify-end gap-1 border-t border-line py-2 text-[13px]">
            <div className="flex items-start justify-between gap-2 font-semibold">
              <span>{rule.name}</span>
              <span className="shrink-0 tabular-nums">{total} / {rule.minUnits}u</span>
            </div>
            <div aria-hidden className="flex h-1.5 overflow-hidden rounded-full bg-line">
              <div className="shrink-0 bg-good" style={{ width: Math.min(100, done * 100 / rule.minUnits) + '%' }} />
              <div className="bg-accent" style={{ width: (total - done) * 100 / rule.minUnits + '%' }} />
            </div>
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2">
              <span className="text-muted">{done}u done · {total - done}u planned</span>
              {total < rule.minUnits && (
                <button type="button" className="min-h-11 font-semibold text-accent hover:underline"
                  aria-label={'Choose courses for ' + rule.name}
                  onClick={() => choose(filter, rule.prefixes?.length ? [] : rule.codes ?? [])}>
                  Choose courses
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
