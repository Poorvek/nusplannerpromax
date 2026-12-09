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
    const slot = (id: string, sem: string | null, kind: 'elective' | 'internship') => ({ id, sem, units: 4, category: 'UE', label: 'UE', detail: '', programme: 'Primary degree', codes: [], kind });
    plan.slots = [slot('past', 'Y1S2', 'elective'), slot('later', 'Y3S1', 'elective'), slot('none', null, 'elective'), slot('intern', 'Y3S2', 'internship')];
    const r = requirementProgress(data, plan)!;
    expect(r.total).toMatchObject({ done: 4, planned: 4, toPick: 8 });
  });
});
