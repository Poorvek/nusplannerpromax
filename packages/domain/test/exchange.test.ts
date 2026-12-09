import { describe, expect, it } from 'vitest';
import { convertCredits, semesterExchangeSummary } from '../src';
import { mod, plan } from './fixtures';

const ects = { hostCredits: 30, nusUnits: 20 };
const ex = (code: string, units: number, hostCredits: number | null, mappingStatus: '' | 'approved' = '') =>
  mod({ code, sem: 'Y3S1', units, hostCredits, exchange: true, grading: 'EXCH', mappingStatus });

describe('convertCredits', () => {
  it('converts at the rate, keeping the raw value and rounding to half units', () => {
    expect(convertCredits(7.5, ects)).toEqual({ raw: 5, rounded: 5 });
    const five = convertCredits(5, ects)!;
    expect(five.raw).toBeCloseTo(3.333, 3);
    expect(five.rounded).toBe(3.5);
    expect(convertCredits(3, { hostCredits: 15, nusUnits: 20 })).toEqual({ raw: 4, rounded: 4 });
  });

  it('gives nothing without host credits or a usable rate', () => {
    expect(convertCredits(null, ects)).toBeNull();
    expect(convertCredits(6, null)).toBeNull();
    expect(convertCredits(6, { hostCredits: 0, nusUnits: 20 })).toBeNull();
    expect(convertCredits(6, { hostCredits: 30, nusUnits: 0 })).toBeNull();
  });
});

describe('semesterExchangeSummary', () => {
  it('totals host credits, converts them with the saved rate and flags a gap over 1u', () => {
    const p = plan({
      exchangeSems: ['Y3S1'],
      exchangeCredit: { Y3S1: { system: 'ECTS', ...ects } },
      modules: [ex('CS3230', 4, 7.5, 'approved'), ex('CS3243', 4, 7.5), ex('IS3150', 4, null)],
      slots: [{ id: 's1', sem: 'Y3S1', units: 4, category: 'UE', label: 'UE', detail: '', programme: '', codes: [], kind: 'exchange' }],
    });
    const s = semesterExchangeSummary(p, 'Y3S1');
    expect(s).toMatchObject({ hostCredits: 15, missingCredits: 1, plannedUnits: 12, comparedUnits: 8, approvedUnits: 4, totalUnits: 16 });
    expect(s.converted).toEqual({ raw: 10, rounded: 10 });
    // 10u converted against 8u planned
    expect(s.mismatch).toBe(true);
  });

  it('does not flag small gaps, and takes a typical rate when nothing is saved', () => {
    const p = plan({ modules: [ex('CS3230', 4, 6)] });
    expect(semesterExchangeSummary(p, 'Y3S1').converted).toBeNull();
    const s = semesterExchangeSummary(p, 'Y3S1', ects);
    expect(s.converted?.raw).toBe(4);
    expect(s.mismatch).toBe(false);
  });
});
