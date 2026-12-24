import {
  additionalName,
  additionalOptions,
  whatIf,
  type AdditionalKind,
  type AdditionalProgramme,
  type CurriculumData,
  type WhatIfChange,
  type WhatIfSide,
} from '@plannerpromax/curriculum';
import { buildSemesters, planSchema, semesterIndex, type Plan, type Semester } from '@plannerpromax/domain';
import { Link } from '@tanstack/react-router';
import { Check, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChipGroup, ChoiceField, SearchPicker } from '@/components/ui/pickers';
import { catalogueFacts, useCurriculum } from '@/lib/curriculum';
import { db } from '@/lib/db';
import { cn, newId } from '@/lib/utils';
import { INTERNSHIPS, internshipPresets } from '@/features/exchange/internships';

export type ChangeKind = WhatIfChange['kind'];

export const KIND_LABELS: Record<ChangeKind, string> = {
  addMinor: 'Add a minor',
  addSecondMajor: 'Add a second major',
  addSpecialisation: 'Add a specialisation',
  addExchange: 'Go on exchange',
  addInternship: 'Do an internship',
  finishEarly: 'Finish a semester early',
  dropMinor: 'Drop a minor',
  dropSecondMajor: 'Drop a second major',
  dropSpecialisation: 'Drop a specialisation',
  dropExchange: 'Skip exchange',
};

/** Add-on changes and the kind of programme each one is about. */
const PROGRAMME_KIND: Partial<Record<ChangeKind, AdditionalKind>> = {
  addMinor: 'minor',
  dropMinor: 'minor',
  addSecondMajor: 'major',
  dropSecondMajor: 'major',
  addSpecialisation: 'specialisation',
  dropSpecialisation: 'specialisation',
};

/** The add-ons of one kind the plan already has. */
function programmesIn(plan: Plan, kind: AdditionalKind): string[] {
  const c = plan.combination;
  return (kind === 'minor' ? c?.minors : kind === 'major' ? c?.secondMajors : c?.specialisations) ?? [];
}

/** Exchanges not over yet: a past one can't be dropped. */
const exchangesAhead = (plan: Plan) => {
  const order = buildSemesters(plan.matricYear, plan.durationYears);
  return plan.exchangeSems.filter((s) => semesterIndex(order, s) >= semesterIndex(order, plan.currentSem));
};

/** The changes worth offering: every "add" (a specialisation only where the degree has one), and a "drop" only for what the plan already has. */
export function availableKinds(plan: Plan, data?: CurriculumData | null): ChangeKind[] {
  const c = plan.combination;
  return [
    'addMinor',
    'addSecondMajor',
    ...((data && programmeChoices(data, plan, 'specialisation').length ? ['addSpecialisation'] : []) as ChangeKind[]),
    'addExchange',
    'addInternship',
    'finishEarly',
    ...((c?.minors.length ? ['dropMinor'] : []) as ChangeKind[]),
    ...((c?.secondMajors.length ? ['dropSecondMajor'] : []) as ChangeKind[]),
    ...((c?.specialisations?.length ? ['dropSpecialisation'] : []) as ChangeKind[]),
    ...((exchangesAhead(plan).length ? ['dropExchange'] : []) as ChangeKind[]),
  ];
}

/** Regular semesters after the current one (already under way) with no exchange or internship yet. */
export function freeSemesters(plan: Plan, semesters: readonly Semester[]): Semester[] {
  const now = semesterIndex(semesters, plan.currentSem);
  return semesters.filter((s) => s.index > now && s.type !== 3 && !plan.exchangeSems.includes(s.id) && !plan.internships.some((i) => i.sem === s.id));
}

/** Add-ons open to this cohort and degree that the plan does not have yet. */
export function programmeChoices(data: CurriculumData, plan: Plan, kind: AdditionalKind): AdditionalProgramme[] {
  const have = programmesIn(plan, kind);
  return additionalOptions(data, kind, plan.matricYear, plan.degreeId).filter((p) => !have.includes(p.id));
}

const PICK_TEXT: Record<AdditionalKind, { question: string; label: string; search: string }> = {
  minor: { question: 'Which minor?', label: 'Minor', search: 'Search minors' },
  major: { question: 'Which second major?', label: 'Second major', search: 'Search second majors' },
  specialisation: { question: 'Which specialisation?', label: 'Specialisation', search: 'Search specialisations' },
};

export const UNIT_CHOICES = [0, 4, 6, 8, 10, 12, 20] as const;

export interface Row {
  label: string;
  show: (s: WhatIfSide) => string;
}

export const ROWS: Row[] = [
  { label: 'Graduation', show: (s) => s.graduationLabel },
  { label: 'Semesters', show: (s) => String(s.semesterCount) },
  { label: 'Units placed', show: (s) => (s.target === null ? `${s.placed}u` : `${s.placed} of ${s.target}u`) },
  { label: 'Not covered', show: (s) => `${s.notPlaced}u` },
  { label: 'Free electives', show: (s) => `${s.freeElectives}u` },
  { label: 'Heaviest semester', show: (s) => (s.heaviest ? `${s.heaviest.units}u (${s.heaviest.label})` : '–') },
  { label: 'Problems', show: (s) => String(s.problems) },
];

/** The first few codes and how many more there are. */
export function previewCodes(codes: readonly string[], max = 8): { shown: string[]; more: number } {
  return { shown: codes.slice(0, max), more: Math.max(0, codes.length - max) };
}

/** "My plan + Minor in Economics", kept within the plan name limit and not clashing with existing names. */
export function scenarioName(planName: string, label: string, taken: readonly string[]): string {
  const name = `${planName} + ${label}`.slice(0, 114).trim();
  const used = new Set(taken);
  let n = 2;
  let candidate = name;
  while (used.has(candidate)) candidate = `${name} ${n++}`;
  return candidate;
}

interface Picks {
  id: string;
  sem: string;
  /** The internship preset's label; empty until the student picks one (their faculty's first preset is shown). */
  internship: string;
  units: number;
}

const NO_PICKS: Picks = { id: '', sem: '', internship: '', units: 0 };

/** The change the student has finished picking, or null while something is still missing. */
function changeFrom(kind: ChangeKind | null, p: Picks): WhatIfChange | null {
  switch (kind) {
    case 'addMinor':
    case 'dropMinor':
    case 'addSecondMajor':
    case 'dropSecondMajor':
    case 'addSpecialisation':
    case 'dropSpecialisation':
      return p.id ? { kind, id: p.id } : null;
    case 'addExchange':
    case 'dropExchange':
      return p.sem ? { kind, sem: p.sem } : null;
    case 'addInternship': {
      const preset = INTERNSHIPS.find((i) => i.label === p.internship) ?? INTERNSHIPS.at(-1)!;
      return p.sem ? { kind, sem: p.sem, name: preset.name || 'Internship', units: p.units, ...(preset.code ? { code: preset.code } : {}) } : null;
    }
    case 'finishEarly':
      return { kind };
    default:
      return null;
  }
}

/** A sandbox for one change to the plan: see what it does side by side, and keep it as a new plan if it works. */
export function WhatIf({ plan }: { plan: Plan }) {
  const curriculum = useCurriculum();
  const data = curriculum.status === 'ready' ? curriculum.data : null;
  const semesters = useMemo(() => buildSemesters(plan.matricYear, plan.durationYears), [plan.matricYear, plan.durationYears]);
  const [kind, setKind] = useState<ChangeKind | null>(null);
  const [chosen, setPicks] = useState<Picks>(NO_PICKS);
  // Internships offered are the student's own faculty's; the first one is picked until they choose.
  const presets = internshipPresets(plan.degreeId);
  const picks = kind === 'addInternship' && !chosen.internship ? { ...chosen, internship: presets[0]!.label, units: presets[0]!.units } : chosen;
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const change = changeFrom(kind, picks);
  const result = useMemo(() => (data && change ? whatIf(data, plan, change, { facts: (code) => catalogueFacts(data, code), newId }) : null), [data, plan, JSON.stringify(change)]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (next: Partial<Picks>) => {
    // Keep the shown default internship once the student changes anything else.
    setPicks((p) => ({ ...(kind === 'addInternship' && !p.internship ? { ...p, internship: presets[0]!.label, units: presets[0]!.units } : p), ...next }));
    setSaved(null);
    setError('');
  };
  const choose = (k: ChangeKind) => {
    setKind(k);
    setPicks(NO_PICKS);
    setSaved(null);
    setError('');
  };
  const reset = () => {
    setKind(null);
    setPicks(NO_PICKS);
    setSaved(null);
    setError('');
  };

  async function keep() {
    if (!result) return;
    setBusy(true);
    setError('');
    try {
      const names = (await db.plans.toArray()).map((p) => p.name);
      const name = scenarioName(plan.name, result.label, names);
      const now = new Date().toISOString();
      // Saved beside the current plan, which stays active and untouched.
      await db.plans.add(planSchema.parse({ ...result.plan, id: newId(), name, createdAt: now, updatedAt: now }));
      setSaved(name);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const label = (id: string) => semesters.find((s) => s.id === id)?.label ?? id;
  const programmeKind = kind ? PROGRAMME_KIND[kind] : undefined;

  return (
    <Card className="flex flex-col gap-4">
      <ChipGroup label="Change to try" size="sm" options={availableKinds(plan, data).map((k) => ({ value: k, label: KIND_LABELS[k] }))} value={kind} onChange={choose} />

      {kind && !data && <p className="m-0 text-[13px] text-muted">{curriculum.status === 'error' ? 'Course data could not load.' : 'Loading course data…'}</p>}

      {data && programmeKind && kind?.startsWith('add') && (
        <ChoiceField label={PICK_TEXT[programmeKind].question}>
          <SearchPicker
            key={kind}
            label={PICK_TEXT[programmeKind].label}
            placeholder={PICK_TEXT[programmeKind].search}
            options={programmeChoices(data, plan, programmeKind).map((p) => ({ value: p.id, label: p.name, hint: p.faculty }))}
            value={picks.id}
            onChange={(id) => pick({ id })}
          />
        </ChoiceField>
      )}

      {data && programmeKind && kind?.startsWith('drop') && (
        <ChoiceField label="Which one?">
          <ChipGroup
            label="Programme to drop"
            size="sm"
            options={programmesIn(plan, programmeKind).map((id) => ({ value: id, label: additionalName(data, programmeKind, id) }))}
            value={picks.id}
            onChange={(id) => pick({ id })}
          />
        </ChoiceField>
      )}

      {kind === 'dropExchange' && (
        <ChoiceField label="Which semester?">
          <ChipGroup
            label="Exchange semester"
            size="sm"
            options={exchangesAhead(plan).map((s) => ({ value: s, label: label(s) }))}
            value={picks.sem}
            onChange={(sem) => pick({ sem })}
          />
        </ChoiceField>
      )}

      {kind === 'addInternship' && (
        <ChoiceField label="Which internship?">
          <ChipGroup
            label="Internship"
            size="sm"
            options={presets.map((i) => ({ value: i.label, label: i.units ? `${i.label} ${i.units}u` : i.label }))}
            value={picks.internship}
            onChange={(key) => pick({ internship: key, units: presets.find((i) => i.label === key)!.units })}
          />
        </ChoiceField>
      )}

      {(kind === 'addExchange' || kind === 'addInternship') && (
        <ChoiceField label="Which semester?">
          {freeSemesters(plan, semesters).length ? (
            <ChipGroup
              label="Semester"
              size="sm"
              options={freeSemesters(plan, semesters).map((s) => ({ value: s.id, label: s.label }))}
              value={picks.sem}
              onChange={(sem) => pick({ sem })}
            />
          ) : (
            <p className="m-0 text-[13px] text-muted">No free semester left.</p>
          )}
        </ChoiceField>
      )}

      {kind === 'addInternship' && (
        <ChoiceField label="Units it counts for" hint={presets.find((i) => i.label === picks.internship)?.units ? undefined : 'Units vary: check with your faculty.'}>
          <ChipGroup
            label="Internship units"
            size="sm"
            options={UNIT_CHOICES.map((u) => ({ value: u, label: u ? `${u}u` : 'None' }))}
            value={picks.units}
            onChange={(units) => pick({ units })}
          />
        </ChoiceField>
      )}

      {result && <Result result={result} />}

      {result && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={keep} disabled={busy || !!saved || !result.summary.applied}>
              Keep as a new plan
            </Button>
            <Button onClick={reset}>Reset</Button>
          </div>
          {saved && (
            <p role="status" className="m-0 flex flex-wrap items-center gap-1.5 text-[13px] text-good">
              <Check className="size-4" aria-hidden />
              Saved as “{saved}”.
              <Link to="/compare" className="font-semibold text-accent hover:underline">
                Compare plans
              </Link>
            </p>
          )}
          {error && (
            <p role="alert" className="m-0 text-[13px] font-semibold text-bad">
              {error}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function Result({ result }: { result: ReturnType<typeof whatIf> }) {
  const { summary } = result;
  const grid = { gridTemplateColumns: 'minmax(6.5rem,1fr) minmax(0,1fr) minmax(0,1fr)' };
  const added = previewCodes(summary.added);
  const removed = previewCodes(summary.removed);
  return (
    <div className="flex flex-col gap-3">
      <p
        role="status"
        className={cn('m-0 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold', summary.fits ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn')}
      >
        {summary.fits ? <Check className="mt-px size-4 shrink-0" aria-hidden /> : <TriangleAlert className="mt-px size-4 shrink-0" aria-hidden />}
        {summary.verdict}
      </p>
      {!summary.applied ? null : (
        <>
          <div className="overflow-hidden rounded-xl border border-line" role="table" aria-label="Now and what if">
            <div role="row" className="grid gap-3 border-b border-line px-3.5 py-2.5 text-[13px] font-semibold" style={grid}>
              <span role="columnheader" />
              <span role="columnheader">Now</span>
              <span role="columnheader">What if</span>
            </div>
            {ROWS.map((row) => {
              const now = row.show(summary.before);
              const then = row.show(summary.after);
              const diff = now !== then;
              return (
                <div
                  key={row.label}
                  role="row"
                  className={cn('grid items-start gap-3 border-b border-line px-3.5 py-2.5 text-[13px] last:border-b-0', diff && 'bg-accent-soft/50')}
                  style={grid}
                >
                  <span role="rowheader" className="text-muted">
                    {row.label}
                    {diff && <span className="sr-only"> (changes)</span>}
                  </span>
                  <span role="cell" className="min-w-0 break-words">
                    {now}
                  </span>
                  <span role="cell" className={cn('min-w-0 break-words', diff && 'font-semibold')}>
                    {then}
                  </span>
                </div>
              );
            })}
          </div>

          {(summary.added.length > 0 || summary.removed.length > 0 || summary.moved > 0) && (
            <div className="flex flex-col gap-1.5 text-[13px]">
              {summary.added.length > 0 && (
                <p className="m-0">
                  <span className="font-semibold">New courses ({summary.added.length}): </span>
                  {added.shown.join(', ')}
                  {added.more > 0 && <span className="text-muted"> +{added.more} more</span>}
                </p>
              )}
              {summary.removed.length > 0 && (
                <p className="m-0">
                  <span className="font-semibold">Dropped ({summary.removed.length}): </span>
                  {removed.shown.join(', ')}
                  {removed.more > 0 && <span className="text-muted"> +{removed.more} more</span>}
                </p>
              )}
              {summary.moved > 0 && (
                <p className="m-0 text-muted">
                  {summary.moved} course{summary.moved === 1 ? '' : 's'} move to another semester.
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
