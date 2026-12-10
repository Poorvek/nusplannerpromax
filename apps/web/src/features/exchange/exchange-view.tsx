import { newModule, semesterExchangeSummary, type PlanModule, type Slot } from '@plannerpromax/domain';
import { Check, Copy, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ChipGroup, ChoiceField } from '@/components/ui/pickers';
import { UniversityInput } from '@/components/university-input';
import { CoursePicker } from '@/features/plan/course-picker';
import { useCourseFacts } from '@/lib/course-facts';
import { usePlan } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { newId } from '@/lib/utils';
import { CreditConversion } from './credit-conversion';
import { creditFor, systemById } from './credit-systems';
import { findSep, SEP_FACULTIES, SEP_SYSTEM, sepCredit, sepFacultyOf } from './sep';
import { InternshipsCard } from './internships-card';
import { isUnlisted, MappedCourseRow, UNLISTED_PREFIX } from './mapped-course-row';

const fmt = (n: number) => String(Math.round(n * 100) / 100);
/** Thrown to cancel a swap when the picker closed without a new course, so nothing is saved. */
const NO_SWAP = new Error('no swap');

export function ExchangeView() {
  const { plan, semesters } = usePlan();
  const facts = useCourseFacts(plan, semesters);
  const [pick, setPick] = useState<Slot | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  // After a course is picked for a semester, its details open in a popup so the student sees it was added.
  const [details, setDetails] = useState<string | null>(null);
  const [awaiting, setAwaiting] = useState<Set<string> | null>(null);
  const openedWith = useRef<Set<string>>(new Set());
  const openPick = (s: Slot) => {
    openedWith.current = new Set(plan.modules.map((m) => m.id));
    // Degree slots shown here are filled by host courses, so the pick is always an exchange course.
    setPick({ ...s, kind: 'exchange' });
  };
  useEffect(() => {
    if (!awaiting) return;
    const added = plan.modules.find((m) => m.exchange && !awaiting.has(m.id));
    if (added) {
      setDetails(added.id);
      setAwaiting(null);
      return;
    }
    // Nothing was picked: stop waiting so a later change doesn't pop this up.
    const t = setTimeout(() => setAwaiting(null), 3000);
    return () => clearTimeout(t);
  }, [plan, awaiting]);
  // Changing a row's NUS course: the picker adds the new course, then the host details move over to it.
  const [swap, setSwap] = useState<{ fromId: string; before: Set<string> } | null>(null);
  const currentIndex = semesters.findIndex((s) => s.id === plan.currentSem);
  const future = semesters.filter((s) => s.index >= currentIndex && s.type !== 3);
  const label = (id: string) => semesters.find((s) => s.id === id)?.label ?? id;
  const faculty = sepFacultyOf(plan);

  const update = (reason: string, fn: Parameters<typeof plans.update>[2]) => void plans.update(plan.id, reason, fn);
  const editModule = (id: string, reason: string, fn: (m: PlanModule) => void) =>
    update(reason, (d) => {
      const m = d.modules.find((x) => x.id === id);
      if (m) fn(m);
    });

  // "Counts as": UE first, then the programme and GE categories this plan already uses.
  const categories = ['UE', ...[...new Set([...plan.modules, ...plan.slots].map((x) => x.category))].filter((c) => c !== 'UE').sort()];

  function changeCourse(m: PlanModule) {
    // Exchange rows already in this semester: a course moved in from later in the plan is new here too.
    setSwap({ fromId: m.id, before: new Set(plan.modules.filter((x) => x.exchange && x.sem === m.sem).map((x) => x.id)) });
    setPick({
      id: `swap-${m.id}`,
      sem: m.sem,
      units: m.units,
      category: m.category,
      label: `NUS course for ${m.hostCourse || m.mappedAs || m.code}`,
      detail: '',
      programme: '',
      codes: [],
      kind: 'exchange',
    });
  }

  function closePicker() {
    setPick(null);
    if (!swap) {
      setAwaiting(openedWith.current);
      return;
    }
    setSwap(null);
    plans
      .update(plan.id, 'Changed NUS course', (d) => {
        const old = d.modules.find((x) => x.id === swap.fromId);
        const added = old && d.modules.find((x) => x.exchange && x.sem === old.sem && !swap.before.has(x.id));
        if (!old || !added) throw NO_SWAP;
        // The new course keeps its own category: a core course mapped here still counts as core.
        Object.assign(added, {
          hostCourse: old.hostCourse,
          hostCredits: old.hostCredits,
          hostCreditSystem: old.hostCreditSystem,
          hostFallback: old.hostFallback,
          mappingStatus: old.mappingStatus,
          note: old.note,
        });
        // A placeholder row now has a real course, so its "unlisted" label no longer applies.
        if (old.mappedAs && !isUnlisted(old)) added.mappedAs = old.mappedAs;
        d.modules = d.modules.filter((x) => x.id !== old.id);
      })
      .catch((e: unknown) => {
        if ((e as Error).message !== NO_SWAP.message) throw e;
      });
  }

  function addUnlisted(sem: string) {
    update(`Mapped an unlisted course in ${label(sem)}`, (d) => {
      let n = 1;
      while (d.modules.some((m) => m.code === `${UNLISTED_PREFIX}${n}`)) n++;
      d.modules.push(
        newModule({
          id: newId(),
          code: `${UNLISTED_PREFIX}${n}`,
          sem,
          units: 4,
          category: 'UE',
          exchange: true,
          grading: 'EXCH',
          mappingStatus: 'draft',
          mappedAs: 'Unlisted course',
        }),
      );
    });
  }

  function toggleExchange(sem: string) {
    const on = plan.exchangeSems.includes(sem);
    update(on ? `Removed exchange in ${label(sem)}` : `Planned exchange in ${label(sem)}`, (d) => {
      d.exchangeSems = on ? d.exchangeSems.filter((s) => s !== sem) : [...d.exchangeSems, sem].sort();
    });
  }

  async function copyFor(sem: string, rows: PlanModule[], systemLabel: string) {
    const text = [
      ['NUS course', 'NUS units', 'Counts as', 'Host course', 'Host credits', 'Status'].join('\t'),
      ...rows.map((m) =>
        [
          isUnlisted(m) ? m.mappedAs || '' : m.mappedAs ? `${m.code} (${m.mappedAs})` : m.code,
          m.units,
          m.category,
          m.hostCourse,
          m.hostCredits === null ? '' : `${m.hostCredits} ${systemLabel}`,
          m.mappingStatus || 'draft',
        ].join('\t'),
      ),
    ].join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(sem);
    setTimeout(() => setCopied(null), 2000);
  }

  function rateFor(sem: string) {
    const credit = creditFor(plan, sem);
    const system = systemById(credit.system);
    const sep = findSep(plan.exchangeHosts[sem] ?? '', faculty);
    const unitLabel = credit.system === SEP_SYSTEM && sep ? sep.unit : system.id === 'Other' ? 'credits' : system.label;
    return { credit, system, sep, unitLabel };
  }

  function mappedRow(m: PlanModule, focusHost = false) {
    const { credit, system, sep } = rateFor(m.sem);
    return (
      <MappedCourseRow
        key={m.id}
        m={m}
        rate={credit.hostCredits > 0 && credit.nusUnits > 0 ? credit : null}
        systemLabel={credit.system === SEP_SYSTEM && sep ? sep.unit : system.id === 'Other' ? 'host' : system.label}
        categories={categories}
        focusHost={focusHost}
        edit={(reason, fn) => editModule(m.id, reason, fn)}
        onRemove={() => {
          setDetails(null);
          update(`Removed ${m.mappedAs || m.code}`, (d) => void (d.modules = d.modules.filter((x) => x.id !== m.id)));
        }}
        onChangeCourse={() => {
          setDetails(null);
          changeCourse(m);
        }}
      />
    );
  }

  const added = details ? plan.modules.find((m) => m.id === details) : undefined;
  // Fields save on blur, so blur first: closing with Esc or the X still keeps what was typed.
  const closeDetails = () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setDetails(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <Dialog open={!!added} onOpenChange={(o) => !o && closeDetails()}>
        {added && (
          <DialogContent aria-describedby="added-desc">
            <DialogTitle>
              Added {added.mappedAs || added.code} to {label(added.sem)}
            </DialogTitle>
            <DialogDescription id="added-desc">Fill in the host side now, or later from this page.</DialogDescription>
            <ul className="m-0 mt-4 flex list-none flex-col p-0">{mappedRow(added, true)}</ul>
            <div className="mt-4 flex justify-end">
              <Button variant="primary" onClick={closeDetails}>
                Done
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
      <header>
        <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Away</p>
        <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">Exchange and internships</h1>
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
                    ? 'flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-inverse'
                    : 'flex min-h-10 items-center rounded-full border border-line-strong bg-surface px-3.5 text-[13px]'
                }
              >
                {on && <Check className="size-3.5" aria-hidden />}
                {s.label}
              </button>
            );
          })}
        </div>
        {plan.exchangeSems.length > 0 && (
          <ChoiceField label="Your faculty" hint={'Decides which partner universities you see.\nOther shows university-wide partners only.'}>
            <ChipGroup
              label="Your faculty"
              size="sm"
              options={SEP_FACULTIES.map((f) => ({ value: f.value, label: f.label }))}
              value={faculty}
              onChange={(v) => update('Set faculty for exchange', (d) => void (d.sepFaculty = v))}
            />
          </ChoiceField>
        )}
      </Card>

      {plan.exchangeSems.map((sem) => {
        const rows = plan.modules.filter((m) => m.sem === sem && m.exchange);
        const spaces = plan.slots.filter((s) => s.sem === sem);
        const { credit, system, sep, unitLabel } = rateFor(sem);
        const summary = semesterExchangeSummary(plan, sem, credit);
        const { approvedUnits: approved, totalUnits: total } = summary;
        return (
          <Card key={sem} aria-labelledby={`ex-${sem}`} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 flex-1 basis-64">
                <CardTitle id={`ex-${sem}`}>{label(sem)}</CardTitle>
                <UniversityInput
                  key={plan.exchangeHosts[sem] ?? ''}
                  label={`Host university for ${label(sem)}`}
                  className="mt-2 max-w-md"
                  value={plan.exchangeHosts[sem] ?? ''}
                  faculty={faculty}
                  onCommit={(v) =>
                    v !== (plan.exchangeHosts[sem] ?? '') &&
                    update('Set host university', (d) => {
                      d.exchangeHosts[sem] = v;
                      // A partner from the NUS SEP calculator brings its rate; a custom rate stays otherwise.
                      const sep = findSep(v, faculty);
                      if (sep) (d.exchangeCredit ??= {})[sem] = sepCredit(sep);
                      else if (d.exchangeCredit?.[sem]?.system === SEP_SYSTEM) delete d.exchangeCredit[sem];
                    })
                  }
                />
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={approved === total && total > 0 ? 'good' : 'neutral'}>
                  {approved}/{total}u approved
                </Badge>
                <Button disabled={!rows.length} onClick={() => void copyFor(sem, rows, unitLabel)}>
                  {copied === sem ? <Check aria-hidden /> : <Copy aria-hidden />} {copied === sem ? 'Copied' : 'Copy table'}
                </Button>
              </div>
            </div>

            <CreditConversion semLabel={label(sem)} credit={credit} sep={sep} onChange={(next, reason) => update(reason, (d) => void ((d.exchangeCredit ??= {})[sem] = next))} />
            {summary.hostCredits > 0 && (
              <div className="flex flex-col gap-1 text-[13px]">
                <p className="m-0">
                  Host credits: {fmt(summary.hostCredits)} {unitLabel}
                </p>
                {summary.converted && (
                  <p className="m-0">
                    At NUS: <b>{fmt(summary.converted.rounded)}u</b> <span className="text-muted">(each course rounded up)</span>
                  </p>
                )}
                <p className="m-0 flex flex-wrap items-center gap-1.5">
                  Planned: {fmt(summary.comparedUnits)}u {summary.mismatch && <Badge tone="warn">Check units</Badge>}
                </p>
                {summary.converted && summary.converted.rounded > 24 && <p className="m-0 text-warn">Most faculties transfer at most 20 to 24u a semester.</p>}
                {summary.missingCredits > 0 && <p className="m-0 text-muted">{summary.missingCredits} without host credits.</p>}
              </div>
            )}

            {rows.length === 0 && spaces.length === 0 && <p className="m-0 text-[13px] text-muted">No courses mapped yet.</p>}

            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {rows.map((m) => mappedRow(m))}
              {spaces.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => openPick(s)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl border-[1.5px] border-dashed border-line-strong px-3 py-2 text-left text-[13px] text-muted hover:border-accent hover:text-accent"
                  >
                    <Plus className="size-4" aria-hidden />
                    <span className="flex-1">Map: {s.label}</span>
                    <span>{s.units}u</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-1">
              <Button
                variant="ghost"
                onClick={() => openPick({ id: `ex-${sem}`, sem, units: 4, category: 'UE', label: 'Exchange course', detail: '', programme: '', codes: [], kind: 'exchange' })}
              >
                <Plus aria-hidden /> Map another course
              </Button>
              <Button variant="ghost" onClick={() => addUnlisted(sem)}>
                <Plus aria-hidden /> No exact NUS course
              </Button>
            </div>
          </Card>
        );
      })}

      <InternshipsCard plan={plan} semesters={semesters} update={update} />

      <CoursePicker
        plan={plan}
        semesters={semesters}
        facts={facts}
        open={pick !== null}
        onOpenChange={(o) => !o && closePicker()}
        slot={pick}
        initialSem={pick?.sem ?? undefined}
      />
    </div>
  );
}
