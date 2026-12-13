import { buildSemesters, emptyPlan, newModule, type CourseFacts, type Plan } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { cookedMeter, cookedStage, examCrunch } from './cooked';

const semesters = buildSemesters(2025);
const noFacts = () => undefined;
const mods = (sem: string, units: number[], prefix = 'XX') => units.map((u, i) => newModule({ id: `${sem}-${i}`, code: `${prefix}${1000 + i}`, sem, units: u }));
const plan = (p: Partial<Plan>) => emptyPlan({ id: 'p', name: 'P', matricYear: 2025, ...p });
const internship = (sem: string, code = '') => ({ id: `i-${sem}`, sem, name: 'Internship', code, period: '', credit: '', notes: '' });

describe('cookedStage', () => {
  it('splits at 40 and 70', () => {
    expect(cookedStage(39)).toBe('Newbie');
    expect(cookedStage(40)).toBe('Cooking');
    expect(cookedStage(69)).toBe('Cooking');
    expect(cookedStage(70)).toBe('Cooked');
  });
});

describe('examCrunch', () => {
  it('scores same-day and back-to-back exams and finds the tightest run', () => {
    expect(examCrunch(['2025-11-20T01:00:00.000Z', '2025-11-30T01:00:00.000Z']).points).toBe(0);
    const three = examCrunch(['2025-11-20T01:00:00.000Z', '2025-11-21T01:00:00.000Z', '2025-11-22T05:00:00.000Z']);
    expect(three.points).toBe(14);
    expect(three.worst).toEqual({ exams: 3, days: 3 });
    expect(examCrunch(['2025-11-20T01:00:00.000Z', '2025-11-20T09:00:00.000Z']).worst).toEqual({ exams: 2, days: 1 });
  });

  it('counts days in Singapore time', () => {
    // 23:00 UTC on the 19th is 07:00 on the 20th in Singapore: same day as the other exam.
    expect(examCrunch(['2025-11-19T23:00:00.000Z', '2025-11-20T05:00:00.000Z']).points).toBe(10);
  });
});

describe('cookedMeter', () => {
  it('is null for an empty plan', () => {
    expect(cookedMeter(plan({}), semesters, noFacts)).toBeNull();
  });

  it('calls a light 12-16u term Newbie', () => {
    expect(cookedMeter(plan({ modules: mods('Y1S1', [4, 4, 4]) }), semesters, noFacts)?.stage).toBe('Newbie');
    expect(cookedMeter(plan({ modules: mods('Y1S1', [4, 4, 4, 4]) }), semesters, noFacts)?.stage).toBe('Newbie');
  });

  it('puts a typical 20u term mid Cooking', () => {
    const c = cookedMeter(plan({ modules: mods('Y1S1', [4, 4, 4, 4, 4]) }), semesters, noFacts)!;
    expect(c.stage).toBe('Cooking');
    expect(c.hours).toBe(50);
    expect(c.score).toBeGreaterThan(45);
    expect(c.score).toBeLessThan(60);
  });

  it('calls 24u with an internship Cooked', () => {
    const c = cookedMeter(plan({ modules: mods('Y3S1', [4, 4, 4, 4, 4, 4]), internships: [internship('Y3S1')] }), semesters, noFacts)!;
    expect(c.stage).toBe('Cooked');
    expect(c.reasons).toContain('Internship plus 24u');
  });

  it('calls 24u with 3 exams in 3 days Cooked', () => {
    const exams = ['2025-11-20T01:00:00.000Z', '2025-11-21T01:00:00.000Z', '2025-11-22T01:00:00.000Z'];
    const facts = (code: string): CourseFacts | undefined => {
      const i = Number(code.slice(2)) - 1000;
      return i < 3 ? { exams: { 1: exams[i]! } } : undefined;
    };
    const c = cookedMeter(plan({ modules: mods('Y1S1', [4, 4, 4, 4, 4, 4]) }), semesters, facts)!;
    expect(c.stage).toBe('Cooked');
    expect(c.crunch).toBe(14);
    expect(c.reasons).toContain('3 exams in 3 days');
  });

  it('uses NUSMods workload when there is one', () => {
    const c = cookedMeter(plan({ modules: mods('Y1S1', [4, 4]) }), semesters, () => ({ weeklyHours: 20 }))!;
    expect(c.hours).toBe(40);
    expect(c.reasons[0]).toBe('40 hrs a week');
  });

  it("does not count an internship's own course as study on top", () => {
    const m = newModule({ id: 'cp', code: 'CP3880', sem: 'Y3S1', units: 12 });
    const c = cookedMeter(plan({ modules: [m], internships: [internship('Y3S1', 'CP3880')] }), semesters, noFacts)!;
    expect(c.hours).toBe(40);
    expect(c.reasons).toContain('Full-time internship');
  });

  it('assumes 20u for an exchange semester with nothing mapped', () => {
    const c = cookedMeter(plan({ exchangeSems: ['Y3S1'] }), semesters, noFacts)!;
    expect(c.semId).toBe('Y3S1');
    expect(c.hours).toBe(50);
    expect(c.reasons).toContain('Exchange, 20u assumed');
  });

  it('picks the heaviest semester', () => {
    const c = cookedMeter(plan({ modules: [...mods('Y1S1', [4, 4, 4]), ...mods('Y2S1', [4, 4, 4, 4, 4, 4], 'YY')] }), semesters, noFacts)!;
    expect(c.semId).toBe('Y2S1');
  });
});
