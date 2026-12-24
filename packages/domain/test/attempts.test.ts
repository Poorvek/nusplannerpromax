import { describe, expect, it } from 'vitest';
import {
  BEFORE_NUS,
  buildSemesters,
  checkCourse,
  completedUnits,
  coreqTree,
  cumulativeGpa,
  decodeSharedPlan,
  emptyPlan,
  encodePlanForShare,
  exemptCourse,
  newModule,
  placeCourse,
  planSchema,
  type CourseFacts,
  type PlanModule,
} from '../src';

const semesters = buildSemesters(2025, 4);
const plan = (modules: PlanModule[]) => emptyPlan({ id: 'p', name: 'P', matricYear: 2025, currentSem: 'Y3S1', modules });
const course = (id: string, code: string, sem: string, more: Partial<PlanModule> = {}) => newModule({ id, code, sem, ...more });
const problems = (p: ReturnType<typeof plan>) => planSchema.safeParse(p).error?.issues.map((i) => i.message) ?? [];
const check = (p: ReturnType<typeof plan>, facts: CourseFacts, opts = {}) =>
  checkCourse(p, semesters, 'CS3000', 'Y3S2', (c) => (c === 'CS3000' ? facts : undefined), opts).map((i) => [i.kind, i.severity, i.message]);

describe('taking a course again', () => {
  const failed = course('a', 'MA1521', 'Y1S1', { grade: 'F', final: true });
  const passed = course('b', 'MA1521', 'Y2S1', { grade: 'B', final: true });

  it('keeps both attempts, counts both in GPA and the units once', () => {
    const p = plan([failed, passed]);
    expect(problems(p)).toEqual([]);
    expect(cumulativeGpa(p, semesters, 'current').gpa).toBe(1.75);
    expect(completedUnits(p, semesters)).toBe(4);
  });

  it('rejects a second copy of a course that was passed, or two in one semester', () => {
    expect(problems(plan([passed, course('c', 'MA1521', 'Y3S1')]))).toEqual(['MA1521 is already in your plan']);
    expect(problems(plan([failed, course('c', 'MA1521', 'Y1S1')]))).toEqual(['MA1521 is already in your plan']);
  });

  it('shares only the latest attempt, since grades are left out', async () => {
    const shared = await decodeSharedPlan(await encodePlanForShare(plan([failed, passed])));
    expect(shared.ok && shared.plan.modules.map((m) => m.sem)).toEqual(['Y2S1']);
  });
});

describe('special results', () => {
  it('counts neither an incomplete, in-progress nor withdrawn course as done, nor any in GPA', () => {
    const p = plan([course('a', 'AA1000', 'Y1S1', { grade: 'IC' }), course('b', 'BB1000', 'Y1S1', { grade: 'IP' }), course('c', 'CC1000', 'Y1S1', { grade: 'W', final: true })]);
    expect(problems(p)).toEqual([]);
    expect(completedUnits(p, semesters)).toBe(0);
    expect(cumulativeGpa(p, semesters, 'current').units).toBe(0);
  });

  it('exempts a course, and makes it a normal one again when it moves back', () => {
    const p = plan([course('a', 'MA1521', 'Y2S1', { predicted: 'A' })]);
    exemptCourse(p.modules[0]!);
    expect(problems(p)).toEqual([]);
    expect(p.modules[0]).toMatchObject({ sem: BEFORE_NUS, grade: 'EXE' });
    expect(completedUnits(p, semesters)).toBe(4);
    expect(check(p, { prereqTree: 'MA1521:D' })).toEqual([]);
    placeCourse(p.modules[0]!, 'Y3S2', []);
    expect(p.modules[0]).toMatchObject({ sem: 'Y3S2', grade: '', final: false, grading: 'G' });
  });
});

describe('prerequisite grades and courses taken together', () => {
  it('asks to check, not a red alert, when the earlier course has no letter grade', () => {
    for (const done of [
      { grading: 'EXCH', exchange: true, grade: 'CS', final: true },
      { su: true, suEligible: true, grade: 'S', final: true },
      { su: true, suEligible: true, grade: 'B', final: true },
    ] as Partial<PlanModule>[])
      expect(check(plan([course('a', 'CS2040', 'Y2S1', done)]), { prereqTree: 'CS2040:C' })).toEqual([
        ['prereq-unknown', 'warning', 'Check the prerequisite grade: CS2040 (at least C) (yours has no letter grade).'],
      ]);
    expect(check(plan([course('a', 'CS2040', 'Y2S1', { grade: 'D', final: true })]), { prereqTree: 'CS2040:C' })[0]?.[1]).toBe('error');
  });

  it('reads NUSMods co-requisites and leaves out rules it cannot judge', () => {
    const ug = 'If undertaking an Undergraduate Degree THEN ';
    expect(coreqTree(`${ug}( must be enrolled in all of ACC2707/ACC2709)`)).toEqual({ and: ['ACC2707', 'ACC2709'] });
    expect(coreqTree(`${ug}( must be enrolled in 1 of ME3162E, TME3162, ME2162E/TME2162)`)).toEqual({ or: ['ME3162E', 'TME3162', 'ME2162E', 'TME2162'] });
    expect(coreqTree(`${ug}( must be enrolled in 1 of any Courses beginning with EN2)`)).toBe('EN2%');
    expect(coreqTree(`${ug}must be enrolled in CG2028 AND must be enrolled in CG2271`)).toEqual({ and: ['CG2028', 'CG2271'] });
    expect(coreqTree(`${ug}must be in one of the cohorts from 2021 inclusive AND must be enrolled in SW3103C`)).toBeNull();
    expect(coreqTree('If undertaking a Graduate Degree Coursework THEN must be enrolled in BMT5200')).toBeNull();
    expect(coreqTree(undefined)).toBeNull();
  });

  it('accepts the other course in the same semester or before', () => {
    const facts = { coreqTree: 'CS2999' };
    expect(check(plan([course('a', 'CS2999', 'Y3S2')]), facts)).toEqual([]);
    expect(check(plan([course('a', 'CS2999', 'Y3S1')]), facts)).toEqual([]);
    expect(check(plan([course('a', 'CS2999', 'Y4S1')]), facts)).toEqual([['coreq', 'warning', 'Take it in the same semester as CS2999.']]);
    expect(check(plan([]), facts, { exchange: true })).toEqual([]);
  });
});
