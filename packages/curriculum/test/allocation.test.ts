import { emptyPlan, newModule } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { allocationCategories, categoriesInOrder, categoryInElectiveSpace, requirementProgress, suggestedCategory } from '../src';
import { resolveDegree } from '../src/resolve';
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

  it("counts a course in the major's own subject as a major elective, in every faculty", () => {
    const of = (degreeId: string, code: string) => suggestedCategory(data, { ...plan(), degreeId }, code);
    expect(of('chs-fass-economics', 'EC3371')).toBe('CORE');
    expect(of('chs-fass-psychology', 'PL3236')).toBe('CORE');
    expect(of('chs-fos-life-sciences', 'LSM3211')).toBe('CORE');
    expect(of('cde-mechanical-engineering', 'ME4212')).toBe('CORE');
    // Official lists win over the subject: ME4213 is not an ME technical elective, and Accountancy has no major electives.
    expect(of('cde-mechanical-engineering', 'ME4213')).toBe('UE');
    expect(of('biz-accountancy', 'ACC3712')).toBe('UE');
    expect(of('soc-cs', 'CS4231')).toBe('PE');
    // Outside the major it stays an unrestricted elective.
    expect(of('chs-fass-economics', 'PL3236')).toBe('UE');
    // Researched lists win over the subject rule: BAIS electives come from a list, and Computer Engineering has none from AY2025/26.
    expect(of('soc-bais', 'IS4262')).toBe('PE');
    expect(of('soc-bais', 'CS4231')).toBe('UE');
    expect(of('cde-computer-engineering', 'EE4218')).toBe('UE');
    // A GE course fills its pillar where the degree has one; CHS has no Cultures & Connections, Law has no GE.
    expect(of('biz-finance', 'GES1010')).toBe('GE-SS');
    expect(of('cde-mechanical-engineering', 'GEC1015')).toBe('GE-CC');
    expect(of('music-piano', 'GEI1000')).toBe('GE-DL');
    expect(of('chs-fass-economics', 'GEN2000')).toBe('GE-CN');
    expect(of('chs-fass-economics', 'GEC1015')).toBe('UE');
    expect(of('law-llb', 'GEC1015')).toBe('UE');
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

describe('courses already taken', () => {
  it('count towards their GE pillar, ID/CD and major electives, and only as far as each needs', () => {
    const degree = resolveDegree(data, 'soc-bais', 2025)!;
    const taken = ['GEC1051', 'GEX1012', 'IS2218', 'GEC1015', 'MNO1706X', 'ZZ9999'].map((code) => ({ code, units: 4 }));
    expect(categoriesInOrder(data, degree, taken)).toEqual(['GE-CC', 'GE-CE', 'ID', 'UE', 'CD', 'UE']);
    // A category the student chose stays.
    expect(categoriesInOrder(data, degree, [{ code: 'GEC1051', units: 4, category: 'UE' }])).toEqual(['UE']);
  });
});
