import { describe, expect, it } from 'vitest';
import { curriculumWarnings, degreeCheck, planningWarnings, resolveDegree } from '../src';
import { loadConfig } from './load';

const data = loadConfig();

describe('planning limitations', () => {
  it.each([
    ['music-audio', 2023],
    ['music-voice', 2024],
    ['music-voice', 2025],
    ['cde-architecture', 2024],
    ['cde-industrial-design', 2023],
    ['cde-industrial-design', 2024],
  ])('discloses %s cohort %i and marks its check partial', (id, year) => {
    const warnings = curriculumWarnings(id, year);
    expect(warnings).toHaveLength(1);
    expect(new URL(warnings[0]!.source!).hostname).toMatch(/(^|\.)nus\.edu\.sg$/);
    expect(degreeCheck(resolveDegree(data, id, year)!).checked).toBe(false);
  });

  it('does not flag unrelated degrees or adjacent unaffected cohorts', () => {
    for (const [id, year] of [
      ['soc-cs', 2024],
      ['music-voice', 2023],
      ['cde-architecture', 2025],
      ['cde-industrial-design', 2025],
    ] as const) {
      expect(curriculumWarnings(id, year)).toEqual([]);
    }
  });

  it('checks the second degree too and scopes acknowledgements to the exact combination', () => {
    const base = { degreeId: 'soc-cs', matricYear: 2024, combination: { secondDegree: 'music-voice' } };
    const warnings = planningWarnings(base);
    expect(warnings).toHaveLength(2);
    expect(warnings[0]!.detail).toMatch(/what-if results/);
    expect(planningWarnings({ ...base, combination: { secondDegree: null } })).toEqual([]);
    expect(planningWarnings({ ...base, combination: { secondDegree: 'biz-bba' } })[0]!.id).not.toBe(warnings[0]!.id);
    expect(planningWarnings({ ...base, matricYear: 2025 })[0]!.id).not.toBe(warnings[0]!.id);
  });
});
