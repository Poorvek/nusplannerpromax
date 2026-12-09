import { describe, expect, it } from 'vitest';
import { buildSemesters, parseSemesterId, semesterIndex } from '../src';

describe('semesters', () => {
  it('builds three terms per year with calendar and NUSMods labels', () => {
    const s = buildSemesters(2025, 4);
    expect(s).toHaveLength(12);
    expect(s[0]).toMatchObject({ id: 'Y1S1', label: 'Y1 Sem 1', academicLabel: 'AY2025/26 Sem 1', nusmodsYear: '2025-2026', type: 1 });
    expect(s[2]).toMatchObject({ id: 'Y1ST', label: 'Y1 Special term', type: 3 });
    expect(s[3]?.nusmodsYear).toBe('2026-2027');
  });

  it('parses ids and returns -1 for unknown semesters', () => {
    expect(parseSemesterId('Y3ST')).toEqual({ year: 3, type: 3 });
    expect(parseSemesterId('Y3S4')).toBeNull();
    expect(semesterIndex(buildSemesters(2025), 'Y9S1')).toBe(-1);
  });
});
