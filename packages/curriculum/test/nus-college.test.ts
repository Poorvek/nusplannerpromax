import { emptyPlan, newModule } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { buildDraftPlan, draftToPlanContent, emptyCombination, nusCollegeOffer, requirementProgress, resolveDegree, suggestedCategoryForDegree, type SetupAnswers } from '../src';
import { loadConfig } from './load';

const data = loadConfig();

/**
 * [degree, cohorts, NUSC, home common, major, unrestricted electives], as this app counts them.
 * "Table 1" is the faculty's Table 1 in NUS College's AY2022/23–AY2024/25 (cohorts 2023, 2024) or AY2025/26 onwards (2025, 2026) requirements.
 * Where a row differs from Table 1, the comment says how.
 */
const rows: [string, number[], number, number, number, number][] = [
  // CHS Table 1: 56 / 12 / 60 / 32.
  ['chs-fass-economics', [2023, 2024, 2025, 2026], 56, 12, 60, 32],
  ['fass-psychology', [2023, 2026], 56, 12, 60, 32],
  ['chs-fos-physics', [2023, 2024, 2025, 2026], 56, 12, 60, 32],
  ['fos-pharmaceutical-science', [2024], 56, 12, 60, 32],
  // Footnote 1: ST1131 replaces Reasoning with Data, DSA1101 and CS1010S replace it and Computational Problem Solving.
  // The app keeps those home courses in the common block, so NUSC is smaller and UE stays 32.
  ['chs-fos-statistics', [2023, 2026], 52, 16, 60, 32],
  ['chs-fos-dsa', [2023, 2025], 48, 20, 60, 32],
  ['chs-fos-dsaai', [2026], 48, 20, 60, 32],
  // PPE Table 1: 44 / 12 / 100 / 4.
  ['chs-fass-ppe', [2023, 2024, 2025, 2026], 44, 12, 100, 4],
  // BES Table 1: 44 / 12 / 92 / 12. The app's published major is 88 from AY2024/25, so UE is 16.
  ['chs-fos-bes', [2024, 2025, 2026], 44, 12, 88, 16],
  // DSE Table 1: 36 / 16 / 96 / 12. The app's AY2026/27 major is 92, so UE is 16 that year.
  ['chs-fos-dse', [2023, 2024, 2025], 36, 16, 96, 12],
  ['chs-fos-dse', [2026], 36, 16, 92, 16],
  // GI Table 1: 36 / 12 / 96 / 16. The app's major is 92, so UE is 20.
  ['chs-fass-gix', [2026], 36, 12, 92, 20],
  // Computing Table 1: 52 / 8 / 76-84 / 16-24.
  ['soc-cs', [2023, 2024, 2025, 2026], 52, 8, 80, 20],
  ['soc-ai', [2025, 2026], 52, 8, 80, 20],
  ['soc-infosec', [2023], 52, 8, 84, 16],
  ['soc-infosec', [2024, 2026], 52, 8, 80, 20],
  // Footnote 1: BT1101, a major course here, replaces Reasoning with Data, so NUSC is 48.
  ['soc-bza', [2023, 2024, 2025, 2026], 48, 8, 80, 24],
  ['soc-is', [2023, 2024], 48, 8, 80, 24],
  ['soc-bais', [2024, 2025, 2026], 48, 8, 80, 24],
  // Engineering AY2022-24 Table 1: 36 / 36 / 60 / 28, with CDE2501 in the 36 common.
  // The app shows the CDE2501-or-NSS line with NUSC, so 40 / 32.
  ['cde-mechanical-engineering', [2023, 2024], 40, 32, 60, 28],
  ['soc-ceg', [2024], 40, 32, 60, 28],
  ['cde-computer-engineering', [2023], 40, 32, 60, 28],
  // Engineering AY2025 Table 1: 40 / 20 / 80 / 20.
  ['cde-mechanical-engineering', [2025, 2026], 40, 20, 80, 20],
  ['cde-rmi', [2025], 40, 20, 80, 20],
  ['soc-ceg', [2026], 40, 20, 80, 20],
  // ISE footnote: IE1111R, a major course, replaces Reasoning with Data (4 less NUSC, 4 more UE).
  // From AY2025/26 the app counts 20 units of ISE's major in the common block (major 60, common 40).
  ['cde-industrial-systems-engineering', [2023, 2024], 36, 32, 60, 32],
  ['cde-industrial-systems-engineering', [2025, 2026], 36, 40, 60, 24],
  // Design AY2022-24 Table 1: 40 / 32 / 60 / 28, with CDE2501 in the 32 common. Shown as 44 / 28.
  ['cde-architecture', [2023, 2024], 44, 28, 60, 28],
  ['cde-industrial-design', [2023], 44, 28, 60, 28],
  ['cde-landscape-architecture', [2024], 44, 28, 60, 28],
  // Design AY2025 Table 1: 44 / 16 / 80 / 20.
  ['cde-architecture', [2025, 2026], 44, 16, 80, 20],
  // Business Table 1: 56 / 24 / 60 / 20. Accountancy 44 / 24 / 68 / 24. Real Estate 44 / 24 / 64 / 28.
  ['biz-bba', [2024, 2025], 56, 24, 60, 20],
  ['biz-finance', [2025], 56, 24, 60, 20],
  ['biz-accountancy', [2024, 2025], 44, 24, 68, 24],
  ['biz-real-estate', [2024, 2025], 44, 24, 64, 28],
  // Music AY2022-24 Table 1: 36 / 36 / 68 / 20. AY2025: 32 / 36 / 68 / 24.
  ['music-bmus', [2023, 2024], 36, 36, 68, 20],
  ['music-violin', [2025, 2026], 32, 36, 68, 24],
];

function split(id: string, year: number) {
  const degree = resolveDegree(data, id, year, true)!;
  const by = { nusc: 0, home: 0, major: 0, ue: 0 };
  for (const r of degree.requirements) {
    const kind = r.id.startsWith('nusc-') ? 'nusc' : r.categories.includes('CORE') ? 'major' : r.categories.includes('UE') ? 'ue' : 'home';
    by[kind] += r.units!;
  }
  return { degree, ...by };
}

describe('NUS College units', () => {
  it.each(rows)('%s %j matches Table 1', (id, years, nusc, home, major, ue) => {
    for (const year of years) {
      const s = split(id, year);
      expect({ year, nusc: s.nusc, home: s.home, major: s.major, ue: s.ue }).toEqual({ year, nusc, home, major, ue });
      expect(nusc + home + major + ue).toBe(s.degree.totalUnits);
    }
  });

  // Law Table 1: 32 NUSC, 92 compulsory and 36-40 electives (160-164). The app counts the law side as one total.
  it.each([2023, 2024, 2025, 2026])('law %i has 32 NUSC and 128 law units', (year) => {
    const s = split('law-llb', year);
    expect([s.nusc, s.major, s.degree.totalUnits]).toEqual([32, 128, 160]);
  });

  it('keeps every covered degree adding up to its total', () => {
    for (const d of data.catalogue.faculties.flatMap((f) => f.degrees))
      for (const year of [2023, 2024, 2025, 2026]) {
        if (nusCollegeOffer(data, d.id, year) !== 'available') continue;
        const degree = resolveDegree(data, d.id, year, true)!;
        expect([d.id, year, degree.requirements.reduce((n, r) => n + r.units!, 0)]).toEqual([d.id, year, degree.totalUnits]);
        expect([d.id, year, degree.requirements.filter((r) => r.units! < 0)]).toEqual([d.id, year, []]);
      }
  });
});

describe('who is offered NUS College', () => {
  it('covers the published intakes only', () => {
    expect(nusCollegeOffer(data, 'soc-cs', 2023)).toBe('available');
    expect(nusCollegeOffer(data, 'biz-bba', 2025)).toBe('available');
    expect(nusCollegeOffer(data, 'biz-bba', 2023)).toBe('unpublished');
    expect(nusCollegeOffer(data, 'biz-bba', 2026)).toBe('unpublished');
    expect(nusCollegeOffer(data, 'chs-fos-bes', 2023)).toBe('unpublished');
  });

  it.each(['medicine-mbbs', 'chs-fass-communications-new-media', 'fass-social-work', 'fos-pharmacy'])('hides it for %s', (id) => {
    const degree = data.catalogue.faculties.flatMap((f) => f.degrees).find((d) => d.id === id);
    expect(degree).toBeDefined();
    expect(nusCollegeOffer(data, id, 2025)).toBeNull();
  });
});

describe('with the option off or uncovered', () => {
  it('resolves every degree exactly as before', () => {
    const before = { ...data, nusCollege: undefined };
    for (const d of data.catalogue.faculties.flatMap((f) => f.degrees))
      for (const year of [2023, 2024, 2025, 2026]) {
        const was = resolveDegree(before, d.id, year);
        expect(resolveDegree(data, d.id, year)).toEqual(was);
        if (nusCollegeOffer(data, d.id, year) !== 'available') expect(resolveDegree(data, d.id, year, true)).toEqual(was);
      }
  });
});

const answers = (degreeId: string, matricYear: number): SetupAnswers => ({
  matricYear,
  degreeId,
  combination: { ...emptyCombination(), nusCollege: true },
  currentSem: 'Y1S1',
  exchangeSems: [],
  internships: [],
  history: [],
  prefer: [],
});

/** The plan with every NUSC requirement filled by real courses, each tagged as the app would suggest. */
function student(degreeId: string, matricYear: number, codes: [string, number?][]) {
  const degree = resolveDegree(data, degreeId, matricYear, true)!;
  const plan = emptyPlan({ id: 'p', name: 'P', matricYear, degreeId, currentSem: 'Y4S2' });
  plan.combination = { ...emptyCombination(), nusCollege: true };
  plan.modules = codes.map(([code, units = 4], i) => newModule({ id: `m${i}`, code, units, sem: 'Y1S1', category: suggestedCategoryForDegree(data, degree, code) }));
  return requirementProgress(data, plan)!;
}

const six: [string][] = [['NHS2001'], ['NHS2002'], ['NST2001'], ['NST2002'], ['NHT2201'], ['NEX3001']];
const three: [string][] = [['NHS2001'], ['NST2001'], ['NHT2201']];
const core: [string][] = [['NTW2001'], ['GEA1000N'], ['NSW2001'], ['NGN2001'], ['NSS2001']];

describe('a NUS College student’s courses', () => {
  it.each([
    ['chs-fass-economics', 2025, [...core, ['NPS2001'], ...six, ['NEP3001A', 8], ['HS1501'], ['HSA1000'], ['DTK1234']]],
    ['soc-cs', 2025, [...core, ...six, ['NEP3001A', 8], ['CS1101S'], ['IS1108']]],
    ['soc-bza', 2024, [['NTW2001'], ['NSW2001'], ['NGN2001'], ['NGT2001'], ['NSS2001'], ...six, ['NEP3001A'], ['BT1101'], ['CS1010S'], ['IS1108']]],
    ['cde-mechanical-engineering', 2025, [...core.slice(0, 4), ['CDE2501'], ...three, ['NEP3001A', 8], ['CS1010E'], ['CDE2212'], ['DTK1234'], ['EG1311'], ['PF1101A']]],
    ['biz-bba', 2025, [...core, ['NPS2001'], ...six, ['NEP3001A', 8], ['BSP1702'], ['BSP1703'], ['DAO1704'], ['RE1707', 2], ['MNO2707', 2], ['FSP4003', 8]]],
  ] as [string, number, [string, number?][]][])('completes the requirements for %s %i', (id, year, codes) => {
    const r = student(id, year, codes);
    const nusc = r.units.filter((u) => u.id.startsWith('nusc-'));
    expect(nusc.length).toBeGreaterThan(0);
    for (const u of nusc) expect([u.id, u.done + u.planned >= u.target, u.issues]).toEqual([u.id, true, []]);
    if (id === 'biz-bba' || id === 'soc-cs') for (const u of r.units.filter((x) => x.id === 'common' || x.id === 'GE-DL' || x.id === 'ethics')) expect(u.done).toBe(u.target);
  });

  it('asks for both HSS and ST among the Making Connections courses', () => {
    const r = student('soc-cs', 2025, [['NHS2001'], ['NHS2002'], ['NHT2201'], ['NHT2202'], ['NEX3001'], ['NEX3002']]);
    expect(r.units.find((u) => u.id === 'nusc-mc')!.issues.length).toBeGreaterThan(0);
  });
});

describe('Cultures & Connections from AY2025/26', () => {
  const line = (code: string) => {
    const r = student('soc-cs', 2025, [[code]]);
    return { line: r.compulsory.find((g) => g.name.startsWith('Cultures'))!, r };
  };

  it('is cleared by a listed NHS course, which counts as Making Connections', () => {
    const { line: g, r } = line('NHS2053');
    expect(g).toMatchObject({ status: 'done', matched: ['NHS2053'] });
    expect(r.units.find((u) => u.id === 'nusc-mc')!.done).toBe(4);
  });

  it('is cleared by a GEC course, which counts as an unrestricted elective', () => {
    const { line: g, r } = line('GEC1015');
    expect(g).toMatchObject({ status: 'done', matched: ['GEC1015'] });
    expect(r.units.find((u) => u.id === 'ue')!.done).toBe(4);
  });

  it('is not cleared by another NHS course, and is not asked of earlier cohorts', () => {
    expect(line('NHS2001').line.status).toBe('missing');
    expect(resolveDegree(data, 'soc-cs', 2024, true)!.requiredCourses.some((g) => g.id === 'nusc-cc')).toBe(false);
  });
});

describe('the drafted plan', () => {
  it.each([
    ['chs-fass-economics', 2025],
    ['soc-cs', 2024],
    ['biz-bba', 2025],
    ['cde-architecture', 2025],
    ['law-llb', 2025],
    ['music-bmus', 2023],
  ])('has NUSC spaces and no home GE left over for %s %i', (id, year) => {
    const a = answers(id, year);
    const draft = buildDraftPlan(data, a)!;
    expect(draft.slots.some((s) => s.category.startsWith('NUSC-'))).toBe(true);
    expect([...draft.slots, ...draft.modules].filter((x) => /^GE-(CC|CE|SS|CN)$/.test(x.category))).toEqual([]);
    for (const code of ['HSH1000', 'HSS1000', 'ES2660', 'ES2002', 'ES2631', 'GEA1000', 'NHS2053']) expect(draft.modules.map((m) => m.code)).not.toContain(code);
    let n = 0;
    const content = draftToPlanContent(data, a, draft, () => `id${n++}`);
    expect([...content.modules, ...content.slots].reduce((sum, x) => sum + x.units, 0)).toBeLessThanOrEqual(164);
  });
});
