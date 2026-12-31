import { buildSemesters, earnsNothing, semesterIndex, type Plan, type PlanModule, type Slot } from '@plannerpromax/domain';
import { categoriesInOrder, suggestedCategoryForDegree } from './allocation';
import { loadBand } from './generate';
import { electiveCategoryOf, emptyCombination, industryCategory, nusCollegeOffer, requiredCategory, resolveDegree } from './resolve';
import { generateSlots } from './slots';
import { listCategory, type CurriculumData, type Requirement } from './types';
import { keepSlotPlaces } from './whatif';

const sum = (xs: readonly { units: number }[]) => xs.reduce((n, x) => n + x.units, 0);

/**
 * An existing plan with NUS College switched on or off. Courses keep their semester and results; only those whose
 * category the switch makes wrong are re-filed. Empty spaces of the primary degree are swapped for the ones it now needs.
 */
export function switchNusCollege(data: CurriculumData, plan: Plan, on: boolean, newId: () => string): Plan {
  const next = structuredClone(plan);
  const combination = { ...emptyCombination(), ...next.combination };
  if (on) {
    combination.nusCollege = true;
    delete combination.residentialCollege;
    delete combination.utcp;
    delete combination.utcpEngagement;
    delete combination.utcpAcaciaApc;
  } else delete combination.nusCollege;
  next.combination = combination;
  const { degreeId, matricYear } = plan;
  // An intake NUS College has not published resolves the same either way, so there is nothing to re-file.
  if (!degreeId || on === !!plan.combination?.nusCollege || nusCollegeOffer(data, degreeId, matricYear) !== 'available') return next;
  return refileCurriculum(data, plan, next, newId);
}

/** share one reconciliation path so RC/NUSC switches preserve courses, grades and slot placement */
export function refileCurriculum(data: CurriculumData, plan: Plan, next: Plan, newId: () => string): Plan {
  const { degreeId, matricYear } = plan;
  if (!degreeId) return next;
  const before = resolveDegree(data, degreeId, matricYear, plan.combination)!;
  const after = resolveDegree(data, next.degreeId ?? degreeId, next.matricYear, next.combination)!;
  if (!before || !after) return next;
  const semesters = buildSemesters(matricYear, plan.durationYears);
  const at = (sem: string | null) => (sem === null ? Infinity : semesterIndex(semesters, sem));

  const nusLists = [...before.requirements, ...after.requirements].filter((r) => /^(nusc-|utcp-)/.test(r.id)).flatMap((r) => r.lists ?? []);
  const major = electiveCategoryOf(before.categories);
  const wrong = (m: PlanModule) => {
    if (m.category.startsWith('UTCP-') && m.category !== suggestedCategoryForDegree(data, after, m.code)) return true;
    if (m.category !== 'UE' && !after.categories[m.category]) return !!before.categories[m.category];
    // A course filed under the major was put there on purpose.
    if (listCategory(nusLists, m.code)) return m.category === 'UE' || (m.category !== 'CORE' && m.category !== major);
    // A course the switch had turned into an elective, whose own requirement (a GE pillar, say) is now back.
    const natural = suggestedCategoryForDegree(data, after, m.code);
    if (m.category === 'UE' && !before.categories[natural]) return true;
    // A compulsory course NUS College replaces, restores or moves, still filed where the app put it.
    return requiredCategory(data, before, m.code).category !== requiredCategory(data, after, m.code).category && m.category === suggestedCategoryForDegree(data, before, m.code);
  };
  const moved = next.modules.filter(wrong).sort((a, b) => at(a.sem) - at(b.sem));
  const counting = next.modules.filter((m) => !earnsNothing(m));
  const refile = moved.filter((m) => counting.includes(m));
  const kept = counting.filter((m) => !moved.includes(m));
  const categories = categoriesInOrder(data, after, [...kept, ...refile.map((m) => ({ code: m.code, units: m.units, category: '' }))]);
  refile.forEach((m, i) => (m.category = categories[kept.length + i]!));
  for (const m of moved) if (!counting.includes(m)) m.category = suggestedCategoryForDegree(data, after, m.code);

  // Keep the empty spaces the degree still has room for, unrestricted electives last as they also take what spills over.
  const own = (s: Slot) => s.programme === 'Primary degree' && s.kind === 'elective';
  const fixed = next.slots.filter((s) => !own(s));
  const industry = industryCategory(after);
  const categoryOfSpace = (s: Slot) => (s.kind === 'internship' && industry ? industry : s.category);
  const keep: Slot[] = [];
  const held = () => [...counting, ...[...fixed, ...keep].map((s) => ({ category: categoryOfSpace(s), units: s.units }))];
  const used = (r: Requirement) => sum(held().filter((x) => r.categories.includes(x.category)));
  const counted = after.requirements.filter((r) => r.units);
  const spill = () =>
    sum(held().filter((x) => !counted.some((r) => r.categories.includes(x.category)))) +
    counted.filter((r) => !r.categories.includes('UE')).reduce((n, r) => n + Math.max(0, used(r) - r.units!), 0);
  const inPlan = new Set(counting.map((m) => m.code));
  const wanted = new Map(after.requiredCourses.map((g) => [g, (g.choose ?? 1) - g.codes.filter((c) => inPlan.has(c)).length]));
  const elective = (s: Slot) => Number(!!counted.find((r) => r.categories.includes(s.category))?.categories.includes('UE'));
  for (const s of next.slots.filter(own).sort((a, b) => elective(a) - elective(b) || Number(!!b.suggest) - Number(!!a.suggest) || at(a.sem) - at(b.sem))) {
    const r = counted.find((x) => x.categories.includes(s.category));
    if (!r || s.units > r.units! - used(r) - (elective(s) ? spill() : 0)) continue;
    // A space suggesting one of a choice stays only while that choice is still compulsory and unmade.
    if (s.suggest) {
      const group = after.requiredCourses.find((g) => wanted.get(g)! > 0 && s.codes.every((c) => g.codes.includes(c)));
      if (!group) continue;
      wanted.set(group, wanted.get(group)! - 1);
    }
    keep.push(s);
  }

  const removed = next.slots.filter((s) => own(s) && !keep.includes(s));
  next.slots = next.slots.filter((s) => !removed.includes(s));
  const needed = generateSlots({
    degree: after,
    parts: [],
    semesters,
    currentSem: plan.currentSem,
    exchangeSems: plan.exchangeSems,
    internships: [],
    taken: [...counting, ...[...fixed, ...keep].map((s) => ({ code: '', units: s.units, sem: s.sem, category: categoryOfSpace(s) }))],
  }).map((s): Slot => ({ ...s, id: newId(), ...(s.kind === 'exchange' ? { kind: 'elective' as const, detail: '', sem: null } : {}) }));
  next.slots.push(...keepSlotPlaces({ ...plan, slots: removed }, next, needed, semesters, new Set(), loadBand(after)));
  return next;
}
