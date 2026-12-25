import { emptyPlan, newModule, planSchema } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { removeMinor } from '../src';
import { loadConfig } from './load';

const data = loadConfig();
describe('removeMinor', () => {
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
    removeMinor(data, plan, 'minor-mathematics');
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
    expect(() => removeMinor(data, plan, 'minor-mathematics')).toThrow('no longer');
  });
  it('keeps a minor space set aside for exchange as an exchange space', () => {
    const plan = emptyPlan({ id: 'p', name: 'My plan', matricYear: 2026, degreeId: 'soc-ai', currentSem: 'Y2S2' });
    plan.combination = { secondDegree: null, secondMajors: [], minors: ['minor-mathematics'], totalUnits: null };
    plan.exchangeSems = ['Y3S1'];
    plan.slots = [
      { id: 's', sem: 'Y3S1', units: 4, category: 'UE', programme: 'Minor: Mathematics', label: 'Math', detail: 'Exchange, mapped to Math.', codes: [], kind: 'exchange' },
    ];
    removeMinor(data, plan, 'minor-mathematics');
    expect(plan.slots[0]).toMatchObject({
      sem: 'Y3S1',
      kind: 'exchange',
      programme: 'Primary degree',
      label: 'Unrestricted electives',
      detail: 'Exchange, mapped to Unrestricted electives.',
    });
  });
});
