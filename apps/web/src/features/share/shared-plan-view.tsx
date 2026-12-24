import { buildSemesters, decodeSharedPlan, type Plan, type SharedPlanResult } from '@plannerpromax/domain';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { plans } from '@/lib/plans';

function useSharedPlan(): SharedPlanResult | null {
  const hash = useRouterState({ select: (s) => s.location.hash });
  const [result, setResult] = useState<SharedPlanResult | null>(null);
  useEffect(() => {
    let live = true;
    setResult(null);
    void decodeSharedPlan(hash.replace(/^#/, '')).then((r) => live && setResult(r));
    return () => {
      live = false;
    };
  }, [hash]);
  return result;
}

export function SharedPlanView() {
  const result = useSharedPlan();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(plan: Plan) {
    setSaving(true);
    setError('');
    try {
      const { id: _id, createdAt: _c, updatedAt: _u, hideGpa: _h, ...rest } = plan;
      await plans.create(rest);
      await navigate({ to: '/plan' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save a copy.');
      setSaving(false);
    }
  }

  if (!result) return <p className="p-8 text-muted">Opening shared plan...</p>;
  if (!result.ok)
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-3 p-6">
        <h1 className="m-0 text-2xl font-semibold">{result.error}</h1>
        <p className="m-0 text-muted">The link may be cut off or changed.</p>
        <p className="m-0 text-muted">Ask for a new one.</p>
        <Link to="/" className="text-accent">
          Open my planner
        </Link>
      </main>
    );

  const plan = result.plan;
  const semesters = buildSemesters(plan.matricYear, plan.durationYears);
  const years = [...new Set(semesters.map((s) => s.year))];
  const minors = plan.combination?.minors ?? [];

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-5 px-4 py-5 sm:px-5 md:px-9 md:py-7">
      <div role="region" aria-label="Shared plan" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-accent-soft px-4 py-3 text-[13px]">
        <b className="text-accent">Shared plan · read only</b>
        <span className="flex gap-2">
          <Button size="sm" asChild>
            <Link to="/">Open my planner</Link>
          </Button>
          <Button size="sm" variant="primary" disabled={saving} onClick={() => void save(plan)}>
            Save a copy
          </Button>
        </span>
      </div>
      {error && (
        <p role="alert" className="m-0 text-[13px] text-bad">
          {error}
        </p>
      )}

      <header>
        <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">{plan.name}</h1>
        <p className="m-0 mt-1 text-[13px] text-muted">
          Started AY{plan.matricYear}/{String((plan.matricYear + 1) % 100).padStart(2, '0')}
          {minors.length > 0 && ` · Minor: ${minors.join(', ')}`}
          {plan.combination?.secondDegree && ` · ${plan.combination.secondDegree}`}
        </p>
      </header>

      {years.map((year) => (
        <Card key={year} className="p-3 sm:p-4" aria-labelledby={`year-${year}`}>
          <h2 id={`year-${year}`} className="m-0 mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
            Year {year}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {semesters
              .filter((s) => s.year === year)
              .map((s) => {
                const mods = plan.modules.filter((m) => m.sem === s.id || Object.hasOwn(m.split ?? {}, s.id));
                const slots = plan.slots.filter((x) => x.sem === s.id);
                const exchange = plan.exchangeSems.includes(s.id);
                const internship = plan.internships.find((i) => i.sem === s.id);
                if (s.type === 3 && !mods.length && !slots.length && !exchange && !internship) return null;
                const units = mods.reduce((n, m) => n + (m.split ? (m.split[s.id] ?? 0) : m.units), 0) + slots.reduce((n, x) => n + x.units, 0);
                return (
                  <div key={s.id} className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface-alt p-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <b>
                        {s.type === 3 ? 'Special term' : `Sem ${s.type}`}
                        {exchange && ` · Exchange${plan.exchangeHosts[s.id] ? `, ${plan.exchangeHosts[s.id]}` : ''}`}
                        {internship && ` · ${internship.name}`}
                      </b>
                      <span className="text-[13px] text-muted">{units}u</span>
                    </div>
                    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                      {mods.map((m) => (
                        <li key={m.id} className="flex min-h-11 items-center gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-2 text-[13px]">
                          <span className="min-w-0 flex-1">
                            <b>{m.code}</b> <span className="text-muted">{m.title}</span>
                          </span>
                          {m.exchange && <Badge>{m.winter ? 'Winter exchange' : 'Exchange'}</Badge>}
                          <span className="shrink-0 text-muted">{m.split ? (m.split[s.id] ?? 0) : m.units}u</span>
                        </li>
                      ))}
                      {slots.map((x) => (
                        <li
                          key={x.id}
                          className="flex min-h-11 items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-line-dashed px-2.5 py-2 text-[13px] text-muted"
                        >
                          <span className="min-w-0 flex-1">{x.label}</span>
                          <span className="shrink-0">{x.units}u</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
          </div>
        </Card>
      ))}
    </main>
  );
}
