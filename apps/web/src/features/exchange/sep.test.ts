import { emptyPlan } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { creditFor } from './credit-systems';
import { findSep, guessSepFaculty, sepCredit, sepUniversitiesFor } from './sep';

describe('NUS SEP calculator data', () => {
  it('guesses the home faculty from the degree', () => {
    expect(guessSepFaculty('soc-cs')).toBe('SoC');
    expect(guessSepFaculty('chs-fos-physics')).toBe('FoS');
    expect(guessSepFaculty('fass-economics')).toBe('FASS');
    expect(guessSepFaculty('law-llb')).toBe('other');
  });

  it('shows U-wide partners plus the faculty’s own, like the calculator', () => {
    const soc = sepUniversitiesFor('SoC');
    expect(soc.every((u) => u.levels.includes('U-wide') || u.levels.includes('SoC'))).toBe(true);
    expect(findSep('Karolinska Institute', 'SoC')).not.toBeNull();
    expect(findSep('Karolinska Institute', 'other')).toBeNull();
  });

  it('turns a partner into a rate of its semester workload to 20 units', () => {
    const ubc = findSep('university of british columbia', 'other')!;
    expect(sepCredit(ubc)).toEqual({ system: 'SEP', hostCredits: 15, nusUnits: 20 });
    expect(findSep('Not A Real University', 'SoC')).toBeNull();
  });
});


describe('semester rate with a calculator partner', () => {
  const base = () => ({ ...emptyPlan({ id: 'p', name: 'P', matricYear: 2024, currentSem: 'Y3S1' }), degreeId: 'soc-cs', exchangeSems: ['Y3S2'], exchangeHosts: { Y3S2: 'University of British Columbia' } });

  it('uses the calculator rate over an untouched typical rate', () => {
    const p = { ...base(), exchangeCredit: { Y3S2: { system: 'ECTS', hostCredits: 30, nusUnits: 20 } } };
    expect(creditFor(p, 'Y3S2')).toMatchObject({ system: 'SEP', hostCredits: 15, nusUnits: 20 });
  });

  it('keeps a rate the student set', () => {
    const p = { ...base(), exchangeCredit: { Y3S2: { system: 'Other', hostCredits: 12, nusUnits: 20 } } };
    expect(creditFor(p, 'Y3S2')).toMatchObject({ system: 'Other', hostCredits: 12, saved: true });
  });
});
