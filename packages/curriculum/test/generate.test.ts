import { buildSemesters, type PrereqTree } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { additionalParts, courseInfo, emptyCombination, generatePlan, HARD_CAP, loadBand, resolveDegree, type DraftModule } from '../src';
import { loadConfig } from './load';

const data = loadConfig();

function draft(id: string, year: number, opts: { current?: string; blocked?: string[]; minors?: string[]; existing?: string[] } = {}) {
  const degree = resolveDegree(data, id, year)!;
  const semesters = buildSemesters(year, degree.durationYears);
  const parts = additionalParts(data, { ...emptyCombination(), minors: opts.minors ?? [] }, year);
  const modules = generatePlan({
    data,
    degree,
    parts,
    matricYear: year,
    semesters,
    currentSem: opts.current ?? 'Y1S1',
    blockedSems: opts.blocked ?? [],
    existingCodes: opts.existing ?? [],
  });
  return { degree, semesters, modules };
}

/** Courses a tree strictly requires: plain leaves joined by AND, ignoring alternatives. */
function mandatory(tree: PrereqTree | undefined): string[] {
  if (!tree) return [];
  if (typeof tree === 'string') return tree.includes('%') ? [] : [tree.split(':')[0]!];
  return 'and' in tree ? tree.and.flatMap(mandatory) : [];
}

function checkInvariants(modules: DraftModule[], semesters: ReturnType<typeof buildSemesters>, blocked: string[], year: number) {
  const index = (sem: string | null) => semesters.findIndex((s) => s.id === sem);
  expect(new Set(modules.map((m) => m.code)).size).toBe(modules.length);
  const load = new Map<string, number>();
  for (const m of modules) if (m.sem) load.set(m.sem, (load.get(m.sem) ?? 0) + m.units);
  for (const m of modules.filter((x) => x.placement === 'suggested')) {
    expect(blocked).not.toContain(m.sem);
    // special terms stay clear unless the course runs only then
    if (/ST$/.test(m.sem!)) expect(courseInfo(data, m.code, year + Number(m.sem![1]) - 1)?.s.some((x) => x < 3)).toBe(false);
    expect(load.get(m.sem!)).toBeLessThanOrEqual(HARD_CAP);
    // a suggested course never lands before a prerequisite placed in the same draft
    const tree = courseInfo(data, m.code, year)?.prereqTree as PrereqTree | undefined;
    for (const code of mandatory(tree)) {
      const dep = modules.find((x) => x.code === code && x.sem);
      if (dep) expect(index(dep.sem), `${code} before ${m.code}`).toBeLessThan(index(m.sem));
    }
  }
}

describe('generatePlan', () => {
  it('allocates a Management minor course to CD when the primary curriculum lists it', () => {
    const { modules } = draft('soc-bais', 2025, { minors: ['minor-management'] });
    expect(modules.find((m) => m.code === 'MNO1706X')).toMatchObject({ category: 'CD', programmes: ['Minor: Management'] });
  });

  it('builds a BAIS AY2025/26 plan around exchange and an internship', () => {
    const blocked = ['Y3S1', 'Y3S2'];
    const { modules, semesters, degree } = draft('soc-bais', 2025, { current: 'Y1S1', blocked, minors: ['minor-entrepreneurship'] });
    expect(degree.requiredCourses.length).toBeGreaterThan(10);
    expect(modules.length).toBeGreaterThan(10);
    expect(modules.every((m) => m.sem !== null)).toBe(true);
    // the BAIS reference schedule is used where it exists
    const is1108 = modules.find((m) => m.code === 'IS1108')!;
    expect(is1108).toMatchObject({ sem: 'Y1S1', placement: 'official' });
    expect(is1108.category).toBe('ETH');
    checkInvariants(modules, semesters, blocked, 2025);
  });

  it('skips courses already in the plan and never places anything in the past', () => {
    const { modules, semesters } = draft('soc-bais', 2025, { current: 'Y2S1', existing: ['IS1108', 'CS1010A', 'BT1101', 'MA1521'] });
    expect(modules.map((m) => m.code)).not.toContain('IS1108');
    const now = semesters.findIndex((s) => s.id === 'Y2S1');
    for (const m of modules) if (m.sem) expect(semesters.findIndex((s) => s.id === m.sem)).toBeGreaterThanOrEqual(now);
  });

  it('picks the first option of a choice group and says which alternatives exist', () => {
    const { modules } = draft('soc-cs', 2025);
    const dataLiteracy = modules.find((m) => m.choice?.options.includes('GEA1000'));
    expect(dataLiteracy?.code).toBe('GEA1000');
    expect(dataLiteracy?.choice?.options).toEqual(['GEA1000', 'BT1101', 'ST1131', 'DSA1101']);
  });

  it('drafts the 2023 intake with prerequisites and offerings, though the catalogue starts at 2024', () => {
    const { modules, semesters } = draft('soc-bza', 2023);
    const at = (code: string) => semesters.findIndex((s) => s.id === modules.find((m) => m.code === code)!.sem);
    expect(at('BT1101')).toBeLessThan(at('BT2101'));
  });

  it('asks Environmental Studies students for the LSM22xx course that LSM3257 needs', () => {
    for (const year of [2024, 2025, 2026])
      expect(resolveDegree(data, 'fos-bes', year)!.requiredCourses.some((g) => g.codes.includes('LSM2251') && g.codes.includes('LSM2252'))).toBe(true);
  });

  it('places a course after the one that replaces its prerequisite', () => {
    // BSP4701 asks for RE1707; students admitted from 2026 take RE1708 instead.
    const { modules, semesters } = draft('biz-marketing', 2026);
    const at = (code: string) => semesters.findIndex((s) => s.id === modules.find((m) => m.code === code)!.sem);
    expect(at('RE1708')).toBeLessThan(at('BSP4701'));
  });

  it('produces a valid draft for every degree and cohort in the catalogue', () => {
    for (const year of [2023, 2024, 2025, 2026]) {
      for (const f of data.catalogue.faculties) {
        for (const d of f.degrees) {
          if (!resolveDegree(data, d.id, year)) continue;
          const { modules, semesters } = draft(d.id, year);
          checkInvariants(modules, semesters, [], year);
        }
      }
    }
  });
});

describe('semester load per degree', () => {
  it('full-time degrees keep the usual band; part-time ones scale down', () => {
    expect(loadBand({ totalUnits: 160, durationYears: 4 })).toEqual({ soft: 16, target: 20, hard: 23 });
    expect(loadBand({ totalUnits: 120, durationYears: 5 })).toEqual({ soft: 10, target: 12, hard: 16 });
    expect(loadBand({ totalUnits: null, durationYears: 5 }).target).toBe(20);
  });
});
