import { describe, expect, it } from 'vitest';
import { migratePlan, planSchema } from '../src';
import { mod, plan } from './fixtures';

describe('plan schema', () => {
  it('accepts a valid plan', () => {
    expect(planSchema.safeParse(plan({ modules: [mod({ code: 'IS3150', sem: 'Y2S2' })] })).success).toBe(true);
  });

  it('keeps entryQualified optional so older saved plans still load', () => {
    const old = planSchema.parse(plan({}));
    expect(old.entryQualified).toBeUndefined();
    expect(planSchema.parse({ ...plan({}), entryQualified: false }).entryQualified).toBe(false);
  });

  it('keeps the assumed flag optional on modules', () => {
    expect(planSchema.parse(plan({ modules: [mod({ code: 'IS3150', sem: 'Y1S1' })] })).modules[0]!.assumed).toBeUndefined();
    expect(planSchema.parse(plan({ modules: [mod({ code: 'IS3150', sem: 'Y1S1', assumed: true })] })).modules[0]!.assumed).toBe(true);
  });

  it('loads plans saved before exchange credit conversion existed', () => {
    const { exchangeCredit: _, ...old } = plan({ modules: [mod({ code: 'IS3150', sem: 'Y3S1', exchange: true, grading: 'EXCH' })] });
    const parsed = planSchema.parse(old);
    expect(parsed.exchangeCredit).toEqual({});
    expect(parsed.modules[0]!.mappedAs).toBeUndefined();
    expect(planSchema.parse({ ...old, exchangeCredit: { Y3S1: { system: 'ECTS', hostCredits: 30, nusUnits: 20 } } }).exchangeCredit.Y3S1?.nusUnits).toBe(20);
  });

  it('keeps the exchange shortlist optional so older saved plans still load', () => {
    const parsed = planSchema.parse(plan({}));
    expect(parsed.exchangeShortlist).toBeUndefined();
    expect(planSchema.parse({ ...plan({}), exchangeShortlist: { Y3S1: ['KU Leuven', 'TU Delft'] } }).exchangeShortlist?.Y3S1).toEqual(['KU Leuven', 'TU Delft']);
    expect(planSchema.safeParse({ ...plan({}), exchangeShortlist: { Y3S1: Array.from({ length: 11 }, (_, i) => `U${i}`) } }).success).toBe(false);
  });

  it.each([
    ['duplicate codes', [mod({ code: 'IS3150', sem: 'Y2S2' }), mod({ code: 'IS3150', sem: 'Y3S1' })], /already in your plan/],
    ['final without grade', [mod({ code: 'IS3150', sem: 'Y1S1', final: true })], /needs a grade/],
    ['S/U on an ineligible module', [mod({ code: 'IS3150', sem: 'Y1S1', su: true })], /S\/U-eligible/],
    ['bad split', [mod({ code: 'IS3150', sem: 'Y1S1', split: { Y1S1: 1, Y1S2: 1 } })], /split units/],
  ])('rejects %s', (_, modules, message) => {
    const r = planSchema.safeParse(plan({ modules }));
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message).join(' ')).toMatch(message);
  });
});

describe('migratePlan', () => {
  it('leaves a current plan as it is', () => {
    const current = plan({ modules: [mod({ code: 'CS1101S', sem: 'Y1S1' })] });
    expect(migratePlan(structuredClone(current))).toEqual(current);
  });
});
