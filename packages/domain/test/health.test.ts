import { describe, expect, it } from 'vitest';
import { planHealth, slotSchema, underloadAllowed, type Issue } from '../src';
import { mod, plan, sems } from './fixtures';

const err = (code: string): Issue => ({ code, sem: 'Y2S1', kind: 'prereq', severity: 'error', message: 'x' });

describe('planHealth', () => {
  it('is 100 for a balanced plan', () => {
    const p = plan({ currentSem: 'Y1S1', modules: [0, 1, 2, 3, 4].map((_c, i) => mod({ code: `CS100${i}`, sem: 'Y1S1', units: 4 })) });
    expect(planHealth(p, sems(), [], { target: null })).toEqual({ score: 100, fixes: [] });
  });

  it('deducts 8 per error and links to the plan', () => {
    const h = planHealth(plan(), sems(), [err('A'), err('B')], { target: null });
    expect(h.score).toBe(84);
    expect(h.fixes[0]).toMatchObject({ label: 'Fix 2 problems, starting with A', href: '/plan' });
  });

  it('names a single problem course and deep links to its sheet', () => {
    const m = mod({ code: 'IS2109', sem: 'Y2S1' });
    const issue: Issue = { code: 'IS2109', sem: 'Y2S1', kind: 'prereq', severity: 'error', message: 'Prerequisites not met by Y2 Sem 1: CS2040.' };
    const h = planHealth(plan({ modules: [m] }), sems(), [issue], { target: null });
    expect(h.fixes[0]).toEqual({ label: 'Fix IS2109', why: issue.message, href: `/plan?open=${m.id}` });
  });

  it('deep links checks, uncovered units and unbalanced semesters', () => {
    const m = mod({ code: 'CS2030', sem: 'Y1S2', units: 4 });
    const warn: Issue = { code: 'CS2030', sem: 'Y1S2', kind: 'prereq-unknown', severity: 'warning', message: 'Check it.' };
    // A later course, so Y1 Sem 2 is not the final semester (which may be light).
    const later = mod({ code: 'CS3000', sem: 'Y2S1', units: 4 });
    const h = planHealth(plan({ currentSem: 'Y1S1', modules: [m, later] }), sems(), [warn], { target: 160 });
    const byLabel = Object.fromEntries(h.fixes.map((f) => [f.label.split(' ')[0], f.href]));
    expect(byLabel.Cover).toBe('/requirements');
    expect(byLabel.Check).toBe(`/plan?open=${m.id}`);
    expect(h.fixes.length).toBe(3);
    expect(planHealth(plan({ currentSem: 'Y1S1', modules: [m, later] }), sems(), [], { target: null }).fixes[0]!.href).toBe('/plan?sem=Y1S2');
  });

  it('caps error deductions at 40', () => {
    expect(
      planHealth(
        plan(),
        sems(),
        Array.from({ length: 9 }, () => err('A')),
        { target: null },
      ).score,
    ).toBe(60);
  });

  it('flags upcoming semesters outside 18 to 23 units', () => {
    const p = plan({ currentSem: 'Y1S1', modules: [mod({ code: 'CS1000', sem: 'Y1S2', units: 4 }), mod({ code: 'CS2000', sem: 'Y2S1', units: 4 })] });
    const h = planHealth(p, sems(), [], { target: null });
    // Y2 Sem 1 is the final semester, so only Y1 Sem 2 counts.
    expect(h.score).toBe(96);
    expect(h.fixes[0]!.label).toContain('Y1 Sem 2');
  });

  it('counts missing compulsory courses and uncovered units, returning the top 3 fixes by size', () => {
    const h = planHealth(plan({ currentSem: 'Y1S1' }), sems(), [err('A')], { target: 160, missingCore: 2 });
    expect(h.score).toBe(100 - 8 - 25 - 6);
    expect(h.fixes.map((f) => f.href)).toEqual(['/requirements', '/plan', '/requirements']);
  });

  it('does not count spaces already covered toward a semester load', () => {
    // A later semester too, so Y1 Sem 2 is not the final one (which may be light).
    const modules = [...[0, 1, 2, 3].map((i) => mod({ code: `CS20${i}0`, sem: 'Y1S2', units: 4 })), mod({ code: 'CS3000', sem: 'Y2S1', units: 4 })];
    const p = plan({ currentSem: 'Y1S1', modules, slots: [slotSchema.parse({ id: 's1', sem: 'Y1S2', units: 4, category: 'UE', label: 'Elective' })] });
    expect(planHealth(p, sems(), [], { target: null }).score).toBe(100);
    expect(planHealth(p, sems(), [], { target: null, skipSlots: new Set(['s1']) }).fixes[0]!.label).toContain('Y1 Sem 2');
  });

  it('does not mark down a requirement space just because it has no semester', () => {
    const p = plan({ currentSem: 'Y1S1', slots: [slotSchema.parse({ id: 's1', sem: null, units: 8, category: 'MAJ', label: 'Major' })] });
    expect(planHealth(p, sems(), [], { target: null }).fixes.some((f) => f.href === '/requirements')).toBe(false);
  });
});

describe('planHealth load', () => {
  it('does not flag the current semester as light, only semesters ahead', () => {
    const p = plan({ currentSem: 'Y1S2', modules: [mod({ code: 'CS1000', sem: 'Y1S2', units: 4 })] });
    expect(planHealth(p, sems(), [], { target: null }).score).toBe(100);
  });
});

describe('underloadAllowed', () => {
  const p = plan({
    currentSem: 'Y1S1',
    modules: [
      mod({ code: 'IS4108', title: 'AI Solutioning Capstone Project', sem: 'Y4S1', units: 8 }),
      mod({ code: 'CP4101', title: 'B.Comp. Dissertation', sem: 'Y3S2', units: 12 }),
      mod({ code: 'IS4243', sem: 'Y4S2', units: 4 }),
    ],
  });
  it('allows the final semester and a final year project semester, not the rest of final year', () => {
    expect(underloadAllowed(p, sems(), 'Y4S2')).toBe(true);
    expect(underloadAllowed(p, sems(), 'Y3S2')).toBe(true);
    expect(underloadAllowed(p, sems(), 'Y4S1')).toBe(false);
  });
});
