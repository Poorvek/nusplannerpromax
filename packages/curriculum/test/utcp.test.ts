import { emptyPlan, newModule, planSchema, type PlanCombination } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import {
  buildDraftPlan,
  emptyCombination,
  requirementProgress,
  resolveDegree,
  suggestedCategory,
  switchNusCollege,
  switchUtcp,
  utcpAvailable,
  utcpCourseCategory,
  type ResidentialCollege,
} from '../src';
import { loadConfig } from './load';
const data = loadConfig();
const colleges = ['tembusu', 'rc4', 'capt', 'acacia'] as const;
const combo = (college: ResidentialCollege, utcp = true): PlanCombination => ({ ...emptyCombination(), residentialCollege: college, utcp });
const degree = (id: string, year: number, college: ResidentialCollege) => resolveDegree(data, id, year, combo(college))!;
const plan = (college: ResidentialCollege, id = 'soc-bais', year = 2026) =>
  emptyPlan({ id: 'p', name: 'UTCP', degreeId: id, matricYear: year, currentSem: 'Y3S1', combination: { ...combo(college), utcpEngagement: true } });
const codes = {
  tembusu: ['UTC1102C', 'UTW1001A', 'UTC2110', 'UTS2103'],
  rc4: ['UTC1702B', 'UTW1001A', 'UTC2704', 'UTS2709'],
  capt: ['UTC1402', 'UTW1001A', 'UTC2400', 'UTS2400'],
  acacia: ['UTC1801', 'UTW1001A', 'UTC2812', 'UTS2831'],
} as const;
function complete(college: ResidentialCollege, id = 'soc-bais', year = 2026) {
  const p = plan(college, id, year);
  p.modules = [...codes[college], college === 'acacia' ? 'UTC2851' : 'BT1101'].map((code, i) =>
    newModule({
      id: `m${i}`,
      code,
      sem: i < 2 ? 'Y1S1' : 'Y2S1',
      units: 4,
      category: suggestedCategory(data, p, code),
      final: true,
      grade: i === 0 ? 'CS' : 'A',
      grading: i === 0 ? 'CSU' : 'G',
    }),
  );
  return p;
}

describe('full UTCP programme mapping', () => {
  it('preserves every supported degree total across colleges and published intakes', () => {
    for (const id of data.catalogue.faculties.flatMap((f) => f.degrees.map((d) => d.id)))
      for (const year of [2023, 2024, 2025, 2026])
        for (const c of colleges) {
          const base = resolveDegree(data, id, year);
          if (!base || !utcpAvailable(base, c)) continue;
          const d = degree(id, year, c);
          expect(d.utcp?.college, `${id} ${year} ${c}`).toBe(c);
          expect(d.requirements.every((r) => (r.units ?? 0) >= 0)).toBe(true);
          expect(
            d.requirements.reduce((n, r) => n + (r.units ?? 0), 0),
            `${id} ${year} ${c}`,
          ).toBe(base.requirements.reduce((n, r) => n + (r.units ?? 0), 0));
        }
  }, 30_000);
  it.each(colleges)('%s replaces the four GE pillars with a 16-unit block and keeps Data/Digital Literacy', (c) => {
    const d = degree('soc-bais', 2026, c);
    expect(d.requirements.filter((r) => ['utcp-js', 'utcp-ie', 'utcp-seniors'].includes(r.id)).reduce((n, r) => n + r.units!, 0)).toBe(16);
    expect(d.categories['GE-CC']).toBeUndefined();
    expect(d.categories['GE-SS']).toBeUndefined();
    expect(d.requirements.some((r) => r.categories.includes('GE-DA'))).toBe(true);
    expect(d.requirements.some((r) => r.categories.includes(c === 'acacia' ? 'UTCP-DL' : 'GE-DL'))).toBe(true);
  });
  it.each(colleges)('%s counts a complete passed block and fifth course, once each', (c) => {
    const p = complete(c);
    const r = requirementProgress(data, p)!;
    expect(r.utcp[0]?.status).toBe('done');
    expect(r.total.done).toBe(20);
    expect(r.compulsory.find((g) => g.id === 'utcp-completion')?.status).toBe('done');
  });
  it.each(colleges)('%s does not clear partial, failed, duplicate, wrong-college or non-Singapore blocks', (c) => {
    const p = complete(c);
    p.modules.pop();
    expect(requirementProgress(data, p)!.utcp[0]?.status).toBe('missing');
    const failed = complete(c);
    failed.modules[0]!.grade = 'CU';
    expect(requirementProgress(data, failed)!.utcp[0]?.status).toBe('missing');
    const duplicate = complete(c);
    duplicate.modules[3]!.code = duplicate.modules[2]!.code;
    expect(requirementProgress(data, duplicate)!.utcp[0]?.status).toBe('missing');
    const wrong = complete(c);
    wrong.modules[0]!.code = c === 'capt' ? 'UTC1702B' : 'UTC1402';
    expect(requirementProgress(data, wrong)!.utcp[0]?.status).toBe('missing');
    const pending = complete(c);
    pending.modules.forEach((m) => {
      m.final = false;
      m.grade = '';
      m.sem = 'Y4S1';
    });
    expect(requirementProgress(data, pending)!.utcp[0]?.status).toBe('planned');
  });
  it.each(['capt', 'tembusu', 'acacia'] as const)('%s requires engagement confirmation', (c) => {
    const p = complete(c);
    p.combination!.utcpEngagement = false;
    expect(requirementProgress(data, p)!.utcp[0]?.status).toBe('missing');
  });
  it('Acacia is unavailable before opening and residency alone never grants exemptions', () => {
    expect(degree('soc-cs', 2024, 'acacia').utcp).toBeUndefined();
    expect(resolveDegree(data, 'soc-cs', 2026, combo('tembusu', false))!.utcp).toBeUndefined();
    for (const id of ['law-llb', 'medicine-mbbs', 'dentistry-bds', 'nursing-bsc', 'pharmacy-bpharm', 'cde-architecture']) {
      const d = resolveDegree(data, id, 2026);
      if (d) expect(degree(id, 2026, 'capt').utcp).toBeUndefined();
    }
  });
  it('CHS removes Writing and interdisciplinary groups, retains the other common curriculum', () => {
    const d = degree('chs-fass-economics', 2026, 'capt');
    expect(d.requirements.find((r) => r.id === 'common')!.units).toBe(36);
    expect(d.requiredCourses.some((g) => g.name === 'Writing' || g.name === 'Interdisciplinary courses')).toBe(false);
    expect(d.requiredCourses.some((g) => g.codes.includes('HSH1000'))).toBe(true);
  });
  it('CDE replaces writing and Singapore Studies; RC4 separately replaces IE2141 with UE credit', () => {
    const d = degree('cde-mechanical-engineering', 2024, 'rc4');
    expect(d.requiredCourses.some((g) => g.codes.some((c) => ['ES2631', 'CDE2501', 'IE2141'].includes(c)))).toBe(false);
    const other = degree('cde-mechanical-engineering', 2024, 'capt');
    expect(d.requirements.find((r) => r.categories.includes('UE'))!.units).toBe(other.requirements.find((r) => r.categories.includes('UE'))!.units!);
  });
  it('SoC writing waiver starts at AY2026; earlier cohorts retain ES2660', () => {
    expect(degree('soc-cs', 2025, 'capt').requiredCourses.some((g) => g.codes.includes('ES2660'))).toBe(true);
    expect(degree('soc-cs', 2026, 'capt').requiredCourses.some((g) => g.codes.includes('ES2660'))).toBe(false);
  });
  it('Acacia offers UTC2851 as a programming alternative but never replaces Business DAO1704', () => {
    expect(degree('soc-cs', 2026, 'acacia').requiredCourses.find((g) => g.id === 'cs1101s')!.codes).toContain('UTC2851');
    expect(degree('biz-bba', 2026, 'acacia').requiredCourses.find((g) => g.codes.includes('DAO1704'))!.codes).toEqual(['DAO1704']);
  });
  it('drafts college-only spaces without auto-selecting seminars or retaining replaced home courses', () => {
    const draft = buildDraftPlan(data, {
      degreeId: 'soc-cs',
      matricYear: 2026,
      combination: combo('rc4'),
      currentSem: 'Y1S1',
      exchangeSems: [],
      internships: [],
      history: [],
      prefer: [],
    })!;
    expect(draft.modules.some((m) => m.code === 'ES2660')).toBe(false);
    const slots = draft.slots.filter((s) => s.category.startsWith('UTCP-'));
    expect(slots.reduce((n, s) => n + s.units, 0)).toBe(16);
    expect(slots.every((s) => s.codes.length && s.codes.every((c) => !!utcpCourseCategory('rc4', c)))).toBe(true);
  });
  it('switches existing plans, preserving grades and semesters; switches back and clears NUSC', () => {
    const p = complete('capt');
    p.combination = { ...emptyCombination() };
    p.modules.forEach((m) => (m.category = 'UE'));
    let i = 0;
    const next = switchUtcp(data, p, 'capt', true, () => `new-${i++}`);
    expect(next.modules.map((m) => [m.id, m.code, m.sem, m.grade])).toEqual(p.modules.map((m) => [m.id, m.code, m.sem, m.grade]));
    expect(next.modules[0]!.category).toBe('UTCP-JS');
    const off = switchUtcp(data, next, undefined, false, () => `new-${i++}`);
    expect(off.modules.some((m) => m.category.startsWith('UTCP-'))).toBe(false);
    expect(off.slots.some((s) => s.category.startsWith('UTCP-'))).toBe(false);
    const nusc = switchNusCollege(data, next, true, () => `new-${i++}`);
    expect(nusc.combination?.residentialCollege).toBeUndefined();
    expect(nusc.combination?.nusCollege).toBe(true);
  });
  it('does not count an arbitrary module labelled Digital Literacy as the fifth course', () => {
    const p = complete('capt');
    p.modules[4]!.code = 'FAKE1000';
    p.modules[4]!.category = 'GE-DL';
    expect(requirementProgress(data, p)!.utcp[0]?.status).toBe('missing');
  });
  it('Acacia APC students keep their home digital exemption and need Data Literacy as the fifth course', () => {
    const p = complete('acacia');
    p.combination!.utcpAcaciaApc = true;
    p.modules[4]!.code = 'BT1101';
    expect(requirementProgress(data, p)!.utcp[0]?.status).toBe('done');
    expect(requirementProgress(data, p)!.degree.requirements.some((r) => r.id === 'utcp-digital')).toBe(false);
    p.modules[4]!.code = 'CS1010S';
    expect(requirementProgress(data, p)!.utcp[0]?.status).toBe('missing');
  });
  it('keeps college fields in the saved plan schema', () => {
    const p = complete('tembusu');
    expect(planSchema.parse(p).combination).toEqual(p.combination);
  });
});

it('normalises a Singapore senior filled through a shared senior slot and caps extra college credits', () => {
  const p = complete('rc4');
  p.modules[3]!.category = 'UTCP-SS';
  const r = requirementProgress(data, p)!;
  expect(r.units.find((u) => u.id === 'utcp-seniors')!.issues).toEqual([]);
  expect(r.utcp[0]?.status).toBe('done');
  p.modules[0]!.units = 1;
  expect(requirementProgress(data, p)!.utcp[0]?.status).toBe('missing');
  p.modules[0]!.units = 4;
  p.modules[0]!.code = 'UTC1702ZZ';
  expect(requirementProgress(data, p)!.utcp[0]?.status).toBe('missing');
});
it('Acacia drafts UTC2851 instead of also drafting its precluded compulsory programming course', () => {
  const d = buildDraftPlan(data, {
    degreeId: 'soc-cs',
    matricYear: 2026,
    combination: combo('acacia'),
    currentSem: 'Y1S1',
    exchangeSems: [],
    internships: [],
    history: [],
    prefer: [],
  })!;
  expect(d.modules.map((m) => m.code)).not.toContain('CS1101S');
  expect(d.modules.map((m) => m.code)).toContain('UTC2851');
  expect(d.slots.filter((s) => s.category === 'UTCP-DL')).toHaveLength(0);
});

it('accounts for CHS XDP waivers without removing other core requirements', () => {
  const ppe = degree('chs-fass-ppe', 2024, 'capt');
  expect(ppe.utcp).toBeTruthy();
  expect(ppe.requiredCourses.some((g) => g.codes.includes('FAS1101'))).toBe(false);
  expect(ppe.requirements.find((r) => r.categories.includes('UE'))!.units).toBe(16);
  for (const id of ['chs-fos-dse', 'chs-fos-bes']) {
    const d = degree(id, 2026, 'acacia');
    expect(d.utcp).toBeTruthy();
    expect(d.requiredCourses.some((g) => g.name === 'Writing')).toBe(false);
  }
});

it('offers Acacia UTC2852 to CHS List A pathways, while prescribed programming/List B keeps UTC2851', () => {
  const arts = degree('chs-fass-economics', 2026, 'acacia');
  expect(arts.requiredCourses.find((g) => g.name === 'Digital Literacy')!.codes).toContain('UTC2852');
  const science = degree('chs-fos-physics', 2026, 'acacia');
  expect(science.requiredCourses.find((g) => g.name === 'Digital Literacy')!.codes).not.toContain('UTC2852');
  const p = complete('acacia', 'soc-cs');
  p.modules[4]!.code = 'UTC2852';
  expect(requirementProgress(data, p)!.utcp[0]?.status).toBe('missing');
});
