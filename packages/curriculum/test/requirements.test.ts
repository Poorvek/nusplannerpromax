import { emptyPlan, newModule } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { requirementProgress } from '../src';
import { loadConfig } from './load';

const data = loadConfig();

describe('requirementProgress', () => {
  it('returns null without a degree', () => {
    expect(requirementProgress(data, emptyPlan({ id: 'p', name: 'P', matricYear: 2025 }))).toBeNull();
  });

  it('tracks units, compulsory courses and minor baskets', () => {
    const plan = emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais' });
    plan.combination = { secondDegree: null, secondMajors: [], minors: ['minor-entrepreneurship'], totalUnits: null };
    plan.modules = [
      newModule({ id: 'a', code: 'IS1108', sem: 'Y1S1', units: 4, category: 'ETH', final: true, grade: 'A' }),
      newModule({ id: 'b', code: 'CS1010A', sem: 'Y1S1', units: 4, category: 'CORE' }),
      newModule({ id: 'c', code: 'BSP1702', sem: 'Y2S1', units: 4, category: 'UE' }),
    ];
    const r = requirementProgress(data, plan)!;
    expect(r.total.target).toBe(160);
    expect(r.total.done).toBe(4);
    expect(r.total.planned).toBe(8);
    expect(r.units.find((u) => u.id === 'ethics')).toMatchObject({ target: 4, done: 4, planned: 0 });
    expect(r.compulsory.find((g) => g.codes.includes('IS1108'))?.status).toBe('done');
    expect(r.compulsory.find((g) => g.codes.includes('CS1010A'))?.status).toBe('planned');
    const minor = r.parts[0]!;
    expect(minor.kind).toBe('Minor');
    expect(minor.baskets[0]).toMatchObject({ choose: 2, matched: ['BSP1702'], status: 'missing' });
  });
});

describe('requirement progress edge cases', () => {
  const base = () => emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais', currentSem: 'Y2S1' });

  it('does not count a failed course as done or planned', () => {
    const plan = base();
    plan.modules = [newModule({ id: 'f', code: 'CS1010A', sem: 'Y1S1', units: 4, category: 'CORE', final: true, grade: 'F' })];
    const r = requirementProgress(data, plan)!;
    expect(r.total).toMatchObject({ done: 0, planned: 0 });
    expect(r.compulsory.find((g) => g.codes.includes('CS1010A'))?.status).toBe('missing');
  });

  it('counts spaces wherever they are: past as done, internships as planned, the rest as to pick', () => {
    const plan = base();
    const slot = (id: string, sem: string | null, kind: 'elective' | 'internship') => ({
      id,
      sem,
      units: 4,
      category: 'UE',
      label: 'UE',
      detail: '',
      programme: 'Primary degree',
      codes: [],
      kind,
    });
    plan.slots = [slot('past', 'Y1S2', 'elective'), slot('later', 'Y3S1', 'elective'), slot('none', null, 'elective'), slot('intern', 'Y3S2', 'internship')];
    const r = requirementProgress(data, plan)!;
    expect(r.total).toMatchObject({ done: 4, planned: 4, toPick: 8 });
  });
});

describe('spaces that are no longer needed', () => {
  const slot = (id: string, sem: string | null, category: string, programme = 'Primary degree', kind: 'elective' | 'basket' | 'internship' = 'elective', units = 4) => ({
    id,
    sem,
    units,
    category,
    label: id,
    detail: '',
    programme,
    codes: [],
    kind,
  });

  it('counts BAIS internship credit toward the programme, not unrestricted electives', () => {
    const plan = emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais', currentSem: 'Y2S1' });
    plan.slots = [slot('atap', 'Y3S1', 'UE', 'Primary degree', 'internship', 12)];
    const r = requirementProgress(data, plan)!;
    expect(r.units.find((u) => u.id === 'major')?.planned).toBe(12);
    expect(r.units.find((u) => u.id === 'ue')?.planned).toBe(0);
  });

  it('marks a space unneeded once courses fill its requirement', () => {
    const plan = emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais', currentSem: 'Y2S1' });
    plan.modules = [newModule({ id: 'g', code: 'GEN2061X', sem: 'Y2S2', units: 4, category: 'GE-CN' })];
    plan.slots = [slot('cn', 'Y4S2', 'GE-CN'), slot('ue', 'Y4S2', 'UE')];
    const r = requirementProgress(data, plan)!;
    expect(r.unneeded).toEqual(['cn']);
    expect(r.total.toPick).toBe(4);
  });

  it('marks a minor’s spaces unneeded once its courses fill it', () => {
    const plan = emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais', currentSem: 'Y2S1' });
    plan.combination = { secondDegree: null, secondMajors: [], minors: ['minor-entrepreneurship'], totalUnits: null };
    plan.modules = ['MNO1706X', 'BSP1703', 'BSN3702', 'BSN3703', 'IS3251'].map((code, i) => newModule({ id: `m${i}`, code, sem: 'Y3S1', units: 4, category: 'UE' }));
    plan.slots = [slot('b1', 'Y4S2', 'UE', 'Minor: Entrepreneurship', 'basket')];
    expect(requirementProgress(data, plan)!.unneeded).toEqual(['b1']);
  });
});

describe('unrestricted electives', () => {
  // NUS counts units past a requirement's need as unrestricted electives, so "still to choose" matches the degree total.
  it('take a second course in a cleared GE pillar and courses no requirement takes', () => {
    const plan = emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais' });
    plan.modules = [
      newModule({ id: 'a', code: 'GEC1051', sem: 'Y1S1', units: 4, category: 'GE-CC', final: true, grade: 'A' }),
      newModule({ id: 'b', code: 'GEC1015', sem: 'Y1S2', units: 4, category: 'GE-CC', final: true, grade: 'A' }),
      newModule({ id: 'c', code: 'XX1000', sem: 'Y3S1', units: 4, category: 'OLD-CUSTOM' }),
    ];
    const p = requirementProgress(data, plan)!;
    const ue = p.units.find((u) => u.name === 'Unrestricted electives')!;
    expect([ue.done, ue.planned]).toEqual([4, 4]);
    expect(p.units.find((u) => u.name.includes('Cultures'))?.target).toBe(4);
  });
});
