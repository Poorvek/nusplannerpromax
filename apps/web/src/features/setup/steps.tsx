import { additionalOptions, buildDraftPlan, courseInfo, degreeOptions, resolveDegree, type CurriculumData } from '@plannerpromax/curriculum';
import { parseShareUrl } from '@plannerpromax/nusmods';
import { buildSemesters, type ResultGrade, type Slot } from '@plannerpromax/domain';
import { Check, ChevronDown, Link2, Plus, Trash2, Undo2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { ChipGroup, ChoiceField, PopoverPicker, SearchPicker } from '@/components/ui/pickers';
import { UniversityInput } from '@/components/university-input';
import { guessSepFaculty } from '@/features/exchange/sep';
import { getModule } from '@/lib/nusmods';
import { internshipPresets } from '@/features/exchange/internships';
import { cn } from '@/lib/utils';
import { followDate, markReviewed, moveCurrentSem, moveHistory, swapUsual, tickAllUsual, type Update, type WizardState } from './answers';
import { ProgrammeSearch } from './option-search';
import { requirementLabel, RequirementTag } from './pillar-tag';
import { SetupPicker, slotFromDraft } from './setup-picker';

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
  const degree = a.degreeId ? resolveDegree(data, a.degreeId, a.matricYear) : null;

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
              if (d.degreeId && !resolveDegree(data, d.degreeId, d.matricYear)) d.degreeId = '';
              followDate(d, resolveDegree(data, d.degreeId, d.matricYear)?.durationYears);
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
            label="Degree or major"
            placeholder="Search degrees"
            options={degrees.map((d) => ({ value: d.id, label: d.name }))}
            value={a.degreeId}
            onChange={(id) =>
              set((d) => {
                d.degreeId = id;
                followDate(d, resolveDegree(data, id, d.matricYear)?.durationYears);
              })
            }
          />
        </ChoiceField>
      )}
      {degree && (
        <div
          role="status"
          className={cn(
            'flex flex-col gap-0.5 whitespace-pre-line rounded-xl px-4 py-3 text-[13px]',
            degree.cohortStatus === 'published' ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn',
          )}
        >
          <b>{degree.cohortStatus === 'published' ? `Published requirements for ${ay(a.matricYear)}.` : `No published requirements for ${ay(a.matricYear)} yet.`}</b>
          {degree.cohortStatus === 'published'
            ? `${degree.requiredCourses.length} compulsory course groups and ${degree.totalUnits ?? 'unknown'} units in total.`
            : `Using the ${ay(degree.sourceCohort)} requirements as a starting point.\nCheck changes with your faculty.`}
        </div>
      )}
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
                  onChange={(id) => set((d) => void (d.combination.secondDegree = id))}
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
  const degree = resolveDegree(data, a.degreeId, a.matricYear);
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
            <span>{done > 0 ? `Next, tick what you took in the ${done} semester${done === 1 ? '' : 's'} before.` : 'Nothing to fill in from before.'}</span>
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

export function StepAway({ data, a, set }: StepProps) {
  const semesters = studySemesters(data, a);
  const now = semesters.findIndex((s) => s.id === a.currentSem);
  const ahead = semesters.filter((s) => s.index >= now && s.type !== 3);
  const label = (id: string) => semesters.find((s) => s.id === id)?.label;
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="exchange-title" className="flex flex-col gap-2">
        <h3 id="exchange-title" className="m-0 text-sm font-semibold">
          Exchange
        </h3>
        <p className="m-0 text-[13px] text-muted">
          We start you with electives here.
          <br />
          Core courses can be mapped too, from the Exchange page.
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
      </section>

      <section aria-labelledby="internship-title" className="flex flex-col gap-3">
        <h3 id="internship-title" className="m-0 text-sm font-semibold">
          Internships
        </h3>
        {a.internships.map((i, idx) => (
          <div key={idx} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[1fr_110px_auto] sm:items-end">
            <Field label="Name">
              <Input value={i.name} maxLength={200} onChange={(e) => set((d) => void (d.internships[idx]!.name = e.target.value))} placeholder="For example a summer internship" />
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
      </section>

      {a.exchangeSems.length > 0 && (
        <section aria-labelledby="host-title" className="flex flex-col gap-3">
          <h3 id="host-title" className="m-0 text-sm font-semibold">
            Host universities <span className="font-normal text-muted">(optional)</span>
          </h3>
          {semesters
            .filter((s) => a.exchangeSems.includes(s.id))
            .map((s) => (
              <ChoiceField key={s.id} label={`Host university for ${label(s.id)}`}>
                <UniversityInput
                  faculty={guessSepFaculty(a.degreeId)}
                  label={`Host university for ${label(s.id)}`}
                  value={a.exchangeHosts[s.id] ?? ''}
                  onCommit={(v) => set((d) => void (d.exchangeHosts[s.id] = v))}
                />
              </ChoiceField>
            ))}
        </section>
      )}
    </div>
  );
}

/** "Y1S2" to "Y1 S2", as on the preview's Move picker. */
const semShortId = (id: string) => id.replace(/^Y(\d+)S(\d)$/, 'Y$1 S$2').replace(/^Y(\d+)ST$/, 'Y$1 ST');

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
  // Elective spaces in past semesters, so courses already taken can fill them. Picking is optional.
  const draft = useMemo(() => buildDraftPlan(data, a), [data, a]);
  const [picking, setPicking] = useState<{ sem: string; slot: Slot | null } | null>(null);
  // Unconfirmed suggestions would otherwise count as empty room, so electives come from the plan as it would be after "Yes".
  const confirmed = useMemo(() => {
    const d = structuredClone(a);
    tickAllUsual(
      d,
      d.assumedPool.map((p) => p.sem).filter((x) => !a.reviewedSems.includes(x) && !a.history.some((h) => h.sem === x)),
    );
    return buildDraftPlan(data, d);
  }, [data, a]);
  const pastSpaces = (sem: string) => (confirmed?.slots ?? []).filter((x) => x.sem === sem && (x.kind === 'elective' || x.kind === 'basket'));
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [exemptCode, setExemptCode] = useState('');
  const [exemptMsg, setExemptMsg] = useState('');

  const assumed = a.assumedPool;
  const degree = resolveDegree(data, a.degreeId, a.matricYear);
  // Each past semester folds to one line; the first starts open.
  // Each past semester is confirmed in one tap; only "Some are different" opens the editable list.
  const [editing, setEditing] = useState<string[]>([]);
  // A course tapped in a confirmed semester: its row opens, scrolls into view and is briefly highlighted.
  const [focusCode, setFocusCode] = useState('');
  useEffect(() => {
    if (!focusCode) return;
    const el = document.querySelector<HTMLElement>(`[data-code="${focusCode}"]`);
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    el?.querySelector<HTMLElement>('button, [role=checkbox], [role=radio]')?.focus({ preventScroll: true });
    const t = setTimeout(() => setFocusCode(''), 1600);
    return () => clearTimeout(t);
  }, [focusCode]);
  const edit = (id: string, on = true) => setEditing((o) => (on ? (o.includes(id) ? o : [...o, id]) : o.filter((x) => x !== id)));
  const [openSpaces, setOpenSpaces] = useState<string[]>([]);
  const [pasteSem, setPasteSem] = useState('');
  const usual = new Map(assumed.map((h) => [h.code, h]));
  const yearOf = (sem: string) => a.matricYear + Math.floor(semesters.findIndex((x) => x.id === sem) / 3);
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

  /** Adds courses as entered by the student. An assumed copy elsewhere moves to the chosen semester. */
  const addCourses = async (codes: string[], s: string) => {
    const fresh = codes.filter((c) => !a.history.some((h) => h.code === c && !h.assumed));
    if (fresh.length === 0) return setMessage(codes.length === 1 ? `${codes[0]} is already listed.` : 'All of these are already listed.');
    setMessage(`Adding ${fresh.join(', ')}...`);
    const found = await Promise.all(fresh.map((c) => lookup(c, s)));
    set((d) => {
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
  const toggleAssumed = (h: { code: string; title: string; units: number; sem: string }, on: boolean) =>
    set((d) => {
      markReviewed(d, h.sem);
      d.history = on ? d.history.filter((x) => x.code !== h.code) : [...d.history, { code: h.code, title: h.title, units: h.units, sem: h.sem, grade: '' }];
    });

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
      <li
        key={`choice-${c.group ?? c.code}`}
        data-code={c.code}
        className={cn(
          'flex flex-col gap-2 rounded-[10px] border-[1.5px] border-dashed border-line-dashed px-3 py-2.5 text-[13px] transition-shadow',
          focusCode === c.code && 'ring-2 ring-accent',
        )}
      >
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

  const addExemption = async () => {
    const upper = exemptCode.trim().toUpperCase();
    if (!/^[A-Z]{2,4}\d{4}[A-Z]{0,3}$/.test(upper)) return setExemptMsg('Enter a full course code, for example IS2101.');
    if (a.apc?.courses.some((c) => c.code === upper)) return setExemptMsg(`${upper} is already listed.`);
    setExemptCode('');
    const info = await lookup(upper, semesters[0]?.id ?? '');
    set((d) => {
      d.apc = { ue: d.apc?.ue ?? ueRoom >= 20, courses: [...(d.apc?.courses ?? []), { code: upper, title: info.title, units: info.units }] };
      // An exempted course is not also taken in a semester.
      d.history = d.history.filter((h) => h.code !== upper);
    });
    setExemptMsg(info.found ? `Added ${upper}.` : `${upper} not found, so added as 4 units.`);
  };

  const ueRoom = (resolveDegree(data, a.degreeId, a.matricYear)?.requirements ?? []).filter((r) => r.categories.includes('UE')).reduce((n, r) => n + (r.units ?? 0), 0);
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

      {a.entryPath === 'poly' && a.apc && (
        <section aria-labelledby="apc-title" className="flex flex-col gap-3 rounded-xl border border-line p-3">
          <h3 id="apc-title" className="m-0 text-sm font-semibold">
            Polytechnic exemptions
          </h3>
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
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium">Course exemptions</span>
            <span className="text-xs text-muted">Up to 20u more, depending on your diploma.</span>
            <a href={exemptionsLink(a.degreeId)} target="_blank" rel="noreferrer" className="text-xs text-accent">
              Find your diploma’s list
            </a>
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
                <span className="text-muted">Confirm each semester you’ve done.</span>
                <span className="text-muted">Took something different? Tap “Some are different”.</span>
                <span className="text-muted">Add electives under each semester.</span>
                <span className="text-muted">Grades come later, on your plan.</span>
              </span>
              {unanswered.length > 0 && (
                <Button size="sm" variant="soft" onClick={() => set((d) => tickAllUsual(d, unanswered))}>
                  <Check aria-hidden /> Took them all
                </Button>
              )}
            </div>
          )}

          {past.map((s) => {
            // A requirement with options gets its own card; the rest are a checklist.
            const skipped = assumed.filter((h) => h.sem === s.id && a.skipped?.includes(h.code));
            const choices = assumed.filter((h) => h.sem === s.id && isChoice(h) && !skipped.includes(h));
            const choiceCodes = new Set([...choices, ...skipped].map((h) => h.code));
            const rows = a.history.filter((h) => h.sem === s.id && !choiceCodes.has(h.code));
            const unticked = assumed.filter((h) => h.sem === s.id && !isChoice(h) && !skipped.includes(h) && !a.history.some((x) => x.code === h.code));
            const picked = choices.filter((h) => a.history.some((x) => x.code === h.code)).length;
            const done = rows.length + picked;
            const total = done + unticked.length + choices.length - picked;
            // Elective spaces sit behind one line, so ticking a course doesn't suddenly add a list.
            const spaces = pastSpaces(s.id);
            const spacesOpen = openSpaces.includes(s.id);
            const units = a.history.filter((h) => h.sem === s.id).reduce((n, r) => n + r.units, 0);
            const taken = a.history.filter((h) => h.sem === s.id);
            const suggested = assumed.filter((h) => h.sem === s.id);
            const answered = a.reviewedSems.includes(s.id) || taken.length > 0;
            const mode = editing.includes(s.id) ? 'edit' : suggested.length === 0 ? (taken.length ? 'done' : 'empty') : answered ? 'done' : 'ask';
            const pasting = pasteSem === s.id;
            // Elective spaces are offered the same way whether the semester is confirmed, unanswered or being edited.
            // No count: students may take more electives than the usual load. Spaces are suggestions, plus any course.
            const electives = (addAny: boolean) =>
              (spaces.length > 0 || (addAny && mode === 'done')) && (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  <li>
                    <button
                      type="button"
                      aria-expanded={spacesOpen}
                      onClick={() => setOpenSpaces((o) => (spacesOpen ? o.filter((x) => x !== s.id) : [...o, s.id]))}
                      className="flex min-h-11 w-full items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-line-dashed px-2.5 py-2 text-left text-[13px] text-muted hover:border-accent hover:text-accent"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="font-medium text-ink">Any electives here?</span>
                      </span>
                      <ChevronDown className={cn('size-4 shrink-0 transition-transform', spacesOpen && 'rotate-180')} aria-hidden />
                    </button>
                  </li>
                  {(spacesOpen ? spaces : []).map((x, i) => (
                    <li key={`${x.label}-${i}`}>
                      <button
                        type="button"
                        onClick={() => setPicking({ sem: s.id, slot: slotFromDraft(x, `${s.id}-${i}`) })}
                        className="flex min-h-11 w-full items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-line-dashed px-2.5 py-2 text-left text-[13px] text-muted hover:border-accent hover:text-accent"
                      >
                        <Plus className="size-4 shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="font-medium">Pick:</span> {x.label}
                        </span>
                        <span>{x.units}u</span>
                      </button>
                    </li>
                  ))}
                  {spacesOpen && addAny && (
                    <li>
                      <button
                        type="button"
                        onClick={() => setPicking({ sem: s.id, slot: null })}
                        className="flex min-h-11 w-full items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-line-dashed px-2.5 py-2 text-left text-[13px] text-muted hover:border-accent hover:text-accent"
                      >
                        <Plus className="size-4 shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1 font-medium">Add any course</span>
                      </button>
                    </li>
                  )}
                </ul>
              );
            const pasteForm = pasting && (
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
            );

            if (mode !== 'edit')
              return (
                <section key={s.id} id={`history-${s.id}`} aria-label={s.label} className="flex scroll-mt-4 flex-col gap-2 rounded-xl border border-line p-3 text-[13px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 flex items-center gap-1.5 text-[13px]">
                      {mode === 'done' && taken.length > 0 && <Check className="size-4 text-good" aria-hidden />}
                      <b>{s.label}</b>
                      <span className="font-normal text-muted">
                        {mode === 'done'
                          ? taken.length
                            ? `· ${taken.length} course${taken.length === 1 ? '' : 's'}${units ? ` · ${units}u` : ''}`
                            : '· none taken'
                          : mode === 'empty'
                            ? '· nothing yet'
                            : ''}
                      </span>
                    </h3>
                    {mode !== 'ask' && (
                      <Button size="sm" variant="ghost" onClick={() => edit(s.id)}>
                        {mode === 'done' ? 'Edit' : 'Add courses'}
                      </Button>
                    )}
                  </div>
                  {mode === 'done' &&
                    (taken.length ? (
                      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                        {taken.map((h) => (
                          <li key={h.code}>
                            <button
                              type="button"
                              title={h.title}
                              aria-label={`Edit ${h.code}`}
                              onClick={() => {
                                edit(s.id);
                                setFocusCode(h.code);
                              }}
                              className="min-h-8 rounded-full border border-line bg-surface px-3 font-medium text-ink hover:border-accent hover:text-accent"
                            >
                              {h.code}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="m-0 text-muted">Its usual courses are planned for later.</p>
                    ))}
                  {mode === 'ask' && (
                    <>
                      <p className="m-0 text-muted">Did you take these?</p>
                      <ul className="m-0 flex list-none flex-col gap-1 p-0">
                        {suggested
                          .filter((h) => !a.skipped?.includes(h.code))
                          .map((h) => (
                            <li key={h.code}>
                              <b>{h.code}</b> <span className="text-muted">{h.title}</span>
                              {isChoice(h) && <span className="text-muted"> · or another {h.group ?? 'option'} course</span>}
                            </li>
                          ))}
                      </ul>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="soft" data-looks-right aria-label={`Took all usual courses in ${s.label}`} onClick={() => set((d) => tickAllUsual(d, [s.id]))}>
                          <Check aria-hidden /> Yes, all of these
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            set((d) => markReviewed(d, s.id));
                            edit(s.id);
                          }}
                        >
                          Some are different
                        </Button>
                        <Button size="sm" variant="ghost" aria-expanded={pasting} onClick={() => setPasteSem(pasting ? '' : s.id)}>
                          <Link2 aria-hidden /> Paste NUSMods link
                        </Button>
                      </div>
                    </>
                  )}
                  {pasteForm}
                  {electives(true)}
                </section>
              );

            return (
              <section key={s.id} id={`history-${s.id}`} aria-label={s.label} className="flex scroll-mt-4 flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px]">
                  <h3 className="m-0 flex min-h-10 min-w-0 flex-1 items-center text-[13px]">
                    <span>
                      <b>{s.label}</b>{' '}
                      <span className="font-normal text-muted">
                        · {total > done ? `${done} of ${total} ticked` : `${done} course${done === 1 ? '' : 's'}`}
                        {units > 0 && ` · ${units}u`}
                      </span>
                    </span>
                  </h3>
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => {
                      set((d) => markReviewed(d, s.id));
                      edit(s.id, false);
                    }}
                  >
                    <Check aria-hidden /> Done
                  </Button>
                </div>
                {
                  <>
                    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                      {[...rows, ...unticked.map((h) => ({ ...h, grade: '' as ResultGrade, assumed: true, off: true }))]
                        .sort((x, y) => x.code.localeCompare(y.code))
                        .map((h) => {
                          const off = 'off' in h;
                          // Your own additions have nothing to fall back to, so they get a remove button instead of a tick.
                          const own = !usual.has(h.code);
                          return (
                            <li
                              key={h.code}
                              data-code={h.code}
                              className={cn(
                                'relative flex flex-wrap items-center gap-2 rounded-[10px] border border-line bg-surface py-1.5 pl-2.5 pr-2.5 text-[13px] transition-shadow sm:pr-11',
                                off && 'border-dashed bg-transparent',
                                focusCode === h.code && 'ring-2 ring-accent',
                              )}
                            >
                              {!own && (
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={!off}
                                  aria-label={`Took ${h.code}`}
                                  onClick={() => {
                                    if (h.assumed) return toggleAssumed(h, !off);
                                    // A course you added has nothing to fall back to, so unticking removes it.
                                    set((d) => {
                                      d.history = d.history.filter((x) => x.code !== h.code);
                                      markReviewed(d, s.id);
                                    });
                                    setMessage(`Removed ${h.code}.`);
                                  }}
                                  className={cn(
                                    'flex size-6 shrink-0 items-center justify-center rounded-md border',
                                    off ? 'border-line-strong bg-surface' : 'border-accent bg-accent text-inverse',
                                  )}
                                >
                                  {!off && <Check className="size-4" aria-hidden />}
                                </button>
                              )}
                              <span className={cn('min-w-0 flex-1 max-sm:pr-8', off && 'text-muted')}>
                                <b>{h.code}</b> <span className="text-muted">{h.title}</span>
                              </span>
                              {/* On phones the controls get a line of their own, lined up under the name. */}
                              <span className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:pl-8">
                                {degree && <RequirementTag data={data} degree={degree} code={h.code} on={!off} />}
                                <span className="text-muted">{h.units}u</span>

                                {!off && past.length > 1 && (
                                  <PopoverPicker
                                    label={`Move ${h.code}`}
                                    placeholder="Move"
                                    columns={3}
                                    options={past.filter((x) => x.id !== h.sem).map((x) => ({ value: x.id, label: semShortId(x.id) }))}
                                    value=""
                                    onChange={(id) => {
                                      if (id === h.sem) return;
                                      set((d) => moveHistory(d, h.code, id));
                                      setMessage(`Moved ${h.code} to ${semesters.find((x) => x.id === id)?.label}.`);
                                    }}
                                    className="shrink-0 whitespace-nowrap px-2"
                                  />
                                )}
                                {/* Suggestions are only suggestions: any course can be removed. A suggested one is left for later. */}
                                {
                                  <button
                                    type="button"
                                    aria-label={`Remove ${h.code}`}
                                    onClick={() => {
                                      set((d) => {
                                        d.history = d.history.filter((x) => x.code !== h.code);
                                        if (!own) d.skipped = [...new Set([...(d.skipped ?? []), h.code])];
                                        markReviewed(d, s.id);
                                      });
                                      setMessage(own ? `Removed ${h.code}.` : `${h.code} left for later.`);
                                    }}
                                    className="absolute right-1 top-1 grid size-9 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
                                  >
                                    <X className="size-4" aria-hidden />
                                  </button>
                                }
                              </span>
                            </li>
                          );
                        })}
                      {choices.map((c) => choiceCard(c, s.id))}
                      {skipped.length > 0 && (
                        <li className="flex flex-wrap items-center gap-x-1.5 gap-y-1 px-1 text-[13px] text-muted">
                          <span>Left for later:</span>
                          {skipped.map((c) => {
                            const name = isChoice(c) ? (c.group ?? c.code) : c.code;
                            return (
                              <button
                                key={c.code}
                                type="button"
                                aria-label={`Bring back ${name}`}
                                title="Bring it back"
                                onClick={() => set((d) => void (d.skipped = (d.skipped ?? []).filter((x) => x !== c.code)))}
                                className="inline-flex min-h-8 items-center gap-1 rounded-full border border-dashed border-line-strong px-2.5 font-medium text-ink hover:border-accent hover:text-accent"
                              >
                                <Undo2 className="size-3.5" aria-hidden /> {name}
                              </button>
                            );
                          })}
                        </li>
                      )}
                    </ul>
                    {electives(false)}
                    <button
                      type="button"
                      onClick={() => setPicking({ sem: s.id, slot: null })}
                      className="flex min-h-9 items-center gap-1 self-start text-[13px] font-medium text-accent hover:underline"
                    >
                      <Plus className="size-4" aria-hidden /> Add a course to {s.label}
                    </button>
                    <button
                      type="button"
                      aria-expanded={pasting}
                      onClick={() => setPasteSem(pasting ? '' : s.id)}
                      className="flex min-h-9 items-center gap-1 self-start text-[13px] font-medium text-accent hover:underline"
                    >
                      <Link2 className="size-4" aria-hidden /> Paste a NUSMods link for {s.label}
                    </button>
                    {pasteForm}
                  </>
                }
              </section>
            );
          })}

          {draft && (
            <SetupPicker
              data={data}
              a={a}
              draft={draft}
              semesters={draft.semesters}
              open={picking !== null}
              sem={picking?.sem}
              slot={picking?.slot ?? null}
              onClose={() => setPicking(null)}
              onAdd={(p) => {
                const forSpace = picking?.slot != null;
                set((d) => {
                  d.history = d.history.filter((h) => h.code !== p.code);
                  d.history.push({ code: p.code, title: p.title, units: p.units, sem: p.sem, grade: '', ...(forSpace ? { category: p.category } : {}) });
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
