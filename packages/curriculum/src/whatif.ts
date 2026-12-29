import {
  buildSemesters,
  checkPlan,
  codesInText,
  isDeclaredSpace,
  programmeEntry,
  coreqTree,
  isOldAttempt,
  semesterIndex,
  semesterUnits,
  unitBreakdown,
  type CourseFacts,
  type Plan,
  type PlanModule,
  type PrereqTree,
  type Semester,
  type Slot,
} from '@plannerpromax/domain';
import { categoriesInOrder } from './allocation';
import { asTaken, draftToPlanContent, splitChoices, type DraftPlan, type SetupAnswers } from './draft';
import { generatePlan, loadBand } from './generate';
import { additionalName, additionalParts, emptyCombination, resolveDegree } from './resolve';
import { requirementProgress } from './requirements';
import { generateSlots } from './slots';
import type { CurriculumData } from './types';

/**
 * "What if" scenarios: one change to a plan, rebuilt with the setup generator around the student's own
 * arrangement, and a before/after summary. The plan passed in is never changed.
 */

export type WhatIfChange =
  | { kind: 'addMinor'; id: string }
  | { kind: 'dropMinor'; id: string }
  | { kind: 'addSecondMajor'; id: string }
  | { kind: 'dropSecondMajor'; id: string }
  | { kind: 'addSpecialisation'; id: string }
  | { kind: 'dropSpecialisation'; id: string }
  | { kind: 'addExchange'; sem: string }
  | { kind: 'dropExchange'; sem: string }
  | { kind: 'addInternship'; sem: string; name: string; units: number; code?: string }
  | { kind: 'finishEarly' };

export interface WhatIfSide {
  /** Last semester with anything in it. */
  graduation: string | null;
  graduationLabel: string;
  /** Regular semesters (not special terms) up to graduation, exchange and internships included. */
  semesterCount: number;
  placed: number;
  target: number | null;
  notPlaced: number;
  /** Unrestricted elective spaces still free in the degree: a minor or second major usually uses them up. */
  freeElectives: number;
  /** Heaviest semester from the current one on, courses and elective spaces together. */
  heaviest: { sem: string; label: string; units: number } | null;
  /** Prerequisite, offering, preclusion and exam problems. */
  problems: number;
}

export interface WhatIfSummary {
  before: WhatIfSide;
  after: WhatIfSide;
  /** Courses in the scenario that are not in the plan now. */
  added: string[];
  /** Courses in the plan now that the scenario drops. */
  removed: string[];
  /** Courses kept but in a different semester. */
  moved: number;
  /** False when the change could not be tried on this plan; `verdict` says why and the plan is unchanged. */
  applied: boolean;
  fits: boolean;
  /** One plain line, e.g. "Fits in 8 semesters" or "8u won't fit; you'd need a special term". */
  verdict: string;
}

export interface WhatIfResult {
  /** The whole scenario plan: a copy of the plan with the change applied. Same id; give it a new one before saving. */
  plan: Plan;
  summary: WhatIfSummary;
  /** Short name of the change, e.g. "Minor in Economics" or "Exchange Y3 Sem 2". */
  label: string;
}

const NOT_PLACED = 'Could not be placed automatically';

function planSemesters(plan: Plan): Semester[] {
  return buildSemesters(plan.matricYear, plan.durationYears);
}

/** Credit an internship reserves: its internship space when the plan has one, otherwise none. */
function internshipUnits(plan: Plan, i: Plan['internships'][number]): number {
  return plan.slots.find((s) => s.kind === 'internship' && s.sem === i.sem)?.units ?? 0;
}

/**
 * Setup answers that rebuild this plan: past courses as history (with their results and guess flags),
 * every other course pinned to its semester so the student's arrangement is kept, and the stored
 * combination, exchange and internships. Choice-group picks are kept by preferring the plan's codes.
 */
export function answersFromPlan(_data: CurriculumData, plan: Plan): SetupAnswers {
  const semesters = planSemesters(plan);
  const now = semesterIndex(semesters, plan.currentSem);
  const past = (m: PlanModule) => semesterIndex(semesters, m.sem) < now;
  const current = plan.modules.filter((m) => !isOldAttempt(plan, m));
  return {
    matricYear: plan.matricYear,
    degreeId: plan.degreeId ?? '',
    combination: { ...emptyCombination(), ...(plan.combination ?? {}) },
    currentSem: plan.currentSem,
    exchangeSems: [...plan.exchangeSems],
    internships: plan.internships.map((i) => ({ sem: i.sem, name: i.name, units: internshipUnits(plan, i), ...(i.code ? { code: i.code } : {}) })),
    // Keep what each past course counts towards, so a GE or elective pick is not re-derived as something else.
    history: current
      .filter(past)
      .map((m) => ({ code: m.code, title: m.title, units: m.units, sem: m.sem, grade: m.grade, category: m.category, ...(m.assumed ? { assumed: true } : {}) })),
    prefer: plan.modules.map((m) => m.code),
    pinned: Object.fromEntries(current.filter((m) => !past(m)).map((m) => [m.code, m.sem])),
    reviewedSems: [],
  };
}

type Fixed = { code: string; units: number; sem: string; category: string };

/** Mirrors buildDraftPlan, with courses that stay where they are and an optional last semester. */
function scenarioDraft(data: CurriculumData, a: SetupAnswers, fixed: readonly Fixed[], years: number, before: string | null): DraftPlan | null {
  const degree = resolveDegree(data, a.degreeId, a.matricYear, a.combination.nusCollege);
  if (!degree) return null;
  const parts = additionalParts(data, { ...emptyCombination(), ...a.combination }, a.matricYear);
  const second = parts.find((p) => p.type === 'degree');
  const span = Math.max(years, degree.durationYears, second ? (resolveDegree(data, second.id, a.matricYear)?.durationYears ?? 4) : 1);
  let semesters = buildSemesters(a.matricYear, span);
  if (before) semesters = semesters.slice(0, semesterIndex(semesters, before));
  const modules = generatePlan({
    data,
    degree,
    parts,
    matricYear: a.matricYear,
    semesters,
    currentSem: a.currentSem,
    blockedSems: [...a.exchangeSems, ...a.internships.map((i) => i.sem)],
    existingCodes: [...a.history.map((h) => h.code), ...fixed.map((f) => f.code)],
    prefer: a.prefer,
    pinned: a.pinned,
  });
  const historyCategories = categoriesInOrder(data, degree, a.history);
  const history = a.history.map((h, i) => ({ code: h.code, units: h.units, sem: h.sem, category: historyCategories[i]! }));
  const { planned, choices } = splitChoices(a, modules);
  const slots = generateSlots({
    degree,
    parts,
    semesters,
    currentSem: a.currentSem,
    exchangeSems: a.exchangeSems,
    internships: a.internships,
    taken: [...history, ...fixed, ...planned.map((m) => ({ code: m.code, units: m.units, sem: m.sem, category: m.category })), ...asTaken(choices)],
  });
  return { degree, parts, semesters, modules: planned, slots: [...choices, ...slots] };
}

/** Course facts from the bundled catalogue, newest year first: enough to count problems offline. */
export function catalogueCourseFacts(data: CurriculumData): (code: string) => CourseFacts | undefined {
  const years = Object.keys(data.courses ?? {})
    .sort()
    .reverse();
  return (code) => {
    for (const y of years) {
      const c = data.courses?.[y]?.[code] as { s: number[]; prereqTree?: unknown; rawPreclusion?: string; rawPrerequisite?: string; rawCorequisite?: string } | undefined;
      if (c)
        return {
          prereqTree: (c.prereqTree as PrereqTree | null) ?? null,
          programmeEntry: programmeEntry(c.rawPrerequisite),
          coreqTree: coreqTree(c.rawCorequisite),
          offered: c.s,
          preclusions: codesInText(c.rawPreclusion, code),
        };
    }
    return undefined;
  };
}

/** Last semester with a course or an elective space in it. */
function graduationOf(plan: Plan, semesters: readonly Semester[]): Semester | null {
  const used = new Set<string>();
  for (const m of plan.modules) {
    used.add(m.sem);
    Object.keys(m.split ?? {}).forEach((s) => used.add(s));
  }
  plan.slots.forEach((s) => s.sem && used.add(s.sem));
  plan.internships.forEach((i) => used.add(i.sem));
  return [...semesters].reverse().find((s) => used.has(s.id)) ?? null;
}

/** The before/after numbers for one plan. Pure: plan, curriculum data and course facts in, numbers out. */
export function whatIfSide(data: CurriculumData, plan: Plan, facts: (code: string) => CourseFacts | undefined): WhatIfSide {
  const semesters = planSemesters(plan);
  const req = requirementProgress(data, plan);
  const target = req?.total.target ?? plan.combination?.totalUnits ?? null;
  const skip = new Set(req?.unneeded);
  const b = unitBreakdown(plan, semesters, target, skip);
  // Courses the generator could not fit sit in the last semester; count them as not placed.
  const forced = plan.modules.filter((m) => m.placementNote.startsWith(NOT_PLACED)).reduce((n, m) => n + m.units, 0);
  const grad = graduationOf(plan, semesters);
  const now = semesterIndex(semesters, plan.currentSem);
  let heaviest: WhatIfSide['heaviest'] = null;
  for (const s of semesters) {
    if (s.index < now) continue;
    const units = semesterUnits(plan, s.id) + plan.slots.filter((x) => x.sem === s.id).reduce((n, x) => n + x.units, 0);
    if (units > 0 && (!heaviest || units > heaviest.units)) heaviest = { sem: s.id, label: s.label, units };
  }
  const unscheduled = plan.slots.filter((x) => x.sem === null && !skip.has(x.id)).reduce((n, x) => n + x.units, 0);
  const problems = [...checkPlan(plan, semesters, facts).values()].flat().filter((i) => i.severity === 'error').length;
  return {
    graduation: grad?.id ?? null,
    graduationLabel: grad?.label ?? 'No courses yet',
    semesterCount: grad ? semesters.filter((s) => s.index <= grad.index && s.type !== 3).length : 0,
    // What-ifs are about fitting into semesters, so spaces with no semester count as not fitting here.
    placed: b.done + b.thisSem + b.planned + b.toPick - forced - unscheduled,
    target,
    notPlaced: b.notPlaced + forced + unscheduled,
    freeElectives: plan.slots.filter((s) => s.category === 'UE' && s.programme === 'Primary degree' && s.kind !== 'internship').reduce((n, s) => n + s.units, 0),
    heaviest,
    problems,
  };
}

/** Units of spaces left empty in past semesters: courses the student has not told us about. */
function unfilledPast(data: CurriculumData, plan: Plan): number {
  const semesters = planSemesters(plan);
  const skip = new Set(requirementProgress(data, plan)?.unneeded);
  const now = semesterIndex(semesters, plan.currentSem);
  return plan.slots.filter((s) => s.sem !== null && semesterIndex(semesters, s.sem) < now && !isDeclaredSpace(s) && !skip.has(s.id)).reduce((n, s) => n + s.units, 0);
}

const programmeName = additionalName;

/** A plain name for the change, used to name a saved scenario. */
export function changeLabel(data: CurriculumData, plan: Plan, change: WhatIfChange): string {
  const sem = (id: string) => planSemesters(plan).find((s) => s.id === id)?.label ?? id;
  switch (change.kind) {
    case 'addMinor':
      return `Minor in ${programmeName(data, 'minor', change.id)}`;
    case 'dropMinor':
      return `No minor in ${programmeName(data, 'minor', change.id)}`;
    case 'addSecondMajor':
      return `Second major in ${programmeName(data, 'major', change.id)}`;
    case 'dropSecondMajor':
      return `No second major in ${programmeName(data, 'major', change.id)}`;
    case 'addSpecialisation':
      return `Specialisation in ${programmeName(data, 'specialisation', change.id)}`;
    case 'dropSpecialisation':
      return `No specialisation in ${programmeName(data, 'specialisation', change.id)}`;
    case 'addExchange':
      return `Exchange ${sem(change.sem)}`;
    case 'dropExchange':
      return `No exchange ${sem(change.sem)}`;
    case 'addInternship':
      return `${change.name || 'Internship'} ${sem(change.sem)}`;
    case 'finishEarly':
      return 'Finish a semester early';
  }
}

/** Why a change cannot be tried on this plan, or null when it can. */
function blocker(data: CurriculumData, plan: Plan, change: WhatIfChange, semesters: readonly Semester[]): string | null {
  const combo = plan.combination ?? emptyCombination();
  const now = semesterIndex(semesters, plan.currentSem);
  const label = (id: string) => semesters.find((s) => s.id === id)?.label ?? id;
  const ahead = (id: string) => semesterIndex(semesters, id) >= now;
  const busy = (id: string) => plan.exchangeSems.includes(id) || plan.internships.some((i) => i.sem === id);
  if (!plan.degreeId || !resolveDegree(data, plan.degreeId, plan.matricYear)) return 'Pick a degree for this plan first.';
  switch (change.kind) {
    case 'addMinor':
      return combo.minors.includes(change.id) ? 'You already have this minor.' : null;
    case 'dropMinor':
      return combo.minors.includes(change.id) ? null : 'This minor is not in your plan.';
    case 'addSecondMajor':
      return combo.secondMajors.includes(change.id) ? 'You already have this second major.' : null;
    case 'dropSecondMajor':
      return combo.secondMajors.includes(change.id) ? null : 'This second major is not in your plan.';
    case 'addSpecialisation':
      return (combo.specialisations ?? []).includes(change.id) ? 'You already have this specialisation.' : null;
    case 'dropSpecialisation':
      return (combo.specialisations ?? []).includes(change.id) ? null : 'This specialisation is not in your plan.';
    case 'addExchange':
    case 'addInternship':
      if (!ahead(change.sem)) return `${label(change.sem)} is already past.`;
      if (semesters.find((s) => s.id === change.sem)?.type === 3 && change.kind === 'addExchange') return 'Pick a regular semester for exchange.';
      return busy(change.sem) ? `${label(change.sem)} already has an exchange or internship.` : null;
    case 'dropExchange':
      return plan.exchangeSems.includes(change.sem) ? null : `There is no exchange in ${label(change.sem)}.`;
    case 'finishEarly': {
      const grad = graduationOf(plan, semesters);
      // A special term after this semester is no regular semester to give up.
      const last = semesters.filter((s) => grad && s.index <= grad.index && s.type !== 3).at(-1);
      return !last || last.index <= now ? 'You are already in your last semester.' : null;
    }
  }
}

/**
 * The generator spreads elective spaces afresh. Put each one back where the student had a matching space
 * (same requirement, programme and size) if that semester is still open; place the rest in the lightest
 * free semester, as the generator would. Exchange and internship spaces stay where the generator put them.
 */
export function keepSlotPlaces(
  plan: Plan,
  next: Plan,
  generated: readonly Slot[],
  semesters: readonly Semester[],
  closed: ReadonlySet<string>,
  band: { target: number; hard: number },
): Slot[] {
  const now = semesterIndex(semesters, plan.currentSem);
  const away = new Set([...next.exchangeSems, ...next.internships.map((i) => i.sem)]);
  const key = (s: Slot) => `${s.category}|${s.programme}|${s.label}|${s.units}`;
  const spare = plan.slots.filter((s) => s.sem && !closed.has(s.sem) && !next.exchangeSems.includes(s.sem));
  const out: Slot[] = [];
  const loose: Slot[] = [];
  for (const g of generated) {
    if (g.kind === 'exchange' || g.kind === 'internship') {
      out.push(g);
      continue;
    }
    const i = spare.findIndex((o) => key(o) === key(g));
    if (i >= 0) {
      const [o] = spare.splice(i, 1);
      out.push({ ...g, id: o!.id, sem: o!.sem });
    } else if (g.sem && semesterIndex(semesters, g.sem) < now) out.push(g);
    else loose.push(g);
  }
  const load = new Map<string, number>();
  for (const s of semesters) load.set(s.id, semesterUnits(next, s.id) + out.filter((x) => x.sem === s.id).reduce((n, x) => n + x.units, 0));
  for (const g of loose) {
    const level = g.codes.length ? Math.min(...g.codes.map((c) => Number(/\d/.exec(c)?.[0] ?? '1'))) : 1;
    const earliest = Math.min(level <= 2 ? 1 : level === 3 ? 2 : 3, semesters.at(-1)!.year);
    const open = semesters.filter((s) => s.index >= now && s.type !== 3 && !closed.has(s.id) && !away.has(s.id) && s.year >= earliest);
    const fit = (cap: number) => open.filter((s) => load.get(s.id)! + g.units <= cap).sort((x, y) => load.get(x.id)! - load.get(y.id)! || x.index - y.index)[0];
    const sem = fit(band.target) ?? fit(band.hard);
    out.push({ ...g, sem: sem?.id ?? null });
    if (sem) load.set(sem.id, load.get(sem.id)! + g.units);
  }
  return out;
}

let counter = 0;
const defaultId = () => `wi-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/**
 * Applies one change to a copy of the plan and rebuilds it around the student's arrangement:
 * past courses stay, other courses stay in their semesters unless the change takes that semester away,
 * new programme courses and elective spaces are placed by the setup generator. Compares before and after.
 */
export function whatIf(
  data: CurriculumData,
  plan: Plan,
  change: WhatIfChange,
  opts: { facts?: (code: string) => CourseFacts | undefined; newId?: () => string } = {},
): WhatIfResult {
  const facts = opts.facts ?? catalogueCourseFacts(data);
  const newId = opts.newId ?? defaultId;
  const semesters = planSemesters(plan);
  const label = changeLabel(data, plan, change);
  const before = whatIfSide(data, plan, facts);
  const unchanged = (verdict: string): WhatIfResult => ({
    plan: structuredClone(plan),
    summary: { before, after: before, added: [], removed: [], moved: 0, applied: false, fits: false, verdict },
    label,
  });
  const why = blocker(data, plan, change, semesters);
  if (why) return unchanged(why);

  const a = answersFromPlan(data, plan);
  const pinned = a.pinned!;
  const hosts = { ...plan.exchangeHosts };
  let internships = plan.internships.map((i) => ({ ...i }));
  /** Semesters this change closes: courses there must move. */
  const closed = new Set<string>();
  /** Programme label whose courses go with the change. */
  let dropped: string | null = null;
  let cut: string | null = null;

  switch (change.kind) {
    case 'addMinor':
      a.combination.minors = [...a.combination.minors, change.id];
      break;
    case 'dropMinor':
      a.combination.minors = a.combination.minors.filter((x) => x !== change.id);
      dropped = `Minor: ${programmeName(data, 'minor', change.id)}`;
      break;
    case 'addSecondMajor':
      a.combination.secondMajors = [...a.combination.secondMajors, change.id];
      break;
    case 'dropSecondMajor':
      a.combination.secondMajors = a.combination.secondMajors.filter((x) => x !== change.id);
      dropped = `Second major: ${programmeName(data, 'major', change.id)}`;
      break;
    case 'addSpecialisation':
      a.combination.specialisations = [...(a.combination.specialisations ?? []), change.id];
      break;
    case 'dropSpecialisation':
      a.combination.specialisations = (a.combination.specialisations ?? []).filter((x) => x !== change.id);
      dropped = `Specialisation: ${programmeName(data, 'specialisation', change.id)}`;
      break;
    case 'addExchange':
      a.exchangeSems = [...a.exchangeSems, change.sem];
      closed.add(change.sem);
      break;
    case 'dropExchange':
      a.exchangeSems = a.exchangeSems.filter((x) => x !== change.sem);
      delete hosts[change.sem];
      break;
    case 'addInternship':
      a.internships = [...a.internships, { sem: change.sem, name: change.name, units: change.units, ...(change.code ? { code: change.code } : {}) }];
      internships.push({
        id: newId(),
        sem: change.sem,
        name: change.name || 'Internship',
        code: change.code ?? '',
        period: '',
        credit: change.units ? `${change.units} units` : '',
        notes: '',
      });
      closed.add(change.sem);
      break;
    case 'finishEarly': {
      const grad = graduationOf(plan, semesters)!;
      // The last regular semester at or before the current graduation semester.
      const last = [...semesters].reverse().find((s) => s.index <= grad.index && s.type !== 3)!;
      cut = last.id;
      for (const s of semesters) if (s.index >= last.index) closed.add(s.id);
      a.exchangeSems = a.exchangeSems.filter((x) => !closed.has(x));
      a.internships = a.internships.filter((i) => !closed.has(i.sem));
      internships = internships.filter((i) => !closed.has(i.sem));
      for (const s of closed) delete hosts[s];
      break;
    }
  }
  for (const [code, sem] of Object.entries(pinned)) if (closed.has(sem)) delete pinned[code];

  const now = semesterIndex(semesters, plan.currentSem);
  const old = plan.modules.filter((m) => isOldAttempt(plan, m));
  const future = plan.modules.filter((m) => semesterIndex(semesters, m.sem) >= now && !old.includes(m));
  const goesWithChange = (m: PlanModule) => dropped !== null && m.programmes.length > 0 && m.programmes.every((p) => p === dropped);
  // Courses the generator does not place (the student's own electives, year-long courses) stay where they are.
  // Found by building, then fixing what was left out, until nothing new is left out.
  const fixed = new Map<string, PlanModule>();
  for (const m of future) if (m.split && !closed.has(m.sem)) fixed.set(m.code, m);
  let draft: DraftPlan | null = null;
  for (let pass = 0; pass < 5; pass++) {
    const list = [...fixed.values()].map((m) => ({ code: m.code, units: m.units, sem: m.sem, category: m.category }));
    draft = scenarioDraft(data, a, list, plan.durationYears, cut);
    if (!draft) return unchanged('This degree could not be loaded.');
    const generated = new Set(draft.modules.map((m) => m.code));
    const missing = future.filter((m) => !generated.has(m.code) && !fixed.has(m.code) && !closed.has(m.sem) && !goesWithChange(m));
    if (missing.length === 0) break;
    for (const m of missing) fixed.set(m.code, m);
  }

  const content = draftToPlanContent(data, a, draft!, newId);
  const original = new Map(plan.modules.filter((m) => !old.includes(m)).map((m) => [m.code, m]));
  const fromDraft = new Map(draft!.modules.map((d) => [d.code, d]));
  const modules: PlanModule[] = content.modules.map((m) => {
    const old = original.get(m.code);
    if (!old) return m;
    if (old.sem === m.sem) return old;
    // Kept, but moved by the change: say why, as the generator would.
    const d = fromDraft.get(m.code);
    return { ...old, sem: m.sem, split: null, placement: d?.sem ? 'suggested' : 'manual', placementNote: m.placementNote };
  });
  const have = new Set(modules.map((m) => m.code));
  for (const m of fixed.values()) if (!have.has(m.code)) modules.push(m);
  modules.push(...old);

  const next: Plan = {
    ...structuredClone(plan),
    durationYears: Math.max(plan.durationYears, Math.round(draft!.semesters.length / 3)),
    combination: { ...(plan.combination ?? {}), ...a.combination },
    exchangeSems: a.exchangeSems,
    exchangeHosts: hosts,
    internships,
    modules,
    slots: [],
  };
  next.slots = keepSlotPlaces(plan, next, content.slots, semesters, closed, loadBand(draft!.degree));
  const after = whatIfSide(data, next, facts);
  // Spaces in past semesters are for courses already taken. The change cannot add to those, so any extra does not fit.
  const [pastBefore, pastAfter] = [unfilledPast(data, plan), unfilledPast(data, next)];
  const extra = Math.max(0, pastAfter - pastBefore);
  after.notPlaced += extra;
  after.placed -= extra;
  const beforeCodes = new Set(plan.modules.map((m) => m.code));
  const afterCodes = new Map(next.modules.filter((m) => !old.includes(m)).map((m) => [m.code, m]));
  const added = next.modules.filter((m) => !beforeCodes.has(m.code)).map((m) => m.code);
  const removed = plan.modules.filter((m) => !afterCodes.has(m.code)).map((m) => m.code);
  const moved = plan.modules.filter((m) => !old.includes(m) && afterCodes.has(m.code) && afterCodes.get(m.code)!.sem !== m.sem).length;
  const fits = after.notPlaced === 0 || (change.kind !== 'finishEarly' && after.notPlaced <= before.notPlaced);
  const assuming = pastAfter > 0 ? `. Assumes the ${pastAfter}u you haven't filled in for past semesters is done.` : '';
  const verdict = fits ? `Fits in ${after.semesterCount} semesters${assuming}` : `${after.notPlaced}u won't fit; you'd need a special term or a heavier semester`;
  return { plan: next, summary: { before, after, added, removed, moved, applied: true, fits, verdict }, label };
}
