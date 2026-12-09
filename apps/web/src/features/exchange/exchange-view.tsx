import type { Internship, PlanModule, Slot } from '@plannerpromax/domain';
import { Check, Copy, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { ChipGroup, ChoiceField, SemesterPicker } from '@/components/ui/pickers';
import { UniversityInput } from '@/components/university-input';
import { CoursePicker } from '@/features/plan/course-picker';
import { useCourseFacts } from '@/lib/course-facts';
import { usePlan } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { newId } from '@/lib/utils';

const STATUSES = [
  ['draft', 'Draft', 'neutral'],
  ['submitted', 'Submitted', 'accent'],
  ['approved', 'Approved', 'good'],
  ['rejected', 'Rejected', 'bad'],
] as const;
const CREDIT_SYSTEMS = ['ECTS', 'US credits', 'UK credits', 'Units', 'Other'];

export function ExchangeView() {
  const { plan, semesters } = usePlan();
  const facts = useCourseFacts(plan, semesters);
  const [pick, setPick] = useState<Slot | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const currentIndex = semesters.findIndex((s) => s.id === plan.currentSem);
  const future = semesters.filter((s) => s.index >= currentIndex && s.type !== 3);
  const label = (id: string) => semesters.find((s) => s.id === id)?.label ?? id;

  const update = (reason: string, fn: Parameters<typeof plans.update>[2]) => void plans.update(plan.id, reason, fn);
  const editModule = (id: string, reason: string, fn: (m: PlanModule) => void) =>
    update(reason, (d) => {
      const m = d.modules.find((x) => x.id === id);
      if (m) fn(m);
    });
  const editInternship = (id: string, fn: (i: Internship) => void) =>
    update('Edited internship', (d) => {
      const i = d.internships.find((x) => x.id === id);
      if (i) fn(i);
    });

  function toggleExchange(sem: string) {
    const on = plan.exchangeSems.includes(sem);
    update(on ? `Removed exchange in ${label(sem)}` : `Planned exchange in ${label(sem)}`, (d) => {
      d.exchangeSems = on ? d.exchangeSems.filter((s) => s !== sem) : [...d.exchangeSems, sem].sort();
    });
  }

  async function copyFor(sem: string, rows: PlanModule[]) {
    const text = [
      ['NUS course', 'NUS units', 'Host course', 'Host credits', 'Status'].join('\t'),
      ...rows.map((m) => [m.code, m.units, m.hostCourse, m.hostCredits === null ? '' : `${m.hostCredits} ${m.hostCreditSystem}`.trim(), m.mappingStatus || 'draft'].join('\t')),
    ].join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(sem);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Away</p>
        <h1 className="m-0 text-2xl font-semibold tracking-tight md:text-[28px]">Exchange and internships</h1>
      </header>

      <Card aria-labelledby="sems-title" className="flex flex-col gap-2">
        <CardTitle id="sems-title">Exchange semesters</CardTitle>
        <div className="flex flex-wrap gap-2">
          {future.map((s) => {
            const on = plan.exchangeSems.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleExchange(s.id)}
                className={
                  on
                    ? 'flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-white'
                    : 'flex min-h-10 items-center rounded-full border border-line-strong bg-surface px-3.5 text-[13px]'
                }
              >
                {on && <Check className="size-3.5" aria-hidden />}
                {s.label}
              </button>
            );
          })}
        </div>
      </Card>

      {plan.exchangeSems.map((sem) => {
        const rows = plan.modules.filter((m) => m.sem === sem && m.exchange);
        const spaces = plan.slots.filter((s) => s.sem === sem);
        const approved = rows.filter((m) => m.mappingStatus === 'approved').reduce((n, m) => n + m.units, 0);
        const total = rows.reduce((n, m) => n + m.units, 0) + spaces.reduce((n, s) => n + s.units, 0);
        return (
          <Card key={sem} aria-labelledby={`ex-${sem}`} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 flex-1">
                <CardTitle id={`ex-${sem}`}>{label(sem)}</CardTitle>
                <UniversityInput
                  key={plan.exchangeHosts[sem] ?? ''}
                  label={`Host university for ${label(sem)}`}
                  className="mt-2 max-w-md"
                  value={plan.exchangeHosts[sem] ?? ''}
                  onCommit={(v) => v !== (plan.exchangeHosts[sem] ?? '') && update('Set host university', (d) => void (d.exchangeHosts[sem] = v))}
                />
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={approved === total && total > 0 ? 'good' : 'neutral'}>
                  {approved}/{total}u approved
                </Badge>
                <Button disabled={!rows.length} onClick={() => void copyFor(sem, rows)}>
                  {copied === sem ? <Check aria-hidden /> : <Copy aria-hidden />} {copied === sem ? 'Copied' : 'Copy table'}
                </Button>
              </div>
            </div>

            {rows.length === 0 && spaces.length === 0 && <p className="m-0 text-[13px] text-muted">No courses mapped yet.</p>}

            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {rows.map((m) => (
                <li key={m.id} className="grid gap-3 rounded-xl border border-line p-3 md:grid-cols-[150px_minmax(0,1fr)_auto] md:items-start">
                  <div className="text-[13px]">
                    <b className="block">{m.code}</b>
                    <span className="text-muted">
                      {m.units}u · {m.category}
                    </span>
                  </div>
                  <Field label="Host course">
                    <Input
                      defaultValue={m.hostCourse}
                      placeholder="Code and title"
                      onBlur={(e) => e.target.value !== m.hostCourse && editModule(m.id, `Set host course for ${m.code}`, (x) => void (x.hostCourse = e.target.value.trim()))}
                    />
                  </Field>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${m.code}`}
                    onClick={() => update(`Removed ${m.code}`, (d) => void (d.modules = d.modules.filter((x) => x.id !== m.id)))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                  <div className="grid gap-3 sm:grid-cols-[110px_minmax(0,1fr)] md:col-span-2 md:col-start-2">
                    <Field label="Host credits">
                      <Input
                        type="number"
                        min={0}
                        step={0.5}
                        inputMode="decimal"
                        defaultValue={m.hostCredits ?? ''}
                        onBlur={(e) => {
                          const v = e.target.value === '' ? null : Math.max(0, Number(e.target.value));
                          if (v !== m.hostCredits) editModule(m.id, `Set host credits for ${m.code}`, (x) => void (x.hostCredits = v));
                        }}
                      />
                    </Field>
                    <ChoiceField label="Credit system">
                      <ChipGroup
                        label={`Credit system for ${m.code}`}
                        size="sm"
                        options={CREDIT_SYSTEMS.map((c) => ({ value: c, label: c }))}
                        value={m.hostCreditSystem || 'ECTS'}
                        onChange={(c) => editModule(m.id, 'Set credit system', (x) => void (x.hostCreditSystem = c))}
                      />
                    </ChoiceField>
                  </div>
                  <ChoiceField label="Status" className="md:col-span-2 md:col-start-2">
                    <ChipGroup
                      label={`Mapping status for ${m.code}`}
                      size="sm"
                      options={STATUSES.map(([v, l]) => ({ value: v, label: l }))}
                      value={m.mappingStatus || 'draft'}
                      onChange={(v) => editModule(m.id, `Updated mapping for ${m.code}`, (x) => void (x.mappingStatus = v))}
                    />
                  </ChoiceField>
                  <Field label="Fallback" className="md:col-span-2 md:col-start-2">
                    <Input
                      defaultValue={m.hostFallback}
                      placeholder="Backup host course if this one falls through"
                      onBlur={(e) => e.target.value !== m.hostFallback && editModule(m.id, `Set fallback for ${m.code}`, (x) => void (x.hostFallback = e.target.value.trim()))}
                    />
                  </Field>
                </li>
              ))}
              {spaces.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setPick(s)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl border-[1.5px] border-dashed border-[#c9c9c2] px-3 py-2 text-left text-[13px] text-muted hover:border-accent hover:text-accent"
                  >
                    <Plus className="size-4" aria-hidden />
                    <span className="flex-1">Map: {s.label}</span>
                    <span>{s.units}u</span>
                  </button>
                </li>
              ))}
            </ul>
            <Button
              variant="ghost"
              className="self-start"
              onClick={() => setPick({ id: `ex-${sem}`, sem, units: 4, category: 'UE', label: 'Exchange course', detail: '', programme: '', codes: [], kind: 'exchange' })}
            >
              <Plus aria-hidden /> Map another course
            </Button>
          </Card>
        );
      })}

      <Card aria-labelledby="intern-title" className="flex flex-col gap-3">
        <CardTitle id="intern-title">Internships</CardTitle>
        {plan.internships.length === 0 && <p className="m-0 text-[13px] text-muted">None planned.</p>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {plan.internships.map((i) => (
            <li key={i.id} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-2 md:grid-cols-[minmax(0,1fr)_140px_minmax(0,1fr)_auto] md:items-end">
              <Field label="Name">
                <Input
                  defaultValue={i.name}
                  placeholder="ATAP, SIP, NOC..."
                  onBlur={(e) => e.target.value !== i.name && editInternship(i.id, (x) => void (x.name = e.target.value.trim()))}
                />
              </Field>
              <ChoiceField label="Semester" className="sm:col-span-2 md:col-span-4 md:row-start-2">
                <SemesterPicker
                  label={`Semester for ${i.name || 'internship'}`}
                  semesters={semesters}
                  value={i.sem}
                  onChange={(id) => editInternship(i.id, (x) => void (x.sem = id))}
                  showSpecial={false}
                />
              </ChoiceField>
              <Field label="Course code">
                <Input
                  defaultValue={i.code}
                  placeholder="e.g. CP3880"
                  onBlur={(e) => e.target.value !== i.code && editInternship(i.id, (x) => void (x.code = e.target.value.trim().toUpperCase()))}
                />
              </Field>
              <Field label="Dates">
                <Input
                  defaultValue={i.period}
                  placeholder="e.g. May to Dec"
                  onBlur={(e) => e.target.value !== i.period && editInternship(i.id, (x) => void (x.period = e.target.value.trim()))}
                />
              </Field>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${i.name || 'internship'}`}
                onClick={() => update('Removed internship', (d) => void (d.internships = d.internships.filter((x) => x.id !== i.id)))}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        <Button
          variant="ghost"
          className="self-start"
          onClick={() =>
            update(
              'Added internship',
              (d) => void d.internships.push({ id: newId(), sem: future[1]?.id ?? plan.currentSem, name: '', code: '', period: '', credit: '', notes: '' }),
            )
          }
        >
          <Plus aria-hidden /> Add internship
        </Button>
      </Card>

      <CoursePicker
        plan={plan}
        semesters={semesters}
        facts={facts}
        open={pick !== null}
        onOpenChange={(o) => !o && setPick(null)}
        slot={pick}
        initialSem={pick?.sem ?? undefined}
      />
    </div>
  );
}
