import { pillarFor, type DraftPlan } from '@plannerpromax/curriculum';
import type { Slot } from '@plannerpromax/domain';
import { AlertTriangle, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { PopoverPicker } from '@/components/ui/pickers';
import { Badge } from '@/components/ui/badge';
import { useCurriculum } from '@/lib/curriculum';
import { cn } from '@/lib/utils';
import type { Update, WizardState } from './answers';
import { PillarTag } from './pillar-tag';
import { SetupPicker, slotFromDraft } from './setup-picker';

const placementTone = { official: 'good', suggested: 'accent', manual: 'neutral', unplaced: 'warn' } as const;
const placementText = { official: 'Official', suggested: 'Suggested', manual: 'Your pick', unplaced: 'Unplaced' } as const;

/** The generated plan, semester by semester, before anything is saved. */
export function StepPreview({ draft, a, set }: { draft: DraftPlan; a: WizardState; set: Update }) {
  const { semesters, modules, slots, degree } = draft;
  const now = semesters.findIndex((s) => s.id === a.currentSem);
  const blocked = new Set([...a.exchangeSems, ...a.internships.map((i) => i.sem)]);
  const movable = semesters.filter((s) => s.index >= now && !blocked.has(s.id));
  const historyUnits = a.history.reduce((n, h) => n + h.units, 0);
  const total = historyUnits + modules.reduce((n, m) => n + m.units, 0) + slots.reduce((n, s) => n + s.units, 0);
  const unplacedModules = modules.filter((m) => !m.sem);
  const unplacedSlots = slots.filter((s) => !s.sem);
  const unplacedUnits = [...unplacedModules, ...unplacedSlots].reduce((n, x) => n + x.units, 0);
  // Mirrors draftToPlanContent: unplaced courses go to the last regular semester; unplaced electives stay in the tray.
  const last = [...semesters].reverse().find((s) => s.type !== 3);

  // Picking courses for elective spaces now is optional; the picker checks them against a preview of the plan.
  const curriculum = useCurriculum();
  const data = curriculum.status === 'ready' ? curriculum.data : null;
  const [pick, setPick] = useState<Slot | null>(null);
  const picked = new Set((a.picks ?? []).map((p) => p.code));
  const canPick = (sem: string | null) => !!sem && movable.some((x) => x.id === sem);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          ['Compulsory left', modules.length],
          ['Elective spaces', slots.length],
          ['Units placed', `${total - unplacedSlots.reduce((n, x) => n + x.units, 0)}${degree.totalUnits ? ` of ${degree.totalUnits}` : ''}`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-canvas px-2 py-3">
            <b className="block text-xl">{value}</b>
            <span className="text-xs text-muted">{label}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1 text-[13px] text-muted">
        <p className="m-0">
          <Badge tone="good">Official</Badge> NUS sample schedule. <Badge tone="accent">Suggested</Badge> placed by prerequisites and offerings.
        </p>
        <p className="m-0">Dashed spaces are electives.</p>
        <p className="m-0">Tap one to pick a course now, or leave it for later.</p>
      </div>

      {(unplacedModules.length > 0 || unplacedSlots.length > 0) && (
        <div role="alert" className="flex gap-2 rounded-xl bg-warn-soft px-4 py-3 text-[13px] text-warn">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <b>{unplacedUnits} units don’t fit</b> under the 23-unit cap. Already taken some? Add them in the previous step, or use a special term.
            {unplacedModules.length > 0 && ` For now, ${unplacedModules.map((m) => m.code).join(', ')} go${unplacedModules.length === 1 ? 'es' : ''} in ${last?.label}.`}
            {unplacedSlots.length > 0 && ` ${unplacedSlots.reduce((n, x) => n + x.units, 0)}u of requirements have no semester yet; that’s fine.`}
          </span>
        </div>
      )}

      {Object.keys(a.pinned ?? {}).length > 0 && (
        <button type="button" onClick={() => set((d) => void (d.pinned = {}))} className="self-start text-[13px] font-medium text-accent hover:underline">
          Reset to recommended
        </button>
      )}

      {semesters.map((s) => {
        if (s.index < now) return null;
        const mods = modules.filter((m) => m.sem === s.id);
        const sl = slots.filter((x) => x.sem === s.id);
        const away = a.exchangeSems.includes(s.id)
          ? 'Exchange'
          : a.internships.find((i) => i.sem === s.id)?.name || (a.internships.some((i) => i.sem === s.id) ? 'Internship' : null);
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
              <span className="normal-case">{units}u</span>
            </h3>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {mods.map((m) => (
                <li key={m.code} className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-2 text-[13px]">
                  <span className="min-w-0 flex-1 max-sm:basis-full">
                    <b>{m.code}</b> <span className="text-muted">{m.title}</span>
                    {data && <PillarTag pillar={pillarFor(data, degree, m.code)} />}
                  </span>
                  {/* On phones the controls get a line of their own instead of squeezing the name. */}
                  <span className="flex items-center gap-2 max-sm:w-full">
                    {m.choice && (
                      <PopoverPicker
                        label={`Choose for ${m.choice.group}`}
                        columns={2}
                        options={m.choice.options.map((o) => ({ value: o, label: o }))}
                        value={m.code}
                        onChange={(code) =>
                          set((d) => {
                            d.prefer = [...d.prefer.filter((c) => !m.choice!.options.includes(c)), code];
                          })
                        }
                      />
                    )}
                    <Badge tone={placementTone[m.placement]} title={m.reason}>
                      {placementText[m.placement]}
                    </Badge>
                    <span className="text-muted">{m.units}u</span>
                    <PopoverPicker
                      label={`Move ${m.code}`}
                      placeholder="Move"
                      columns={3}
                      options={movable.map((x) => ({ value: x.id, label: x.id.replace(/^Y(\d)S(\d)$/, 'Y$1 S$2').replace(/^Y(\d)ST$/, 'Y$1 ST') }))}
                      value={m.sem ?? ''}
                      onChange={(id) =>
                        set((d) => {
                          const p = d.picks?.find((x) => x.code === m.code);
                          if (p) p.sem = id;
                          else d.pinned = { ...d.pinned, [m.code]: id };
                        })
                      }
                      className="shrink-0 whitespace-nowrap px-2"
                    />
                    {picked.has(m.code) && (
                      <Button variant="ghost" size="icon" aria-label={`Remove ${m.code}`} onClick={() => set((d) => void (d.picks = d.picks?.filter((x) => x.code !== m.code)))}>
                        <X aria-hidden />
                      </Button>
                    )}
                  </span>
                </li>
              ))}
              {sl.map((x, i) => (
                <li key={`${x.label}-${i}`}>
                  {canPick(x.sem) && data && (x.kind === 'elective' || x.kind === 'basket') ? (
                    <div className="flex min-h-11 w-full items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-line-dashed px-2.5 py-1.5 text-[13px] text-muted hover:border-accent">
                      <button
                        type="button"
                        onClick={() => setPick(slotFromDraft(x, String(i)))}
                        className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-left hover:text-accent"
                      >
                        <Plus className="size-4 shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="font-medium">Pick:</span> {x.label}
                          {x.suggest && <span className="block text-xs">Suggested: {x.suggest.code}</span>}
                        </span>
                        {!x.suggest && <span>{x.units}u</span>}
                      </button>
                      {x.suggest && (
                        <Button
                          size="sm"
                          variant="soft"
                          className="shrink-0"
                          aria-label={`Add ${x.suggest.code} for ${x.label}`}
                          onClick={() =>
                            set((d) => {
                              const s = x.suggest!;
                              d.picks = [
                                ...(d.picks ?? []).filter((p) => p.code !== s.code),
                                { ...s, sem: x.sem!, category: x.category, programmes: x.programme ? [x.programme] : [] },
                              ];
                            })
                          }
                        >
                          <Plus aria-hidden /> Add {x.suggest.code}
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className={cn('flex items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-line-dashed px-2.5 py-2 text-[13px] text-muted')}>
                      <span className="min-w-0 flex-1">{x.label}</span>
                      <span>{x.units}u</span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {data && (
        <SetupPicker
          data={data}
          a={a}
          draft={draft}
          semesters={semesters}
          open={pick !== null}
          slot={pick}
          onClose={() => setPick(null)}
          onAdd={(p) =>
            set((d) => {
              d.picks = [...(d.picks ?? []).filter((x) => x.code !== p.code), p];
            })
          }
        />
      )}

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
