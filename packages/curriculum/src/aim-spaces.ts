import { earnsNothing, isFailedInternship, type Plan, type PlanModule, type Slot } from '@plannerpromax/domain';
import { additionalParts, emptyCombination, resolveDegree, type ProgrammePart } from './resolve';
import { basketCount } from './slots';
import type { CurriculumData, RequiredGroup } from './types';

/** One list a programme asks courses from, such as "choose two from the Foundation basket". */
export interface ProgrammeList {
  label: string;
  detail: string;
  codes: readonly string[];
  /** Courses it asks for. */
  need: number;
  prefixes?: readonly string[];
}

const COURSE_UNITS = 4;

const groupList = (g: RequiredGroup, label: string): ProgrammeList => ({ label, detail: '', codes: g.codes, need: g.choose ?? 1, ...(g.prefixes ? { prefixes: g.prefixes } : {}) });

/** The lists of a minor, second major or specialisation, compulsory ones first. Baskets that give no count are left out. */
export function programmeLists(p: Pick<ProgrammePart, 'name' | 'required' | 'baskets'>): ProgrammeList[] {
  return [
    ...p.required.map((g) => groupList(g, `${p.name}: ${g.name}`)),
    ...p.baskets.flatMap((b) => {
      const need = basketCount(b.detail);
      return need && b.codes?.length ? [{ label: `${p.name}: ${b.name}`, detail: b.detail ?? '', codes: b.codes, need }] : [];
    }),
  ];
}

/** Every list can be met within the programme's units, so each one has to be. Otherwise some are alternatives. */
export const listsFit = (p: Pick<ProgrammePart, 'name' | 'required' | 'baskets' | 'units'>): boolean =>
  programmeLists(p).reduce((n, l) => n + l.need * COURSE_UNITS, 0) <= (p.units ?? 0);

/** How many more courses each list needs, given the codes in the plan. */
export function coursesLeft(lists: readonly ProgrammeList[], inPlan: Iterable<string>): Map<ProgrammeList, number> {
  const codes = [...new Set(inPlan)];
  const counts = (l: ProgrammeList, c: string) => l.codes.includes(c) || !!l.prefixes?.some((p) => new RegExp(`^${p}\\d`).test(c));
  return new Map(lists.map((l) => [l, l.need - codes.filter((c) => counts(l, c)).length]));
}

/** Takes one course off the first unmet list this space offers courses from. False when it offers from none. */
export function claimList(left: Map<ProgrammeList, number>, s: Pick<Slot, 'codes'>): boolean {
  if (!s.codes.length) return false;
  const list = [...left].find(([l, n]) => n > 0 && s.codes.every((c) => l.codes.includes(c)))?.[0];
  if (list) left.set(list, left.get(list)! - 1);
  return !!list;
}

const sum = (xs: readonly { units: number }[]) => xs.reduce((n, x) => n + x.units, 0);

/**
 * The plan's empty spaces, each asking for something still needed. A space made for a list that courses have since
 * filled moves on to a list that is still short, then to any course that counts while units are missing, then to the degree.
 * Semesters, units and ids stay. Returns the same array when nothing changes.
 */
export function aimSpaces(data: CurriculumData, plan: Plan): Slot[] {
  const degree = plan.degreeId && plan.slots.some((s) => s.codes.length) ? resolveDegree(data, plan.degreeId, plan.matricYear, plan.combination) : null;
  if (!degree) return plan.slots;
  const modules = plan.modules.filter((m) => !earnsNothing(m));
  const codes = modules.map((m) => m.code);
  const at = new Map(plan.slots.map((s, i) => [s, s.sem === null ? `~${i}` : s.sem]));
  const spaces = plan.slots.filter((s) => s.kind !== 'internship' && !isFailedInternship(plan, s)).sort((a, b) => at.get(a)!.localeCompare(at.get(b)!));
  const aimed = new Map<Slot, Slot>();
  /** Spaces nothing needs: left as they are, for the requirements page to mark. */
  const dropped = new Set<Slot>();
  const aim = (s: Slot, to: Pick<Slot, 'label' | 'detail' | 'codes'> & Partial<Slot>) => {
    const { suggest: _, ...rest } = s;
    aimed.set(s, { ...rest, ...to });
  };
  /** Spaces made for one of these lists that no list needs any more. */
  const spare = (mine: readonly Slot[], lists: readonly ProgrammeList[], left: Map<ProgrammeList, number>) =>
    mine.filter((s) => s.kind !== 'exchange' && !claimList(left, s) && s.codes.length > 0 && lists.some((l) => s.codes.every((c) => l.codes.includes(c))));

  for (const p of additionalParts(data, { ...emptyCombination(), ...plan.combination }, plan.matricYear)) {
    const programme = `${p.kind}: ${p.name}`;
    const mine = spaces.filter((s) => s.programme === programme);
    const lists = programmeLists(p);
    if (!mine.length || !lists.length) continue;
    const left = coursesLeft(lists, codes);
    const extra = spare(mine, lists, left);
    const all = [...new Set([...p.required.flatMap((g) => g.codes), ...p.baskets.flatMap((b) => b.codes ?? [])])];
    const counts = (m: PlanModule) => all.includes(m.code) || m.programmes.includes(programme);
    const missing = (p.units ?? 0) - sum(modules.filter(counts));
    let units = missing - sum(mine.filter((s) => !extra.includes(s)));
    for (const s of extra) {
      const short = lists.find((l) => left.get(l)! > 0);
      if (short) {
        left.set(short, left.get(short)! - 1);
        aim(s, { label: short.label, detail: short.detail, codes: [...short.codes] });
      } else if (units > 0 && p.type !== 'degree') aim(s, { label: `${p.name} course`, detail: 'Any course from this programme’s lists.', codes: all });
      else {
        // Other spaces already cover the programme, which is still under way: this one stays only to hold units its degree requirement lacks.
        const r = missing > 0 && p.type !== 'degree' ? degree.requirements.find((x) => x.units && x.categories.includes(s.category)) : undefined;
        const inReq = (x: { category: string }) => r!.categories.includes(x.category);
        if (r && sum(modules.filter(inReq)) + sum(plan.slots.filter((x) => inReq(x) && !dropped.has(x))) - s.units < r.units!)
          aim(s, { programme: 'Primary degree', label: r.name, detail: '', codes: [], kind: 'elective' });
        else dropped.add(s);
        continue;
      }
      units -= s.units;
    }
  }

  // The degree's own choices: once made, a space left over is for any course its requirement takes.
  const lists = degree.requiredCourses.map((g) => groupList(g, g.name));
  const own = spaces.filter((s) => s.programme === 'Primary degree');
  const extra = spare(own, lists, coursesLeft(lists, codes));
  for (const r of degree.requirements) {
    if (!r.units) continue;
    const takes = (x: { category: string }) => r.categories.includes(x.category);
    let units = r.units - sum(modules.filter(takes)) - sum(plan.slots.filter((s) => takes(s) && !extra.includes(s)));
    for (const s of extra.filter(takes)) {
      if (units <= 0) break;
      aim(s, { label: r.name, detail: '', codes: [], kind: 'elective' });
      units -= s.units;
    }
  }
  return aimed.size ? plan.slots.map((s) => aimed.get(s) ?? s) : plan.slots;
}
