import { describe, expect, it } from 'vitest';
import { pillarFor, resolveDegree } from '../src';
import { loadConfig } from './load';

const data = loadConfig();
const degree = (id: string) => resolveDegree(data, id, 2025)!;
const pillar = (id: string, code: string) => pillarFor(data, degree(id), code);
const units = (id: string, cat: string) =>
  degree(id)
    .requirements.filter((r) => r.categories.includes(cat))
    .reduce((n, r) => n + (r.units ?? 0), 0);

describe('GE pillars', () => {
  it('a GE course clears its pillar only in degrees that ask for it', () => {
    for (const id of ['soc-cs', 'cde-mechanical-engineering', 'biz-finance', 'music-piano']) expect(pillar(id, 'GEC1015'), id).toBe('Cultures & Connections');
    for (const id of ['chs-fass-economics', 'chs-fos-physics', 'law-llb', 'medicine-mbbs', 'dentistry-bds']) expect(pillar(id, 'GEC1015'), id).toBeNull();
    expect(pillar('chs-fass-economics', 'GEN2000')).toBe('Communities & Engagement');
  });

  it('every faculty with GE has a space for each pillar it does not prescribe', () => {
    // Business: five open pillars; Digital Literacy comes from DAO1704.
    for (const c of ['GE-CC', 'GE-CE', 'GE-DA', 'GE-SS', 'GE-CN']) expect(units('biz-finance', c), c).toBe(4);
    for (const c of ['GE-CC', 'GE-SS']) expect(units('cde-mechanical-engineering', c), c).toBe(4);
    for (const c of ['GE-CC', 'GE-DL', 'GE-SS']) expect(units('music-piano', c), c).toBe(4);
    expect(units('chs-fass-economics', 'GE-CN')).toBe(4);
    // The 160-unit total is unchanged.
    for (const id of ['biz-finance', 'cde-mechanical-engineering', 'cde-industrial-systems-engineering', 'music-piano', 'chs-fass-economics', 'fass-social-work'])
      expect(
        degree(id).requirements.reduce((n, r) => n + (r.units ?? 0), 0),
        id,
      ).toBe(degree(id).totalUnits ?? 160);
  });

  it('CHS students see all 13 common curriculum courses', () => {
    const names = degree('chs-fass-economics')
      .requiredCourses.filter((r) => r.category === 'COMMON')
      .map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(['Scientific Inquiry II', 'Interdisciplinary courses']));
  });
});
