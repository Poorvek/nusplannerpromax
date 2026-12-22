import { describe, expect, it } from 'vitest';
import { buildSemesters, checkCourse, checkPlan, codesInText, emptyPlan, newModule, type CourseFacts } from '../src';

const semesters = buildSemesters(2025, 4);
const plan = emptyPlan({ id: 'p', name: 'Test', matricYear: 2025 });
plan.modules = [
  newModule({ id: 'a', code: 'CS1010A', sem: 'Y1S1' }),
  newModule({ id: 'b', code: 'CS2030', sem: 'Y1S1' }),
  newModule({ id: 'c', code: 'IS2101', sem: 'Y2S2' }),
  newModule({ id: 'd', code: 'ES2660', sem: 'Y2S2' }),
];
const facts: Record<string, CourseFacts> = {
  CS2030: { prereqTree: 'CS1010A:D', offered: [1, 2] },
  IS2101: { offered: [1], exams: { 2: '2027-04-28T01:00:00.000Z' } },
  ES2660: { preclusions: ['IS2101'], exams: { 2: '2027-04-28T01:00:00.000Z' } },
};
const lookup = (c: string) => facts[c];

describe('plan checks', () => {
  it('flags a prerequisite taken in the same semester', () => {
    const issues = checkPlan(plan, semesters, lookup).get('b') ?? [];
    expect(issues.map((i) => i.kind)).toEqual(['prereq']);
  });

  it('flags offerings, preclusions and exam clashes', () => {
    const kinds = (checkPlan(plan, semesters, lookup).get('c') ?? []).map((i) => i.kind);
    expect(kinds).toEqual(['not-offered', 'precluded', 'exam-clash']);
  });

  it('flags a course NUSMods dropped for that year, but not on exchange', () => {
    const gone = () => ({ unlistedIn: 'AY2026/27' });
    const issues = checkCourse(plan, semesters, 'IS2101', 'Y2S2', gone);
    expect(issues).toMatchObject([{ kind: 'not-listed', severity: 'warning', message: expect.stringContaining('AY2026/27') }]);
    expect(checkCourse(plan, semesters, 'IS2101', 'Y2S2', gone, { exchange: true })).toEqual([]);
  });

  it('skips NUS exam clashes for exchange courses', () => {
    expect(checkCourse(plan, semesters, 'ES2660', 'Y2S2', lookup, { exchange: true }).map((i) => i.kind)).not.toContain('exam-clash');
  });

  it('passes a candidate placed after its prerequisite', () => {
    expect(checkCourse(plan, semesters, 'CS2030', 'Y1S2', lookup)).toEqual([]);
  });

  it('ignores completed modules and exchange offerings', () => {
    const done = { ...plan, modules: plan.modules.map((m) => (m.id === 'b' ? { ...m, final: true, grade: 'A' as const } : m)) };
    expect(checkPlan(done, semesters, lookup).has('b')).toBe(false);
    expect(checkCourse(plan, semesters, 'IS2101', 'Y2S2', lookup, { exchange: true }).map((i) => i.kind)).not.toContain('not-offered');
  });

  it('reads codes out of preclusion wording', () => {
    expect(codesInText('If undertaking ... must not have completed 1 of ACC1002, ACC1002X, EC2204/RE1705', 'ACC1701')).toEqual(['ACC1002', 'ACC1002X', 'EC2204', 'RE1705']);
  });
});

describe('cohort conditions in prerequisite trees', () => {
  it('treats cohort bounds as met or unmet from the matriculation year', () => {
    const tree = { or: [{ cohort: { rule: 'MUST_BE_IN', years: ['S:2017'] } }, { cohort: { rule: 'MUST_BE_IN', years: ['S:2023/24'] } }] };
    expect(checkCourse(plan, semesters, 'BSP1702', 'Y2S1', () => ({ prereqTree: tree }))).toEqual([]);
    const old = { cohort: { rule: 'MUST_BE_IN', years: ['E:2018'] } };
    expect(checkCourse(plan, semesters, 'XX2000', 'Y2S1', () => ({ prereqTree: old })).map((i) => i.kind)).toEqual(['prereq']);
  });
});

describe('entry qualifications', () => {
  const bridging = () => ({ prereqTree: { or: ['MA1301X:D', 'MA1301:D'] } });
  it('skips the bridging warning for level-1000 courses by default and when qualified', () => {
    expect(checkCourse(plan, semesters, 'MA1521', 'Y1S1', bridging)).toEqual([]);
    expect(checkCourse({ ...plan, entryQualified: true }, semesters, 'MA1521', 'Y1S1', bridging)).toEqual([]);
  });

  it('warns when the student has no A-level or equivalent', () => {
    const issues = checkCourse({ ...plan, entryQualified: false }, semesters, 'MA1521', 'Y1S1', bridging);
    expect(issues.map((i) => [i.kind, i.severity])).toEqual([['prereq-unknown', 'warning']]);
  });

  it('still errors on unmet prerequisites above level 1000', () => {
    expect(checkCourse(plan, semesters, 'MA2001', 'Y1S1', bridging).map((i) => i.kind)).toEqual(['prereq']);
  });
});

describe('checkPlan and history', () => {
  it('does not second-guess past courses, graded or not', () => {
    const facts = (c: string): CourseFacts | undefined => (c === 'CS2040' ? { prereqTree: 'CS1010', offered: [2] } : undefined);
    const p = emptyPlan({ id: 'p', name: 'P', matricYear: 2025, currentSem: 'Y2S1' });
    p.modules = [newModule({ id: 'past', code: 'CS2040', sem: 'Y1S1' })];
    expect(checkPlan(p, buildSemesters(2025, 4), facts).size).toBe(0);
    p.modules = [newModule({ id: 'ahead', code: 'CS2040', sem: 'Y2S1' })];
    expect(
      checkPlan(p, buildSemesters(2025, 4), facts)
        .get('ahead')
        ?.map((i) => i.kind),
    ).toEqual(['prereq', 'not-offered']);
  });
});
