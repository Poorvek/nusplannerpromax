import { describe, expect, it } from 'vitest';
import { degreeCheck, resolveDegree } from '../src';
import { loadConfig } from './load';

const data = loadConfig();
const ids = (data.catalogue as unknown as { faculties: { degrees: { id: string }[] }[] }).faculties.flatMap((f) => f.degrees.map((d) => d.id));

describe('degreeCheck', () => {
  it('marks a degree checked when its compulsory courses were checked for that intake', () => {
    expect(degreeCheck(resolveDegree(data, 'soc-bais', 2024)!)).toEqual({ checked: true, gaps: [] });
  });

  it('says what is unchecked otherwise, and most degrees are checked', () => {
    const all = ids.flatMap((id) => resolveDegree(data, id, 2025) ?? []).map(degreeCheck);
    for (const s of all) expect(s.checked).toBe(s.gaps.length === 0);
    expect(all.filter((s) => s.checked).length / all.length).toBeGreaterThan(0.8);
  });
});
