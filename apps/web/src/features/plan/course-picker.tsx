import { allocationCategories, suggestedCategory, courseInfo } from '@plannerpromax/curriculum';
import { checkCourse, newModule, semesterIndex, type CourseFacts, type Issue, type Plan, type Semester, type Slot } from '@plannerpromax/domain';
import { searchModules, type ModuleSummary } from '@plannerpromax/nusmods';
import { AlertCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { ChipGroup, ChoiceField, SemesterPicker } from '@/components/ui/pickers';
import { factsFromDetail } from '@/lib/course-facts';
import { useCurriculum } from '@/lib/curriculum';
import { getModule, getModuleList } from '@/lib/nusmods';
import { plans } from '@/lib/plans';
import { cn, newId } from '@/lib/utils';
import { filterModules, type CategoryFilter } from './course-filter';

interface Candidate {
  code: string;
  title: string;
  units: number | null;
}

interface CoursePickerProps {
  plan: Plan;
  semesters: Semester[];
  facts: (code: string) => CourseFacts | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Semester to add to; the student can change it. */
  initialSem?: string;
  /** When set, the pick fills this elective or basket space, and the choice is limited to its courses if it lists any. */
  slot?: Slot | null;
  /** Requirement being filled: limits the search to what counts, and decides the category the course is tagged with. */
  filters?: CategoryFilter[];
  /** Takes the pick instead of saving it to the plan, e.g. during setup before the plan exists. */
  onAdd?: (pick: { code: string; title: string; units: number; sem: string; category: string; programmes: string[] }) => void;
}

/**
 * Adds a course, or fills an elective space, and checks the pick before it lands:
 * prerequisites, offering in that semester, preclusions and exam clashes. Problems are shown, never hidden,
 * and the student can still add with one more tap when they know better (for example a waiver).
 */
export function CoursePicker({ plan, semesters, facts, open, onOpenChange, initialSem, slot, filters, onAdd }: CoursePickerProps) {
  const curriculum = useCurriculum();
  const data = curriculum.status === 'ready' ? curriculum.data : null;
  const [sem, setSem] = useState(initialSem ?? plan.currentSem);
  const [query, setQuery] = useState('');
  const [list, setList] = useState<ModuleSummary[] | null>(null);
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState<{ candidate: Candidate; issues: Issue[]; units: number; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [filterIndex, setFilterIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [category, setCategory] = useState('');
  // What this semester's space is used for: '' keeps its own requirement, a slot id takes that requirement instead, 'any' takes any course.
  const [spaceFor, setSpaceFor] = useState('');
  const categories = allocationCategories(data, plan);

  const target = semesters.find((s) => s.id === sem) ?? semesters[0]!;
  const semLabel = (id: string | null) => (id ? (semesters.find((s) => s.id === id)?.label ?? id) : '');
  const startYear = Number(target.nusmodsYear.slice(0, 4));
  const inPlan = useMemo(() => new Set(plan.modules.map((m) => m.code)), [plan.modules]);
  // Students often take requirements in a different order than the template. Offer every other open requirement, once each.
  const swappable = Boolean(slot && (slot.kind === 'elective' || slot.kind === 'basket'));
  const others = useMemo(() => {
    if (!slot || !swappable) return [];
    const now = semesterIndex(semesters, plan.currentSem);
    const at = (x: Slot) => (x.sem === null ? Infinity : semesterIndex(semesters, x.sem));
    const seen = new Set([`${slot.programme}|${slot.label}`]);
    const out: Slot[] = [];
    // Swap with the nearest space of each requirement, so the displaced one moves as little as possible.
    const here = at(slot);
    const gap = (x: Slot) => (x.sem === null ? Infinity : Math.abs(at(x) - here) + (at(x) < here ? 0.5 : 0));
    for (const x of [...plan.slots].sort((a, b) => gap(a) - gap(b))) {
      const key = `${x.programme}|${x.label}`;
      if (x.id === slot.id || x.kind === 'internship' || x.kind === 'exchange' || at(x) < now || seen.has(key)) continue;
      seen.add(key);
      out.push(x);
    }
    return out;
  }, [slot, swappable, plan.slots, plan.currentSem, semesters]);
  const other = others.find((x) => x.id === spaceFor) ?? null;
  /** The requirement this pick counts towards: the space's own, another one, or none for any course. */
  const space = spaceFor === 'any' ? null : (other ?? slot ?? null);
  const limited = Boolean(space?.codes.length);
  const chosenFilter = filters?.[filterIndex] ?? null;
  const activeFilter = showAll ? null : chosenFilter;
  // A primary-degree slot keeps its allocation; minor slots can share a listed primary requirement.
  const defaultCategory =
    chosenFilter?.category ?? (space && (space.programme === 'Primary degree' || space.kind === 'exchange' || space.category !== 'UE') ? space.category : null);
  const categoryFor = (code: string) => category || defaultCategory || suggestedCategory(data, plan, code);

  useEffect(() => {
    if (!open) return;
    setSem(slot?.sem ?? initialSem ?? plan.currentSem);
    setQuery('');
    setStatus('');
    setPending(null);
    setFilterIndex(0);
    setShowAll(false);
    setCategory('');
    setSpaceFor('');
  }, [open, initialSem, slot, plan.currentSem]);

  useEffect(() => {
    if (!open || limited) return;
    let cancelled = false;
    getModuleList(startYear)
      .then(({ value }) => !cancelled && setList(value))
      .catch((e: Error) => !cancelled && setStatus(`${e.message} You can still pick from courses in the bundled catalogue.`));
    return () => {
      cancelled = true;
    };
  }, [open, startYear, limited]);

  // Basket courses missing from the bundled catalogue: fetch their title and units from NUSMods.
  const [looked, setLooked] = useState<Record<string, { title: string; units: number }>>({});
  useEffect(() => {
    if (!open || !limited || !space) return;
    let cancelled = false;
    const missing = space.codes.filter((c) => !looked[c] && !(data && courseInfo(data, c, startYear)));
    for (const code of missing)
      getModule(startYear, code)
        .then(({ value }) => !cancelled && setLooked((m) => ({ ...m, [code]: { title: value.title, units: value.moduleCredit } })))
        .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch only when the slot or year changes
  }, [open, limited, space, startYear, data]);

  const candidates: Candidate[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (limited && space) {
      return space.codes
        .filter((c) => !inPlan.has(c))
        .map((code) => {
          const info = data ? courseInfo(data, code, startYear) : null;
          return { code, title: info?.t ?? looked[code]?.title ?? '', units: info?.u ?? looked[code]?.units ?? null };
        })
        .filter((c) => !q || `${c.code} ${c.title}`.toLowerCase().includes(q));
    }
    if (list && chosenFilter && !showAll) return filterModules(list, chosenFilter, query, inPlan).map((m) => ({ code: m.moduleCode, title: m.title, units: null }));
    if (list) return searchModules(list, query, { limit: 30 }).map((m) => ({ code: m.moduleCode, title: m.title, units: null }));
    return [];
  }, [limited, space, inPlan, data, startYear, list, query, chosenFilter, showAll, looked]);

  const issuesFor = (code: string) => checkCourse(plan, semesters, code, target.id, facts, { exchange: slot?.kind === 'exchange' });
  const ranked = useMemo(() => {
    const withIssues = candidates.map((c) => ({ c, issues: issuesFor(c.code) }));
    const sorted = limited ? withIssues.sort((a, b) => a.issues.filter((i) => i.severity === 'error').length - b.issues.filter((i) => i.severity === 'error').length) : withIssues;
    // The usual course for this space comes first.
    const usual = space?.suggest?.code;
    return usual ? [...sorted.filter((x) => x.c.code === usual), ...sorted.filter((x) => x.c.code !== usual)] : sorted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidates, target.id, plan, facts, limited]);

  async function choose(candidate: Candidate) {
    if (inPlan.has(candidate.code)) return setStatus(`${candidate.code} is already in your plan.`);
    setBusy(true);
    setStatus(`Checking ${candidate.code}...`);
    let title = candidate.title;
    let units = candidate.units ?? slot?.units ?? 4;
    let issues = issuesFor(candidate.code);
    try {
      const { value } = await getModule(startYear, candidate.code);
      title = value.title;
      units = value.moduleCredit;
      const merged = factsFromDetail(value, facts(candidate.code));
      issues = checkCourse(plan, semesters, candidate.code, target.id, (c) => (c === candidate.code ? merged : facts(c)), { exchange: slot?.kind === 'exchange' });
    } catch {
      // NUSMods unreachable: catalogue checks stand
    }
    setBusy(false);
    setStatus('');
    if (issues.some((i) => i.severity === 'error')) setPending({ candidate, issues, units, title });
    else await add(candidate.code, title, units);
  }

  async function add(code: string, title: string, units: number) {
    if (onAdd) {
      onAdd({ code, title, units, sem: target.id, category: categoryFor(code), programmes: space?.programme ? [space.programme] : [] });
      setPending(null);
      onOpenChange(false);
      return;
    }
    setBusy(true);
    try {
      await plans.update(plan.id, slot ? `Picked ${code} for ${space?.label ?? slot.label}` : `Added ${code} to ${target.label}`, (draft) => {
        draft.modules.push(
          newModule({
            id: newId(),
            code,
            title,
            units,
            sem: target.id,
            category: categoryFor(code),
            programmes: space?.programme ? [space.programme] : [],
            exchange: slot?.kind === 'exchange',
            grading: slot?.kind === 'exchange' ? 'EXCH' : 'G',
          }),
        );
        if (slot) {
          const own = draft.slots.find((x) => x.id === slot.id);
          const fill = spaceFor === 'any' ? null : other ? draft.slots.find((x) => x.id === other.id) : own;
          // Used for something else: this space's requirement takes the other one's semester, or waits with no semester.
          if (own && fill !== own) own.sem = fill ? fill.sem : null;
          if (fill && fill.units > units) fill.units -= units;
          else if (fill) draft.slots = draft.slots.filter((x) => x.id !== fill.id);
        }
      });
      setPending(null);
      if (slot) onOpenChange(false);
      else {
        setStatus(`Added ${code} to ${target.label}.`);
        setQuery('');
      }
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="picker-desc">
        <DialogTitle>{slot ? (space ? `Pick: ${space.label}` : 'Pick any course') : 'Add a course'}</DialogTitle>
        <DialogDescription id="picker-desc">
          {space?.detail || (limited ? 'Choose from this programme’s courses.' : 'Search NUSMods by code or title.')} Each option is checked against your plan.
        </DialogDescription>

        {pending ? (
          <div className="mt-4 flex flex-col gap-3">
            <div role="alert" className="flex flex-col gap-1.5 rounded-xl bg-bad-soft px-4 py-3 text-[13px] text-bad">
              <b className="flex items-center gap-1.5">
                <AlertCircle className="size-4" aria-hidden /> {pending.candidate.code} in {target.label} has problems
              </b>
              <ul className="m-0 flex flex-col gap-1 pl-5">
                {pending.issues.map((i) => (
                  <li key={i.message}>{i.message}</li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => setPending(null)}>Choose something else</Button>
              <Button variant="danger" disabled={busy} onClick={() => void add(pending.candidate.code, pending.title, pending.units)}>
                Add anyway
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            <details className="group rounded-[10px] border border-line">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-[13px] [&::-webkit-details-marker]:hidden">
                <span>
                  Adding to <b>{target.label}</b> <span className="text-muted">· {target.academicLabel}</span>
                </span>
                <span className="font-medium text-accent">Change</span>
              </summary>
              <div className="px-3 pb-3">
                <SemesterPicker label="Semester to add to" semesters={semesters} value={sem} onChange={setSem} />
              </div>
            </details>
            {others.length > 0 && slot && (
              <ChoiceField label="Use this space for" hint={spaceNote(slot, other, spaceFor, semLabel)}>
                <ChipGroup
                  label="Use this space for"
                  size="sm"
                  options={[{ value: '', label: slot.label }, ...others.map((x) => ({ value: x.id, label: x.label })), { value: 'any', label: 'Any course' }]}
                  value={spaceFor}
                  onChange={(v) => {
                    setSpaceFor(v);
                    setCategory('');
                  }}
                />
              </ChoiceField>
            )}
            {filters && filters.length > 1 && (
              <ChipGroup
                label="Counts towards"
                size="sm"
                options={filters.map((f, i) => ({ value: i, label: f.label }))}
                value={filterIndex}
                onChange={(i) => {
                  setFilterIndex(i);
                  setShowAll(false);
                }}
              />
            )}
            {chosenFilter && (chosenFilter.test || showAll) && (
              <p className="m-0 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
                <span>{showAll ? 'Showing all courses.' : `Showing ${chosenFilter.hint}.`}</span>
                <button type="button" onClick={() => setShowAll((v) => !v)} className="min-h-9 font-medium text-accent">
                  {showAll ? `Only ${chosenFilter.label}` : 'Show all'}
                </button>
              </p>
            )}
            {/* A chosen requirement decides what the course counts towards; otherwise the student can say. */}
            {!space && (
              <ChoiceField label="Count towards" hint={'Minors and second majors also recognise matching courses.\nUnits count once in your degree total.'}>
                <ChipGroup
                  label="Count towards"
                  size="sm"
                  options={[{ value: '', label: 'Suggest for me' }, ...Object.entries(categories).map(([id, label]) => ({ value: id, label }))]}
                  value={category}
                  onChange={setCategory}
                />
              </ChoiceField>
            )}
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={limited ? `Filter ${slot!.codes.length} courses` : list ? 'For example IS3150 or digital marketing' : 'Loading the NUSMods course list...'}
              aria-label="Search courses"
            />
            <ul className="m-0 max-h-[50dvh] list-none overflow-y-auto p-0 sm:max-h-[45vh]" aria-label="Results">
              {ranked.map(({ c, issues }) => {
                const errors = issues.filter((i) => i.severity === 'error');
                return (
                  <li key={c.code}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void choose(c)}
                      className="flex min-h-11 w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent-soft disabled:opacity-60"
                    >
                      <span className="flex w-full items-center gap-2">
                        <span className="min-w-0 flex-1">
                          <b>{c.code}</b> <span className="text-muted">{c.title}</span>
                        </span>
                        {inPlan.has(c.code) && <Badge>In plan</Badge>}
                        {c.code === space?.suggest?.code && <Badge tone="accent">Suggested</Badge>}
                        <span className="text-xs text-muted">{categoryFor(c.code)}</span>
                        {c.units != null && <span className="shrink-0 text-muted">{c.units}u</span>}
                      </span>
                      {issues.length > 0 && <span className={cn('text-xs', errors.length ? 'text-bad' : 'text-warn')}>{issues.map((i) => i.message).join(' ')}</span>}
                    </button>
                  </li>
                );
              })}
              {!query && ranked.length === 0 && !limited && list && (
                <li className="p-3 text-sm text-muted">{activeFilter?.hint ? `${activeFilter.hint}. ` : ''}Type a code or title.</li>
              )}
              {query && ranked.length === 0 && <li className="p-3 text-sm text-muted">Nothing matches “{query}”.</li>}
            </ul>
            <p role="status" aria-live="polite" className="m-0 min-h-5 text-[13px] text-muted">
              {status}
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** One line on where the displaced requirement goes. */
function spaceNote(slot: Slot, other: Slot | null, spaceFor: string, semLabel: (id: string | null) => string): string {
  if (spaceFor === 'any') return `${slot.label} waits in “No semester yet”.`;
  if (other && other.sem === slot.sem) return `${slot.label} stays in ${semLabel(slot.sem)}.`;
  if (other) return other.sem ? `${slot.label} moves to ${semLabel(other.sem)}.` : `${slot.label} waits in “No semester yet”.`;
  return 'Requirements can be taken in any order.';
}
