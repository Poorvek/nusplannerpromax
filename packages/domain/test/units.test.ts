import { describe, expect, it } from 'vitest';
import { slotSchema, unitBreakdown, type Slot } from '../src';
import { mod, plan, sems } from './fixtures';

const slot = (init: Partial<Slot>): Slot => slotSchema.parse({ id: `s${Math.random()}`, sem: null, units: 4, category: 'UE', label: 'Elective', ...init });

describe('unitBreakdown', () => {
  const modules = [
    mod({ code: 'A1000', sem: 'Y1S1', grade: 'A', final: true, units: 20 }),
    mod({ code: 'B1000', sem: 'Y2S1', units: 8 }),
    mod({ code: 'C1000', sem: 'Y2S2', units: 4 }),
  ];

  it('splits units into done, this semester, planned, to pick and not covered', () => {
    const p = plan({
      modules,
      slots: [slot({ sem: 'Y3S1', units: 8 }), slot({ sem: 'Y3S2', units: 12, kind: 'internship' }), slot({ sem: null, units: 4 })],
    });
    const u = unitBreakdown(p, sems(), 100);
    expect(u).toEqual({ target: 100, done: 20, thisSem: 8, planned: 16, toPick: 12, notPlaced: 44 });
    expect(u.done + u.thisSem + u.planned + u.toPick + u.notPlaced).toBe(100);
  });

  // A current-semester space is only a suggestion until a course fills it, as the plan's "+ Nu suggested" shows.
  it('counts a space with no course as still to pick, even in a past semester', () => {
    const u = unitBreakdown(plan({ modules, slots: [slot({ sem: 'Y1S2', units: 4 }), slot({ sem: 'Y2S1', units: 4 })] }), sems(), 100);
    expect(u).toMatchObject({ done: 20, thisSem: 8, toPick: 8 });
  });

  it('counts a past internship or exchange space as done', () => {
    const u = unitBreakdown(plan({ modules, slots: [slot({ sem: 'Y1S2', kind: 'internship' }), slot({ sem: 'Y1S2', kind: 'exchange' })] }), sems(), 100);
    expect(u).toMatchObject({ done: 28, toPick: 0 });
    const failed = plan({
      modules,
      slots: [slot({ sem: 'Y1S2', kind: 'internship' })],
      internships: [{ id: 'i', sem: 'Y1S2', name: 'ATAP', code: '', period: '', credit: '', notes: '', grade: 'F' }],
    });
    expect(unitBreakdown(failed, sems(), 100).done).toBe(20);
  });

  it('never goes negative when the plan is over target', () => {
    const u = unitBreakdown(plan({ modules, slots: [slot({ sem: 'Y3S1', units: 8 })] }), sems(), 20);
    expect(u.notPlaced).toBe(0);
  });

  it('counts a space with no semester as still to pick, not as a problem', () => {
    const u = unitBreakdown(plan({ modules, slots: [slot({ sem: null, units: 4 })] }), sems(), null);
    expect(u).toMatchObject({ toPick: 4, notPlaced: 0 });
  });
});
