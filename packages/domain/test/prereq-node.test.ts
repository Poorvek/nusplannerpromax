import { expect, it } from 'vitest';
import { buildSemesters, checkCourse, emptyPlan, newModule, prereqNeed, prereqNode, type CourseFacts, type PrereqTree } from '../src';

const semesters = buildSemesters(2025, 4);
const plan = (...codes: [string, string][]) => ({
  ...emptyPlan({ id: 'p', name: 'P', matricYear: 2025, currentSem: 'Y1S1' }),
  modules: codes.map(([code, sem]) => newModule({ id: code, code, sem })),
});
const draw = (tree: PrereqTree, ...codes: [string, string][]) => prereqNode(tree, plan(...codes), semesters, 'Y2S1')!;

it('marks what is done, what comes too late and what is missing', () => {
  const node = draw({ and: ['CS1010', { or: ['CS2040', 'CS2040S:C'] }] }, ['CS1010', 'Y1S1'], ['CS2040', 'Y2S2']);
  expect(node).toMatchObject({ status: 'unmet', need: 2 });
  expect(node.options![0]).toMatchObject({ status: 'met', label: 'CS1010' });
  expect(node.options![1]!.options).toEqual([
    { status: 'unmet', label: 'CS2040', lateIn: 'Y2 Sem 2' },
    { status: 'unmet', label: 'CS2040S (at least C)' },
  ]);
  expect(prereqNeed(node)).toBe('CS2040 or CS2040S (at least C)');
});

it('keeps only what counted in a group already met, and leaves out conditions with nothing to draw', () => {
  const tree: PrereqTree = { and: [{ programType: 'x' }, { or: ['CS1010', 'CS1010E', 'CS1101S'] }, 'MA1521'] };
  const node = draw(tree, ['CS1010E', 'Y1S1']);
  expect(node.options!.map((x) => [x.label, x.status])).toEqual([
    ['CS1010E', 'met'],
    ['MA1521', 'unmet'],
  ]);
  expect(prereqNeed(node)).toBe('MA1521');
  expect(prereqNode({ programType: 'x' }, plan(), semesters, 'Y2S1')).toBeNull();
});

it('sums up long lists by number', () => {
  expect(prereqNeed(draw({ or: ['A1000', 'B1000', 'C1000'] }))).toBe('1 of 3 courses');
  expect(prereqNeed(draw({ nOf: [2, ['A1000', 'B1000', 'C1000']] }))).toBe('2 of 3 courses');
  expect(prereqNeed(draw({ nOf: [4, ['MS%']] }))).toBe('4 courses');
  const pair = (a: string) => ({ or: [`${a}1000`, `${a}2000`] });
  expect(prereqNeed(draw({ and: [pair('AA'), pair('BB'), pair('CC')] }))).toBe('courses from 3 groups');
});

it('gives course checks a short line and the tree, and keeps the full text', () => {
  const facts: Record<string, CourseFacts> = { CS2040: { prereqTree: { or: ['CS1010', 'CS1101S', 'CS1010S'] } } };
  const [issue] = checkCourse(plan(), semesters, 'CS2040', 'Y1S2', (c) => facts[c]);
  expect(issue).toMatchObject({
    severity: 'error',
    brief: 'Take 1 of 3 courses first.',
    message: 'Prerequisites not met by Y1 Sem 2: one of: CS1010, CS1101S, CS1010S.',
  });
  expect(issue!.tree!.options).toHaveLength(3);
});
