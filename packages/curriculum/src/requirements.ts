import { utcpProgress } from './utcp';
import { residentialChecks } from './residential-college';
import { buildSemesters, earnsNothing, isDeclaredSpace, isDone, isFailedInternship, semesterIndex, type Plan, type PlanModule, type Slot } from '@plannerpromax/domain';
import { additionalParts, industryCategory, partCheck, resolveDegree, type CheckStatus, type ResolvedDegree } from './resolve';
import { aimSpaces, claimList, coursesLeft, listsFit, programmeLists } from './aim-spaces';
import { basketCount } from './slots';
import { inCourseSet, listCategory, type CurriculumData, type MajorRules, type ManualCheck, type Requirement, type RequiredGroup, type Source } from './types';

/**
 * Degree progress for a plan: unit targets by category, compulsory courses, and each
 * second major or minor. "Done" means a final passing result; "planned" means placed in the plan.
 */

export type ItemStatus = 'done' | 'planned' | 'missing';

export interface UnitLine {
  id: string;
  name: string;
  target: number;
  done: number;
  planned: number;
  /** Elective spaces placed in a semester but not yet filled with a module. */
  toPick: number;
  /** Course-count rules not yet met, e.g. "Take at least 2 ID courses". One idea per entry. */
  issues: string[];
}

/** Checks a requirement's count rules against the courses that fill it. A course on an official list counts as that list's category. */
export function countIssues(r: Pick<Requirement, 'constraints' | 'lists' | 'units'>, mods: readonly Pick<PlanModule, 'code' | 'category' | 'units'>[]): string[] {
  const issues: string[] = [];
  // A minimum only matters once the units are filled; before that, the remaining picks can still meet it.
  const filled = sum(mods) >= (r.units ?? 0);
  const an = (c: string) => (/^[AEFHILMNORSX]/.test(c) ? 'an' : 'a');
  const catOf = (m: Pick<PlanModule, 'code' | 'category'>) => listCategory(r.lists, m.code) ?? m.category;
  for (const c of r.constraints ?? []) {
    const n = mods.filter((m) => c.categories.includes(catOf(m))).length;
    const label = c.categories.join('/');
    if (filled && c.minCount !== undefined && n < c.minCount) issues.push(`Take at least ${c.minCount} ${label} courses (${n} so far).`);
    if (c.maxCount !== undefined && n > c.maxCount) issues.push(`Only ${c.maxCount} ${label} course${c.maxCount === 1 ? '' : 's'} can count (${n} planned).`);
  }
  for (const m of mods) {
    const listed = listCategory(r.lists, m.code);
    if (listed && listed !== m.category) issues.push(`${m.code} is ${an(listed)} ${listed} course.`);
  }
  if (r.lists?.length) {
    for (const m of mods) if (!listCategory(r.lists, m.code)) issues.push(`${m.code} is not on the official list.`);
  }
  return issues;
}

/** The level of a course, from the first digit of its number: EC4101 is level 4. */
function levelOf(code: string): number {
  return Number(/\d/.exec(code)?.[0] ?? 0);
}

/** Level minimums, required sets and caps across the major, counting every course in it, done or planned. */
export function majorRuleIssues(rules: MajorRules | undefined, mods: readonly Pick<PlanModule, 'code' | 'units'>[], filled = true): string[] {
  if (!rules) return [];
  const issues: string[] = [];
  // Minimums only matter once the major's units are filled; before that, the remaining picks can still meet them.
  for (const l of filled ? (rules.levels ?? []) : []) {
    const need = l.minUnits - sum(mods.filter((m) => levelOf(m.code) >= l.level));
    if (need > 0) issues.push(`Needs ${need}u more at level ${l.level}000 or above.`);
  }
  for (const s of filled ? (rules.atLeast ?? []) : []) {
    const need = s.minUnits - sum(mods.filter((m) => inCourseSet(s, m.code)));
    if (need > 0) issues.push(`Needs ${need}u more from ${s.name}.`);
  }
  for (const s of rules.atMost ?? []) {
    const have = sum(mods.filter((m) => inCourseSet(s, m.code)));
    if (have > s.maxUnits) issues.push(`Only ${s.maxUnits}u from ${s.name} can count (${have}u planned).`);
  }
  return issues;
}

export interface GroupLine {
  id: string;
  name: string;
  codes: string[];
  choose: number;
  status: ItemStatus;
  /** Codes from the group that are in the plan, done ones first. */
  matched: string[];
}

export interface BasketLine {
  name: string;
  detail: string;
  codes: string[];
  choose: number | null;
  matched: string[];
  status: ItemStatus;
}

export interface ProgrammeProgress {
  key: string;
  kind: string;
  name: string;
  units: number | null;
  doneUnits: number;
  plannedUnits: number;
  groups: GroupLine[];
  baskets: BasketLine[];
  notes: string[];
  sources: Source[];
  check: CheckStatus;
  /** Minors and second majors: codes that also count in the degree's own requirements. Left out when none do. */
  shared?: string[];
}

export interface RequirementProgress {
  utcp: ReturnType<typeof utcpProgress>;
  degree: ResolvedDegree;
  total: { target: number | null; done: number; planned: number; toPick: number };
  units: UnitLine[];
  compulsory: GroupLine[];
  parts: ProgrammeProgress[];
  manual: ManualCheck[];
  /** Ids of empty spaces the plan's courses already make unnecessary. They count for nothing. */
  unneeded: string[];
}

const sum = (xs: readonly { units: number }[]) => xs.reduce((n, x) => n + x.units, 0);

function statusOf(matched: PlanModule[], need: number, done: (m: PlanModule) => boolean): ItemStatus {
  if (matched.filter(done).length >= need) return 'done';
  if (matched.length >= need) return 'planned';
  return 'missing';
}

function groupLine(byCode: Map<string, PlanModule>, g: RequiredGroup, isPassed: (m: PlanModule) => boolean): GroupLine {
  const choose = g.choose ?? 1;
  const open = [...byCode.keys()].filter((c) => !g.codes.includes(c) && g.prefixes?.some((p) => new RegExp(`^${p}\\d`).test(c)));
  const matched = [...g.codes, ...open].map((c) => byCode.get(c)).filter((m): m is PlanModule => !!m);
  matched.sort((a, b) => Number(isPassed(b)) - Number(isPassed(a)));
  return { id: g.id, name: g.name, codes: g.codes, choose, status: statusOf(matched, choose, isPassed), matched: matched.map((m) => m.code) };
}

export function requirementProgress(data: CurriculumData, plan: Plan): RequirementProgress | null {
  if (!plan.degreeId) return null;
  const degree = resolveDegree(data, plan.degreeId, plan.matricYear, plan.combination);
  if (!degree) return null;
  // A failed course or a rejected exchange mapping fills nothing: it has to be retaken or replaced, so it is not even planned.
  const modules = plan.modules
    .filter((m) => !earnsNothing(m))
    .map((m) => {
      const category =
        degree.utcp &&
        degree.requirements
          .filter((r) => r.id.startsWith('utcp-'))
          .flatMap((r) => r.lists ?? [])
          .find((l) => l.codes.includes(m.code))?.category;
      return category ? { ...m, category } : m;
    });
  const planSlots = aimSpaces(data, plan).filter((s) => !isFailedInternship(plan, s));
  const byCode = new Map(modules.map((m) => [m.code, m]));
  const semesters = buildSemesters(plan.matricYear, plan.durationYears);
  const isPassed = (m: PlanModule) => isDone(m, plan, semesters);
  // A space with no course named is to pick, wherever it sits. Past internships and exchange were done; later internships are planned.
  const now = semesterIndex(semesters, plan.currentSem);
  const slotDone = (s: Slot) => isDeclaredSpace(s) && s.sem !== null && semesterIndex(semesters, s.sem) >= 0 && semesterIndex(semesters, s.sem) < now;
  // Internship credit counts toward industry experience where the degree has it, whatever older plans stored.
  const industry = industryCategory(degree);
  const catOf = (s: Slot) => (s.kind === 'internship' && industry ? industry : s.category);
  const inReq = (cats: readonly string[]) => (s: Slot) => cats.includes(catOf(s));
  const parts = plan.combination
    ? additionalParts(
        data,
        {
          secondDegree: plan.combination.secondDegree,
          secondMajors: plan.combination.secondMajors,
          minors: plan.combination.minors,
          specialisations: plan.combination.specialisations ?? [],
          totalUnits: plan.combination.totalUnits,
        },
        plan.matricYear,
      )
    : [];
  const partMods = (p: (typeof parts)[number]) => {
    const codes = new Set([...p.required.flatMap((g) => g.codes), ...p.baskets.flatMap((b) => b.codes ?? [])]);
    return modules.filter((m) => codes.has(m.code) || m.programmes.includes(`${p.kind}: ${p.name}`));
  };

  // Empty spaces made at setup go stale once courses fill their requirement, past ones included.
  const unneeded = new Set<string>();
  const open = (s: Slot) => s.kind !== 'internship' && !slotDone(s);
  const order = (s: Slot) => (s.sem === null ? Infinity : semesterIndex(semesters, s.sem));
  // A programme needs only as many open spaces as its units still missing: a course added directly fills one too.
  // Spaces whose list already has a course in the plan go first; the rest stay in semester order.

  // A space offering a compulsory group's options stays while the group still needs a course, whatever the units say.
  const inPlan = new Set(modules.map((m) => m.code));
  // A space whose list already has a course in the plan is the first to go once the units are met.
  const covered = (s: Slot) => (s.codes.some((c) => inPlan.has(c)) ? 1 : 0);
  const stillNeeded = (groups: readonly RequiredGroup[]) => {
    const left = new Map(groups.map((g) => [g, (g.choose ?? 1) - g.codes.filter((c) => inPlan.has(c)).length]));
    return (s: Slot) => {
      const g = s.codes.length ? groups.find((x) => left.get(x)! > 0 && s.codes.every((c) => x.codes.includes(c))) : undefined;
      if (g) left.set(g, left.get(g)! - 1);
      return !!g;
    };
  };
  const forGroup = stillNeeded(degree.requiredCourses);
  for (const r of degree.requirements) {
    if (!r.units) continue;
    const credit = sum(modules.filter((m) => r.categories.includes(m.category))) + sum(planSlots.filter((s) => !open(s) && inReq(r.categories)(s)));
    let need = r.units - credit;
    const spaces = planSlots.filter((s) => open(s) && s.programme === 'Primary degree' && inReq(r.categories)(s)).sort((a, b) => covered(a) - covered(b) || order(a) - order(b));
    for (const s of spaces) {
      if (forGroup(s) || need > 0) need -= s.units;
      else unneeded.add(s.id);
    }
  }
  // A programme needs only as many open spaces as its units still missing: a course added directly fills one too.
  // Spaces whose list already has a course in the plan go first; the rest stay in semester order.
  // A space also holds units for its degree category, so until the programme is complete it stays while that category would fall short without it.
  const slack = (s: Slot) =>
    Math.min(
      ...degree.requirements
        .filter((r) => r.units && inReq(r.categories)(s))
        .map((r) => sum(modules.filter((m) => r.categories.includes(m.category))) + sum(planSlots.filter((x) => !unneeded.has(x.id) && inReq(r.categories)(x))) - r.units!),
    );
  for (const p of parts) {
    if (!p.units) continue;
    const mine = planSlots.filter((s) => s.programme === `${p.kind}: ${p.name}`);
    let need = p.units - sum(partMods(p)) - sum(mine.filter((s) => s.kind !== 'internship' && slotDone(s)));
    const filled = sum(partMods(p)) >= p.units;
    const spaces = mine.filter(open).sort((a, b) => covered(a) - covered(b) || order(a) - order(b));
    // So does one for a basket that is still short, unless the baskets are alternatives to each other.
    const left = coursesLeft(listsFit(p) ? programmeLists(p) : programmeLists({ ...p, baskets: [] }), inPlan);
    const needed = new Set(spaces.filter((s) => claimList(left, s)));
    // A space made for a list that is now filled is the first to go.
    const lists = programmeLists(p);
    const full = (s: Slot) => (!needed.has(s) && s.codes.length && lists.some((l) => s.codes.every((c) => l.codes.includes(c))) ? 1 : 0);
    spaces.sort((a, b) => full(a) - full(b));
    need -= sum([...needed]);
    for (const s of spaces) {
      if (needed.has(s)) continue;
      if (need > 0) need -= s.units;
      else if (filled || slack(s) >= s.units) unneeded.add(s.id);
    }
  }
  const slots = planSlots.filter((s) => !unneeded.has(s.id));
  const doneSlots = slots.filter(slotDone);
  const plannedSlots = slots.filter((s) => !slotDone(s) && s.kind === 'internship');
  const pickSlots = slots.filter((s) => !slotDone(s) && s.kind !== 'internship');

  const units: UnitLine[] = degree.requirements
    .filter((r) => r.units)
    .map((r) => {
      const mods = modules.filter((m) => r.categories.includes(m.category));
      const doneMods = sum(mods.filter(isPassed));
      const done = doneMods + sum(doneSlots.filter(inReq(r.categories)));
      return {
        id: r.id,
        name: r.name,
        target: r.units!,
        done,
        planned: sum(mods) - doneMods + sum(plannedSlots.filter(inReq(r.categories))),
        toPick: sum(pickSlots.filter(inReq(r.categories))),
        issues: [...countIssues(r, mods), ...(r.categories.includes('CORE') ? majorRuleIssues(degree.majorRules, mods, sum(mods) >= r.units!) : [])],
      };
    });

  // Units past what a requirement needs, and courses no requirement takes, count as unrestricted electives.
  const ue = units.find((u) => degree.requirements.find((r) => r.id === u.id)?.categories.includes('UE'));
  if (ue) {
    const counted = new Set(degree.requirements.filter((r) => r.units).flatMap((r) => r.categories));
    const loose = modules.filter((m) => !counted.has(m.category));
    ue.done += sum(loose.filter(isPassed));
    ue.planned += sum(loose) - sum(loose.filter(isPassed));
    for (const u of units) {
      if (u === ue) continue;
      const extraDone = Math.max(0, u.done - u.target);
      const extraAll = Math.max(0, u.done + u.planned - u.target);
      ue.done += extraDone;
      ue.planned += extraAll - extraDone;
      // So do spaces past it, such as a compulsory choice beyond the requirement's units.
      ue.toPick += Math.max(0, u.done + u.planned + u.toPick - u.target) - extraAll;
    }
  }

  const compulsory = degree.requiredCourses.map((g) => groupLine(byCode, g, isPassed));
  const rcProgress = utcpProgress(data, degree, plan);
  if (rcProgress[0]) compulsory.push({ id: 'utcp-completion', name: rcProgress[0].name, codes: [], choose: 1, matched: [], status: rcProgress[0].status });
  // What the degree itself uses: its compulsory courses and its requirements, unrestricted electives aside.
  const ownCategories = new Set(degree.requirements.filter((r) => r.units).flatMap((r) => r.categories));
  ownCategories.delete('UE');
  const ownCodes = new Set(compulsory.flatMap((g) => g.matched.slice(0, g.choose)));
  const inDegree = (m: PlanModule) => ownCategories.has(m.category) || ownCodes.has(m.code);

  const doneMods = sum(modules.filter(isPassed));
  const done = doneMods + sum(doneSlots);
  const combination = plan.combination;

  return {
    utcp: utcpProgress(data, degree, plan),
    degree,
    total: {
      target: combination?.totalUnits ?? degree.totalUnits,
      done,
      planned: sum(modules) - doneMods + sum(plannedSlots),
      toPick: sum(pickSlots),
    },
    units,
    compulsory,
    parts: parts.map((p) => {
      const groups = p.required.map((g) => groupLine(byCode, g, isPassed));
      const baskets: BasketLine[] = p.baskets.map((b) => {
        const codes = b.codes ?? [];
        const choose = basketCount(b.detail);
        const matched = codes.map((c) => byCode.get(c)).filter((m): m is PlanModule => !!m);
        return { name: b.name, detail: b.detail ?? '', codes, choose, matched: matched.map((m) => m.code), status: statusOf(matched, choose ?? 1, isPassed) };
      });
      const mods = partMods(p);
      const doneUnits = sum(mods.filter(isPassed));
      const shared =
        p.type === 'major' || p.type === 'minor'
          ? mods
              .filter(inDegree)
              .map((m) => m.code)
              .sort()
          : [];
      return {
        key: p.key,
        kind: p.kind,
        name: p.name,
        units: p.units,
        doneUnits,
        plannedUnits: sum(mods) - doneUnits,
        groups,
        baskets,
        notes: p.notes,
        sources: p.sources,
        check: partCheck(p),
        ...(shared.length ? { shared } : {}),
      };
    }),
    manual: [...degree.manualChecks, ...(degree.utcp ? [] : residentialChecks(plan.modules.map((m) => m.code)))],
    unneeded: [...unneeded],
  };
}
