import { describe, expect, it } from 'vitest';
import { planSchema } from '../src';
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

  it.each([
    ['duplicate codes', [mod({ code: 'IS3150', sem: 'Y2S2' }), mod({ code: 'IS3150', sem: 'Y3S1' })], /Duplicate/],
    ['final without grade', [mod({ code: 'IS3150', sem: 'Y1S1', final: true })], /needs a grade/],
    ['S/U on an ineligible module', [mod({ code: 'IS3150', sem: 'Y1S1', su: true })], /S\/U-eligible/],
    ['bad split', [mod({ code: 'IS3150', sem: 'Y1S1', split: { Y1S1: 1, Y1S2: 1 } })], /split units/],
  ])('rejects %s', (_, modules, message) => {
    const r = planSchema.safeParse(plan({ modules }));
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message).join(' ')).toMatch(message);
  });
});
