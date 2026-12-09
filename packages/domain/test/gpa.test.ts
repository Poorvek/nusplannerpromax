import { describe, expect, it } from 'vitest';
import { cumulativeGpa, gpaTrend, requiredAverage, semesterGpa } from '../src';
import { mod, plan, sems } from './fixtures';

// Mirrors the person's Year 1: four S/U'd modules and two CS/CU modules are excluded.
const year1 = [
  mod({ code: 'CS1010A', sem: 'Y1S1', grade: 'S', su: true, suEligible: true, final: true }),
  mod({ code: 'IS1108', sem: 'Y1S1', grade: 'A', final: true }),
  mod({ code: 'CFG1002', sem: 'Y1S1', grade: 'CS', grading: 'CSU', units: 2, final: true }),
  mod({ code: 'CS2030', sem: 'Y1S2', grade: 'B-', final: true }),
  mod({ code: 'IS2101', sem: 'Y1S2', grade: 'A', final: true }),
  mod({ code: 'BT1101', sem: 'Y1S2', grade: 'A-', final: true }),
  mod({ code: 'MA1522', sem: 'Y1S2', grade: 'B+', final: true }),
  mod({ code: 'GEC1051', sem: 'Y1S2', grade: 'A-', final: true }),
];
const year2 = [mod({ code: 'BT2102', sem: 'Y2S1', predicted: 'A' }), mod({ code: 'CS2040', sem: 'Y2S1', predicted: 'B-' }), mod({ code: 'IS2109', sem: 'Y2S2', predicted: 'A' })];

describe('GPA', () => {
  const p = plan({ modules: [...year1, ...year2] });

  it('current GPA uses final letter grades only', () => {
    const r = cumulativeGpa(p, sems(), 'current');
    expect(r.units).toBe(24);
    expect(r.gpa).toBeCloseTo(26 / 6, 5);
  });

  it('projected GPA adds target grades up to the current semester, not later', () => {
    const r = cumulativeGpa(p, sems(), 'projected');
    expect(r.units).toBe(32);
    expect(r.gpa).toBeCloseTo((26 + 5 + 3) / 8, 5);
  });

  it('has no semester GPA for future semesters', () => {
    expect(semesterGpa(p, sems(), 'Y2S2', 'projected')).toBeNull();
    expect(semesterGpa(p, sems(), 'Y1S1', 'current')).toBe(5);
  });

  it('computes the average needed to hit a target', () => {
    const current = cumulativeGpa(p, sems(), 'current');
    expect(requiredAverage(current, 4.5, 24)).toBeCloseTo((4.5 * 48 - current.points) / 24, 5);
    expect(requiredAverage(current, 4.5, 0)).toBeNull();
  });
});

describe('internship grades', () => {
  const internship = (grade?: string) =>
    plan({
      currentSem: 'Y2S1',
      modules: [mod({ code: 'IS1108', sem: 'Y1S1', grade: 'A', final: true })],
      internships: [{ id: 'i', sem: 'Y1S2', name: 'ATAP', code: 'CP3880', period: '', credit: '12 units', notes: '', grade }],
      slots: [{ id: 's', sem: 'Y1S2', units: 12, category: 'UE', label: 'ATAP', detail: '', programme: '', codes: [], kind: 'internship' }],
    });

  it('a letter-graded internship counts towards GPA with its units', () => {
    const r = cumulativeGpa(internship('B'), sems(), 'current');
    expect(r.units).toBe(16);
    expect(r.gpa).toBeCloseTo((5 * 4 + 3.5 * 12) / 16, 5);
  });

  it('CS/CU or no grade carries no grade point', () => {
    expect(cumulativeGpa(internship('CS'), sems(), 'current').units).toBe(4);
    expect(cumulativeGpa(internship(), sems(), 'current').units).toBe(4);
  });
});

describe('gpaTrend', () => {
  it('shows results so far, then target grades ahead, with a running cumulative', () => {
    const p = plan({ currentSem: 'Y2S1', modules: [...year1, ...year2] });
    const t = gpaTrend(p, sems());
    expect(t.map((x) => [x.sem, x.projected])).toEqual([
      ['Y1S1', false],
      ['Y1S2', false],
      ['Y2S1', true],
      ['Y2S2', true],
    ]);
    expect(t[0]!.semester).toBe(5);
    expect(t[1]!.cumulative).toBeCloseTo(26 / 6, 5);
    expect(t[2]!.semester).toBeCloseTo(4, 5);
    expect(t[3]!.cumulative).toBeCloseTo((26 * 4 + 5 * 4 + 3 * 4 + 5 * 4) / 36, 5);
  });

  it('uses results, not targets, once the current semester has them', () => {
    const p = plan({ currentSem: 'Y1S2', modules: [...year1, mod({ code: 'X1000', sem: 'Y1S2', predicted: 'F' })] });
    expect(gpaTrend(p, sems()).at(-1)).toMatchObject({ sem: 'Y1S2', projected: false });
  });

  it('counts last semester’s targets until its results are in', () => {
    const p = plan({ currentSem: 'Y1S2', modules: [mod({ code: 'X1000', sem: 'Y1S1', predicted: 'B' })] });
    expect(gpaTrend(p, sems())).toMatchObject([{ sem: 'Y1S1', projected: true, semester: 3.5 }]);
  });

  it('ignores targets from older semesters', () => {
    const p = plan({ currentSem: 'Y2S1', modules: [mod({ code: 'X1000', sem: 'Y1S1', predicted: 'B' })] });
    expect(gpaTrend(p, sems())).toEqual([]);
  });
});
