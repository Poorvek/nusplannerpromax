import { additionalOptions, courseInfo, degreeOptions, generatePlan, resolveDegree, type CurriculumData } from '@plannermax/curriculum';
import { buildSemesters, LETTER_GRADES, type ResultGrade } from '@plannermax/domain';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { ChipGroup, ChoiceField, PopoverPicker, SearchPicker, SemesterPicker } from '@/components/ui/pickers';
import { UniversityInput } from '@/components/university-input';
import { getModule } from '@/lib/nusmods';
import { cn } from '@/lib/utils';
import type { Update, WizardState } from './answers';
import { ProgrammeSearch } from './option-search';

interface StepProps {
  data: CurriculumData;
  a: WizardState;
  set: Update;
}

const ay = (y: number) => `AY${y}/${String(y + 1).slice(2)}`;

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
            })
          }
        />
      </ChoiceField>
      <ChoiceField label="Faculty or school">
        <SearchPicker
          label="Faculty or school"
          placeholder="Search faculties"
          options={data.catalogue.faculties.map((f) => ({ value: f.id, label: f.name }))}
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
        <ChoiceField label="Degree or major" hint={`${degrees.length} options for the ${ay(a.matricYear)} intake.`}>
          <SearchPicker
            key={a.facultyId}
            label="Degree or major"
            placeholder="Search degrees"
            options={degrees.map((d) => ({ value: d.id, label: d.name }))}
            value={a.degreeId}
            onChange={(id) => set((d) => void (d.degreeId = id))}
          />
        </ChoiceField>
      )}
      {degree && (
        <div role="status" className={cn('rounded-xl px-4 py-3 text-[13px]', degree.cohortStatus === 'published' ? 'bg-good-soft text-good' : 'bg-warn-soft text-[#6b3f00]')}>
          <b>{degree.cohortStatus === 'published' ? `Published requirements for ${ay(a.matricYear)}.` : `No published requirements for ${ay(a.matricYear)} yet.`}</b>{' '}
          {degree.cohortStatus === 'published'
            ? `${degree.requiredCourses.length} compulsory course groups and ${degree.totalUnits ?? 'unknown'} units in total.`
            : `Using the ${ay(degree.sourceCohort)} requirements as a starting point. Check changes with your faculty.`}
        </div>
      )}
    </div>
  );
}

export function StepProgrammes({ data, a, set }: StepProps) {
  const majors = additionalOptions(data, 'major', a.matricYear, a.degreeId);
  const minors = additionalOptions(data, 'minor', a.matricYear, a.degreeId);
  const secondDegrees = a.secondFacultyId ? degreeOptions(data, a.secondFacultyId, a.matricYear).filter((d) => d.id !== a.degreeId) : [];
  const toggle = (key: 'secondMajors' | 'minors') => (id: string) =>
    set((d) => {
      const list = d.combination[key];
      d.combination[key] = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    });

  return (
    <div className="flex flex-col gap-6">
      <p className="m-0 text-muted">Optional.</p>
      <ProgrammeSearch label="Minors" options={minors} selected={a.combination.minors} onToggle={toggle('minors')} />
      <ProgrammeSearch label="Second majors" options={majors} selected={a.combination.secondMajors} onToggle={toggle('secondMajors')} max={2} />
      <details className="rounded-xl border border-line p-3">
        <summary className="cursor-pointer text-[13px] font-medium">Double degree</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <ChoiceField label="Second degree faculty">
            <SearchPicker
              label="Second degree faculty"
              placeholder="Search faculties"
              options={data.catalogue.faculties.map((f) => ({ value: f.id, label: f.name }))}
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
      </details>
    </div>
  );
}

function studySemesters(data: CurriculumData, a: WizardState) {
  const degree = resolveDegree(data, a.degreeId, a.matricYear);
  return buildSemesters(a.matricYear, degree?.durationYears ?? 4);
}

export function StepNow({ data, a, set }: StepProps) {
  const semesters = studySemesters(data, a);
  return (
    <div className="flex flex-col gap-4">
      <ChoiceField label="Which semester are you in now?" hint="Earlier semesters count as done.">
        <SemesterPicker
          label="Current semester"
          semesters={semesters}
          value={a.currentSem}
          onChange={(id) =>
            set((d) => {
              d.currentSem = id;
              const now = semesters.findIndex((s) => s.id === d.currentSem);
              const past = (id: string) => semesters.findIndex((s) => s.id === id) < now;
              d.exchangeSems = d.exchangeSems.filter((s) => !past(s));
              d.internships = d.internships.filter((i) => !past(i.sem));
              d.history = d.history.filter((h) => past(h.sem));
            })
          }
        />
      </ChoiceField>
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
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="exchange-title" className="flex flex-col gap-2">
        <h3 id="exchange-title" className="m-0 text-sm font-semibold">
          Exchange
        </h3>
        <p className="m-0 text-[13px] text-muted">Electives go here; compulsory courses stay out.</p>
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
                className={cn('min-h-10 rounded-full border px-3.5 text-[13px] font-medium', on ? 'border-accent bg-accent text-white' : 'border-line-strong bg-surface')}
              >
                {s.label}
              </button>
            );
          })}
        </div>
        {a.exchangeSems.map((sem) => (
          <ChoiceField key={sem} label={`Host university for ${semesters.find((s) => s.id === sem)?.label}`} hint="Optional">
            <UniversityInput
              label={`Host university for ${semesters.find((s) => s.id === sem)?.label}`}
              value={a.exchangeHosts[sem] ?? ''}
              onCommit={(v) => set((d) => void (d.exchangeHosts[sem] = v))}
            />
          </ChoiceField>
        ))}
      </section>

      <section aria-labelledby="internship-title" className="flex flex-col gap-3">
        <h3 id="internship-title" className="m-0 text-sm font-semibold">
          Internships
        </h3>
        <p className="m-0 text-[13px] text-muted">ATAP, SIP, NOC and similar.</p>
        {a.internships.map((i, idx) => (
          <div key={idx} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[1fr_110px_auto] sm:items-end">
            <Field label="Name">
              <Input value={i.name} maxLength={200} onChange={(e) => set((d) => void (d.internships[idx]!.name = e.target.value))} placeholder="For example ATAP" />
            </Field>
            <ChoiceField label="Semester" className="sm:col-span-4 sm:row-start-2">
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
                value={i.units}
                onChange={(e) => set((d) => void (d.internships[idx]!.units = Math.max(0, Number(e.target.value) || 0)))}
              />
            </Field>
            <Button variant="ghost" size="icon" aria-label={`Remove ${i.name || 'internship'}`} onClick={() => set((d) => void d.internships.splice(idx, 1))}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        <Button
          className="self-start"
          disabled={ahead.every((s) => a.exchangeSems.includes(s.id))}
          onClick={() =>
            set((d) => {
              // Default to the next free semester after this one: an internship rarely starts in the semester you are in.
              const sem = ahead.find((s) => s.index > now && !d.exchangeSems.includes(s.id) && !d.internships.some((i) => i.sem === s.id))?.id ?? ahead[0]!.id;
              d.internships.push({ sem, name: '', units: 0 });
            })
          }
        >
          <Plus aria-hidden /> Add an internship
        </Button>
      </section>
    </div>
  );
}

const GRADES: ResultGrade[] = [...LETTER_GRADES, 'S', 'U', 'CS', 'CU'];

export function StepHistory({ data, a, set }: StepProps) {
  const semesters = studySemesters(data, a);
  const now = semesters.findIndex((s) => s.id === a.currentSem);
  const past = semesters.filter((s) => s.index < now);
  const [code, setCode] = useState('');
  const [sem, setSem] = useState(past.at(-1)?.id ?? '');
  const [message, setMessage] = useState('');

  // Courses the degree expects in semesters already done: offered as one-tap suggestions.
  const suggestions = useMemo(() => {
    const degree = resolveDegree(data, a.degreeId, a.matricYear);
    if (!degree || past.length === 0) return [];
    const draft = generatePlan({
      data,
      degree,
      parts: [],
      matricYear: a.matricYear,
      semesters,
      currentSem: semesters[0]!.id,
      blockedSems: [],
      existingCodes: [],
    });
    return draft.filter((d) => d.placement === 'official' && d.sem && semesters.findIndex((s) => s.id === d.sem) < now);
  }, [data, a.degreeId, a.matricYear, semesters, past.length, now]);

  const has = (c: string) => a.history.some((h) => h.code === c);
  const addCourse = async (c: string, s: string, title?: string, units?: number) => {
    const upper = c.trim().toUpperCase();
    if (!/^[A-Z]{2,4}\d{4}[A-Z]{0,3}$/.test(upper)) return setMessage('Enter a full module code, for example CS1010A.');
    if (has(upper)) return setMessage(`${upper} is already listed.`);
    let t = title;
    let u = units;
    const year = a.matricYear + Math.floor(semesters.findIndex((x) => x.id === s) / 3);
    const info = courseInfo(data, upper, year);
    if (info) {
      t ??= info.t;
      u ??= info.u;
    } else {
      setMessage(`Looking up ${upper} on NUSMods...`);
      try {
        const { value } = await getModule(year, upper);
        t ??= value.title;
        u ??= value.moduleCredit;
      } catch {
        setMessage(`${upper} not found. Added as 4 units.`);
      }
    }
    set(
      (d) =>
        void d.history.push({
          code: upper,
          title: t ?? '',
          units: u ?? 4,
          sem: s,
          grade: '',
        }),
    );
    setCode('');
    if (info) setMessage(`Added ${upper}.`);
  };

  if (past.length === 0) {
    return <p className="m-0 text-muted">Nothing to add in your first semester.</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 text-muted">Grades optional.</p>
      {suggestions.some((s) => !has(s.code)) && (
        <section aria-labelledby="likely-title" className="flex flex-col gap-2">
          <h3 id="likely-title" className="m-0 text-sm font-semibold">
            Likely taken already
          </h3>
          <p className="m-0 text-[13px] text-muted">Tap to add.</p>
          <div className="flex flex-wrap gap-2">
            {suggestions
              .filter((s) => !has(s.code))
              .map((s) => (
                <button
                  key={s.code}
                  type="button"
                  onClick={() =>
                    set(
                      (d) =>
                        void d.history.push({
                          code: s.code,
                          title: s.title,
                          units: s.units,
                          sem: s.sem!,
                          grade: '',
                        }),
                    )
                  }
                  className="flex min-h-10 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-[13px]"
                >
                  <Plus className="size-3.5" aria-hidden />
                  <b>{s.code}</b>
                  <span className="text-muted">{semesters.find((x) => x.id === s.sem)?.label}</span>
                </button>
              ))}
          </div>
        </section>
      )}

      <form
        className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          void addCourse(code, sem);
        }}
      >
        <Field label="Module code">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="For example GEA1000" autoCapitalize="characters" autoComplete="off" />
        </Field>
        <ChoiceField label="Semester" className="sm:col-span-2 sm:row-start-2">
          <ChipGroup label="Semester taken" size="sm" options={past.map((s) => ({ value: s.id, label: s.label }))} value={sem} onChange={setSem} />
        </ChoiceField>
        <Button type="submit">
          <Plus aria-hidden /> Add
        </Button>
      </form>
      <p role="status" aria-live="polite" className="m-0 min-h-5 text-[13px] text-muted">
        {message}
      </p>

      {past.map((s) => {
        const rows = a.history.filter((h) => h.sem === s.id);
        if (!rows.length) return null;
        return (
          <details key={s.id} aria-label={s.label} className="group rounded-[10px] border border-line">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-[13px] [&::-webkit-details-marker]:hidden">
              <span>
                <b>{s.label}</b>{' '}
                <span className="text-muted">
                  · {rows.length} module{rows.length > 1 ? 's' : ''} · {rows.reduce((n, r) => n + r.units, 0)} units
                </span>
              </span>
              <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-2 pt-0">
              {rows.map((h) => (
                <li key={h.code} className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-1.5 text-[13px]">
                  <span className="min-w-0 flex-1">
                    <b>{h.code}</b> <span className="text-muted">{h.title}</span>
                  </span>
                  <Badge>{h.units}u</Badge>
                  <PopoverPicker
                    label={`Grade for ${h.code}`}
                    placeholder="Grade"
                    options={[{ value: '' as ResultGrade, label: 'None' }, ...GRADES.map((g) => ({ value: g, label: g }))]}
                    value={h.grade}
                    onChange={(g) => set((d) => void (d.history.find((x) => x.code === h.code)!.grade = g))}
                  />
                  <Button variant="ghost" size="icon" aria-label={`Remove ${h.code}`} onClick={() => set((d) => void (d.history = d.history.filter((x) => x.code !== h.code)))}>
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
