import type { Internship, Plan, Semester } from '@plannerpromax/domain';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { ChipGroup, ChoiceField, SemesterPicker } from '@/components/ui/pickers';
import { newId } from '@/lib/utils';
import { COURSE_CODE, INTERNSHIPS, internshipKind, internshipPresets, type InternshipPreset, periodFor, periodMode, periodOptions, syncInternshipSlots } from './internships';

type Update = (reason: string, fn: (d: Plan) => void) => void;

export function InternshipsCard({ plan, semesters, update: save }: { plan: Plan; semesters: readonly Semester[]; update: Update }) {
  // Every change also refreshes the internship's credit space on the board.
  const update: Update = (label, fn) =>
    save(label, (d) => {
      fn(d);
      syncInternshipSlots(d);
    });
  const currentIndex = semesters.findIndex((s) => s.id === plan.currentSem);
  const presets = internshipPresets(plan.degreeId);
  const free = (s: Semester) => s.index >= currentIndex && s.type !== 3 && !plan.exchangeSems.includes(s.id);
  const edit = (id: string, fn: (i: Internship) => void) =>
    update('Edited internship', (d) => {
      const i = d.internships.find((x) => x.id === id);
      if (i) fn(i);
    });

  function add(p: InternshipPreset) {
    // Default to the next free semester: an internship rarely starts in the semester you are in.
    const open = semesters.filter(free);
    const sem =
      open.find((s) => s.index > currentIndex && !plan.internships.some((i) => i.sem === s.id)) ?? open.find((s) => !plan.internships.some((i) => i.sem === s.id)) ?? open[0];
    if (!sem) return;
    update('Added internship', (d) => {
      d.internships.push({ id: newId(), sem: sem.id, name: p.name, code: p.code, period: periodFor(sem, 'sem'), credit: p.units ? `${p.units} units` : '', notes: '' });
    });
  }

  return (
    <Card aria-labelledby="intern-title" className="flex flex-col gap-3">
      <CardTitle id="intern-title">Internships</CardTitle>
      {plan.internships.length === 0 && <p className="m-0 text-[13px] text-muted">None planned.</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {plan.internships.map((i) => (
          <InternshipRow
            key={i.id}
            item={i}
            // Past and exchange semesters are hidden, but the one already chosen stays so old data still shows.
            semesters={semesters.filter((s) => free(s) || s.id === i.sem)}
            allSemesters={semesters}
            presets={presets}
            edit={(fn) => edit(i.id, fn)}
            remove={() => update('Removed internship', (d) => void (d.internships = d.internships.filter((x) => x.id !== i.id)))}
          />
        ))}
      </ul>
      <div role="group" aria-label="Add an internship" className="grid grid-cols-4 items-center gap-1.5 sm:flex sm:flex-wrap">
        <span className="col-span-4 text-[13px] text-muted sm:col-span-1">Add:</span>
        {presets.map((p) => (
          <Button key={p.label} variant="ghost" title={p.hint} className="max-sm:px-1" disabled={!semesters.some(free)} onClick={() => add(p)}>
            <Plus aria-hidden /> {p.label}
          </Button>
        ))}
      </div>
    </Card>
  );
}

function InternshipRow({
  item: i,
  semesters,
  allSemesters,
  presets,
  edit,
  remove,
}: {
  presets: InternshipPreset[];
  item: Internship;
  semesters: Semester[];
  allSemesters: readonly Semester[];
  edit: (fn: (i: Internship) => void) => void;
  remove: () => void;
}) {
  const kind = internshipKind(i.name);
  const example = presets.find((p) => p.code)?.code ?? 'FAS2551';
  const preset = INTERNSHIPS.find((p) => p.label === kind)!;
  const sem = allSemesters.find((s) => s.id === i.sem);
  const mode = sem ? periodMode(sem, i.period) : null;
  const [freeDates, setFreeDates] = useState(false);
  const [editingCode, setEditingCode] = useState(false);
  const [codeError, setCodeError] = useState('');
  const showCodeText = !!i.code && !editingCode && (kind !== 'Other' ? i.code === preset.code : COURSE_CODE.test(i.code));
  const customDates = freeDates || (!!i.period.trim() && mode === null);

  function pickKind(label: string) {
    const p = INTERNSHIPS.find((x) => x.label === label)!;
    setEditingCode(false);
    setCodeError('');
    edit((x) => {
      // Keep a typed name when staying on Other; presets replace name, code and units.
      if (p.label !== 'Other') Object.assign(x, { name: p.name, code: p.code, credit: p.units ? `${p.units} units` : '' });
      else if (kind !== 'Other') Object.assign(x, { name: '', code: '', credit: '' });
    });
  }

  function pickSem(id: string) {
    const next = allSemesters.find((s) => s.id === id);
    edit((x) => {
      x.sem = id;
      // Keep the same term length, with months for the new semester.
      if (next && mode) x.period = periodFor(next, mode);
    });
  }

  function commitCode(raw: string) {
    const v = raw.trim().toUpperCase();
    if (v && !COURSE_CODE.test(v)) return setCodeError(`Use a course code like ${example}.`);
    setCodeError('');
    if (v !== i.code) edit((x) => void (x.code = v));
    if (v) setEditingCode(false);
  }

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-line p-3">
      <div className="flex items-start justify-between gap-2">
        <ChoiceField label="Internship" className="flex-1">
          <ChipGroup
            label={`Type of internship ${i.name || ''}`.trim()}
            size="sm"
            options={(presets.some((p) => p.label === kind) ? presets : [preset, ...presets]).map((p) => ({ value: p.label, label: p.label, hint: p.hint }))}
            value={kind}
            onChange={pickKind}
          />
        </ChoiceField>
        <Button variant="ghost" size="icon" aria-label={`Remove ${i.name || 'internship'}`} onClick={remove}>
          <Trash2 aria-hidden />
        </Button>
      </div>

      {kind === 'Other' && (
        <Field label="Name">
          <Input
            key={i.name}
            defaultValue={i.name}
            maxLength={200}
            placeholder="For example a summer internship"
            onBlur={(e) => e.target.value.trim() !== i.name && edit((x) => void (x.name = e.target.value.trim()))}
          />
        </Field>
      )}

      <ChoiceField label="Semester">
        <SemesterPicker label={`Semester for ${i.name || 'internship'}`} semesters={semesters} value={i.sem} onChange={pickSem} showSpecial={sem?.type === 3} />
      </ChoiceField>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        {showCodeText ? (
          <div className="flex flex-col gap-1.5 text-[13px]">
            <span className="font-medium">Course code</span>
            <span className="flex min-h-9 items-center gap-2">
              <b>{i.code}</b>
              {i.credit && <span className="text-muted">{i.credit}</span>}
              <Button variant="ghost" size="sm" aria-label={`Edit course code for ${i.name || 'internship'}`} onClick={() => setEditingCode(true)}>
                Edit
              </Button>
            </span>
          </div>
        ) : (
          <Field label="Course code" hint={codeError || (kind === 'Other' ? 'Optional' : undefined)} className="w-40">
            <Input key={i.code} defaultValue={i.code} maxLength={12} placeholder={`e.g. ${example}`} aria-invalid={!!codeError} onBlur={(e) => commitCode(e.target.value)} />
          </Field>
        )}
      </div>

      {sem && (
        <ChoiceField label="Dates">
          <ChipGroup
            label={`Dates for ${i.name || 'internship'}`}
            size="sm"
            options={[...periodOptions(sem).map((o) => ({ value: o.mode as string, label: `${o.label} (${o.months})` })), { value: 'other', label: 'Other' }]}
            value={customDates ? 'other' : mode}
            onChange={(v) => {
              setFreeDates(v === 'other');
              if (v !== 'other') edit((x) => void (x.period = periodFor(sem, v as 'sem' | 'extended')));
            }}
          />
          {customDates && (
            <Input
              aria-label={`Dates for ${i.name || 'internship'}, in your own words`}
              key={mode === null ? i.period : ''}
              defaultValue={mode === null ? i.period : ''}
              maxLength={100}
              placeholder="For example Jun to Nov"
              onBlur={(e) => e.target.value.trim() !== i.period && edit((x) => void (x.period = e.target.value.trim()))}
            />
          )}
        </ChoiceField>
      )}
    </li>
  );
}
