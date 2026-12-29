import { requirementHasRoom, suggestedCategoryForDegree } from './allocation';
import { codesInText, inCohort, isOffered, type PrereqTree, type Semester } from '@plannerpromax/domain';
import { courseInfo, officialTiming, pillarCoveredElsewhere, requiredCategory, type ProgrammePart, type ResolvedDegree } from './resolve';
import type { CurriculumData, RequiredGroup } from './types';

/**
 * Builds a first draft of a student's plan from their degree, add-on programmes and situation.
 *
 * Placement order of trust:
 *  1. An official NUS sample schedule for the programme and cohort.
 *  2. Otherwise a "suggested" semester: after the course's prerequisites, in a semester that offers it,
 *     not before its level's usual year, and spread to keep compulsory load light enough for electives.
 * Exchange, internship and special-term semesters are left clear. Completed history is never touched.
 */

export type Placement = 'official' | 'suggested' | 'manual' | 'unplaced';

export interface DraftModule {
  code: string;
  title: string;
  units: number;
  sem: string | null;
  category: string;
  placement: Placement;
  /** Why the course is in this semester, in plain words for the student. */
  reason: string;
  source: string | null;
  /** Which programme asked for it, e.g. "Primary degree" or "Minor: Entrepreneurship". */
  programmes: string[];
  /** Present when the course was picked from a choice, so the UI can offer the alternatives. */
  choice: { group: string; options: string[]; choose: number } | null;
}

export interface GenerateInput {
  data: CurriculumData;
  degree: ResolvedDegree;
  parts: ProgrammePart[];
  matricYear: number;
  semesters: readonly Semester[];
  currentSem: string;
  /** Semesters to keep clear, e.g. exchange or a full-time internship. */
  blockedSems: readonly string[];
  /** Codes already in the plan (history or earlier choices). They count towards requirements and are not added again. */
  existingCodes: readonly string[];
  /** Options the student prefers in choice groups; they are picked ahead of the listed order. */
  prefer?: readonly string[];
  /** Semesters the student chose for specific courses. These win over official and suggested placement. */
  pinned?: Readonly<Record<string, string>>;
}

/** Compulsory load per regular semester before spilling over, leaving room for electives. */
export const SOFT_CAP = 16;
/** Upper end of the usual load band. */
export const HARD_CAP = 23;

/**
 * The semester load band for a degree: compulsory courses up to `soft`, all courses up to `target`, never past `hard`.
 * Full-time degrees use 16 / 20 / 23. Part-time ones (SCALE, Nursing Practice) scale to their units per semester.
 */
export function loadBand(degree: { totalUnits: number | null; durationYears?: number } | null): { soft: number; target: number; hard: number } {
  const per = degree?.totalUnits ? degree.totalUnits / ((degree.durationYears ?? 4) * 2) : 20;
  if (per >= 18) return { soft: SOFT_CAP, target: 20, hard: HARD_CAP };
  const target = Math.ceil(per / 2) * 2;
  return { soft: Math.round(target * 0.8), target, hard: target + 4 };
}

const levelOf = (code: string) => Number(/\d/.exec(code)?.[0] ?? '1');

/** Earliest study year by course level (the first digit of the number), e.g. a 3000-level course from Year 2. */
function earliestYear(code: string): number {
  const level = levelOf(code);
  return level <= 2 ? 1 : level === 3 ? 2 : 3;
}

interface Pick {
  code: string;
  group: RequiredGroup;
  programme: string;
}

function pickCodes(groups: { group: RequiredGroup; programme: string }[], existing: Set<string>, prefer: readonly string[] = []): Pick[] {
  const chosen = new Map<string, Pick & { programmes: string[] }>();
  // Courses with no alternative go first, so a choice group one of them belongs to counts it instead of picking another.
  const isChoice = (g: RequiredGroup) => g.codes.length > (g.choose ?? 1);
  const fixedFirst = [...groups].sort((a, b) => Number(isChoice(a.group)) - Number(isChoice(b.group)));
  for (const { group, programme } of fixedFirst) {
    const need = group.choose ?? 1;
    const have = group.codes.filter((c) => existing.has(c) || chosen.has(c));
    for (const c of have) chosen.get(c)?.programmes.push(programme);
    let missing = need - have.length;
    const ordered = [...group.codes].sort((a, b) => Number(prefer.includes(b)) - Number(prefer.includes(a)));
    for (const code of ordered) {
      if (missing <= 0) break;
      if (existing.has(code) || chosen.has(code)) continue;
      chosen.set(code, { code, group, programme, programmes: [programme] });
      missing--;
    }
  }
  return [...chosen.values()];
}

/**
 * Courses in `tree`, the prerequisites of `own`, that must come first, limited to those this draft is placing.
 * `replacedBy` maps a course the draft rules out to the one taken instead (RE1707 to RE1708).
 */
function prerequisitesWithin(tree: PrereqTree | undefined, inDraft: Set<string>, existing: Set<string>, cohort: number, own: string, replacedBy: Map<string, string>): string[] {
  if (!tree) return [];
  if (typeof tree === 'string') {
    const code = tree.split(':')[0] ?? '';
    if (code.includes('%')) {
      const prefix = code.replace('%', '');
      if ([...existing].some((c) => c.startsWith(prefix))) return [];
      const match = [...inDraft].find((c) => c.startsWith(prefix)) ?? [...replacedBy].find(([c]) => c.startsWith(prefix))?.[1];
      return match ? [match] : [];
    }
    if (inDraft.has(code)) return [code];
    const instead = existing.has(code) ? undefined : replacedBy.get(code);
    return instead ? [instead] : [];
  }
  if (typeof tree !== 'object') return [];
  // A rule for some cohorts applies when the student is in one of them.
  if ('cohort' in tree)
    return tree.then && tree.cohort.rule === 'IF_IN' && inCohort(tree.cohort.years, cohort) ? prerequisitesWithin(tree.then, inDraft, existing, cohort, own, replacedBy) : [];
  if ('and' in tree) return tree.and.flatMap((t) => prerequisitesWithin(t, inDraft, existing, cohort, own, replacedBy));
  const need = 'nOf' in tree ? tree.nOf[0] : 1;
  // "3 of any PS course" is met by three courses, so a pattern stands for each lower-level one it matches.
  // Beyond about a year of courses, electives still to pick make up the number, so the draft cannot settle the order.
  const patternCodes = (t: PrereqTree, count: number) =>
    typeof t === 'string' && t.includes('%') && count <= 8
      ? [...existing, ...[...inDraft].filter((c) => levelOf(c) < levelOf(own))].filter((c) => c.startsWith(t.split('%')[0]!))
      : [t];
  // An alternative reserved for other intakes is no way in for this student.
  const barred = (t: PrereqTree): boolean =>
    typeof t === 'object' && (('cohort' in t && t.cohort.rule === 'MUST_BE_IN' && !inCohort(t.cohort.years, cohort)) || ('and' in t && t.and.some(barred)));
  const options = 'or' in tree ? tree.or.filter((t) => !barred(t)) : 'nOf' in tree ? tree.nOf[1].flatMap((t) => patternCodes(t, need)) : [];
  // An option already satisfied by history, or one that needs nothing from the draft, frees the course.
  // Among alternatives the student has another way, so only a course asked for outright is swapped for its replacement.
  const perOption = options.map((t) => prerequisitesWithin(t, inDraft, existing, cohort, own, new Map()));
  // "3 of any PS course" is out of reach when the draft has only one, so an alternative it can meet goes first.
  const reachable = (t: PrereqTree) => typeof t !== 'object' || !('nOf' in t) || t.nOf[0] > 8 || t.nOf[1].flatMap((x) => patternCodes(x, t.nOf[0])).length >= t.nOf[0];
  const satisfied = options.filter((t, i) => perOption[i]!.length === 0 && mentionsKnown(t, inDraft, existing)).length;
  if (satisfied >= need) return [];
  // "2 of" needs two options from the draft, not one.
  return perOption
    .map((codes, i) => ({ codes, reachable: reachable(options[i]!) }))
    .filter((x) => x.codes.length > 0)
    .sort((a, b) => Number(b.reachable) - Number(a.reachable))
    .map((x) => x.codes)
    .slice(0, need - satisfied)
    .flat();
}

function mentionsKnown(tree: PrereqTree, inDraft: Set<string>, existing: Set<string>): boolean {
  if (typeof tree === 'string') {
    const code = tree.split(':')[0] ?? '';
    const prefix = code.replace('%', '');
    return code.includes('%') ? [...existing].some((c) => c.startsWith(prefix)) : existing.has(code);
  }
  if (typeof tree !== 'object') return false;
  const kids = 'and' in tree ? tree.and : 'or' in tree ? tree.or : 'nOf' in tree ? tree.nOf[1] : [];
  return kids.some((t) => mentionsKnown(t, inDraft, existing));
}

export function generatePlan(input: GenerateInput): DraftModule[] {
  const { data, degree, parts, matricYear, semesters, currentSem, blockedSems } = input;
  const existing = new Set(input.existingCodes);
  const band = loadBand(degree);
  const current = semesters.find((s) => s.id === currentSem);
  if (!current) throw new Error(`Unknown current semester ${currentSem}`);

  const lookupYear = input.matricYear + Math.floor(current.index / 3);
  const groups = [
    // A pillar course the degree names drops out once another course clears that pillar.
    ...degree.requiredCourses
      .filter((group) => !group.prefixes && !pillarCoveredElsewhere(data, degree, group, existing, lookupYear))
      .map((group) => ({ group, programme: 'Primary degree' })),
    ...parts.flatMap((p) => p.required.map((group) => ({ group, programme: `${p.kind}: ${p.name}` }))),
  ];
  const picks = pickCodes(groups, existing, input.prefer);
  const inDraft = new Set(picks.map((p) => p.code));
  const open = semesters.filter((s) => s.index >= current.index && s.type !== 3 && !blockedSems.includes(s.id));
  const load = new Map<string, number>();
  const placedAt = new Map<string, number>();

  const drafts = new Map<string, DraftModule>();
  // A specialisation on top of the major fills unrestricted electives, even with courses in the major's subject.
  const ueParts = new Set(parts.filter((x) => x.countsIn === 'ue').map((x) => `${x.kind}: ${x.name}`));
  const timing = new Map(picks.map((p) => [p.code, officialTiming(data, degree.programmeId, matricYear, p.code)]));
  for (const p of picks) {
    // Units can change between years, so a course with an official semester takes the units of that year.
    const officialYear = Number(timing.get(p.code)!.sem?.[1] ?? 0);
    const info = courseInfo(data, p.code, Math.max(lookupYear, matricYear + officialYear - 1));
    const required = requiredCategory(data, degree, p.code, p.group).category;
    const category = required && required !== 'UE' ? required : ueParts.has(p.programme) ? 'UE' : suggestedCategoryForDegree(data, degree, p.code);
    drafts.set(p.code, {
      code: p.code,
      title: info?.t ?? p.group.name,
      units: info?.u ?? (p.group.codes.length === 1 && p.group.units != null ? p.group.units : 4),
      sem: null,
      category,
      placement: 'unplaced',
      reason: '',
      source: p.group.source ?? null,
      programmes: (p as Pick & { programmes?: string[] }).programmes ?? [p.programme],
      choice: p.group.codes.length > (p.group.choose ?? 1) ? { group: p.group.name, options: p.group.codes, choose: p.group.choose ?? 1 } : null,
    });
  }

  // Another programme's course counts towards a degree requirement only while that has room; past that it is an unrestricted elective.
  const counted = [...drafts.values()].filter((d) => d.programmes.includes('Primary degree'));
  for (const d of drafts.values()) {
    if (d.programmes.includes('Primary degree')) continue;
    if (!requirementHasRoom(degree, counted, d.category)) d.category = 'UE';
    counted.push(d);
  }

  const place = (d: DraftModule, sem: Semester, placement: Placement, reason: string, source: string | null) => {
    d.sem = sem.id;
    d.placement = placement;
    d.reason = reason;
    if (source) d.source = source;
    load.set(sem.id, (load.get(sem.id) ?? 0) + d.units);
    placedAt.set(d.code, sem.index);
  };

  // One pass in prerequisite order, so a course never lands before something it needs.
  // Each course takes its official NUS semester when that is still ahead, free and after its prerequisites;
  // otherwise it gets a suggested semester.
  const replacedBy = new Map(
    [...inDraft].flatMap((code) => codesInText((courseInfo(data, code, lookupYear) as { rawPreclusion?: string } | null)?.rawPreclusion, code).map((c) => [c, code] as const)),
  );
  const prereqsOf = (code: string) => {
    // Prerequisites change between years, so a course comes after whatever any year's rules during the degree ask for.
    const years = Array.from({ length: semesters.at(-1)!.year }, (_, y) => matricYear + y).filter((y) => y >= lookupYear);
    const trees = new Map(years.map((y) => courseInfo(data, code, y)).map((c) => [c?.year, c?.prereqTree as PrereqTree | undefined]));
    return [...new Set([...trees.values()].flatMap((tree) => prerequisitesWithin(tree, inDraft, existing, matricYear, code, replacedBy)))].filter((c) => c !== code);
  };
  const officialIndex = (code: string) => {
    const t = timing.get(code);
    return t?.sem ? (semesters.find((s) => s.id === t.sem)?.index ?? 99) : 99;
  };
  // How many courses in a row wait on this one. Of the courses whose prerequisites are placed, the start of the
  // longest chain goes next, so a major's chain is not pushed past the last year by courses that need nothing.
  const dependents = new Map<string, string[]>();
  for (const code of drafts.keys()) for (const pre of prereqsOf(code)) dependents.set(pre, [...(dependents.get(pre) ?? []), code]);
  const height = new Map<string, number>();
  const heightOf = (code: string, stack = new Set<string>()): number => {
    if (height.has(code)) return height.get(code)!;
    if (stack.has(code)) return 0;
    stack.add(code);
    const h = Math.max(0, ...(dependents.get(code) ?? []).map((c) => heightOf(c, stack) + 1));
    height.set(code, h);
    return h;
  };
  const rank = (a: DraftModule, b: DraftModule) =>
    heightOf(b.code) - heightOf(a.code) || officialIndex(a.code) - officialIndex(b.code) || earliestYear(a.code) - earliestYear(b.code) || a.code.localeCompare(b.code);
  const order: DraftModule[] = [];
  const pending = [...drafts.values()];
  while (pending.length) {
    pending.sort(rank);
    const ready = pending.findIndex((d) => prereqsOf(d.code).every((c) => order.some((o) => o.code === c)));
    // A prerequisite cycle: take the best-ranked course anyway.
    order.push(pending.splice(Math.max(0, ready), 1)[0]!);
  }

  // Student choices first, so the rest is planned around them.
  for (const d of order) {
    const pin = input.pinned?.[d.code];
    const sem = pin ? semesters.find((s) => s.id === pin) : undefined;
    if (sem) place(d, sem, 'manual', 'Placed by you.', null);
  }

  const offeredIn = (code: string, s: Semester): number[] => courseInfo(data, code, matricYear + s.year - 1)?.s ?? [];
  const runsIn = (code: string, s: Semester) => isOffered(offeredIn(code, s), s.type);
  const usualYear = (d: DraftModule, s: Semester) => s.year >= Math.min(earliestYear(d.code), semesters.at(-1)!.year);

  /** `latest` holds the last semester each course can take without leaving a later one that needs it nowhere to go. */
  const placeAll = (latest?: Map<string, number>) => {
    for (const d of order) {
      if (d.placement === 'manual') continue;
      const runs = (s: Semester) => runsIn(d.code, s);
      const prereqs = prereqsOf(d.code);
      // A course whose prerequisite could not be placed cannot be placed either: it would land before it.
      const stuck = prereqs.find((c) => drafts.get(c)?.placement === 'unplaced');
      if (stuck) {
        d.reason = `Needs ${stuck} first, which could not be placed.`;
        continue;
      }
      const after = Math.max(-1, ...prereqs.map((c) => placedAt.get(c) ?? -1));
      const by = latest?.get(d.code) ?? Infinity;
      const t = timing.get(d.code)!;
      const official = t.sem && t.kind !== 'none' ? open.find((s) => s.id === t.sem) : undefined;
      if (official && official.index > after && official.index <= by && runs(official) && (load.get(official.id) ?? 0) + d.units <= band.hard) {
        place(d, official, 'official', t.label, t.source);
        continue;
      }
      const fits = (s: Semester, cap: number) => s.index > after && usualYear(d, s) && runs(s) && (load.get(s.id) ?? 0) + d.units <= cap;
      // Special terms are left clear unless a course runs in no regular semester.
      const special = semesters.filter((s) => s.type === 3 && s.index >= current.index && !blockedSems.includes(s.id) && offeredIn(d.code, s).length > 0);
      const inTime = open.filter((s) => s.index <= by);
      const sem =
        inTime.find((s) => fits(s, band.soft)) ??
        inTime.find((s) => fits(s, band.hard)) ??
        open.find((s) => fits(s, band.hard)) ??
        (open.some(runs) ? undefined : special.find((s) => fits(s, band.hard)));
      if (!sem) {
        d.reason = open.length === 0 ? 'No free semester left.' : 'No semester fits. Place it yourself.';
        continue;
      }
      const usual = t.sem ? (semesters.find((s) => s.id === t.sem)?.label ?? t.sem) : null;
      const why = [
        official && official.index <= after ? `Moved from ${usual} to come after its prerequisites` : null,
        official && official.index > after
          ? `Moved from ${usual} (${!runs(official) ? 'not offered then' : official.index > by ? 'a later course needs it sooner' : 'no space'})`
          : null,
        usual && !official ? `Moved from ${usual} (${(semesters.find((s) => s.id === t.sem)?.index ?? 99) < current.index ? 'already past' : 'not free'})` : null,
        prereqs.length ? `Placed after ${new Intl.ListFormat('en-GB').format(prereqs)}` : null,
        sem.type === 3 ? 'Only offered in special term' : offeredIn(d.code, sem).filter((x) => x < 3).length === 1 ? `Only offered in Sem ${sem.type}` : null,
      ].filter(Boolean);
      place(d, sem, 'suggested', why.length ? `${why.join('. ')}.` : 'Placed where it fits.', null);
    }
  };

  const unplaced = () => order.filter((d) => d.placement === 'unplaced');
  /** The semesters a course can take given where its prerequisites and the courses that need it are. */
  const window = (d: DraftModule) => {
    const after = Math.max(-1, ...prereqsOf(d.code).map((c) => placedAt.get(c) ?? -1));
    const before = Math.min(Infinity, ...(dependents.get(d.code) ?? []).map((c) => placedAt.get(c) ?? Infinity));
    return open.filter((s) => s.index > after && s.index < before && usualYear(d, s) && runsIn(d.code, s));
  };
  /** Moves suggested courses out of a full semester when that is all an unplaced course is waiting for. */
  const makeRoom = (d: DraftModule) => {
    if (prereqsOf(d.code).some((c) => drafts.get(c)?.placement === 'unplaced')) return;
    for (const s of window(d)) {
      const moves: [DraftModule, Semester][] = [];
      const extra = new Map<string, number>();
      let over = (load.get(s.id) ?? 0) + d.units - band.hard;
      const movable = order.filter((x) => x.sem === s.id && x.placement === 'suggested').sort((a, b) => a.units - b.units);
      // One course that frees enough beats several small ones.
      const single = movable.filter((x) => x.units >= over);
      for (const x of [...single, ...movable.filter((m) => !single.includes(m))]) {
        if (over <= 0) break;
        const to = window(x).find((o) => o.id !== s.id && (load.get(o.id) ?? 0) + (extra.get(o.id) ?? 0) + x.units <= band.hard);
        if (!to) continue;
        moves.push([x, to]);
        extra.set(to.id, (extra.get(to.id) ?? 0) + x.units);
        over -= x.units;
      }
      if (over > 0) continue;
      for (const [x, to] of moves) {
        load.set(s.id, load.get(s.id)! - x.units);
        place(x, to, 'suggested', `Placed here to leave room for ${d.code}.`, null);
      }
      place(d, s, 'suggested', 'Placed where it fits.', null);
      return;
    }
  };

  placeAll();
  // Only when the plain draft leaves something out, so plans that already work stay as they are.
  if (unplaced().length) {
    const latest = new Map<string, number>();
    for (const d of [...order].reverse()) {
      const before = Math.min(Infinity, ...(dependents.get(d.code) ?? []).map((c) => (drafts.get(c)?.placement === 'manual' ? placedAt.get(c)! : (latest.get(c) ?? Infinity))));
      const last = open.filter((s) => s.index < before && runsIn(d.code, s)).at(-1);
      if (last) latest.set(d.code, last.index);
    }
    for (const d of order) {
      if (d.placement === 'manual' || !d.sem) continue;
      load.set(d.sem, load.get(d.sem)! - d.units);
      placedAt.delete(d.code);
      Object.assign(d, { sem: null, placement: 'unplaced', reason: '' });
    }
    placeAll(latest);
    for (const d of unplaced()) makeRoom(d);
  }

  return [...drafts.values()].sort((a, b) => {
    const ia = a.sem ? semesters.findIndex((s) => s.id === a.sem) : 999;
    const ib = b.sem ? semesters.findIndex((s) => s.id === b.sem) : 999;
    return ia - ib || a.code.localeCompare(b.code);
  });
}
