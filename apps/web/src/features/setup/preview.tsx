import type { DraftPlan } from '@plannermax/curriculum';
import { AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/field';
import { cn } from '@/lib/utils';
import type { Update, WizardState } from './answers';

const placementTone = { official: 'good', suggested: 'accent', unplaced: 'warn' } as const;
const placementText = { official: 'Official', suggested: 'Suggested', unplaced: 'Unplaced' } as const;

/** The generated plan, semester by semester, before anything is saved. */
export function StepPreview({ draft, a, set }: { draft: DraftPlan; a: WizardState; set: Update }) {
  const { semesters, modules, slots, degree } = draft;
  const now = semesters.findIndex((s) => s.id === a.currentSem);
  const historyUnits = a.history.reduce((n, h) => n + h.units, 0);
  const total = historyUnits + modules.reduce((n, m) => n + m.units, 0) + slots.reduce((n, s) => n + s.units, 0);
  const unplacedModules = modules.filter((m) => !m.sem);
  const unplacedSlots = slots.filter((s) => !s.sem);
  const unplacedUnits = [...unplacedModules, ...unplacedSlots].reduce((n, x) => n + x.units, 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          ['Compulsory courses', modules.length],
          ['Elective spaces', slots.length],
          ['Units planned', `${total}${degree.totalUnits ? ` of ${degree.totalUnits}` : ''}`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-canvas px-2 py-3">
            <b className="block text-xl">{value}</b>
            <span className="text-xs text-muted">{label}</span>
          </div>
        ))}
      </div>
      <p className="m-0 text-[13px] text-muted">
        <Badge tone="good">Official</Badge> NUS sample schedule. <Badge tone="accent">Suggested</Badge> placed by prerequisites and offerings. Dashed spaces are electives.
      </p>

      {(unplacedModules.length > 0 || unplacedSlots.length > 0) && (
        <div role="alert" className="flex gap-2 rounded-xl bg-warn-soft px-4 py-3 text-[13px] text-[#6b3f00]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <b>{unplacedUnits} units don’t fit</b> under the 23-unit cap. Check your history, or use a special term. They’ll wait in “Not placed yet”.
          </span>
        </div>
      )}

      {semesters.map((s) => {
        if (s.index < now) return null;
        const mods = modules.filter((m) => m.sem === s.id);
        const sl = slots.filter((x) => x.sem === s.id);
        const away = a.exchangeSems.includes(s.id) ? 'Exchange' : a.internships.find((i) => i.sem === s.id)?.name || (a.internships.some((i) => i.sem === s.id) ? 'Internship' : null);
        if (!mods.length && !sl.length && !away) return null;
        const units = mods.reduce((n, m) => n + m.units, 0) + sl.reduce((n, x) => n + x.units, 0);
        return (
          <section key={s.id} aria-label={s.label} className="flex flex-col gap-1.5">
            <h3 className="m-0 flex items-baseline justify-between text-xs font-semibold uppercase tracking-wider text-muted">
              <span>
                {s.label} · {s.academicLabel.split(' ')[0]}
                {away && ` · ${away}`}
                {a.exchangeHosts[s.id] && ` (${a.exchangeHosts[s.id]})`}
              </span>
              <span>{units}u</span>
            </h3>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {mods.map((m) => (
                <li key={m.code} className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-2 text-[13px]">
                  <span className="min-w-0 flex-1">
                    <b>{m.code}</b> <span className="text-muted">{m.title}</span>
                  </span>
                  {m.choice && (
                    <Select
                      aria-label={`Choose for ${m.choice.group}`}
                      className="w-auto min-w-28 py-1"
                      value={m.code}
                      onChange={(e) =>
                        set((d) => {
                          d.prefer = [...d.prefer.filter((c) => !m.choice!.options.includes(c)), e.target.value];
                        })
                      }
                    >
                      {m.choice.options.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </Select>
                  )}
                  <Badge tone={placementTone[m.placement]} title={m.reason}>
                    {placementText[m.placement]}
                  </Badge>
                  <span className="text-muted">{m.units}u</span>
                </li>
              ))}
              {sl.map((x, i) => (
                <li key={`${x.label}-${i}`} className={cn('flex items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-[#c9c9c2] px-2.5 py-2 text-[13px] text-muted')}>
                  <span className="min-w-0 flex-1">{x.label}</span>
                  <span>{x.units}u</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {degree.manualChecks.length > 0 && (
        <details className="rounded-xl border border-line p-3 text-[13px]">
          <summary className="cursor-pointer font-medium">Things to check yourself ({degree.manualChecks.length})</summary>
          <ul className="mb-0 mt-2 flex flex-col gap-2 pl-5">
            {degree.manualChecks.map((c) => (
              <li key={c.name}>
                <b>{c.name}.</b> {c.detail}{' '}
                {c.source && (
                  <a href={c.source} target="_blank" rel="noreferrer">
                    Source
                  </a>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
