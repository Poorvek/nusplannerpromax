import { describe, expect, it } from 'vitest';
import { suAllowed, suAllowedByLevel, suggestSu, suUsage } from '../src';
import { mod, plan, sems } from './fixtures';

// Ported from tests/su-allowance.cjs in the single-file planner.
const used = (units: number) => (units ? [mod({ code: 'DEMO1000', units, sem: 'Y1S1', su: true, suEligible: true, grade: 'B', final: true })] : []);
const fixture = (matricYear: number, currentSem: string, usedUnits = 16) => plan({ matricYear, currentSem, suTotal: 32, suCarryCap: 12, modules: used(usedUnits) });

describe('S/U allowance', () => {
  it('16 exercised leaves 4 expiring plus 12 flexible for the 2025 cohort in Year 2', () => {
    const s = suUsage(fixture(2025, 'Y2S1'), sems(2025));
    expect(s).toMatchObject({ windowYears: 2, expiringLeft: 4, flexibleLeft: 12, available: 16, used: 16 });
  });

  it('spends the expiring pool before the flexible one', () => {
    const s = suUsage(fixture(2025, 'Y2S2', 24), sems(2025));
    expect(s).toMatchObject({ expiringLeft: 0, flexibleLeft: 8, available: 8 });
  });

  it('lets unused expiring units lapse at Year 3 without adding another 12', () => {
    expect(suUsage(fixture(2025, 'Y3S1'), sems(2025)).available).toBe(12);
    const p = fixture(2025, 'Y3S1', 24);
    expect(suUsage(p, sems(2025)).available).toBe(8);
    p.modules.push(mod({ code: 'DEMO3000', units: 4, sem: 'Y3S1', su: true, suEligible: true, final: true, grade: 'F' }));
    expect(suUsage(p, sems(2025)).available).toBe(4);
  });

  it('gives 2023 and 2024 cohorts a one-year window including the Year 1 special term', () => {
    for (const year of [2023, 2024]) {
      expect(suUsage(fixture(year, 'Y1ST'), sems(year)).available).toBe(16);
      const s = suUsage(fixture(year, 'Y2S1'), sems(year));
      expect(s.windowYears).toBe(1);
      expect(s.available).toBe(12);
    }
  });

  it('does not add an extra pool for adjusted entitlements', () => {
    const p = fixture(2025, 'Y2S1', 0);
    p.suTotal = 20;
    expect(suUsage(p, sems(2025))).toMatchObject({ expiringLeft: 8, flexibleLeft: 12 });
    p.suTotal = 12;
    expect(suUsage(p, sems(2025))).toMatchObject({ expiringLeft: 0, available: 12 });
    p.suTotal = 0;
    p.suCarryCap = 0;
    expect(suUsage(p, sems(2025)).available).toBe(0);
  });

  it('reserves predicted selections without counting them as exercised', () => {
    const p = fixture(2025, 'Y2S1');
    p.modules.push(mod({ code: 'DEMO2000', sem: 'Y2S1', suEligible: true, su: true, predicted: 'B' }));
    expect(suUsage(p, sems(2025))).toMatchObject({ used: 16, planned: 4, available: 16, projectedExpiring: 0, projectedFlexible: 12 });
  });

  it('flags future selections that overdraw the flexible pool', () => {
    const p = fixture(2025, 'Y2S1');
    p.modules.push(mod({ code: 'DEMO3000', sem: 'Y3S1', units: 12, su: true, suEligible: true }));
    expect(suUsage(p, sems(2025))).toMatchObject({ projectedExpiring: 4, projectedFlexible: 0, overdrawn: false });
    p.modules[1]!.units = 16;
    expect(suUsage(p, sems(2025)).overdrawn).toBe(true);
  });

  it('counts S and U results, but not CS/CU or exchange', () => {
    const p = fixture(2025, 'Y2S1', 0);
    p.modules = [
      mod({ code: 'DEMO1000', sem: 'Y1S1', grade: 'S', su: true, suEligible: true, final: true }),
      mod({ code: 'DEMO1001', sem: 'Y1S1', grade: 'U', su: true, suEligible: true, final: true }),
      mod({ code: 'DEMO1002', sem: 'Y1S1', grade: 'CS', grading: 'CSU', final: true }),
      mod({ code: 'DEMO1003', sem: 'Y1S1', grade: 'CS', grading: 'EXCH', exchange: true, final: true }),
    ];
    expect(suUsage(p, sems(2025)).used).toBe(8);
  });

  it('uses the completion semester of year-long modules', () => {
    const p = fixture(2025, 'Y3S1', 0);
    p.modules = [mod({ code: 'DEMO2000', sem: 'Y2S2', split: { Y2S2: 2, Y3S1: 2 }, su: true, suEligible: true, final: true, grade: 'B' })];
    expect(suUsage(p, sems(2025))).toMatchObject({ usedEarly: 0, usedLate: 4, expiringLeft: 0, flexibleLeft: 8 });
  });
});

describe('suggestSu', () => {
  const graded = (code: string, sem: string, predicted: 'A' | 'B' | 'C' | 'C+', units = 4) => mod({ code, units, sem, predicted, grading: 'G' });
  const p = () =>
    plan({
      matricYear: 2025,
      currentSem: 'Y2S1',
      suTotal: 32,
      suCarryCap: 12,
      modules: [graded('AA1001', 'Y2S1', 'A'), graded('BB1002', 'Y2S1', 'C'), graded('CC1003', 'Y2S2', 'B'), graded('EE2005', 'Y2S2', 'C+')],
    });

  it('S/Us the lowest targets below the GPA and raises it', () => {
    const r = suggestSu(p(), sems(2025), (m) => m.code !== 'EE2005');
    expect(r.picks.map((m) => m.code)).toEqual(['BB1002', 'CC1003']);
    expect(r.after!).toBeGreaterThan(r.before!);
  });

  it('stops at the allowance', () => {
    const tight = { ...p(), suTotal: 4, suCarryCap: 0 };
    expect(suggestSu(tight, sems(2025), () => true).picks.map((m) => m.code)).toEqual(['BB1002']);
  });
});

describe('suggestSu timing', () => {
  it('includes this academic year but leaves earlier ones alone', () => {
    const p = plan({
      matricYear: 2025,
      currentSem: 'Y2S2',
      suTotal: 32,
      suCarryCap: 12,
      modules: [
        mod({ code: 'OLD1001', units: 4, sem: 'Y1S2', grade: 'C', final: true, grading: 'G' }),
        mod({ code: 'LAST1001', units: 4, sem: 'Y2S1', grade: 'C', final: true, grading: 'G' }),
        mod({ code: 'NOW1001', units: 4, sem: 'Y2S2', predicted: 'C', grading: 'G' }),
        mod({ code: 'TOP1001', units: 4, sem: 'Y2S2', predicted: 'A', grading: 'G' }),
      ],
    });
    expect(suggestSu(p, sems(2025), () => true).picks.map((m) => m.code)).toEqual(['LAST1001', 'NOW1001']);
  });
});

describe('suggestSu reasons', () => {
  it('says when nothing ahead has a target grade', () => {
    const p = plan({
      matricYear: 2025,
      currentSem: 'Y2S2',
      suTotal: 32,
      suCarryCap: 12,
      modules: [mod({ code: 'PAST1001', units: 4, sem: 'Y1S2', grade: 'C+', final: true, grading: 'G' }), mod({ code: 'NOW1001', units: 4, sem: 'Y2S2', grading: 'G' })],
    });
    expect(suggestSu(p, sems(2025), () => true)).toMatchObject({ picks: [], targeted: 0 });
  });
});

describe('suAllowed', () => {
  it('follows NUSMods, else counts only NUS courses as prerequisites', () => {
    expect(suAllowed('ES2002', { su: true, prereqTree: 'ES1000:D' })).toBe(true);
    expect(suAllowed('ES2002', { prereqTree: 'ES1000:D' })).toBe(true);
    expect(suAllowed('DAO2703', { prereqTree: { cohort: { rule: 'MUST_BE_IN', years: ['S:2017'] } } })).toBe(true);
    expect(suAllowed('MNO2705', { prereqTree: { and: [{ or: ['MNO1706%:D', 'PL3239:D'] }, { cohort: {} }] } })).toBe(false);
    expect(suAllowed('CS2030', { su: false })).toBe(false);
  });
});

describe('suAllowedByLevel', () => {
  it('follows NUS: Level 1000, and Level 2000 without NUS prerequisites', () => {
    expect(suAllowedByLevel('BT1101', true)).toBe(true);
    expect(suAllowedByLevel('IS2218', false)).toBe(true);
    expect(suAllowedByLevel('CS2030', true)).toBe(false);
    expect(suAllowedByLevel('IS3103', false)).toBe(false);
  });
});
