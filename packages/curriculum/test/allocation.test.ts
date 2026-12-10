import { emptyPlan, newModule } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { allocationCategories, categoryInElectiveSpace, requirementProgress, suggestedCategory } from '../src';
import { loadConfig } from './load';

const data = loadConfig();
const plan = () => emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'soc-bais' });

describe('course allocation and shared fulfilment', () => {
  it('recognises GEN pillars, listed CD courses, required overlaps and unknown courses', () => {
    expect(suggestedCategory(data, plan(), 'GEN2062X')).toBe('GE-CN');
    expect(suggestedCategory(data, plan(), 'MNO1706X')).toBe('CD');
    expect(suggestedCategory(data, plan(), 'CS1010A')).toBe('GE-DL');
    expect(suggestedCategory(data, plan(), 'ZZ9999')).toBe('UE');
    expect(suggestedCategory(null, plan(), 'GEN2062X')).toBe('UE');
  });

  it('a GE course in an elective space clears its pillar until the pillar is full', () => {
    expect(categoryInElectiveSpace(data, plan(), 'GEX1012')).toBe('GE-CE');
    const p = plan();
    p.modules = [newModule({ id: 'a', code: 'GEX1015', sem: 'Y1S1', category: 'GE-CE' })];
    expect(categoryInElectiveSpace(data, p, 'GEX1012')).toBe('UE');
    expect(categoryInElectiveSpace(data, plan(), 'ZZ9999')).toBe('UE');
  });

  it('uses the selected cohort and degree, preserving saved custom categories', () => {
    const p = plan();
    p.degreeId = 'soc-ceg';
    expect(suggestedCategory(data, p, 'MNO1706X')).toBe('UE');
    p.modules.push(newModule({ id: 'm', code: 'XX1000', sem: 'Y1S1', category: 'APPROVED' }));
    expect(allocationCategories(data, p).APPROVED).toBe('APPROVED');
    expect(p.modules[0]!.category).toBe('APPROVED');
  });

  it('counts MNO1706X towards CD and the Management minor, but counts total units once', () => {
    const p = plan();
    p.combination = { secondDegree: null, secondMajors: [], minors: ['minor-management'], totalUnits: null };
    p.modules = [newModule({ id: 'm', code: 'MNO1706X', units: 4, sem: 'Y2S2', category: suggestedCategory(data, p, 'MNO1706X') })];
    const r = requirementProgress(data, p)!;
    expect(r.units.find((u) => u.id === 'idcd')?.planned).toBe(4);
    expect(r.parts[0]!.groups.some((g) => g.matched.includes('MNO1706X'))).toBe(true);
    expect(r.parts[0]!.plannedUnits).toBe(4);
    expect(r.total.planned).toBe(4);
    p.modules[0]!.final = true;
    p.modules[0]!.grade = 'A';
    const done = requirementProgress(data, p)!;
    expect(done.total.done).toBe(4);
    expect(done.parts[0]!.doneUnits).toBe(4);
  });
});
