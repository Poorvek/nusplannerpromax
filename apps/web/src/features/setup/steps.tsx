import { ResidentialCollegeChoice } from './residential-college-choice';
import {
  additionalOptions,
  utcpAvailable,
  buildDraftPlan,
  courseInfo,
  degreeCheck,
  degreeOptions,
  neededBy,
  nusCollegeOffer,
  pillarClearedElsewhere,
  resolveDegree,
  type CurriculumData,
} from '@plannerpromax/curriculum';
import { parseShareUrl } from '@plannerpromax/nusmods';
import { buildSemesters } from '@plannerpromax/domain';
import { Check, ChevronDown, Link2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { ChipGroup, ChoiceField, SearchPicker } from '@/components/ui/pickers';
import { UniversityInput } from '@/components/university-input';
import { guessSepFaculty } from '@/features/exchange/sep';
import { getModule } from '@/lib/nusmods';
import { internshipPresets } from '@/features/exchange/internships';
import { cn } from '@/lib/utils';
import { NusCollegeChoice } from './nus-college-choice';
import { followDate, markReviewed, moveCurrentSem, swapUsual, tickAllUsual, type Update, type WizardState } from './answers';
import { ProgrammeSearch } from './option-search';
import { Badge } from '@/components/ui/badge';
import { requirementLabel, RequirementTag } from './pillar-tag';
import { SetupPicker } from './setup-picker';

interface StepProps {
  data: CurriculumData;
  a: WizardState;
  set: Update;
}

const ay = (y: number) => `AY${y}/${String(y + 1).slice(2)}`;

/** Faculties offered in setup. SCALE (continuing education) is left out; plans already using its degrees still load. */
const HIDDEN_FACULTIES = new Set(['scale']);
const facultyOptions = (data: CurriculumData) => data.catalogue.faculties.filter((f) => !HIDDEN_FACULTIES.has(f.id)).map((f) => ({ value: f.id, label: f.name }));

export function StepDegree({ data, a, set }: StepProps) {
  const first = data.catalogue.supportedFrom;
  const years = Array.from({ length: data.catalogue.latestResearchedCohort + 2 - first }, (_, i) => first + i);
  const degrees = a.facultyId ? degreeOptions(data, a.facultyId, a.matricYear) : [];
  const degree = a.degreeId ? resolveDegree(data, a.degreeId, a.matricYear, a.combination) : null;

  // A choice the new degree or intake cannot offer must not stay on unseen.
  const dropNusCollege = (d: WizardState) => {
    if (d.combination.residentialCollege && d.combination.residentialCollege === 'acacia' && d.matricYear < 2025) {
      delete d.combination.residentialCollege;
      delete d.combination.utcp;
      delete d.combination.utcpEngagement;
      delete d.combination.utcpAcaciaApc;
    }
    const home = resolveDegree(data, d.degreeId, d.matricYear);
    if (home && d.combination.residentialCollege && !utcpAvailable(home, d.combination.residentialCollege)) {
      d.combination.utcp = false;
      delete d.combination.utcpEngagement;
      delete d.combination.utcpAcaciaApc;
    }
    if (d.degreeId && nusCollegeOffer(data, d.degreeId, d.matricYear) !== 'available') delete d.combination.nusCollege;
  };

  return (
    <div className="flex flex-col gap-4">
      <ChoiceField label="When did you matriculate?">
        <ChipGroup
          label="Matriculation year"
          options={years.map((y) => ({ value: y, label: ay(y) }))}
          value={a.matricYear}
          onChange={(y) =>
            set((d) => {
              d.matricYear = y;
              if (d.degreeId && !resolveDegree(data, d.degreeId, d.matricYear, d.combination)) d.degreeId = '';
              dropNusCollege(d);
              followDate(d, resolveDegree(data, d.degreeId, d.matricYear, d.combination)?.durationYears);
            })
          }
        />
      </ChoiceField>
      <ChoiceField label="Faculty or school">
        <SearchPicker
          label="Faculty or school"
          placeholder="Search faculties"
          options={facultyOptions(data)}
          value={a.facultyId}
          onChange={(id) =>
            set((d) => {
              d.facultyId = id;
              d.degreeId = '';
            })
          }
        />
      </ChoiceField>
      {a.facultyId && (
        <ChoiceField label="Degree or major" hint={a.degreeId ? undefined : `${degrees.length} options for the ${ay(a.matricYear)} intake.`}>
          <SearchPicker
            key={a.facultyId}
            // Picking a faculty moves straight on to its degrees, so the keyboard flow doesn't stall.
            autoFocus={!a.degreeId}
            label="Degree or major"
            placeholder="Search degrees"
            options={degrees.map((d) => ({ value: d.id, label: d.name }))}
            value={a.degreeId}
            onChange={(id) =>
              set((d) => {
                d.degreeId = id;
                dropNusCollege(d);
                followDate(d, resolveDegree(data, id, d.matricYear, d.combination)?.durationYears);
              })
            }
          />
        </ChoiceField>
      )}
      {a.degreeId && (
        <NusCollegeChoice
          offer={nusCollegeOffer(data, a.degreeId, a.matricYear)}
          on={!!a.combination.nusCollege}
          onChange={(on) =>
            set((d) => {
              if (on) {
                d.combination.nusCollege = true;
                delete d.combination.residentialCollege;
                delete d.combination.utcp;
                delete d.combination.utcpEngagement;
                delete d.combination.utcpAcaciaApc;
              } else delete d.combination.nusCollege;
            })
          }
        />
      )}
      {degree && (
        <ResidentialCollegeChoice
          degree={degree}
          combination={a.combination}
          onChange={(college, full) =>
            set((d) => {
              if (college) {
                d.combination.residentialCollege = college;
                d.combination.utcp = full;
                delete d.combination.nusCollege;
              } else {
                delete d.combination.residentialCollege;
                delete d.combination.utcp;
              }
              delete d.combination.utcpEngagement;
              delete d.combination.utcpAcaciaApc;
            })
          }
          onApc={(on) =>
            set((d) => {
              d.combination.utcpAcaciaApc = on;
            })
          }
          onEngagement={(on) =>
            set((d) => {
              d.combination.utcpEngagement = on;
            })
          }
        />
      )}
      {degree &&
        (() => {
          const check = degreeCheck(degree);
          return (
            <div
              role="status"
              className={cn('flex flex-col gap-0.5 whitespace-pre-line rounded-xl px-4 py-3 text-[13px]', check.checked ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn')}
            >
              <b>{check.checked ? `Checked against NUS for ${ay(a.matricYear)}.` : 'Partly checked against NUS.'}</b>
              {check.checked
                ? `${degree.requiredCourses.length} compulsory course groups and ${degree.totalUnits ?? 'unknown'} units in total.`
                : [...check.gaps, 'Check changes with your faculty.'].join('\n')}
            </div>
          );
        })()}
    </div>
  );
}

export function StepProgrammes({ data, a, set }: StepProps) {
  const majors = additionalOptions(data, 'major', a.matricYear, a.degreeId);
  const minors = additionalOptions(data, 'minor', a.matricYear, a.degreeId);
  const specialisations = additionalOptions(data, 'specialisation', a.matricYear, a.degreeId);
  const [doubleOpen, setDoubleOpen] = useState(Boolean(a.secondFacultyId));
  const secondDegrees = a.secondFacultyId ? degreeOptions(data, a.secondFacultyId, a.matricYear).filter((d) => d.id !== a.degreeId) : [];
  const toggle = (key: 'secondMajors' | 'minors' | 'specialisations') => (id: string) =>
    set((d) => {
      const list = d.combination[key] ?? [];
      d.combination[key] = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    });

  return (
    <div className="flex flex-col gap-6">
      <p className="m-0 text-muted">Optional.</p>
      {specialisations.length > 0 && (
        <ProgrammeSearch label="Specialisations" options={specialisations} selected={a.combination.specialisations ?? []} onToggle={toggle('specialisations')} />
      )}
      <ProgrammeSearch label="Minors" options={minors} selected={a.combination.minors} onToggle={toggle('minors')} />
      <ProgrammeSearch label="Second majors" options={majors} selected={a.combination.secondMajors} onToggle={toggle('secondMajors')} max={2} />
      {/* A button, not <details>: Safari would not open the styled summary. */}
      <div className="rounded-[10px] border border-line">
        <button
          type="button"
          aria-expanded={doubleOpen}
          onClick={() => setDoubleOpen(!doubleOpen)}
          className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-[13px] font-medium"
        >
          Double degree
          <ChevronDown className={cn('size-4 text-muted transition-transform', doubleOpen && 'rotate-180')} aria-hidden />
        </button>
        {doubleOpen && (
          <div className="grid gap-3 px-3 pb-3 sm:grid-cols-2">
            <ChoiceField label="Second degree faculty">
              <SearchPicker
                label="Second degree faculty"
                placeholder="Search faculties"
                options={facultyOptions(data)}
                value={a.secondFacultyId}
                onChange={(id) =>
                  set((d) => {
                    d.secondFacultyId = id;
                    d.combination.secondDegree = null;
                  })
                }
              />
            </ChoiceField>
            {a.secondFacultyId && (
              <ChoiceField label="Second degree">
                <SearchPicker
                  key={a.secondFacultyId}
                  label="Second degree"
                  placeholder="Search degrees"
                  options={secondDegrees.map((d) => ({ value: d.id, label: d.name }))}
                  value={a.combination.secondDegree ?? ''}
                  onChange={(id) =>
                    set((d) => {
                      d.combination.secondDegree = id;
                      if (id) {
                        d.combination.utcp = false;
                        delete d.combination.utcpEngagement;
                        delete d.combination.utcpAcaciaApc;
                      }
                    })
                  }
                />
              </ChoiceField>
            )}
            {(a.secondFacultyId || a.combination.secondDegree) && (
              <button
                type="button"
                className="self-start text-[13px] font-medium text-muted hover:text-ink sm:col-span-2"
                onClick={() =>
                  set((d) => {
                    d.secondFacultyId = '';
                    d.combination.secondDegree = null;
                  })
                }
              >
                Clear double degree
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function studySemesters(data: CurriculumData, a: WizardState) {
  const degree = resolveDegree(data, a.degreeId, a.matricYear, a.combination);
  return buildSemesters(a.matricYear, degree?.durationYears ?? 4);
}

export function StepNow({ data, a, set }: StepProps) {
  const semesters = studySemesters(data, a);
  const now = semesters.findIndex((s) => s.id === a.currentSem);
  const current = semesters[now];
  const years = [...new Set(semesters.map((s) => s.year))];
  const pick = (id: string) =>
    set((d) => {
      d.currentSemManual = true;
      moveCurrentSem(d, semesters, id);
    });
  const done = semesters.filter((s) => s.index < now && s.type !== 3).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-medium">Which semester are you in now?</span>
        {/* A timeline: done semesters behind, the current one marked, the rest ahead. */}
        <div role="radiogroup" aria-label="Current semester" className="flex flex-col gap-2">
          {years.map((y) => {
            const row = semesters.filter((s) => s.year === y);
            return (
              <div key={y} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
                <span className="flex flex-col leading-tight">
                  <b className="text-[13px]">Year {y}</b>
                  <span className="text-xs text-muted">{row[0]?.academicLabel.split(' ')[0]}</span>
                </span>
                <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5">
                  {row.map((s) => {
                    const on = s.id === a.currentSem;
                    const past = s.index < now;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        aria-label={`${s.label} (${s.academicLabel})`}
                        onClick={() => pick(s.id)}
                        className={cn(
                          'flex min-h-12 flex-col items-center justify-center rounded-[10px] border px-2 text-[13px] font-medium leading-tight transition-colors',
                          on
                            ? 'border-accent bg-accent text-inverse dark:border-ink dark:bg-ink dark:text-canvas'
                            : past
                              ? 'border-transparent bg-canvas text-muted hover:border-line-strong'
                              : 'border-line-strong bg-surface hover:border-accent',
                        )}
                      >
                        <span>
                          {s.type === 3 ? (
                            <>
                              <span className="sm:hidden">ST</span>
                              <span className="max-sm:hidden">Special term</span>
                            </>
                          ) : (
                            `Sem ${s.type}`
                          )}
                        </span>
                        {(on || past) && (
                          <span className={cn('flex items-center gap-0.5 text-[11px] font-normal', on ? 'opacity-90' : '')}>
                            {on ? (
                              'Now'
                            ) : s.type === 3 ? (
                              ''
                            ) : (
                              <>
                                <Check className="size-3" aria-hidden /> Done
                              </>
                            )}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        {current && (
          <p className="m-0 flex flex-col text-[13px] text-muted">
            <span>
              You’re in <b className="text-ink">{current.label}</b> ({current.academicLabel}).
            </span>
            <span>{done > 0 ? `Next, confirm what you took in the ${done} semester${done === 1 ? '' : 's'} before.` : 'Nothing to fill in from before.'}</span>
            <span>Guessed from today’s date.</span>
          </p>
        )}
      </div>
      <Field label="Name this plan">
        <Input value={a.name} maxLength={120} onChange={(e) => set((d) => void (d.name = e.target.value))} />
      </Field>
    </div>
  );
}

type YesNo = 'no' | 'yes' | 'unsure';
const YES_NO_UNSURE: { value: YesNo; label: string }[] = [
  { value: 'no', label: 'No' },
  { value: 'yes', label: 'Yes' },
  { value: 'unsure', label: 'Not sure' },
];

/** A few options side by side in one pill, for short either-or answers. */
function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full shrink-0 rounded-full border border-line bg-canvas p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'min-h-9 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors md:min-h-8',
            // Chosen looks like a chosen chip: filled.
            o.value === value ? 'bg-accent text-inverse shadow-sm dark:bg-ink dark:text-canvas' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Whether the usual courses of a semester were taken: two large buttons across its card, so the choice is hard to miss. */
function UsualChoice({ label, answered, different, onChange }: { label: string; answered: boolean; different: boolean; onChange: (different: boolean) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-2">
      {[
        { value: false, label: 'I took these', Icon: Check },
        { value: true, label: 'Some are different', Icon: Pencil },
      ].map((o) => (
        <button
          key={o.label}
          type="button"
          role="radio"
          aria-checked={(answered || different) && o.value === different}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex min-h-11 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] sm:flex-1 border px-2 text-[13px] font-semibold transition-colors',
            (answered || different) && o.value === different
              ? 'border-accent bg-accent text-inverse dark:border-ink dark:bg-ink dark:text-canvas'
              : 'border-line-strong bg-surface text-ink hover:border-accent hover:text-accent',
          )}
        >
          {(o.value || answered) && <o.Icon className="hidden size-4 shrink-0 sm:block" aria-hidden />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Opens and closes its content with a height and fade animation. Closed content can't be reached.
 * Once fully open, nothing is clipped, so drop-down suggestions and focus rings can spill out.
 */
function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  const [settled, setSettled] = useState(open);
  // A timer rather than transitionend, which never fires when reduced motion turns the transition off.
  useEffect(() => {
    if (!open) return setSettled(false);
    const t = window.setTimeout(() => setSettled(true), 320);
    return () => window.clearTimeout(t);
  }, [open]);
  return (
    <div
      inert={!open}
      aria-hidden={!open}
      className={cn(
        'grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none',
        open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
      )}
    >
      <div className={cn('min-h-0', settled ? 'overflow-visible' : 'overflow-hidden')}>{children}</div>
    </div>
  );
}

export function StepAway({ data, a, set }: StepProps) {
  const semesters = studySemesters(data, a);
  const now = semesters.findIndex((s) => s.id === a.currentSem);
  const ahead = semesters.filter((s) => s.index >= now && s.type !== 3);
  const label = (id: string) => semesters.find((s) => s.id === id)?.label;
  const [exchange, setExchange] = useState<YesNo>(a.exchangeSems.length ? 'yes' : 'no');
  const [internship, setInternship] = useState<YesNo>(a.internships.length ? 'yes' : 'no');
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="exchange-title" className="flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="exchange-title" className="m-0 text-sm font-semibold">
            Going on exchange?
          </h3>
          <Segmented
            label="Going on exchange?"
            options={YES_NO_UNSURE}
            value={exchange}
            onChange={(v) => {
              setExchange(v);
              if (v !== 'yes') set((d) => void (d.exchangeSems = []));
            }}
          />
        </div>
        <Reveal open={exchange === 'yes'}>
          <div className="flex flex-col gap-2 pt-3">
            <p className="m-0 text-[13px] text-muted">
              We start you with electives here.
              <br />
              Core courses can be mapped too, from the Exchange page.
              <br />
              Going in winter or summer as well? Add it there later.
            </p>
            <div className="flex flex-wrap gap-2">
              {ahead.map((s) => {
                const on = a.exchangeSems.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      set((d) => {
                        d.exchangeSems = on ? d.exchangeSems.filter((x) => x !== s.id) : [...d.exchangeSems, s.id];
                        if (!on) d.internships = d.internships.filter((i) => i.sem !== s.id);
                      })
                    }
                    className={cn('min-h-10 rounded-full border px-3.5 text-[13px] font-medium', on ? 'border-accent bg-accent text-inverse' : 'border-line-strong bg-surface')}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
            {semesters
              .filter((s) => a.exchangeSems.includes(s.id))
              .map((s) => (
                <ChoiceField key={s.id} label={`Host university for ${label(s.id)}`} hint="Optional." className="pt-1">
                  <UniversityInput
                    faculty={guessSepFaculty(a.degreeId)}
                    label={`Host university for ${label(s.id)}`}
                    value={a.exchangeHosts[s.id] ?? ''}
                    onCommit={(v) => set((d) => void (d.exchangeHosts[s.id] = v))}
                  />
                </ChoiceField>
              ))}
          </div>
        </Reveal>
      </section>

      <section aria-labelledby="internship-title" className="flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="internship-title" className="m-0 text-sm font-semibold">
            Doing an internship for credit?
          </h3>
          <Segmented
            label="Doing an internship for credit?"
            options={YES_NO_UNSURE}
            value={internship}
            onChange={(v) => {
              setInternship(v);
              if (v !== 'yes') set((d) => void (d.internships = []));
            }}
          />
        </div>
        <Reveal open={internship === 'yes'}>
          <div className="flex flex-col gap-3 pt-3">
            {a.internships.map((i, idx) => (
              <div key={idx} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[1fr_110px_auto] sm:items-end">
                <Field label="Name">
                  <Input
                    value={i.name}
                    maxLength={200}
                    onChange={(e) => set((d) => void (d.internships[idx]!.name = e.target.value))}
                    placeholder="For example a summer internship"
                  />
                </Field>
                <ChoiceField label="Semester" className="sm:col-span-3 sm:row-start-2">
                  <ChipGroup
                    label={`Semester for ${i.name || 'internship'}`}
                    size="sm"
                    options={ahead.filter((s) => !a.exchangeSems.includes(s.id)).map((s) => ({ value: s.id, label: s.label }))}
                    value={i.sem}
                    onChange={(id) => set((d) => void (d.internships[idx]!.sem = id))}
                  />
                </ChoiceField>
                <Field label="Units">
                  <Input
                    type="number"
                    min={0}
                    max={40}
                    inputMode="numeric"
                    placeholder="?"
                    value={i.units || ''}
                    onChange={(e) => set((d) => void (d.internships[idx]!.units = Math.max(0, Number(e.target.value) || 0)))}
                  />
                </Field>
                <Button variant="ghost" size="icon" aria-label={`Remove ${i.name || 'internship'}`} onClick={() => set((d) => void d.internships.splice(idx, 1))}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
            ))}
            <div role="group" aria-label="Add an internship" className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] text-muted">Add:</span>
              {internshipPresets(a.degreeId).map((p) => (
                <button
                  key={p.label}
                  type="button"
                  title={p.hint}
                  disabled={ahead.every((s) => a.exchangeSems.includes(s.id))}
                  onClick={() =>
                    set((d) => {
                      // Default to the next free semester after this one: an internship rarely starts in the semester you are in.
                      const sem =
                        ahead.find((s) => s.index > now && !d.exchangeSems.includes(s.id) && !d.internships.some((i) => i.sem === s.id))?.id ??
                        ahead.find((s) => !d.exchangeSems.includes(s.id))!.id;
                      d.internships.push({ sem, name: p.name, units: p.units, code: p.code });
                    })
                  }
                  className="flex min-h-10 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 text-[13px] font-medium hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus className="size-3.5" aria-hidden />
                  {p.label}
                  {p.units > 0 && <span className="text-muted">{p.units}u</span>}
                </button>
              ))}
            </div>
            {a.internships.some((i) => !i.units) && <p className="m-0 text-xs text-muted">SIP and NOC units vary: check with your faculty.</p>}
          </div>
        </Reveal>
      </section>

      <p className="m-0 text-[13px] text-muted">Not sure? Add these later, from the Exchange page.</p>
    </div>
  );
}

const ENTRY_PATHS: { value: WizardState['entryPath'] & string; label: string }[] = [
  { value: 'alevel', label: 'A-level' },
  { value: 'poly', label: 'Polytechnic diploma' },
  { value: 'ib', label: 'IB' },
  { value: 'nushs', label: 'NUS High' },
  { value: 'other', label: 'Other' },
];

/** Where a polytechnic student finds their diploma's exemptions: the faculty's list where we know it, else NUS admissions. */
const exemptionsLink = (degreeId: string) =>
  degreeId.startsWith('soc-')
    ? 'https://www.comp.nus.edu.sg/programmes/ug/exemptions/'
    : degreeId.startsWith('biz-')
      ? 'https://bba.nus.edu.sg/course-registration-information/'
      : /(^|-)fos-/.test(degreeId)
        ? 'https://www.science.nus.edu.sg/undergraduates/admissions/advanced-placement-credits-for-polytechnic-diploma-holders/'
        : 'https://www.askadmissions.nus.edu.sg/app/answers/detail/a_id/67/';

export function StepHistory({ data, a, set }: StepProps) {
  const semesters = studySemesters(data, a);
  const now = semesters.findIndex((s) => s.id === a.currentSem);
  const past = semesters.filter((s) => s.index < now);
  const draft = useMemo(() => buildDraftPlan(data, a), [data, a]);
  // The semester the course search adds to, while it is open.
  const [picking, setPicking] = useState('');
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [exemptCode, setExemptCode] = useState('');
  const [exemptMsg, setExemptMsg] = useState('');

  const degree = resolveDegree(data, a.degreeId, a.matricYear, a.combination);
  const yearOf = (sem: string) => a.matricYear + Math.floor(semesters.findIndex((x) => x.id === sem) / 3);
  // A usual course whose pillar another course already clears (GEX1000 for ES2660) drops out,
  // unless a required course needs it first: then it stays, saying which.
  const cleared = (have: ReadonlySet<string>) => {
    const needed = new Map<string, string>();
    const out = new Set<string>();
    for (const p of a.assumedPool) {
      const group = degree?.requiredCourses.find((g) => g.codes.includes(p.code));
      if (!degree || have.has(p.code) || !group || !pillarClearedElsewhere(data, degree, group, have)) continue;
      const by = neededBy(data, degree, group, yearOf(p.sem));
      if (by) needed.set(p.code, by);
      else out.add(p.code);
    }
    return { needed, out };
  };
  const { needed: neededFor, out: gone } = cleared(new Set(a.history.map((h) => h.code)));
  const assumed = a.assumedPool.filter((p) => !gone.has(p.code));
  // "Some are different" stays chosen even when every usual course is still taken.
  const [editing, setEditing] = useState<string[]>([]);
  const edit = (id: string, on = true) => setEditing((o) => (on ? (o.includes(id) ? o : [...o, id]) : o.filter((x) => x !== id)));
  const [pasteSem, setPasteSem] = useState('');
  const lookup = async (upper: string, s: string) => {
    const year = a.matricYear + Math.floor(semesters.findIndex((x) => x.id === s) / 3);
    const info = courseInfo(data, upper, year);
    if (info) return { title: info.t, units: info.u, found: true };
    try {
      const { value } = await getModule(year, upper);
      return { title: value.title, units: value.moduleCredit, found: true };
    } catch {
      return { title: '', units: 4, found: false };
    }
  };

  /** Before a course is added to a semester not answered yet: the usual courses listed there count as taken, except any the new one replaces. */
  const keepUsual = (d: WizardState, sem: string, added: { code: string; title: string; units: number }[]) => {
    if (d.reviewedSems.includes(sem) || d.history.some((h) => h.sem === sem)) return;
    // Another option of a requirement takes the suggested one's place.
    for (const c of added) {
      const p = d.assumedPool.find((x) => x.sem === sem && x.code !== c.code && x.options?.includes(c.code));
      if (p && !d.assumedPool.some((x) => x.code === c.code)) swapUsual(d, p.code, { code: c.code, title: c.title, units: c.units });
    }
    tickAllUsual(d, [sem], cleared(new Set([...d.history.map((h) => h.code), ...added.map((c) => c.code)])).out);
  };

  /** Adds courses as entered by the student. An assumed copy elsewhere moves to the chosen semester. */
  const addCourses = async (codes: string[], s: string) => {
    const fresh = codes.filter((c) => !a.history.some((h) => h.code === c && !h.assumed));
    if (fresh.length === 0) return setMessage(codes.length === 1 ? `${codes[0]} is already listed.` : 'All of these are already listed.');
    setMessage(`Adding ${fresh.join(', ')}...`);
    const found = await Promise.all(fresh.map((c) => lookup(c, s)));
    set((d) => {
      keepUsual(
        d,
        s,
        fresh.map((code, i) => ({ code, title: found[i]!.title, units: found[i]!.units })),
      );
      d.history = d.history.filter((h) => !fresh.includes(h.code));
      markReviewed(d, s);
      fresh.forEach((c, i) => d.history.push({ code: c, title: found[i]!.title, units: found[i]!.units, sem: s, grade: '' }));
    });
    const missing = fresh.filter((_, i) => !found[i]!.found);
    setMessage(`Added ${fresh.length} course${fresh.length > 1 ? 's' : ''}.${missing.length ? ` ${missing.join(', ')} not found, so added as 4 units.` : ''}`);
  };

  /** A NUSMods link is what you actually took that semester: its courses are added and the other suggestions are left for later. */
  const addLink = (sem: string) => {
    const parsed = parseShareUrl(link);
    if (!parsed) return setMessage('Not a NUSMods share link.');
    const codes = Object.keys(parsed.modules);
    if (codes.length === 0) return setMessage('No courses in that link.');
    setLink('');
    setPasteSem('');
    set((d) => {
      const other = d.assumedPool.filter((p) => p.sem === sem && !codes.includes(p.code)).map((p) => p.code);
      d.skipped = [...new Set([...(d.skipped ?? []), ...other])];
      d.history = d.history.filter((h) => !other.includes(h.code));
    });
    void addCourses(codes, sem);
  };

  const isChoice = (h: { options?: string[] }) => (h.options?.length ?? 0) > 1;
  /** Past semesters with suggestions the student hasn't confirmed or changed yet. */
  const unanswered = past.filter((x) => !a.reviewedSems.includes(x.id) && assumed.some((h) => h.sem === x.id) && !a.history.some((h) => h.sem === x.id)).map((x) => x.id);
  /** Marks a usual course taken again. */
  const take = (h: { code: string; title: string; units: number; sem: string }) =>
    set((d) => {
      d.skipped = (d.skipped ?? []).filter((x) => x !== h.code);
      if (!d.history.some((x) => x.code === h.code)) d.history.push({ code: h.code, title: h.title, units: h.units, sem: h.sem, grade: '' });
      markReviewed(d, h.sem);
    });
  /** Removes a course. A usual one is left for later; in a semester not answered yet, the rest count as taken. */
  const drop = (code: string, sem: string, own: boolean, answered: boolean) => {
    set((d) => {
      if (!own) d.skipped = [...new Set([...(d.skipped ?? []), code])];
      if (!answered) tickAllUsual(d, [sem], gone);
      d.history = d.history.filter((x) => x.code !== code);
      markReviewed(d, sem);
    });
    setMessage(own ? `Removed ${code}.` : `${code} left for later.`);
  };

  // One card per requirement with options: the student taps the course they took, or None yet.
  const [allOptions, setAllOptions] = useState<string[]>([]);
  const choiceCard = (c: WizardState['assumedPool'][number], sem: string) => {
    const options = c.options ?? [];
    const taken = a.history.find((x) => x.code === c.code);
    const SHOWN = 6;
    const expanded = allOptions.includes(c.group ?? c.code);
    // Keep the list's own order so chips don't jump; only a suggestion past the first few moves to the front.
    const ordered = expanded || (options.indexOf(c.code) >= 0 && options.indexOf(c.code) < SHOWN) ? options : [c.code, ...options.filter((o) => o !== c.code)];
    const shown = expanded ? ordered : ordered.slice(0, SHOWN);
    const name = c.group ?? (degree && requirementLabel(data, degree, c.code)?.text) ?? 'Choose one';
    return (
      <li key={`choice-${c.group ?? c.code}`} data-code={c.code} className="flex flex-col gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-2 text-[13px]">
        <p className="m-0">
          <b>{name}</b> <span className="text-muted">· tap the one you took</span>
        </p>
        <ChipGroup
          label={`${name}: course taken`}
          size="sm"
          options={[...shown.map((o) => ({ value: o, label: o })), { value: '', label: 'None yet' }]}
          value={taken ? c.code : null}
          more={!expanded && ordered.length > SHOWN ? { label: `+${ordered.length - SHOWN} more`, onClick: () => setAllOptions((x) => [...x, c.group ?? c.code]) } : undefined}
          onChange={(code) =>
            set((d) => {
              markReviewed(d, c.sem);
              if (!code) {
                // None yet: the card goes away; the requirement is planned for later.
                d.history = d.history.filter((x) => x.code !== c.code);
                d.skipped = [...new Set([...(d.skipped ?? []), c.code])];
                return;
              }
              const info = courseInfo(data, code, yearOf(c.sem));
              swapUsual(d, c.code, { code, title: info?.t ?? code, units: info?.u ?? c.units });
              if (!d.history.some((x) => x.code === code)) d.history.push({ code, title: info?.t ?? code, units: info?.u ?? c.units, sem: c.sem, grade: '' });
            })
          }
        />
        {taken && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1">
              <b>{taken.code}</b> <span className="text-muted">{taken.title}</span>
              {taken.sem !== sem && <span className="text-muted"> · in {semesters.find((x) => x.id === taken.sem)?.label}</span>}
            </span>
            <span className="text-muted">{taken.units}u</span>
          </div>
        )}
      </li>
    );
  };

  const poly = a.entryPath === 'poly';
  const addExemption = async () => {
    const upper = exemptCode.trim().toUpperCase();
    if (!/^[A-Z]{2,4}\d{4}[A-Z]{0,3}$/.test(upper)) return setExemptMsg('Enter a full course code, for example IS2101.');
    if (a.apc?.courses.some((c) => c.code === upper)) return setExemptMsg(`${upper} is already listed.`);
    setExemptCode('');
    const info = await lookup(upper, semesters[0]?.id ?? '');
    set((d) => {
      d.apc = { ue: d.apc?.ue ?? false, courses: [...(d.apc?.courses ?? []), { code: upper, title: info.title, units: info.units }] };
      // An exempted course is not also taken in a semester.
      d.history = d.history.filter((h) => h.code !== upper);
    });
    setExemptMsg(info.found ? `Added ${upper}.` : `${upper} not found, so added as 4 units.`);
  };

  const ueRoom = (resolveDegree(data, a.degreeId, a.matricYear, a.combination)?.requirements ?? [])
    .filter((r) => r.categories.includes('UE'))
    .reduce((n, r) => n + (r.units ?? 0), 0);
  return (
    <div className="flex flex-col gap-5">
      <ChoiceField label="How did you get into NUS?">
        <ChipGroup
          label="How did you get into NUS"
          size="sm"
          options={ENTRY_PATHS}
          value={a.entryPath}
          onChange={(v) =>
            set((d) => {
              d.entryPath = v;
              // The 20-unit block only fits degrees with at least 20 units of unrestricted electives.
              if (v === 'poly') d.apc ??= { ue: ueRoom >= 20, courses: [] };
              else delete d.apc;
            })
          }
        />
      </ChoiceField>

      {a.entryPath !== '' && !a.apc && (
        <button type="button" onClick={() => set((d) => void (d.apc = { ue: false, courses: [] }))} className="min-h-9 self-start rounded-lg text-[13px] font-medium text-accent">
          Have course exemptions?
        </button>
      )}

      {a.apc && (
        <section aria-labelledby="apc-title" className="flex flex-col gap-3 rounded-xl border border-line p-3">
          <h3 id="apc-title" className="m-0 text-sm font-semibold">
            Exemptions
          </h3>
          {poly && (
            <ChoiceField label="20u of unrestricted electives exempted?" hint={'NUS gives this to approved Singapore polytechnic diplomas.\nCheck your offer letter or EduRec.'}>
              <ChipGroup
                label="20 units of unrestricted electives exempted"
                size="sm"
                options={[
                  { value: 'yes', label: 'Yes' },
                  { value: 'no', label: 'No' },
                ]}
                value={a.apc.ue ? 'yes' : 'no'}
                onChange={(v) => set((d) => void (d.apc!.ue = v === 'yes'))}
              />
            </ChoiceField>
          )}
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium">Course exemptions</span>
            <span className="text-xs text-muted">{poly ? 'Up to 20u more, depending on your diploma.' : 'Courses NUS has already given you credit for.'}</span>
            {poly && (
              <a href={exemptionsLink(a.degreeId)} target="_blank" rel="noreferrer" className="text-xs text-accent">
                Find your diploma’s list
              </a>
            )}
            {a.apc.courses.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {a.apc.courses.map((c) => (
                  <li key={c.code} className="flex items-center gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-1.5 text-[13px]">
                    <span className="min-w-0 flex-1">
                      <b>{c.code}</b> <span className="text-muted">{c.title}</span>
                    </span>
                    <span className="text-muted">{c.units}u</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${c.code}`}
                      onClick={() => set((d) => void (d.apc!.courses = d.apc!.courses.filter((x) => x.code !== c.code)))}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void addExemption();
              }}
            >
              <Input
                value={exemptCode}
                onChange={(e) => setExemptCode(e.target.value)}
                placeholder="Course code, e.g. IS2101"
                aria-label="Exempted course code"
                autoCapitalize="characters"
                autoComplete="off"
              />
              <Button type="submit" disabled={!exemptCode.trim()}>
                <Plus aria-hidden /> Add
              </Button>
            </form>
            <p role="status" aria-live="polite" className="m-0 min-h-4 text-xs text-muted">
              {exemptMsg}
            </p>
          </div>
        </section>
      )}

      <ChoiceField label="A-level H2 Math or equivalent?" hint="Lets us skip bridging course warnings.">
        <ChipGroup
          label="A-level H2 Math or equivalent"
          size="sm"
          options={[
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' },
          ]}
          value={a.entryQualified ? 'yes' : 'no'}
          onChange={(v) => set((d) => void (d.entryQualified = v === 'yes'))}
        />
      </ChoiceField>

      {past.length === 0 ? (
        <p className="m-0 text-muted">Nothing to add in your first semester.</p>
      ) : (
        <>
          {assumed.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3 text-[13px]">
              <span className="flex flex-col">
                <b>These are the usual courses for your degree.</b>
                <span className="text-muted">Confirm each semester, or tap Some are different.</span>
              </span>
              {unanswered.length > 0 && (
                <Button size="sm" variant="soft" onClick={() => set((d) => tickAllUsual(d, unanswered, gone))}>
                  <Check aria-hidden /> Took them all
                </Button>
              )}
            </div>
          )}

          {past.map((s) => {
            const suggested = assumed.filter((h) => h.sem === s.id);
            const taken = a.history.filter((h) => h.sem === s.id);
            const answered = a.reviewedSems.includes(s.id) || taken.length > 0;
            const has = (code: string) => a.history.some((x) => x.code === code);
            // Once answered, a requirement with options gets a card to pick the one taken, unless it is left for later.
            const choices = answered ? suggested.filter((h) => isChoice(h) && !a.skipped?.includes(h.code)) : [];
            const choiceCodes = new Set(choices.map((h) => h.code));
            // Before answering, the usual courses are listed as if taken; after, those not taken turn grey.
            const shown = answered ? taken.filter((h) => !choiceCodes.has(h.code)) : suggested.filter((h) => !a.skipped?.includes(h.code));
            const notTaken = answered ? suggested.filter((h) => !has(h.code) && !choiceCodes.has(h.code)) : [];
            const different = editing.includes(s.id) || notTaken.length > 0 || choices.some((c) => !has(c.code));
            const units = taken.reduce((n, r) => n + r.units, 0);
            const pasting = pasteSem === s.id;
            const pool = new Map(suggested.map((h) => [h.code, h]));
            const items = [...shown.map((h) => ({ h, off: false })), ...notTaken.map((h) => ({ h, off: true }))].sort((x, y) => x.h.code.localeCompare(y.h.code));

            return (
              <section
                key={s.id}
                id={`history-${s.id}`}
                aria-label={s.label}
                className={cn('flex scroll-mt-4 flex-col gap-2 rounded-xl border p-3 text-[13px]', different ? 'border-accent' : 'border-line')}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="m-0 flex min-h-9 items-center gap-1.5 text-[13px]">
                    {answered && taken.length > 0 && <Check className="size-4 text-good" aria-hidden />}
                    <b>{s.label}</b>
                    {answered && (
                      <span className="font-normal text-muted">
                        · {taken.length} course{taken.length === 1 ? '' : 's'}
                        {units > 0 && ` · ${units}u`}
                      </span>
                    )}
                  </h3>
                </div>
                {suggested.length > 0 && (
                  <div data-looks-right={answered ? undefined : true} className="flex flex-col gap-2">
                    <span role="status" className="text-xs font-medium">
                      {answered ? 'Confirmed' : 'Unconfirmed · Check the suggested courses below'}
                    </span>
                    <UsualChoice
                      label={`Usual courses in ${s.label}`}
                      answered={answered}
                      different={different}
                      // Confirm suggestions once. Returning from edit mode preserves individual changes.
                      onChange={(v) => {
                        if (v) return edit(s.id);
                        if (!answered) set((d) => tickAllUsual(d, [s.id], gone));
                        edit(s.id, false);
                      }}
                    />
                    {different && (
                      <div className="text-muted">
                        <p className="m-0">Tap × on any you didn’t take.</p>
                        <p className="m-0">Then add what you took instead.</p>
                      </div>
                    )}
                  </div>
                )}
                {(items.length > 0 || choices.length > 0) && (
                  <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                    {items.map(({ h, off }) => {
                      const usual = pool.get(h.code);
                      // Your own additions have nothing to fall back to, so × removes them.
                      const own = !assumed.some((x) => x.code === h.code);
                      return (
                        <li
                          key={h.code}
                          data-code={h.code}
                          className={cn(
                            'flex items-center gap-2 rounded-[10px] border border-line bg-surface py-1.5 pl-2.5 pr-1.5',
                            off && 'border-dashed border-line-strong bg-transparent text-muted',
                          )}
                        >
                          {/* On narrow screens the tag and units wrap under the name; the action stays on the right. */}
                          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                            <span className={cn('min-w-0 flex-1 basis-48', off && 'line-through decoration-muted')}>
                              <b className={cn(off ? 'text-muted' : 'text-ink')}>{h.code}</b> <span className="text-muted">{h.title}</span>
                              {!answered && usual && isChoice(usual) && <span className="text-muted"> · or another {usual.group ?? 'option'} course</span>}
                            </span>
                            <span className="ml-auto flex flex-wrap items-center gap-2">
                              {neededFor.has(h.code) ? (
                                <Badge>Needed for {neededFor.get(h.code)}</Badge>
                              ) : (
                                degree && <RequirementTag data={data} degree={degree} code={h.code} on={!off} />
                              )}
                              {a.history.some((x) => x.code === h.code && x.taken) && <Badge>Exchange</Badge>}
                              <span className="text-muted">{h.units}u</span>
                            </span>
                          </span>
                          {off ? (
                            <button
                              type="button"
                              aria-label={`Add ${h.code}`}
                              onClick={() => take(h)}
                              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-good-soft px-2.5 font-semibold text-good hover:bg-good/15 md:min-h-8"
                            >
                              <Plus className="size-3.5" aria-hidden /> Add
                            </button>
                          ) : (
                            <button
                              type="button"
                              aria-label={own ? `Remove ${h.code}` : `Didn’t take ${h.code}`}
                              onClick={() => drop(h.code, s.id, own, answered)}
                              className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
                            >
                              <X className="size-4" aria-hidden />
                            </button>
                          )}
                        </li>
                      );
                    })}
                    {choices.map((c) => choiceCard(c, s.id))}
                  </ul>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Search to add a course to ${s.label}`}
                    onClick={() => setPicking(s.id)}
                    className="flex min-h-11 min-w-0 flex-1 basis-56 items-center gap-2 rounded-[9px] border border-line-strong bg-surface px-3 text-left text-sm text-muted hover:border-accent sm:min-h-10"
                  >
                    <Search className="size-4 shrink-0" aria-hidden /> Search to add a course
                  </button>
                  <Button size="sm" variant="ghost" aria-expanded={pasting} onClick={() => setPasteSem(pasting ? '' : s.id)}>
                    <Link2 aria-hidden /> NUSMods link
                  </Button>
                </div>
                {pasting && (
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      addLink(s.id);
                    }}
                  >
                    <Input
                      autoFocus
                      aria-label={`NUSMods share link for ${s.label}`}
                      value={link}
                      onChange={(e) => setLink(e.target.value)}
                      placeholder="https://nusmods.com/timetable/sem-1/share?..."
                      inputMode="url"
                      autoComplete="off"
                    />
                    <Button type="submit" disabled={!link.trim()}>
                      <Link2 aria-hidden /> Add
                    </Button>
                  </form>
                )}
              </section>
            );
          })}

          {draft && (
            <SetupPicker
              data={data}
              a={a}
              draft={draft}
              semesters={draft.semesters}
              open={picking !== ''}
              sem={picking || undefined}
              slot={null}
              onClose={() => setPicking('')}
              onAdd={(p) => {
                set((d) => {
                  keepUsual(d, p.sem, [p]);
                  d.history = d.history.filter((h) => h.code !== p.code);
                  d.history.push({ code: p.code, title: p.title, units: p.units, sem: p.sem, grade: '', ...(p.taken !== 'nus' ? { taken: p.taken } : {}) });
                  markReviewed(d, p.sem);
                });
                setMessage(`Added ${p.code} to ${semesters.find((x) => x.id === p.sem)?.label}.`);
              }}
            />
          )}

          <p role="status" aria-live="polite" className="m-0 min-h-5 text-[13px] text-muted">
            {message}
          </p>
        </>
      )}
    </div>
  );
}
