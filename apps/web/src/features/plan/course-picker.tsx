import { ResidentialCourseNote } from '@/components/residential-course-note';
import { allocationCategories, categoryInElectiveSpace, suggestedCategory, courseInfo } from '@plannerpromax/curriculum';
import {
  BEFORE_NUS,
  checkCourse,
  fillOpenSpace,
  newModule,
  recordTaken,
  parseSemesterId,
  semesterId,
  earnsNothing,
  isFailed,
  semesterIndex,
  takenOf,
  winterSem,
  type CourseFacts,
  type Issue,
  type Plan,
  type PlanModule,
  type Semester,
  type Slot,
  type Taken,
} from '@plannerpromax/domain';
import { searchModules, type ModuleSummary } from '@plannerpromax/nusmods';
import { useRouter } from '@tanstack/react-router';
import * as Popover from '@radix-ui/react-popover';
import { AlertCircle, BookOpen, ChevronDown, Search, Trash2, X } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NusmodsLinks } from '@/components/course-link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { categoryChoice, ChipGroup, ChoiceField, SemesterPicker } from '@/components/ui/pickers';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { toast } from '@/components/toaster';
import { factsFromDetail } from '@/lib/course-facts';
import { useCurriculum } from '@/lib/curriculum';
import { usePhone, useVisibleArea } from '@/lib/hooks';
import { getDroppedModules, getModule, getModuleList, type DroppedModule } from '@/lib/nusmods';
import { plans } from '@/lib/plans';
import { cn, newId } from '@/lib/utils';
import { browseModules, filterModules, type CategoryFilter } from './course-filter';
import { metPrereqs, PrereqTree } from './prereq-tree';
import { ProgressRings, ringTakes, useRings } from './progress-rings';
import { useVenueSearch, VenueRow } from '../venues/venue-results';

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
  /** Replaces this course in one undoable edit. With a `slot`, the new course counts there and the old one's requirement keeps an empty space. */
  replacing?: PlanModule;
  /** Takes the pick instead of saving it to the plan, e.g. during setup before the plan exists. */
  onAdd?: (pick: { code: string; title: string; units: number; sem: string; category: string; programmes: string[]; taken: Taken }) => void;
  /** Takes the student to a course already in the plan, highlighted. */
  onShowInPlan?: (moduleId: string) => void;
  /** Also searches rooms, and opens the one picked. */
  onVenue?: (code: string, sem: string) => void;
  /** The search pill in the top bar: the picker unfolds from it, with its search field in the pill's place. */
  anchor?: HTMLElement | null;
}

/** Matching rooms come after this many courses, unless they fit the search better. */
const ROOMS_AFTER = 4;
const plainText = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Adds a course, or fills an elective space, and checks the pick before it lands:
 * prerequisites, offering in that semester, preclusions and exam clashes. Problems are shown, never hidden,
 * and the student can still add with one more tap when they know better (for example a waiver).
 */
export function CoursePicker({
  plan: sourcePlan,
  semesters,
  facts,
  open,
  onOpenChange,
  initialSem,
  slot,
  filters,
  onAdd,
  onShowInPlan,
  onVenue,
  replacing,
  anchor,
}: CoursePickerProps) {
  // check the replacement against the remaining courses, including prerequisites and preclusions
  const plan = useMemo(() => (replacing ? { ...sourcePlan, modules: sourcePlan.modules.filter((m) => m.id !== replacing.id) } : sourcePlan), [sourcePlan, replacing]);
  const curriculum = useCurriculum();
  const data = curriculum.status === 'ready' ? curriculum.data : null;
  const [sem, setSem] = useState(initialSem ?? plan.currentSem);
  const [query, setQuery] = useState('');
  const [listFailed, setListFailed] = useState(false);
  const [list, setList] = useState<ModuleSummary[] | null>(null);
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState<{ candidate: Candidate; check: (taken: Taken) => Issue[]; units: number; title: string; csu: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [filterIndex, setFilterIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [category, setCategory] = useState('');
  // A course picked that the plan already has: say where, and offer to go there.
  const [already, setAlready] = useState<PlanModule | null>(null);
  // Where it is taken, when the student says; null follows the semester.
  const [chosen, setChosen] = useState<Taken | null>(null);
  // Progress rings: the course under the pointer, and the programme whose courses alone are listed.
  const rings = useRings(data, plan);
  const [hovered, setHovered] = useState<string | null>(null);
  const [ringKey, setRingKey] = useState<string | null>(null);
  const ring = rings.find((r) => r.key === ringKey) ?? null;
  // What this semester's space is used for: '' keeps its own requirement, a slot id takes that requirement instead, 'any' takes any course.
  const [spaceFor, setSpaceFor] = useState('');
  const categories = allocationCategories(data, plan);

  const target = semesters.find((s) => s.id === sem) ?? semesters[0]!;
  const semLabel = (id: string | null) => (id ? (semesters.find((s) => s.id === id)?.label ?? id) : '');
  const startYear = Number(target.nusmodsYear.slice(0, 4));
  const inPlan = useMemo(() => new Set(plan.modules.filter((m) => !isFailed(m)).map((m) => m.code)), [plan.modules]);
  /** The course as it stands in the plan. A failed one can be taken again in a later semester, so there it doesn't count. */
  const planned = (code: string) => {
    const all = plan.modules.filter((m) => m.code === code);
    return all.find((m) => !isFailed(m)) ?? all.find((m) => semesterIndex(semesters, m.sem) >= semesterIndex(semesters, target.id));
  };
  const lastTry = (code: string) => plan.modules.filter((m) => m.code === code && isFailed(m)).at(-1);
  // Students often take requirements in a different order than the template. Offer every other open requirement, once each.
  const swappable = Boolean(slot && !replacing && (slot.kind === 'elective' || slot.kind === 'basket'));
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
      // Past spaces count when filling a past semester (setup, or fixing your record).
      if (x.id === slot.id || x.kind === 'internship' || x.kind === 'exchange' || (at(x) < now && here >= now) || seen.has(key)) continue;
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
  // An unrestricted elective space takes any course, but a GE course there still clears its pillar.
  const categoryFor = (code: string) =>
    countRef.current ||
    category ||
    (defaultCategory === 'UE' || defaultCategory?.startsWith('UTCP-') || !space ? categoryInElectiveSpace(data, plan, code) : defaultCategory) ||
    suggestedCategory(data, plan, code);
  // A failed course met no requirement, so the course taken instead can fill any open space.
  const replacedSpace = replacing && !earnsNothing(replacing) ? replacing : undefined;
  // What a course added on its own will count towards: a listed open space it fills decides, else the usual rules.
  const likelyCategory = (code: string, units: number | null) => {
    const filled = fillOpenSpace(
      structuredClone({ slots: plan.slots }),
      { ...newModule({ id: '', code, sem: target.id, units: units ?? 4 }), category: categoryFor(code) },
      semesters,
      replacedSpace,
    );
    return filled?.codes.length ? filled.category : categoryFor(code);
  };
  // "Suggest for me": the course is chosen first, then the student sees what it will count towards and can change it.
  // Outside the Plan page, "Show in plan" goes there. Optional, so the picker also works without a router.
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined;
  const showInPlan = onShowInPlan ?? (router && !onAdd ? (id: string) => void router.navigate({ to: '/plan', search: { show: id } }) : undefined);
  const [countAs, setCountAs] = useState<{ c: Candidate; category: string } | null>(null);
  const countRef = useRef('');
  // A course that doesn't count for this space: ask where it counts after it is chosen, with the best fit picked.
  const [confirm, setConfirm] = useState<Candidate | null>(null);
  const [semOpen, setSemOpen] = useState(false);
  // The course whose prerequisites are drawn under its row.
  const [treeFor, setTreeFor] = useState('');
  // On phones the course list comes first: the semester and category open from the bottom, and searching hides everything else.
  const phone = usePhone();
  const area = useVisibleArea(open && phone);
  const [searching, setSearching] = useState(false);
  const [countOpen, setCountOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fits = (x: Slot, code: string, natural: string) => x.codes.includes(code) || (x.codes.length === 0 && x.category === natural);
  const placesFor = (code: string) => {
    const natural = suggestedCategory(data, plan, code);
    const match = others.filter((x) => fits(x, code, natural));
    const ue = others.filter((x) => x.category === 'UE' && x.codes.length === 0 && !match.includes(x));
    // Only spaces the course can count for: the closest match first, then unrestricted electives.
    return { best: [...match, ...ue][0], all: [...match, ...ue] };
  };
  /** Not run in NUS's special term, so there it can only be a summer exchange. */
  const summerOnly = (code: string) => {
    const offered = facts(code)?.offered;
    return target.type === 3 && Boolean(offered?.length) && !offered!.some((x) => x > 2);
  };
  function pick(c: Candidate) {
    if (replacing?.code === c.code) return setStatus('Choose a different course to replace this one.');
    if (summerOnly(c.code)) setChosen('exchange');
    setSemOpen(false);
    const existing = !movable(c.code) && planned(c.code);
    if (existing) return setAlready(existing);
    // Searching is often just looking a course up, so it always opens the course first.
    if (!slot && !space && (onVenue || !category)) return setCountAs({ c, category: category || likelyCategory(c.code, c.units) });
    if (!slot || !swappable || others.length === 0 || fits(slot, c.code, suggestedCategory(data, plan, c.code))) {
      setSpaceFor('');
      return void choose(c);
    }
    setSpaceFor(placesFor(c.code).best?.id ?? 'any');
    setCategory('');
    setConfirm(c);
  }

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
    setConfirm(null);
    setSemOpen(false);
    setTreeFor('');
    setCountOpen(false);
    setSearching(false);
    setAlready(null);
    setChosen(null);
    setCountAs(null);
    setHovered(null);
    setRingKey(null);
    countRef.current = '';
  }, [open, initialSem, slot, plan.currentSem]);

  // The semester decides, as when a course is dragged there, not the space it was opened from, unless the student says.
  // Mapping in a semester spent at NUS is for the winter break.
  // A replacement for a winter exchange course is taken in the same break.
  const winter = (slot?.kind === 'exchange' && slot.sem === target.id) || (replacing?.winter && takenOf(replacing) === 'winter' && replacing.sem === target.id);
  const usual: Taken = plan.exchangeSems.includes(target.id) ? 'exchange' : winter && target.type !== 3 ? 'winter' : 'nus';
  const taken = chosen ?? usual;
  const away = taken !== 'nus';

  // Also loaded for a space's own list, to spot listed courses NUSMods no longer offers.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setList(null);
    setListFailed(false);
    getModuleList(startYear)
      .then(({ value }) => !cancelled && setList(value))
      .catch(() => {
        if (!cancelled) setListFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [open, startYear, limited]);
  // A host course can be mapped to an NUS course that isn't running this year, so exchange picks search those too.
  const [dropped, setDropped] = useState<ReadonlyMap<string, DroppedModule>>(new Map());
  useEffect(() => {
    if (!open || !away) return;
    let cancelled = false;
    setDropped(new Map());
    getDroppedModules(startYear)
      .then((all) => !cancelled && setDropped(new Map(all.map((m) => [m.moduleCode, m]))))
      // The list of current courses still works on its own.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, away, startYear]);
  const lastRan = (code: string) => (away ? dropped.get(code)?.lastRan : undefined);
  const offered = useMemo(() => (list ? new Set(list.map((m) => m.moduleCode)) : null), [list]);
  const retired = (code: string) => Boolean(!away && (limited || ring?.codes) && offered && !offered.has(code));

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

  const waiting = !list && !listFailed && !limited && !ring?.codes;
  // Build the offline index once per academic year, outside the keystroke path.
  const fallback = useMemo(() => {
    if (!listFailed || !data?.courses || limited) return null;
    const codes = new Set(Object.values(data.courses).flatMap(Object.keys));
    return Array.from(codes, (moduleCode) => ({
      moduleCode,
      title: courseInfo(data, moduleCode, startYear)?.t ?? '',
      semesters: [],
    }));
  }, [listFailed, data, limited, startYear]);
  const listed: Candidate[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (limited && space) {
      return space.codes
        .filter((c) => !inPlan.has(c))
        .map((code) => {
          const info = data ? courseInfo(data, code, startYear) : null;
          return { code, title: info?.t ?? looked[code]?.title ?? list?.find((m) => m.moduleCode === code)?.title ?? '', units: info?.u ?? looked[code]?.units ?? null };
        })
        .filter((c) => !q || `${c.code} ${c.title}`.toLowerCase().includes(q));
    }
    if (ring?.codes && !limited)
      return ring.codes
        .filter((c) => !inPlan.has(c))
        .map((code) => {
          const info = data ? courseInfo(data, code, startYear) : null;
          return { code, title: info?.t ?? looked[code]?.title ?? list?.find((m) => m.moduleCode === code)?.title ?? '', units: info?.u ?? null };
        })
        .filter((c) => !q || `${c.code} ${c.title}`.toLowerCase().includes(q));
    if (fallback)
      return filterModules(fallback, activeFilter, query, inPlan).map((m) => ({
        code: m.moduleCode,
        title: m.title,
        units: courseInfo(data!, m.moduleCode, startYear)?.u ?? null,
      }));
    if (list && chosenFilter && !showAll) return filterModules(list, chosenFilter, query, inPlan).map((m) => ({ code: m.moduleCode, title: m.title, units: null }));
    if (list && !q && !space) return browseModules(list, data, plan, category, inPlan).map((m) => ({ code: m.moduleCode, title: m.title, units: null }));
    if (list) return searchModules(away ? [...list, ...dropped.values()] : list, query, { limit: 30 }).map((m) => ({ code: m.moduleCode, title: m.title, units: null }));
    return [];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- plan only matters through its slots and degree
  }, [limited, space, inPlan, data, startYear, list, fallback, query, chosenFilter, showAll, looked, ring, category, away, dropped, plan.slots, plan.degreeId]);
  // Searching also finds courses already planned, whatever the list is limited to, so they can move here.
  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 3) return listed;
    const already = plan.modules.filter((m) => m.sem !== BEFORE_NUS && !isFailed(m) && `${m.code} ${m.title}`.toLowerCase().includes(q) && !listed.some((c) => c.code === m.code));
    return [...listed, ...already.map((m) => ({ code: m.code, title: m.title, units: m.units }))];
  }, [listed, query, plan.modules]);

  const where = (t: Taken) => ({ exchange: t !== 'nus', winter: t === 'winter' });
  const issuesFor = (code: string) => checkCourse(plan, semesters, code, target.id, facts, where(taken));
  const shownIssues = (code: string) => issuesFor(code).filter((i) => i.kind !== 'not-offered' || !summerOnly(code));
  const ranked = useMemo(() => {
    const withIssues = candidates.map((c) => ({ c, issues: shownIssues(c.code) }));
    const sorted = limited ? withIssues.sort((a, b) => a.issues.filter((i) => i.severity === 'error').length - b.issues.filter((i) => i.severity === 'error').length) : withIssues;
    // The usual course for this space comes first.
    const usual = space?.suggest?.code;
    const first = usual ? [...sorted.filter((x) => x.c.code === usual), ...sorted.filter((x) => x.c.code !== usual)] : sorted;
    // Courses NUSMods no longer lists go last.
    const kept = ring?.categories ? first.filter((x) => ringTakes(ring, x.c.code, data, plan)) : first;
    return [...kept.filter((x) => !retired(x.c.code)), ...kept.filter((x) => retired(x.c.code))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidates, target.id, taken, plan, facts, limited, offered, ring]);

  // Mapping on exchange: a course already planned for a later semester, core ones included, moves here instead.
  const movable = (code: string) =>
    away && slot?.kind === 'exchange' && !onAdd
      ? plan.modules.find((m) => m.code === code && !m.final && !m.exchange && semesterIndex(semesters, m.sem) >= semesterIndex(semesters, plan.currentSem))
      : undefined;

  async function moveToExchange(m: PlanModule) {
    if (!slot) return;
    setBusy(true);
    try {
      await plans.update(plan.id, `Mapped ${m.code} on exchange in ${target.label}`, (d) => {
        const x = d.modules.find((y) => y.id === m.id);
        if (!x) return;
        const from = x.sem;
        place(d, x);
        // The exchange space trades places with it, so neither semester loses units.
        const own = d.slots.find((y) => y.id === slot.id);
        if (own) Object.assign(own, { sem: from, kind: 'elective', detail: '' });
        else if (taken === 'exchange' && target.type !== 3 && target.index >= semesterIndex(semesters, plan.currentSem))
          d.slots.push({
            id: newId(),
            sem: from,
            units: x.units,
            category: slot.category,
            label: categories[slot.category] ?? slot.category,
            detail: '',
            programme: 'Primary degree',
            codes: [],
            kind: 'elective',
          });
      });
      onOpenChange(false);
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function removeReplaced(draft: Plan) {
    if (!replacing) return;
    if (!draft.modules.some((m) => m.id === replacing.id && m.code === replacing.code)) throw new Error('The original course changed. Close this window and try again.');
    draft.modules = draft.modules.filter((m) => m.id !== replacing.id);
  }

  /** Puts a course in the chosen semester, taken where the student said. */
  function place(d: Plan, x: PlanModule) {
    recordTaken(d, x, taken, target.id);
    delete x.assumed;
  }

  /** A course already planned moves to the chosen semester: students don't always follow the suggested order. */
  async function moveHere(m: PlanModule) {
    if (onAdd) {
      onAdd({ code: m.code, title: m.title, units: m.units, sem: target.id, category: m.category, programmes: m.programmes, taken });
      return onOpenChange(false);
    }
    setBusy(true);
    try {
      await plans.update(plan.id, replacing ? `Replaced ${replacing.code} with ${m.code}` : `Moved ${m.code} to ${target.label}`, (d) => {
        removeReplaced(d);
        const x = d.modules.find((y) => y.id === m.id);
        if (!x) throw new Error('That course changed. Close this window and try again.');
        const from = x.sem;
        place(d, x);
        // The space it was picked for trades places with it, so neither semester loses units.
        const own = d.slots.find((y) => y.id === slot?.id);
        if (own?.sem === target.id && from !== target.id && semesterIndex(semesters, from) >= semesterIndex(semesters, plan.currentSem)) own.sem = from;
      });
      onOpenChange(false);
      toast(replacing ? `Replaced ${replacing.code} with ${m.code}.` : m.sem === target.id ? `Updated ${m.code}.` : `Moved ${m.code} to ${target.label}.`);
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** On the timetable as a course the student teaches. It carries no units, so the plan stays as it is. */
  async function teach(m: PlanModule) {
    setBusy(true);
    try {
      await plans.update(plan.id, `Teaching ${m.code} in ${target.label}`, (d) => {
        const entry = (d.timetable[target.id] ??= { modules: {} });
        entry.ta = { ...entry.ta, [m.code]: entry.ta?.[m.code] ?? {} };
      });
      onOpenChange(false);
      void router?.navigate({ to: '/', hash: `timetable-${target.id}` });
      toast(`Teaching ${m.code}. Pick your classes under the timetable.`);
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** `seen`: problems already on screen when the student chose to add it. */
  async function choose(candidate: Candidate, seen: Issue[] = []) {
    const moving = movable(candidate.code);
    if (moving) return moveToExchange(moving);
    const existing = planned(candidate.code);
    if (existing) {
      setStatus('');
      return setAlready(existing);
    }
    setBusy(true);
    setStatus(`Checking ${candidate.code}...`);
    let title = candidate.title;
    let units = candidate.units ?? slot?.units ?? 4;
    let check = (t: Taken) => checkCourse(plan, semesters, candidate.code, target.id, facts, where(t));
    let csu = false;
    try {
      const { value } = await getModule(startYear, candidate.code);
      title = value.title;
      units = value.moduleCredit;
      csu = /satisfactory/i.test(value.gradingBasisDescription ?? '');
      const merged = factsFromDetail(value, facts(candidate.code), startYear);
      check = (t) => checkCourse(plan, semesters, candidate.code, target.id, (c) => (c === candidate.code ? merged : facts(c)), where(t));
    } catch {
      // NUSMods unreachable: catalogue checks stand
    }
    setBusy(false);
    setStatus('');
    if (check(taken).some((i) => i.severity === 'error' && !seen.some((x) => x.message === i.message))) setPending({ candidate, check, units, title, csu });
    else await add(candidate.code, title, units, csu);
  }

  async function add(code: string, title: string, units: number, csu = false) {
    if (onAdd) {
      onAdd({ code, title, units, sem: target.id, category: categoryFor(code), programmes: space?.programme ? [space.programme] : [], taken });
      setPending(null);
      onOpenChange(false);
      return;
    }
    setBusy(true);
    let filled: Slot | null = null;
    try {
      await plans.update(
        plan.id,
        replacing ? `Replaced ${replacing.code} with ${code}` : slot ? `Picked ${code} for ${space?.label ?? slot.label}` : `Added ${code} to ${target.label}`,
        (draft) => {
          removeReplaced(draft);
          const added = newModule({
            id: newId(),
            code,
            title,
            units,
            sem: target.id,
            category: categoryFor(code),
            programmes: space?.programme ? [space.programme] : [],
            grading: csu ? 'CSU' : 'G',
          });
          // Spaces kept for exchange are filled from the Exchange page; anywhere else a course clears the space it fits first.
          const reserved = draft.slots.some((x) => x.kind === 'exchange' && x.sem === target.id);
          if (away && reserved) place(draft, added);
          draft.modules.push(added);
          // Added on its own (or from a requirement, not a saved space): it fills the open space it fits, so the same requirement isn't planned twice.
          if (!slot || !draft.slots.some((x) => x.id === slot.id)) {
            filled = fillOpenSpace(draft, added, semesters, replacedSpace);
            if (countRef.current || category) added.category = countRef.current || category;
            // Swapped for a programme's course: the space it filled now waits for what the old course counted towards, so the degree loses no units.
            if (slot && replacing && filled)
              draft.slots.push({
                id: newId(),
                sem: filled.sem,
                units: Math.min(added.units, replacing.units),
                category: replacing.category,
                label: categories[replacing.category] ?? replacing.category,
                detail: '',
                programme: 'Primary degree',
                codes: [],
                kind: 'elective',
              });
          }
          if (away && !reserved) place(draft, added);
          if (slot) {
            const own = draft.slots.find((x) => x.id === slot.id);
            const fill = spaceFor === 'any' ? null : other ? draft.slots.find((x) => x.id === other.id) : own;
            // Used for something else: this space's requirement takes the other one's semester, or waits with no semester.
            if (own && fill !== own) own.sem = fill ? fill.sem : null;
            // A later requirement cleared on exchange: the exchange space it uses up takes its old semester, so neither loses units.
            const spare =
              slot.kind === 'exchange' && own && own.sem !== target.id ? draft.slots.find((x) => x.kind === 'exchange' && x.sem === target.id && x.id !== own.id) : undefined;
            if (spare && own?.sem) Object.assign(spare, { sem: own.sem, kind: 'elective', detail: '' });
            if (fill && fill.units > units) fill.units -= units;
            else if (fill) draft.slots = draft.slots.filter((x) => x.id !== fill.id);
          }
        },
      );
      setPending(null);
      onOpenChange(false);
      const took = filled as Slot | null;
      toast(replacing ? `Replaced ${replacing.code} with ${code}.` : `Added ${code} to ${target.label}${took ? `, for ${took.label}` : ''}.`);
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Rooms share the list with courses. They lead when the words fit a room better than any course.
  const rooms = useVenueSearch(query, startYear, target.type, open && Boolean(onVenue), true) ?? [];
  const typedCode = plainText(query);
  const roomsLead = rooms.length > 0 && !ranked.some(({ c }) => plainText(c.code).startsWith(typedCode) || plainText(c.title).startsWith(typedCode));
  const roomsAt = roomsLead ? 0 : Math.min(ROOMS_AFTER, ranked.length);

  /** Choosing from the list, rather than answering a question about a course already picked. */
  const listing = !already && !countAs && !pending && !confirm;
  const focused = phone && listing && searching;
  const inBar = Boolean(anchor) && !phone && listing;
  const allocates = !space && !slot;
  const hint = !query && ranked.length === 0 && !limited && !waiting && `${activeFilter?.hint ? `${activeFilter.hint}. ` : ''}Type a code or title.`;
  const noMatch = !waiting && query && ranked.length === 0 && rooms.length === 0 && `Nothing matches “${query}”.`;
  const ringsRow = !limited && (
    <ProgressRings
      rings={rings}
      active={ringKey}
      onSelect={setRingKey}
      gain={Object.fromEntries(
        rings.map((r) => [r.key, hovered && !inPlan.has(hovered) && ringTakes(r, hovered, data, plan) ? (ranked.find((x) => x.c.code === hovered)?.c.units ?? 4) : 0]),
      )}
    />
  );
  // A chosen requirement decides what the course counts towards; otherwise the student can say.
  const countChips = (
    <ChipGroup
      label="Count towards"
      size="sm"
      options={[{ value: '', label: 'Suggest for me' }, ...Object.entries(categories).map(([id, label]) => categoryChoice(id, label))]}
      value={category}
      onChange={setCategory}
    />
  );

  const takenChips = (
    <ChoiceField label="Where do you take it?">
      <TakenAt
        value={taken}
        sem={target.id}
        exchangeSems={plan.exchangeSems}
        onChange={(t, s) => {
          setSem(s);
          setChosen(t);
        }}
      />
    </ChoiceField>
  );
  const semesterRow = (verb: string) => (
    <div className="rounded-[10px] border border-line">
      <button
        type="button"
        aria-expanded={semOpen}
        onClick={() => setSemOpen(!semOpen)}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-[13px]"
      >
        <span>
          {verb} <b>{target.label}</b> <span className="text-muted">· {target.academicLabel}</span>
        </span>
        <span className="font-medium text-accent">{semOpen ? 'Done' : 'Change'}</span>
      </button>
      {semOpen && (
        <div className="px-3 pb-3">
          <SemesterPicker
            label="Semester to add to"
            semesters={semesters}
            value={sem}
            onChange={(id) => {
              setSem(id);
              setChosen(null);
            }}
          />
        </div>
      )}
    </div>
  );
  const semText = (
    <>
      <span className="font-normal text-muted">Add to</span> {target.label}
    </>
  );
  const countLabel = (
    <>
      <span className="font-normal text-muted">Counts as</span> {category ? (categories[category] ?? category) : 'Suggest'}
    </>
  );
  const roomRows = rooms.slice(0, roomsLead ? 8 : 3).map((v) => (
    <VenueRow
      key={'venue ' + v.code}
      venue={v}
      onPick={() => {
        onOpenChange(false);
        onVenue!(v.code, target.id);
      }}
    />
  ));
  // Credit from before NUS stays where it is.
  const addVerb = replacing ? 'Replace with' : 'Add';
  const canMove = already !== null && already.sem !== BEFORE_NUS;
  const moves = canMove && (Boolean(replacing) || already.sem !== target.id || takenOf(already) !== taken);
  const moveIssues = moves ? issuesFor(already.code) : [];
  const pendingIssues = pending?.check(taken) ?? [];
  // From search, the course opens with what it needs, checked against the semester chosen there.
  const stepIssues = onVenue && countAs ? shownIssues(countAs.c.code) : [];
  const stepBad = stepIssues.some((i) => i.severity === 'error');
  const stepMet = onVenue && countAs && !stepIssues.some((i) => i.tree && i.kind !== 'coreq') ? metPrereqs(plan, semesters, countAs.c.code, target.id, facts) : null;
  const pendingBad = pendingIssues.some((i) => i.severity === 'error');

  const countMini = onVenue && allocates && (
    <Mini label="Count towards" text={countLabel} open={countOpen} onOpenChange={setCountOpen} className="w-[400px]">
      {rings.length > 1 && ringsRow}
      {countChips}
    </Mini>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby="picker-desc"
        hideClose={focused || inBar}
        anchor={phone ? null : anchor}
        // Phones: fills the screen above the keyboard, so the last courses are never behind it.
        // From the top bar: the search stays a slim bar and the results sit in a card of their own below it.
        className={cn(
          'max-sm:top-3 max-sm:flex max-sm:h-[calc(100dvh-12px)] max-sm:max-h-none max-sm:w-full max-sm:flex-col max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0',
          inBar && 'sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none',
        )}
        style={area ? { top: area.top + 12, height: area.height - 12 } : undefined}
        onOpenAutoFocus={(e) => {
          if (!phone) return;
          // The keyboard would cover half the list, so it waits for a tap on the search.
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        <div className={cn('flex flex-wrap items-center gap-2', !focused && !inBar && 'pr-9')}>
          <DialogTitle className={cn('mr-auto', (focused || inBar) && 'sr-only')}>
            {slot ? (space ? `Pick: ${space.label}` : 'Pick any course') : replacing ? `Replace ${replacing.code}` : onVenue ? 'Search' : 'Add a course'}
          </DialogTitle>
          {!phone && listing && (
            <>
              {!inBar && countMini}
              {!onVenue && (
                <Mini label="Semester to add to" text={semText} open={semOpen} onOpenChange={setSemOpen}>
                  <SemesterPicker
                    label="Semester to add to"
                    semesters={semesters}
                    value={sem}
                    onChange={(id) => {
                      setSem(id);
                      setChosen(null);
                      setSemOpen(false);
                    }}
                  />
                </Mini>
              )}
            </>
          )}
        </div>
        <DialogDescription id="picker-desc" className={cn((focused || !listing || !space?.detail) && 'sr-only')}>
          {space?.detail || (limited ? 'Choose from this programme’s courses.' : onVenue ? 'Search courses and venues.' : 'Search courses.')}
        </DialogDescription>

        {replacing && (
          <div className="mt-3 space-y-1 text-[13px] text-warn">
            <p>This replaces {replacing.code} in your plan.</p>
            <p>A new course starts without a grade or S/U choice.</p>
            <p>A course already in your plan keeps its record.</p>
            {(replacing.hostCourse || replacing.hostExtras || replacing.hostOptions) && <p>Its university mappings are cleared.</p>}
            <p>Undo restores the original course.</p>
          </div>
        )}

        {already ? (
          <div className="mt-4 flex flex-col gap-3">
            <div className="rounded-xl border border-line px-4 py-3 text-[13px]">
              <p className="m-0">
                <b>{already.code}</b> <span className="text-muted">{already.title}</span>
              </p>
              <p className="m-0 mt-1 text-muted">{already.sem ? `Already in your plan, in ${semLabel(already.sem)}.` : 'Already in your plan, not placed yet.'}</p>
              <NusmodsLinks code={already.code} className="mt-2" />
            </div>
            {(canMove || onVenue) && semesterRow(!canMove ? 'Teach it in' : already.sem === target.id ? 'Taking it in' : 'Move it to')}
            {canMove && takenChips}
            {moveIssues.length > 0 && <Problems issues={moveIssues} />}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                onClick={() => {
                  countRef.current = '';
                  setChosen(null);
                  setSemOpen(false);
                  setAlready(null);
                }}
              >
                Choose something else
              </Button>
              {showInPlan && (already.sem || onShowInPlan) && (
                <Button
                  variant={moves ? undefined : 'primary'}
                  onClick={() => {
                    const id = already.id;
                    onOpenChange(false);
                    showInPlan(id);
                  }}
                >
                  Show in plan
                </Button>
              )}
              {onVenue && already.sem !== target.id && (
                <Button disabled={busy} onClick={() => void teach(already)} title="I’m a TA for this course">
                  Teach it in {target.label}
                </Button>
              )}
              {moves && (
                <Button variant="primary" disabled={busy} onClick={() => void moveHere(already)}>
                  {replacing ? `Replace with ${already.code}` : already.sem === target.id ? 'Save' : `Move to ${target.label}`}
                </Button>
              )}
            </div>
          </div>
        ) : countAs ? (
          <div className="mt-4 flex flex-col gap-3">
            <p className="m-0 text-[13px]">
              <b>{countAs.c.code}</b> <span className="text-muted">{countAs.c.title}</span>
            </p>
            <NusmodsLinks code={countAs.c.code} />
            <ResidentialCourseNote code={countAs.c.code} />
            {onVenue && (
              <>
                {stepIssues.length > 0 && <Problems issues={stepIssues} />}
                {stepMet && <PrereqTree issue={{ code: countAs.c.code, kind: 'prereq', tree: stepMet }} />}
                {semesterRow('Add to')}
              </>
            )}
            {lastTry(countAs.c.code) && (
              <p className="m-0 text-[13px] text-muted">
                You’re taking it again after {semLabel(lastTry(countAs.c.code)!.sem)}.
                {lastTry(countAs.c.code)!.grade === 'F' && (
                  <>
                    <br />
                    Both grades count towards your GPA.
                  </>
                )}
              </p>
            )}
            <ChoiceField label="Counts towards" hint="Change it if it should count for something else.">
              <ChipGroup
                label="Counts towards"
                size="sm"
                options={[
                  ...(categories[countAs.category] ? [] : [{ value: countAs.category, label: countAs.category }]),
                  ...Object.entries(categories).map(([id, label]) => categoryChoice(id, label)),
                ]}
                value={countAs.category}
                onChange={(v) => setCountAs({ ...countAs, category: v })}
              />
            </ChoiceField>
            {takenChips}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                onClick={() => {
                  setChosen(null);
                  setSemOpen(false);
                  setCountAs(null);
                }}
              >
                Back
              </Button>
              <Button
                variant={stepBad ? 'danger' : 'primary'}
                disabled={busy}
                onClick={() => {
                  countRef.current = countAs.category;
                  const c = countAs.c;
                  setCountAs(null);
                  void choose(c, stepIssues);
                }}
              >
                {stepBad ? 'Add anyway' : `${addVerb} ${countAs.c.code}`}
              </Button>
            </div>
          </div>
        ) : pending ? (
          <div className="mt-4 flex flex-col gap-3">
            {pendingBad ? (
              <Problems title={`${pending.candidate.code} in ${target.label} has problems`} issues={pendingIssues} />
            ) : (
              <>
                <p className="m-0 text-[13px]">
                  <b>{pending.candidate.code}</b> <span className="text-muted">{pending.title}</span>
                </p>
                {pendingIssues.length > 0 && <Problems issues={pendingIssues} />}
              </>
            )}
            {takenChips}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                onClick={() => {
                  countRef.current = '';
                  setChosen(null);
                  setPending(null);
                }}
              >
                Choose something else
              </Button>
              <Button variant={pendingBad ? 'danger' : 'primary'} disabled={busy} onClick={() => void add(pending.candidate.code, pending.title, pending.units, pending.csu)}>
                {pendingBad ? `${replacing ? 'Replace' : 'Add'} anyway` : `${addVerb} ${pending.candidate.code}`}
              </Button>
            </div>
          </div>
        ) : (
          <div className={cn('flex flex-col', inBar ? 'gap-2' : 'gap-3', focused || inBar ? 'mt-0' : 'mt-4 max-sm:mt-3', phone && listing && 'min-h-0 flex-1')}>
            {!listing && semesterRow('Adding to')}
            {confirm && slot && (
              <div className="flex flex-col gap-3 rounded-xl border border-line p-3 text-[13px]">
                <p className="m-0">
                  <b>{confirm.code}</b> <span className="text-muted">{confirm.title}</span>
                </p>
                <p className="m-0 text-muted">Counts as {categories[categoryFor(confirm.code)] ?? categoryFor(confirm.code)}.</p>
                <ResidentialCourseNote code={confirm.code} />
                {placesFor(confirm.code).all.length === 0 ? (
                  <p className="m-0 text-muted">{spaceNote(slot, other, spaceFor, semLabel)}</p>
                ) : (
                  <ChoiceField label="Use which space" hint={spaceNote(slot, other, spaceFor, semLabel)}>
                    <ChipGroup
                      label="Use which space"
                      size="sm"
                      options={[...placesFor(confirm.code).all.map((x) => ({ value: x.id, label: x.label })), { value: 'any', label: 'Something else' }]}
                      value={spaceFor}
                      onChange={(v) => {
                        setSpaceFor(v);
                        setCategory('');
                      }}
                    />
                  </ChoiceField>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    onClick={() => {
                      setConfirm(null);
                      setSpaceFor('');
                    }}
                  >
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    disabled={busy}
                    onClick={() => {
                      const c = confirm;
                      setConfirm(null);
                      void choose(c);
                    }}
                  >
                    Add {confirm.code}
                  </Button>
                </div>
              </div>
            )}
            {!confirm && (
              <>
                {!phone && !onVenue && ringsRow}
                {!focused && filters && filters.length > 1 && (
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
                {!phone && allocates && !onVenue && <ChoiceField label="Count towards">{countChips}</ChoiceField>}
                <div className={cn('flex items-center gap-3', onVenue && 'order-first', inBar && 'h-9 rounded-full border border-accent bg-surface pr-1 shadow-lg')}>
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-accent" aria-hidden />
                    <Input
                      ref={inputRef}
                      autoFocus={!phone}
                      value={query}
                      onFocus={() => setSearching(true)}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={
                        onVenue
                          ? 'Search courses, venues'
                          : limited
                            ? `Filter ${slot!.codes.length} courses`
                            : !waiting
                              ? phone
                                ? 'Search code or title'
                                : 'Search by course code or title'
                              : 'Loading the NUSMods course list...'
                      }
                      aria-label={onVenue ? 'Search courses and venues' : 'Search courses'}
                      className={cn('min-h-11 rounded-xl pl-10 max-sm:pr-11', inBar && 'h-[34px] min-h-0 rounded-full border-0 bg-transparent pl-9 focus-visible:outline-none')}
                    />
                    {phone && query && (
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => {
                          setQuery('');
                          inputRef.current?.focus();
                        }}
                        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted"
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    )}
                  </div>
                  {inBar && (
                    <button
                      type="button"
                      aria-label="Close"
                      onClick={() => onOpenChange(false)}
                      className="flex h-[34px] shrink-0 items-center gap-1 rounded-full px-2.5 text-xs text-muted hover:text-ink"
                    >
                      esc <X className="size-3.5" aria-hidden />
                    </button>
                  )}
                  {focused && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setSearching(false);
                        inputRef.current?.blur();
                      }}
                      className="min-h-11 text-sm font-medium text-accent"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <div className={inBar ? 'flex flex-col gap-2 rounded-[18px] border border-line-strong bg-surface p-2.5 shadow-2xl' : 'contents'}>
                  {phone && !focused && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!onVenue && (
                        <PanelButton label="Semester to add to" onClick={() => setSemOpen(true)}>
                          {semText}
                        </PanelButton>
                      )}
                      {allocates ? (
                        <PanelButton label="Count towards" onClick={() => setCountOpen(true)}>
                          {countLabel}
                        </PanelButton>
                      ) : (
                        ringsRow
                      )}
                    </div>
                  )}
                  {(phone || onVenue) && ring && allocates && (
                    <p className="m-0 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
                      <span>Showing {ring.name.replace(/^Specialisation: /, '')} courses.</span>
                      <button type="button" onClick={() => setRingKey(null)} className="min-h-9 font-medium text-accent">
                        Show all
                      </button>
                    </p>
                  )}
                  {slot && swappable && others.length > 0 && (limited || spaceFor === 'any') && (
                    <button type="button" onClick={() => setSpaceFor(spaceFor === 'any' ? '' : 'any')} className="min-h-9 self-start text-[13px] font-medium text-accent">
                      {spaceFor === 'any' ? `Only ${slot.label} courses` : 'Search all courses'}
                    </button>
                  )}
                  <div className={inBar ? 'flex min-h-9 items-center justify-between gap-3 pl-2.5' : 'contents'}>
                    <p className="m-0 text-[13px] text-muted empty:hidden">
                      {/* Beside the menu here, rather than in a list of its own under an empty row. */}
                      {inBar && (hint || noMatch || (query.trim() && 'Results'))}
                      {!query.trim() &&
                        !space &&
                        !chosenFilter &&
                        !ring &&
                        ranked.length > 0 &&
                        (category ? `${categories[category] ?? category} courses` : 'Still needed in your plan')}
                    </p>
                    {inBar && <span className="ml-auto">{countMini}</span>}
                  </div>
                  {listFailed && (
                    <p role="status" className="m-0 text-sm text-warn">
                      NUSMods is unavailable, so these are saved courses.
                    </p>
                  )}
                  <ul
                    aria-busy={waiting}
                    className="m-0 list-none overflow-y-auto p-0 empty:hidden max-sm:-mx-2 max-sm:min-h-0 max-sm:flex-1 max-sm:pb-[max(12px,env(safe-area-inset-bottom))] sm:max-h-[45vh]"
                    aria-label="Results"
                  >
                    {waiting && !ranked.length && (
                      <li role="status" className="px-2.5">
                        <span className="sr-only">Loading courses</span>
                        {[80, 60, 70, 50].map((width) => (
                          <div key={width} className="flex min-h-11 items-center gap-3" aria-hidden>
                            <span className="loading-line w-14" />
                            <span className="loading-line" style={{ width: width + '%' }} />
                          </div>
                        ))}
                      </li>
                    )}
                    {roomsAt === 0 && roomRows}
                    {ranked.map(({ c, issues }, i) => {
                      const tone = (i: Issue) => (i.severity === 'error' ? 'text-bad' : 'text-warn');
                      return (
                        <Fragment key={c.code}>
                          <li className="reveal-data group/row relative">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => pick(c)}
                              onMouseEnter={() => setHovered(c.code)}
                              onMouseLeave={() => setHovered(null)}
                              onFocus={() => setHovered(c.code)}
                              onBlur={() => setHovered(null)}
                              className={cn(
                                'flex min-h-11 w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent-soft disabled:opacity-60',
                                retired(c.code) && 'opacity-60',
                              )}
                            >
                              <span className="flex w-full items-center gap-2">
                                {onVenue && <BookOpen className="mr-0.5 size-4 shrink-0 text-muted" aria-hidden />}
                                <span className="min-w-0 flex-1">
                                  <b>{c.code}</b> <span className="text-muted">{c.title}</span>
                                </span>
                                {movable(c.code) ? <Badge tone="accent">Moves here</Badge> : inPlan.has(c.code) && <Badge>In plan</Badge>}
                                {c.code === space?.suggest?.code && <Badge tone="accent">Suggested</Badge>}
                                {retired(c.code) && <Badge>Not offered</Badge>}
                                {lastRan(c.code) && <Badge className="shrink-0 whitespace-nowrap">Last ran {lastRan(c.code)}</Badge>}
                                <span className="text-xs text-muted max-sm:max-w-[104px] max-sm:text-right">
                                  {categories[suggestedCategory(data, plan, c.code)] ?? suggestedCategory(data, plan, c.code)}
                                </span>
                                {c.units != null && <span className="shrink-0 text-muted">{c.units}u</span>}
                              </span>
                              {issues
                                .filter((x) => !x.tree)
                                .map((x) => (
                                  <span key={x.message} className={cn('text-xs', onVenue && 'pl-[26px]', tone(x))}>
                                    {x.message}
                                  </span>
                                ))}
                            </button>
                            {/* With a mouse; on touch, the same links are one tap away on the course itself. */}
                            <NusmodsLinks code={c.code} className="absolute right-1.5 top-1.5 hidden rounded-full bg-accent-soft pl-2 group-hover/row:flex" />
                            {issues
                              .filter((x) => x.tree)
                              .map((x) => {
                                const id = `${c.code} ${x.kind}`;
                                return (
                                  <div key={id} className={cn('-mt-1.5 pb-1 pr-2.5', onVenue ? 'pl-9' : 'pl-2.5')}>
                                    <button
                                      type="button"
                                      aria-expanded={treeFor === id}
                                      onClick={() => setTreeFor(treeFor === id ? '' : id)}
                                      className={cn('inline-flex min-h-8 items-center gap-1 text-left text-xs hover:underline max-sm:min-h-9', tone(x))}
                                    >
                                      {x.brief}
                                      <ChevronDown className={cn('size-3.5 shrink-0 transition-transform', treeFor === id && 'rotate-180')} aria-hidden />
                                    </button>
                                    {treeFor === id && <PrereqTree issue={x} className="mb-1.5 mt-1" />}
                                  </div>
                                );
                              })}
                          </li>
                          {i + 1 === roomsAt && roomRows}
                        </Fragment>
                      );
                    })}
                    {!inBar && hint && <li className="p-3 text-sm text-muted">{hint}</li>}
                    {!query && limited && !ranked.length && <li className="p-3 text-sm text-muted">All listed courses are already in your plan. Check their categories.</li>}
                    {!inBar && noMatch && <li className="p-3 text-sm text-muted">{noMatch}</li>}
                  </ul>
                </div>
              </>
            )}
            <p
              role="status"
              aria-live="polite"
              className={cn('m-0 min-h-5 text-[13px] text-muted max-sm:empty:hidden', inBar && 'rounded-xl border border-line bg-surface px-3 py-2 shadow-lg empty:hidden')}
            >
              {status}
            </p>
            {/* Any saved space can go: the student may not need it, or plans to cover it some other way. Undo brings it back. */}
            {!focused && slot && !onAdd && slot.kind !== 'internship' && plan.slots.some((x) => x.id === slot.id) && (
              // Stays in view at the bottom of the picker however long the list is.
              <div className="sticky -bottom-4 -mx-4 -mb-4 flex justify-start border-t border-line bg-surface px-4 py-3 sm:-bottom-5 sm:-mx-5 sm:-mb-5 sm:px-5">
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() =>
                    void plans
                      .update(plan.id, `Removed a space for ${slot.label}`, (d) => {
                        d.slots = d.slots.filter((x) => x.id !== slot.id);
                      })
                      .then(() => onOpenChange(false))
                      .catch((e: Error) => setStatus(e.message))
                  }
                >
                  <Trash2 aria-hidden /> Remove this space
                </Button>
              </div>
            )}
          </div>
        )}
        {phone && (
          <>
            <Panel title="Semester to add to" open={listing && semOpen} onClose={() => setSemOpen(false)}>
              <SemesterPicker label="Semester to add to" semesters={semesters} value={sem} onChange={setSem} />
            </Panel>
            <Panel title="Count towards" open={listing && countOpen} onClose={() => setCountOpen(false)}>
              {ringsRow}
              {countChips}
            </Panel>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

type AwayKind = 'nus' | 'winter' | 'summer' | 'sep';

/**
 * Where a course is taken: at NUS, or on one of the exchanges folded under one chip. Exchange courses are graded CS/CU
 * and skip NUS semester and exam checks. A summer exchange is in the special term, the others in or after a regular
 * semester, so choosing one that doesn't fit the course's semester also gives the one in the same year that does.
 */
export function TakenAt({ value, sem, exchangeSems, onChange }: { value: Taken; sem: string; exchangeSems: readonly string[]; onChange: (taken: Taken, sem: string) => void }) {
  const at = parseSemesterId(sem);
  const special = at?.type === 3;
  const options: { value: AwayKind; label: string; group?: string }[] = [
    { value: 'nus', label: 'At NUS' },
    { value: 'winter', label: 'Winter', group: 'Exchange' },
    { value: 'summer', label: 'Summer', group: 'Exchange' },
    { value: 'sep', label: 'SEP', group: 'Exchange' },
  ];
  return (
    <ChipGroup
      label="Where do you take it?"
      size="sm"
      options={options}
      value={value === 'exchange' ? (special ? 'summer' : 'sep') : value}
      onChange={(k) => {
        if (k === 'nus' || !at) return onChange('nus', sem);
        // A winter exchange stays apart from an SEP in the same year.
        if (k === 'winter') return onChange('winter', special || exchangeSems.includes(sem) ? winterSem(at.year, exchangeSems) : sem);
        onChange('exchange', (k === 'summer') === special ? sem : semesterId(at.year, k === 'summer' ? 3 : 1));
      }}
    />
  );
}

/** What to look at before a course lands in a semester. */
function Problems({ title, issues }: { title?: string; issues: Issue[] }) {
  const bad = issues.some((i) => i.severity === 'error');
  return (
    <div role="alert" className={cn('flex flex-col gap-1.5 rounded-xl px-4 py-3 text-[13px]', bad ? 'bg-bad-soft text-bad' : 'bg-canvas text-warn')}>
      {title && (
        <b className="flex items-center gap-1.5">
          <AlertCircle className="size-4" aria-hidden /> {title}
        </b>
      )}
      <ul className={cn('m-0 flex flex-col gap-1', title ? 'pl-5' : 'list-none p-0')}>
        {issues.map((i) => (
          <li key={i.message}>
            {i.brief ?? i.message}
            <PrereqTree issue={i} className="mb-1 mt-2" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Computers: the same chip as on phones, with its options in a small popover. */
function Mini({
  label,
  text,
  open,
  onOpenChange,
  className,
  children,
}: {
  label: string;
  text: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger title={label} className={CHIP}>
        <span className="min-w-0 truncate">{text}</span>
        <ChevronDown className="size-3.5 shrink-0 text-muted" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label={label}
          align="end"
          sideOffset={6}
          collisionPadding={12}
          className={cn('z-[60] flex max-w-[calc(100vw-24px)] flex-col gap-3 rounded-xl border border-line bg-surface p-3 shadow-lg', className)}
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const CHIP =
  'inline-flex min-h-9 max-w-full items-center gap-1 rounded-full border border-line-strong bg-surface px-3 text-left text-[13px] font-medium hover:border-accent dark:border-transparent dark:bg-line';

/** Phones: a chip that shows the current choice and opens its options. */
function PanelButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-haspopup="dialog" title={label} onClick={onClick} className={CHIP}>
      <span className="min-w-0 truncate">{children}</span>
      <ChevronDown className="size-3.5 shrink-0 text-muted" aria-hidden />
    </button>
  );
}

/** Phones: options that slide up over the course list. */
function Panel({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent aria-describedby={undefined} className="gap-4">
        <DialogTitle>{title}</DialogTitle>
        {children}
        <Button variant="primary" onClick={onClose} className="min-h-11">
          Done
        </Button>
      </SheetContent>
    </Sheet>
  );
}

/** One line on where the displaced requirement goes. */
function spaceNote(slot: Slot, other: Slot | null, spaceFor: string, semLabel: (id: string | null) => string): string {
  if (spaceFor === 'any') return `${slot.label} moves to “Still to schedule”.`;
  if (other && other.sem === slot.sem) return `${slot.label} stays in ${semLabel(slot.sem)}.`;
  if (other) return other.sem ? `${slot.label} moves to ${semLabel(other.sem)}.` : `${slot.label} moves to “Still to schedule”.`;
  return 'Requirements can be taken in any order.';
}
