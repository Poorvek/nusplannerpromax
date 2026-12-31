import { emptyPlan, newModule, planSchema } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { addProgramme, additionalOptions, buildDraftPlan, draftToPlanContent, emptyCombination, removeProgramme, requirementProgress } from '../src';
import { loadConfig } from './load';

const data = loadConfig();
describe('removeProgramme', () => {
  it('keeps records and placements, releases only this minor’s slots and removes its tags', () => {
    const plan = emptyPlan({ id: 'p', name: 'My plan', matricYear: 2026, degreeId: 'soc-ai', currentSem: 'Y2S2' });
    plan.combination = { secondDegree: null, secondMajors: [], minors: ['minor-mathematics', 'minor-management'], totalUnits: null };
    plan.modules = [
      newModule({ id: 'm', code: 'MA1521', sem: 'Y1S1', grade: 'A', final: true, su: true, suEligible: true, programmes: ['Minor: Mathematics', 'Minor: Management'] }),
    ];
    plan.slots = [
      {
        id: 's',
        sem: 'Y3S1',
        units: 4,
        category: 'UE',
        programme: 'Minor: Mathematics',
        label: 'Math',
        detail: 'Choose',
        codes: ['MA2001'],
        kind: 'basket',
        suggest: { code: 'MA2001', title: '', units: 4 },
      },
      { id: 'other', sem: null, units: 4, category: 'UE', programme: 'Minor: Management', label: 'Management', detail: '', codes: [], kind: 'basket' },
    ];
    const original = structuredClone(plan);
    removeProgramme(data, plan, 'minor', 'minor-mathematics');
    expect(plan.combination.minors).toEqual(['minor-management']);
    expect(plan.modules[0]).toEqual({ ...original.modules[0], programmes: ['Minor: Management'] });
    expect(plan.slots[0]).toEqual({
      id: 's',
      sem: 'Y3S1',
      units: 4,
      category: 'UE',
      programme: 'Primary degree',
      label: 'Unrestricted electives',
      detail: '',
      codes: [],
      kind: 'elective',
    });
    expect(plan.slots[1]).toEqual(original.slots[1]);
    expect(planSchema.parse(plan).id).toBe(plan.id);
    expect(() => removeProgramme(data, plan, 'minor', 'minor-mathematics')).toThrow('no longer');
  });
  it('keeps a minor space set aside for exchange as an exchange space', () => {
    const plan = emptyPlan({ id: 'p', name: 'My plan', matricYear: 2026, degreeId: 'soc-ai', currentSem: 'Y2S2' });
    plan.combination = { secondDegree: null, secondMajors: [], minors: ['minor-mathematics'], totalUnits: null };
    plan.exchangeSems = ['Y3S1'];
    plan.slots = [
      { id: 's', sem: 'Y3S1', units: 4, category: 'UE', programme: 'Minor: Mathematics', label: 'Math', detail: 'Exchange, mapped to Math.', codes: [], kind: 'exchange' },
    ];
    removeProgramme(data, plan, 'minor', 'minor-mathematics');
    expect(plan.slots[0]).toMatchObject({
      sem: 'Y3S1',
      kind: 'exchange',
      programme: 'Primary degree',
      label: 'Unrestricted electives',
      detail: 'Exchange, mapped to Unrestricted electives.',
    });
  });
});

describe('addProgramme', () => {
  /** A plan as setup makes it, two semesters in. */
  const made = (degreeId: string, matricYear = 2025) => {
    let n = 0;
    const newId = () => `x${n++}`;
    const a = { matricYear, degreeId, combination: emptyCombination(), currentSem: 'Y2S1', exchangeSems: [], internships: [], history: [], prefer: [] };
    const content = draftToPlanContent(data, a, buildDraftPlan(data, a)!, newId);
    const plan = emptyPlan({ id: 'p', name: 'My plan', matricYear, degreeId, currentSem: 'Y2S1' });
    return { newId, plan: planSchema.parse({ ...plan, combination: emptyCombination(), ...content }) };
  };
  const units = (xs: readonly { units: number }[]) => xs.reduce((t, x) => t + x.units, 0);

  it('reserves free electives for a minor, leaves courses alone, and removing it puts them back', () => {
    const { plan, newId } = made('soc-cs');
    const before = structuredClone(plan);
    addProgramme(data, plan, 'minor', 'minor-mathematics', newId);
    expect(plan.combination!.minors).toEqual(['minor-mathematics']);
    expect(plan.modules).toEqual(before.modules);
    expect(plan.slots.some((s) => s.programme === 'Minor: Mathematics')).toBe(true);
    expect(units(plan.slots)).toBe(units(before.slots));
    planSchema.parse(plan);
    expect(() => addProgramme(data, plan, 'minor', 'minor-mathematics', newId)).toThrow('already');
    removeProgramme(data, plan, 'minor', 'minor-mathematics');
    expect(plan.modules).toEqual(before.modules);
    expect(plan.slots.map((s) => [s.id, s.sem, s.units, s.category, s.label])).toEqual(before.slots.map((s) => [s.id, s.sem, s.units, s.category, s.label]));
  });

  it('works for every faculty, kind and degree: enough room for the programme, and nothing the student entered changes', () => {
    const problems: string[] = [];
    let tried = 0;
    for (const f of data.catalogue.faculties)
      for (const d of f.degrees) {
        const a = { matricYear: 2025, degreeId: d.id, combination: emptyCombination(), currentSem: 'Y2S1', exchangeSems: [], internships: [], history: [], prefer: [] };
        if (!buildDraftPlan(data, a)) continue;
        const { plan: base, newId } = made(d.id);
        for (const kind of ['minor', 'major', 'specialisation'] as const) {
          // Every specialisation; a spread of the minors and second majors, which are the same for most degrees.
          const all = additionalOptions(data, kind, 2025, d.id);
          for (const o of kind === 'specialisation' ? all : all.filter((_, i) => i % 12 === tried % 12)) {
            tried++;
            const plan = structuredClone(base);
            addProgramme(data, plan, kind, o.id, newId);
            const at = `${d.id} + ${kind} ${o.id}`;
            if (!planSchema.safeParse(plan).success) problems.push(`${at}: does not save`);
            if (JSON.stringify(plan.modules) !== JSON.stringify(base.modules)) problems.push(`${at}: courses changed`);
            const part = requirementProgress(data, plan)!.parts[0]!;
            const reserved = units(plan.slots.filter((s) => s.programme === `${part.kind}: ${part.name}`));
            if (part.units && part.doneUnits + part.plannedUnits + reserved < part.units && !plan.slots.some((s) => s.suggest))
              problems.push(`${at}: short, ${reserved} of ${part.units}`);
            removeProgramme(data, plan, kind, o.id);
            if (JSON.stringify(plan.modules) !== JSON.stringify(base.modules)) problems.push(`${at}: courses changed on removal`);
            if (units(plan.slots) !== units(base.slots)) problems.push(`${at}: ${units(base.slots)}u of spaces became ${units(plan.slots)}u`);
          }
        }
      }
    expect(tried).toBeGreaterThan(200);
    expect(problems.slice(0, 15).concat(problems.length > 15 ? [`${problems.length} in all of ${tried}`] : [])).toEqual([]);
  }, 30_000);
});
