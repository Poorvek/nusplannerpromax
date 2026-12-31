import { buildSemesters, earnsNothing, semesterIndex, type Plan, type Slot } from '@plannerpromax/domain';
import { generatePlan, loadBand } from './generate';
import { ADDITIONAL_LABEL, additionalName, additionalParts, emptyCombination, resolveDegree, type AdditionalKind } from './resolve';
import { generateSlots } from './slots';
import type { CurriculumData } from './types';
import { keepSlotPlaces } from './whatif';

const LIST = { major: 'secondMajors', minor: 'minors', specialisation: 'specialisations' } as const;
const level = (codes: readonly string[]) => Math.min(...codes.map((c) => Number(/\d/.exec(c)?.[0] ?? '1')), 9);

/** The first spaces that add up to these units, or null. */
function exactly(spaces: readonly Slot[], units: number): Slot[] | null {
  const taking: Slot[] = [];
  let left = units;
  for (const s of spaces) {
    if (left <= 0) break;
    if (s.units > left || s.units <= 0) continue;
    taking.push(s);
    left -= s.units;
  }
  return left === 0 && taking.length ? taking : null;
}

/**
 * Add a minor, second major or specialisation to a plan already made. Courses, results and semesters stay as they are:
 * what the programme still needs takes over free elective spaces from the current semester on, and any more get spaces of their own.
 */
export function addProgramme(data: CurriculumData, plan: Plan, kind: AdditionalKind, id: string, newId: () => string): void {
  const combination = { ...emptyCombination(), ...plan.combination };
  if (combination[LIST[kind]]?.includes(id)) throw new Error('That programme is already in this plan.');
  const degree = plan.degreeId ? resolveDegree(data, plan.degreeId, plan.matricYear, plan.combination) : null;
  const [part] = additionalParts(data, { ...emptyCombination(), [LIST[kind]]: [id] }, plan.matricYear);
  if (!degree || !part) throw new Error('That programme could not be loaded.');
  plan.combination = { ...combination, [LIST[kind]]: [...(combination[LIST[kind]] ?? []), id] };

  const programme = `${ADDITIONAL_LABEL[kind]}: ${part.name}`;
  const semesters = buildSemesters(plan.matricYear, plan.durationYears);
  const now = semesterIndex(semesters, plan.currentSem);
  const counting = plan.modules.filter((m) => !earnsNothing(m));
  const away = [...plan.exchangeSems, ...plan.internships.map((i) => i.sem)];
  // Compulsory courses become spaces suggesting the usual one, so nothing counts as planned until the student adds it.
  const required = generatePlan({
    data,
    degree,
    parts: [part],
    matricYear: plan.matricYear,
    semesters,
    currentSem: plan.currentSem,
    blockedSems: away,
    existingCodes: counting.map((m) => m.code),
  })
    .filter((m) => m.programmes.includes(programme) && !plan.slots.some((s) => s.suggest?.code === m.code))
    .map((m) => ({
      units: m.units,
      category: m.category,
      label: m.choice?.group ?? `${part.name}: ${m.code}`,
      detail: m.choice ? `Any of these ${m.choice.options.length} courses counts.` : 'Compulsory for this programme.',
      codes: m.choice?.options ?? [m.code],
      kind: 'basket' as const,
      suggest: { code: m.code, title: m.title, units: m.units },
    }));
  const picks = generateSlots({
    degree,
    parts: [part],
    semesters,
    currentSem: plan.currentSem,
    exchangeSems: [],
    internships: [],
    taken: [
      ...counting.map((m) => ({ code: m.code, units: m.units, sem: m.sem, category: m.category })),
      ...plan.slots.flatMap((s) => (s.suggest ? [{ code: s.suggest.code, units: s.units, sem: s.sem, category: s.category }] : [])),
      ...required.map((r) => ({ code: r.suggest.code, units: r.units, sem: null, category: r.category })),
    ],
  })
    .filter((s) => s.programme === programme)
    .map(({ units, category, label, detail, codes, kind: k }) => ({ units, category, label, detail, codes, kind: k }));

  const free = plan.slots
    .filter((s) => s.programme === 'Primary degree' && s.kind === 'elective' && !s.codes.length && !s.suggest && s.sem !== null && semesterIndex(semesters, s.sem) >= now)
    .sort((a, b) => semesterIndex(semesters, a.sem!) - semesterIndex(semesters, b.sem!));
  const extra: Slot[] = [];
  // Lower-level courses first, so they take the earlier semesters.
  for (const want of [...required, ...picks].sort((a, b) => level(a.codes) - level(b.codes))) {
    const earliest = Math.max(1, Math.min(level(want.codes) - 1, 3));
    const open = (year: number) => free.filter((s) => s.category === want.category && semesters.find((x) => x.id === s.sem)!.year >= year);
    // An 8-unit project takes over two 4-unit spaces.
    const taking = exactly(open(earliest), want.units) ?? exactly(open(1), want.units);
    if (taking) {
      const [space, ...rest] = taking;
      for (const s of taking) free.splice(free.indexOf(s), 1);
      plan.slots = plan.slots.filter((s) => !rest.includes(s));
      Object.assign(space!, want, { programme });
    } else extra.push({ ...want, id: newId(), sem: null, programme });
  }
  plan.slots.push(...keepSlotPlaces({ ...plan, slots: [] }, plan, extra, semesters, new Set(), loadBand(degree)));
}

/** Remove a minor, second major or specialisation without changing courses, results or semesters. */
export function removeProgramme(data: CurriculumData, plan: Plan, kind: AdditionalKind, id: string): void {
  const list = plan.combination?.[LIST[kind]] ?? [];
  if (!list.includes(id)) throw new Error('That programme is no longer in this plan.');
  const programme = `${ADDITIONAL_LABEL[kind]}: ${additionalName(data, kind, id)}`;
  plan.combination![LIST[kind]] = list.filter((x) => x !== id);
  for (const m of plan.modules) m.programmes = m.programmes.filter((p) => p !== programme);
  const degree = plan.degreeId ? resolveDegree(data, plan.degreeId, plan.matricYear, plan.combination) : null;
  // Release its reserved spaces to the degree in the same semesters.
  const released = new Set<string>();
  for (const s of plan.slots) {
    if (s.programme !== programme) continue;
    released.add(s.id);
    const own = degree?.requirements.find((r) => r.units && r.categories.includes(s.category) && !r.categories.includes('UE'));
    const label = own?.name ?? 'Unrestricted electives';
    // a space set aside for exchange stays one, so the Exchange page still lists it to map
    const away = s.kind === 'exchange';
    Object.assign(s, {
      programme: 'Primary degree',
      category: own ? s.category : 'UE',
      label,
      codes: [],
      detail: away ? `Exchange, mapped to ${label}.` : '',
      kind: away ? 'exchange' : 'elective',
    });
    delete s.suggest;
  }
  if (!degree) return;
  // Drop as many as the degree now has to spare, latest first: the programme may have needed spaces on top of it.
  const semesters = buildSemesters(plan.matricYear, plan.durationYears);
  const at = (s: Slot) => (s.sem === null ? Infinity : semesterIndex(semesters, s.sem));
  const target = degree.requirements.reduce((n, r) => n + (r.units ?? 0), 0);
  const held = (categories?: readonly string[]) =>
    [...plan.modules.filter((m) => !earnsNothing(m)), ...plan.slots].filter((x) => !categories || categories.includes(x.category)).reduce((n, x) => n + x.units, 0);
  for (const s of plan.slots.filter((x) => released.has(x.id)).sort((x, y) => at(y) - at(x))) {
    const r = degree.requirements.find((x) => x.units && x.categories.includes(s.category));
    // Anything past another requirement counts as unrestricted electives, so those are spare only once the whole degree is.
    const spare = Math.min(held() - target, r && !r.categories.includes('UE') ? held(r.categories) - r.units! : Infinity);
    if (s.units <= spare) plan.slots.splice(plan.slots.indexOf(s), 1);
    else if (spare > 0) s.units -= spare;
  }
}
