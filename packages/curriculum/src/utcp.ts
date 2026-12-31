import { refileCurriculum } from './switch-nus-college';
import { earnsNothing, isDone, buildSemesters, type Plan, type PlanCombination } from '@plannerpromax/domain';
import type { ResolvedDegree } from './resolve';
import type { CurriculumData, Requirement, RequiredGroup } from './types';

export const RC_NAMES = { tembusu: 'Tembusu College', rc4: 'Residential College 4', capt: 'College of Alice & Peter Tan', acacia: 'Acacia College' } as const;
export type ResidentialCollege = keyof typeof RC_NAMES;
export const UTCP_SOURCE = 'https://www.nus.edu.sg/nusbulletin/ay202627/programmes/residential-college-programmes/university-town-college-programme/';
const DIGITS = { tembusu: '1', capt: '4', rc4: '7', acacia: '8' } as const;
const CHS_FAMILIES = ['chs', 'cnm', 'ppe', 'dse', 'bes'];
const FOUR_GE = ['GE-CC', 'GE-CE', 'GE-SS', 'GE-CN'];

/** residence alone never grants a full-programme exemption */
export function utcpAvailable(degree: Pick<ResolvedDegree, 'family' | 'requestedCohort' | 'programmeId'>, college: ResidentialCollege): boolean {
  if (degree.requestedCohort < (college === 'acacia' ? 2025 : 2023)) return false;
  return (
    ['soc', ...CHS_FAMILIES, 'cde', 'business', 'business-accountancy', 'business-real-estate'].includes(degree.family) &&
    !/architecture|industrial-design|landscape/.test(degree.programmeId)
  );
}

export function utcpCourseCategory(college: ResidentialCollege, code: string): string | null {
  const d = DIGITS[college];
  if (new RegExp(`^UTC1${d}\\d{2}[A-Z]*$`).test(code)) return 'UTCP-JS';
  if (/^UTW1001[A-Z]+$/.test(code)) return 'UTCP-IE';
  if (new RegExp(`^UTS2${d}\\d{2}[A-Z]*$`).test(code)) return 'UTCP-SG';
  if (new RegExp(`^UTC2${d}\\d{2}[A-Z]*$`).test(code) && !/^UTC285[12]$/.test(code)) return 'UTCP-SS';
  return null;
}

export interface UtcpTrack {
  college: ResidentialCollege;
  engagement: boolean;
  acaciaApc: boolean;
}

/** replace only the published home requirements; all credit still contributes once to the degree total */
export function applyUtcp(data: CurriculumData, degree: ResolvedDegree, combination: PlanCombination | null): ResolvedDegree {
  const college = combination?.residentialCollege;
  if (!college || !combination.utcp || combination.nusCollege || combination.secondDegree || !utcpAvailable(degree, college)) return degree;
  const next = structuredClone(degree);
  const year = degree.requestedCohort;
  const groupDrop = (g: RequiredGroup) => {
    if (CHS_FAMILIES.includes(degree.family))
      return g.name === 'Writing' || /Interdisciplinary courses/i.test(g.name) || g.codes.some((c) => ['FAS1101', 'SP1541', 'SP1541X'].includes(c));
    if (degree.family === 'cde') return g.codes.includes('ES2631') || g.codes.includes('CDE2501') || (college === 'rc4' && g.codes.includes('IE2141'));
    if (degree.family === 'soc') return year >= 2026 && g.codes.includes('ES2660');
    return false;
  };
  const removedGroups = next.requiredCourses.filter(groupDrop);
  next.requiredCourses = next.requiredCourses.filter(
    (g) => !groupDrop(g) && (!FOUR_GE.includes(g.category ?? '') || (degree.family === 'soc' && year < 2026 && g.codes.includes('ES2660'))),
  );
  // older computing cohorts retain the faculty writing course as an additional degree course
  if (degree.family === 'soc' && year < 2026) {
    for (const g of next.requiredCourses) if (g.codes.includes('ES2660')) g.category = 'UE';
  }
  let commonDrop = CHS_FAMILIES.includes(degree.family)
    ? removedGroups.filter((g) => g.category === 'COMMON').reduce((n, g) => n + (g.units ?? 4), 0)
    : degree.family.startsWith('business') && year === 2023
      ? 16
      : 0;
  if (CHS_FAMILIES.includes(degree.family) && !degree.requirements.some((r) => r.categories.includes('GE-CN'))) commonDrop += 4;
  if (degree.family === 'ppe') commonDrop += 4; // PPE's Singapore Studies maps to UTCP; its social-science waiver is already present
  // in CDE's aggregate common block, CC/CN and (before 2025) SS are embedded targets
  if (degree.family === 'cde') commonDrop = (year < 2025 ? 16 : 8) + (college === 'rc4' && removedGroups.some((g) => g.codes.includes('IE2141')) ? 4 : 0);
  next.requirements = next.requirements
    .filter((r) => !r.categories.some((c) => FOUR_GE.includes(c)))
    .map((r) => (r.categories.includes('COMMON') ? { ...r, units: Math.max(0, (r.units ?? 0) - commonDrop) } : r));
  const codes = [...new Set(Object.values(data.courses ?? {}).flatMap((c) => Object.keys(c)))];
  const lists = ['UTCP-JS', 'UTCP-IE', 'UTCP-SS', 'UTCP-SG'].map((category) => ({ category, codes: codes.filter((c) => utcpCourseCategory(college, c) === category) }));
  const req = (id: string, name: string, units: number, categories: string[]): Requirement => ({
    id,
    name,
    units,
    categories,
    codes: [],
    lists: lists.filter((l) => categories.includes(l.category)),
  });
  const added: Requirement[] = [
    req('utcp-js', 'UTCP · Junior Seminar', 4, ['UTCP-JS']),
    req('utcp-ie', 'UTCP · Ideas & Exposition', 4, ['UTCP-IE']),
    { ...req('utcp-seniors', 'UTCP · Senior Seminars (including Singapore Studies)', 8, ['UTCP-SS', 'UTCP-SG']), constraints: [{ categories: ['UTCP-SG'], minCount: 1 }] },
  ];
  for (const l of lists)
    next.categories[l.category] = {
      'UTCP-JS': 'UTCP · Junior Seminar',
      'UTCP-IE': 'UTCP · Ideas & Exposition',
      'UTCP-SS': 'UTCP · Senior Seminar',
      'UTCP-SG': 'UTCP · Singapore Studies Senior Seminar',
    }[l.category]!;
  for (const c of FOUR_GE) delete next.categories[c];
  // Acacia's fifth course replaces DL, with programming retained through an approved alternative
  if (college === 'acacia' && !combination.utcpAcaciaApc) {
    for (const g of next.requiredCourses) {
      const programming = g.name !== 'Digital Literacy' && g.codes.some((c) => /^CS1010(?!R)|^CS1101S$/.test(c));
      const digital = g.name === 'Digital Literacy' || g.category === 'GE-DL' || programming;
      if (digital) {
        g.codes = ['UTC2851', ...(!programming && !/fos|dse|dsa|gix/.test(degree.programmeId) ? ['UTC2852'] : [])];
        g.category = 'UTCP-DL';
      }
    }
    added.push({
      ...req('utcp-digital', 'UTCP · Acacia Digital Literacy (fifth course)', 4, ['UTCP-DL']),
      lists: [{ category: 'UTCP-DL', codes: next.requiredCourses.some((g) => g.category === 'UTCP-DL' && !g.codes.includes('UTC2852')) ? ['UTC2851'] : ['UTC2851', 'UTC2852'] }],
    });
    next.categories['UTCP-DL'] = 'UTCP · Acacia Digital Literacy';
    const dl = next.requirements.find((r) => r.categories.includes('GE-DL'));
    if (dl) {
      next.requirements = next.requirements.filter((r) => r !== dl);
      delete next.categories['GE-DL'];
    } else if (CHS_FAMILIES.includes(degree.family)) {
      const common = next.requirements.find((r) => r.categories.includes('COMMON'));
      if (common) common.units = Math.max(0, (common.units ?? 0) - 4);
    } else if (degree.family === 'cde') {
      const common = next.requirements.find((r) => r.categories.includes('COMMON'));
      if (common) common.units = Math.max(0, (common.units ?? 0) - 4);
    }
  }
  next.requirements.push(...added);
  // preserve the degree total even where an XDP already waived some of the replaced CHS courses
  const ue = next.requirements.find((r) => r.categories.includes('UE'));
  if (ue) ue.units = (ue.units ?? 0) + (degree.requirements.reduce((n, r) => n + (r.units ?? 0), 0) - next.requirements.reduce((n, r) => n + (r.units ?? 0), 0));
  next.utcp = { college, engagement: !!combination.utcpEngagement, acaciaApc: !!combination.utcpAcaciaApc };
  next.sources.push([`${RC_NAMES[college]} UTCP`, UTCP_SOURCE]);
  next.manualChecks = next.manualChecks.filter((m) => !/^Residential college|UTCP/i.test(m.name) && !(college === 'rc4' && year < 2025 && /IE2141/.test(m.detail)));
  if (college === 'capt' || college === 'tembusu' || college === 'acacia')
    next.manualChecks.push({
      name: 'UTCP community engagement',
      detail:
        college === 'capt'
          ? 'Complete CAPT’s co-curricular Community Engagement programme and confirm it in Settings.'
          : 'Read a Senior Seminar fulfilling the college’s Communities & Engagement requirement and confirm it in Settings.',
      source: UTCP_SOURCE,
    });
  if (degree.family === 'soc' && year < 2026)
    next.manualChecks.push({
      name: 'Earlier SoC writing requirement',
      detail: 'ES2660 is retained for this intake. The published one-UTW exemption begins in AY2026/27; request faculty review for an individual older-cohort substitution.',
      source: UTCP_SOURCE,
    });
  return next;
}

/** exact courses, passing results and college-specific engagement are all needed to clear the block */
export function utcpProgress(data: CurriculumData, degree: ResolvedDegree, plan: Plan): { name: string; detail: string; status: 'done' | 'planned' | 'missing' }[] {
  if (!degree.utcp) return [];
  const { college, engagement, acaciaApc } = degree.utcp;
  const semesters = buildSemesters(plan.matricYear, plan.durationYears);
  const mods = [...new Map(plan.modules.filter((m) => !earnsNothing(m)).map((m) => [m.code, m])).values()];
  const evaluate = (done: boolean) => {
    const have = mods.filter((m) => m.units >= 4 && (!done || isDone(m, plan, semesters)));
    const count = (cat: string) =>
      have.filter((m) => utcpCourseCategory(college, m.code) === cat && degree.requirements.some((r) => r.lists?.some((l) => l.codes.includes(m.code)))).length;
    const dataGroups = degree.requiredCourses.filter((g) => /Data Literacy|Quantitative Reasoning with Data/.test(g.name));
    const dlGroups = degree.requiredCourses.filter((g) => /Digital Literacy|Programming Methodology/.test(g.name));
    const dataCodes = new Set([
      ...dataGroups.flatMap((g) => g.codes),
      ...(data.guidance.overlaps ?? []).filter((o) => o.families.includes(degree.family) && o.pillar === 'Data Literacy').flatMap((o) => o.codes),
    ]);
    const dlCodes = new Set([
      ...dlGroups.flatMap((g) => g.codes),
      ...(data.guidance.overlaps ?? []).filter((o) => o.families.includes(degree.family) && o.pillar === 'Digital Literacy').flatMap((o) => o.codes),
    ]);
    const digital =
      college === 'acacia' && !acaciaApc
        ? have.some((m) => degree.requirements.find((r) => r.id === 'utcp-digital')?.lists?.some((l) => l.codes.includes(m.code)))
        : have.some(
            (m) =>
              dataCodes.has(m.code) ||
              (!dataGroups.length && !!degree.categories['GE-DA'] && /^GEA\d/.test(m.code)) ||
              (!acaciaApc &&
                (dlCodes.has(m.code) ||
                  (!dlGroups.length && !!degree.categories['GE-DL'] && /^GEI\d/.test(m.code)) ||
                  degree.requiredCourses.some((g) => g.codes.includes(m.code) && /^DAO1704X?$/.test(m.code)))),
          );
    return {
      js: count('UTCP-JS') >= 1,
      ie: count('UTCP-IE') >= 1,
      seniors: count('UTCP-SS') + count('UTCP-SG') >= 2 && count('UTCP-SG') >= 1,
      digital,
      engagement: college === 'rc4' || engagement,
    };
  };
  const done = evaluate(true),
    planned = evaluate(false);
  return [
    {
      name: `${RC_NAMES[college]} · UTCP completion`,
      detail:
        'One Junior Seminar, one Ideas & Exposition course, two distinct Senior Seminars including Singapore Studies, the fifth Data/Digital Literacy course, and the college’s engagement requirement.',
      status: Object.values(done).every(Boolean) ? 'done' : Object.values(planned).every(Boolean) ? 'planned' : 'missing',
    },
    ...Object.entries(done)
      .filter(([, v]) => !v)
      .map(([key]) => ({
        name: `UTCP · ${key === 'digital' ? 'Fifth Data/Digital Literacy course' : key === 'engagement' ? 'Community engagement confirmation' : key === 'seniors' ? 'Two seniors including Singapore Studies' : key === 'js' ? 'Junior Seminar' : 'Ideas & Exposition'}`,
        detail: 'Still needed for the full UTCP block.',
        status: 'missing' as const,
      })),
  ];
}

/** changing membership is undoable at the persistence layer; results and semesters are retained */
export function switchUtcp(data: CurriculumData, plan: Plan, college: ResidentialCollege | undefined, full: boolean, newId: () => string): Plan {
  const next = structuredClone(plan);
  next.combination = { secondDegree: null, secondMajors: [], minors: [], totalUnits: null, ...next.combination };
  if (college) {
    next.combination.residentialCollege = college;
    next.combination.utcp = full;
    delete next.combination.nusCollege;
  } else {
    delete next.combination.residentialCollege;
    delete next.combination.utcp;
  }
  if (college !== plan.combination?.residentialCollege || full !== plan.combination?.utcp) {
    delete next.combination.utcpEngagement;
    delete next.combination.utcpAcaciaApc;
  }
  // Living in a college without its programme changes no requirement, so courses and spaces stay as they are.
  if (!full && !plan.combination?.utcp && !plan.combination?.nusCollege) return next;
  return refileCurriculum(data, plan, next, newId);
}
