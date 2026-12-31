import type { PlanCombination } from '@plannerpromax/domain';
import { applyUtcp, type UtcpTrack } from './utcp';
import { residentialPillarCategory } from './residential-college';
import { applyNusCollege, nusCollegeAdmits, nusCollegeTrack } from './nus-college';
import { curriculumWarnings } from './planning-warnings';
import type {
  AdditionalProgramme,
  Basket,
  CourseBundleVersion,
  CourseList,
  CurriculumData,
  DegreeListing,
  FrameworkConfig,
  MajorRules,
  ManualCheck,
  RequiredGroup,
  Source,
} from './types';

/** Picks the newest version that applies to a cohort: the latest `fromYear` not after it. */
export function versionFor<T extends { fromYear: number }>(versions: readonly T[] | undefined, year: number): T | undefined {
  return [...(versions ?? [])].filter((v) => v.fromYear <= year).sort((a, b) => b.fromYear - a.fromYear)[0];
}

export interface ProgrammeListing extends DegreeListing {
  facultyId: string;
  facultyName: string;
}

export function programmeById(data: CurriculumData, id: string): ProgrammeListing | undefined {
  for (const f of data.catalogue.faculties) {
    const d = f.degrees.find((x) => x.id === id);
    if (d) return { ...d, facultyId: f.id, facultyName: f.name };
  }
  return undefined;
}

export function programmeAvailable(d: { startYear?: number; endYear?: number }, year: number): boolean {
  return year >= (d.startYear ?? 2024) && (d.endYear === undefined || year <= d.endYear);
}

/** The id course research is filed under; aliases such as CHS entries point at their home programme. */
export function canonicalDegree(data: CurriculumData, id: string): string {
  return programmeById(data, id)?.courseProgrammeId ?? id;
}

export interface DegreeOption {
  id: string;
  name: string;
}

/** Degrees a faculty offers to a cohort, with the name that cohort's version uses. */
export function degreeOptions(data: CurriculumData, facultyId: string, year: number): DegreeOption[] {
  const faculty = data.catalogue.faculties.find((f) => f.id === facultyId);
  return (faculty?.degrees ?? [])
    .filter((d) => programmeAvailable(d, year))
    .map((d) => ({
      id: d.id,
      name:
        [...(d.versions ?? [])]
          .filter((v) => v.fromYear <= year)
          .sort((a, b) => b.fromYear - a.fromYear)
          .find((v) => v.name)?.name ?? d.name,
    }));
}

export interface ResolvedDegree extends FrameworkConfig {
  utcp?: UtcpTrack;
  programmeId: string;
  programmeName: string;
  facultyId: string;
  facultyName: string;
  family: string;
  durationYears: number;
  requestedCohort: number;
  sourceCohort: number;
  /** "published" when the faculty framework was verified for this cohort, otherwise a dated baseline. */
  cohortStatus: 'published' | 'baseline';
  requiredCourses: (RequiredGroup & { source?: string })[];
  /** Researched major-elective lists. Empty when only the compulsory courses are researched, or when the major has none. */
  majorElectives: CourseList[];
  /** True when the research covers electives; with an empty list it means the major has none (all compulsory). */
  majorElectivesKnown: boolean;
  /** Level minimums and caps across the major, where research gives them. */
  majorRules?: MajorRules;
  manualChecks: ManualCheck[];
  courseCoverage: 'researched' | 'unavailable';
  courseCohortVerified: boolean;
  notes: string[];
}

interface BundleResult {
  required: RequiredGroup[];
  electives: NonNullable<CourseBundleVersion['electives']>;
  /** True when research says what the electives are, even if the answer is "none". */
  electivesKnown: boolean;
  majorRules?: MajorRules;
  manual: ManualCheck[];
  sources: Source[];
  notes: string[];
  prerequisites: Record<string, unknown>;
  verified: boolean;
  found: boolean;
}

// Data Literacy, Digital Literacy and AI pillars are replaced when a programme prescribes a specific course for them.
const PILLAR_FOR_CODE: Record<string, string> = {
  DSA1101: 'Data Literacy',
  ST1131: 'Data Literacy',
  DSE1101: 'Data Literacy',
  CS1010S: 'Digital Literacy',
  CS1101S: 'Digital Literacy',
  CS2109HS: 'Artificial Intelligence',
};

/** Composes a programme's compulsory course list for a cohort, following `includes` to shared bundles. */
export function courseBundle(data: CurriculumData, id: string, year: number, seen = new Set<string>()): BundleResult {
  if (seen.has(id)) return { required: [], electives: [], electivesKnown: false, manual: [], sources: [], notes: [], prerequisites: {}, verified: true, found: false };
  seen.add(id);
  const versions = data.courseBundles.filter((b) => b.programmeId === id).flatMap((b) => b.versions);
  const v: CourseBundleVersion | undefined = versionFor(versions, year);
  if (!v) {
    return {
      required: [],
      electives: [],
      electivesKnown: false,
      manual: [{ name: 'Course research unavailable', detail: 'No verified compulsory-course list for this programme/cohort. Check the official curriculum.' }],
      sources: [],
      notes: [],
      prerequisites: {},
      verified: false,
      found: false,
    };
  }
  const parents = (v.includes ?? []).map((p) => courseBundle(data, p, year, seen));
  const prescribed = (v.required ?? []).filter((r) => r.category === 'COMMON');
  const fixedPillars = new Set(prescribed.flatMap((r) => r.codes.map((c) => PILLAR_FOR_CODE[c]).filter((x): x is string => !!x)));
  const inherited = parents
    .flatMap((x) => x.required)
    .filter((r) => !fixedPillars.has(r.name) && !prescribed.some((p) => (p.choose ?? 1) === (r.choose ?? 1) && p.codes.every((c) => r.codes.includes(c))));
  return {
    prerequisites: Object.assign({}, ...parents.map((x) => x.prerequisites), v.prerequisites ?? {}),
    required: [...inherited, ...(v.required ?? [])].map((r) => ({ ...r, source: r.source ?? v.sources?.[0]?.[1] })),
    // A programme's own elective list replaces what it inherits.
    electives: v.electives ?? parents.flatMap((x) => x.electives),
    electivesKnown: v.electives !== undefined || parents.some((x) => x.electivesKnown),
    ...((v.majorRules ?? parents.find((x) => x.majorRules)?.majorRules) ? { majorRules: v.majorRules ?? parents.find((x) => x.majorRules)!.majorRules } : {}),
    manual: [...parents.flatMap((x) => x.manual), ...(v.manual ?? [])],
    sources: [...parents.flatMap((x) => x.sources), ...(v.sources ?? [])],
    notes: [...parents.flatMap((x) => x.notes), ...(v.notes ?? [])],
    verified: (v.verifiedCohorts ?? []).includes(year) && parents.every((x) => x.verified),
    found: true,
  };
}

const clone = <T>(x: T): T => structuredClone(x);

/** Resolves a catalogue degree for a matriculation cohort: faculty framework, programme overrides and course research. */
/**
 * Where internship credit counts. Degrees with an industry experience route (BAIS, IS, BZA) take it
 * inside their programme requirements; elsewhere it is an unrestricted elective (null).
 */
/** Where a major elective is counted: programme electives when the degree tracks them apart, else the major's core. */
export function electiveCategoryOf(categories: Record<string, string>): string {
  return categories.PE ? 'PE' : categories.CORE ? 'CORE' : 'UE';
}

export function industryCategory(degree: ResolvedDegree): string | null {
  if (!degree.manualChecks.some((m) => /industry/i.test(m.name))) return null;
  return degree.requirements.find((r) => r.categories.includes('CORE'))?.categories[0] ?? null;
}

export function resolveDegree(data: CurriculumData, id: string, year: number, choice: boolean | PlanCombination | null = false): ResolvedDegree | null {
  const p = programmeById(data, id);
  if (!p || !programmeAvailable(p, year)) return null;
  const base = versionFor(data.frameworks[p.family], year);
  if (!base) return null;
  const c = clone(base.config) as FrameworkConfig & Partial<ResolvedDegree>;
  c.id = id;
  c.facultyId = p.facultyId;
  c.facultyName = p.facultyName;
  c.programmeId = id;
  c.programmeName = p.name;
  c.family = p.family;
  c.durationYears = Math.max(p.durationYears ?? p.years ?? 4, c.durationYears ?? 4);
  const programmeVersion = versionFor(p.versions, year);
  if (programmeVersion?.overrides) Object.assign(c, clone(programmeVersion.overrides));
  c.name = `${programmeVersion?.name ?? p.name} · AY${year}/${String(year + 1).slice(2)}`;
  c.requestedCohort = year;
  c.sourceCohort = Math.max(base.referenceYear ?? base.fromYear, ...(base.verifiedCohorts ?? []));
  c.cohortStatus = (base.verifiedCohorts ?? []).includes(year) ? 'published' : 'baseline';
  c.notes = [...(c.notes ?? []), ...(p.notes ?? [])];
  c.sources = [...(c.sources ?? [])];
  if (p.source && !c.sources.some((s) => s[1] === p.source)) c.sources.push(['Degree programme', p.source]);
  const courses = courseBundle(data, p.courseProgrammeId ?? id, year);
  c.requiredCourses = [...new Map(courses.required.map((r) => [`${[...r.codes].sort().join('|')}:${r.choose ?? 1}`, r])).values()];
  const electiveCategory = electiveCategoryOf(c.categories);
  c.majorElectivesKnown = courses.electivesKnown;
  if (courses.majorRules) c.majorRules = courses.majorRules;
  c.majorElectives = courses.electives.map((l) => ({ ...l, codes: l.codes ?? [], category: l.category ?? electiveCategory }));
  c.prereq = { ...(c.prereq ?? {}), ...courses.prerequisites };
  c.manualChecks = courses.manual;
  c.courseCoverage = courses.found ? 'researched' : 'unavailable';
  c.courseCohortVerified = courses.verified;
  c.sources = [...new Map([...c.sources, ...courses.sources].map((s) => [s[1], s])).values()];
  c.notes.push(...courses.notes);
  const nusCollege = typeof choice === 'boolean' ? choice : choice?.nusCollege;
  const track = nusCollege ? nusCollegeTrack(data, p.family, p.courseProgrammeId ?? id, year) : null;
  return track ? applyNusCollege(data, c as ResolvedDegree, track) : applyUtcp(data, c as ResolvedDegree, typeof choice === 'object' ? choice : null);
}

/** Whether "NUS College student" can be chosen: 'unpublished' when the degree is covered for other intakes only, null when not at all. */
export function nusCollegeOffer(data: CurriculumData, id: string, year: number): 'available' | 'unpublished' | null {
  const p = programmeById(data, id);
  const programme = p?.courseProgrammeId ?? id;
  if (!p || !programmeAvailable(p, year) || !nusCollegeAdmits(data, p.family, programme)) return null;
  return nusCollegeTrack(data, p.family, programme, year) ? 'available' : 'unpublished';
}

/** How far the app's rules for a programme have been checked against NUS's published curriculum for this intake. */
export interface CheckStatus {
  checked: boolean;
  /** What is not checked yet, one short line each. */
  gaps: string[];
}

export function degreeCheck(d: ResolvedDegree): CheckStatus {
  const gaps = [
    ...curriculumWarnings(d.programmeId, d.requestedCohort).map(() => 'Course-unit discrepancy needs faculty confirmation'),
    d.cohortStatus !== 'published' && `Using AY${d.sourceCohort}/${String(d.sourceCohort + 1).slice(2)} rules`,
    // Honours, approval and substitution rules are never fully coded: those go under "Check yourself", not here.
    d.courseCoverage === 'unavailable' ? 'No course list on file' : !d.courseCohortVerified && 'Courses not checked for your intake',
  ].filter((x): x is string => !!x);
  return { checked: gaps.length === 0, gaps };
}

export function partCheck(p: Pick<ProgrammePart, 'coverage' | 'verified'>): CheckStatus {
  const gaps = [p.coverage === 'unresearched' ? 'No course list on file' : !p.verified && 'Not checked for your intake'].filter((x): x is string => !!x);
  return { checked: gaps.length === 0, gaps };
}

/* ----- Second degrees, second majors and minors ----- */

export type AdditionalKind = 'major' | 'minor' | 'specialisation';

export interface Combination {
  residentialCollege?: PlanCombination['residentialCollege'];
  utcp?: boolean;
  utcpEngagement?: boolean;
  utcpAcaciaApc?: boolean;
  secondDegree: string | null;
  secondMajors: string[];
  minors: string[];
  /** Older plans have none stored. */
  specialisations?: string[];
  totalUnits: number | null;
}

export function emptyCombination(): Combination {
  return { secondDegree: null, secondMajors: [], minors: [], specialisations: [], totalUnits: null };
}

function additionalList(data: CurriculumData, kind: AdditionalKind): AdditionalProgramme[] {
  return kind === 'major' ? data.additional.secondMajors : kind === 'minor' ? data.additional.minors : (data.additional.specialisations ?? []);
}

export const ADDITIONAL_LABEL: Record<AdditionalKind, 'Second major' | 'Minor' | 'Specialisation'> = { major: 'Second major', minor: 'Minor', specialisation: 'Specialisation' };

/** A programme's name, or its id when it is no longer offered. */
export function additionalName(data: CurriculumData, kind: AdditionalKind, id: string): string {
  return additionalList(data, kind).find((p) => p.id === id)?.name ?? id;
}

export function additionalAvailable(entry: { startYear?: number; endYear?: number }, year: number): boolean {
  return year >= (entry.startYear ?? 2000) && (entry.endYear === undefined || year <= entry.endYear);
}

/**
 * Add-ons open to a cohort. A second major that is already the student's degree is left out, as is one NUS closes to it,
 * and a specialisation is offered only to students of a degree that has it.
 */
export function additionalOptions(data: CurriculumData, kind: AdditionalKind, year: number, primaryDegree?: string | null): AdditionalProgramme[] {
  const primary = primaryDegree ? canonicalDegree(data, primaryDegree) : null;
  const ofPrimary = (p: AdditionalProgramme) => !!primary && (p.primaryProgrammeIds ?? []).some((id) => canonicalDegree(data, id) === primary);
  const closed = (p: AdditionalProgramme) => !!primary && (p.excludedPrimaryIds ?? []).some((id) => canonicalDegree(data, id) === primary);
  return additionalList(data, kind).filter((p) => additionalAvailable(p, year) && !closed(p) && (kind === 'specialisation' ? ofPrimary(p) : !(kind === 'major' && ofPrimary(p))));
}

export interface ProgrammePart {
  key: string;
  id: string;
  type: 'degree' | AdditionalKind;
  kind: 'Second degree' | 'Second major' | 'Minor' | 'Specialisation';
  name: string;
  units: number | null;
  required: RequiredGroup[];
  baskets: Basket[];
  coverage: string;
  verified: boolean;
  /** Specialisations only: where their units count. */
  countsIn?: 'major' | 'ue';
  notes: string[];
  sources: Source[];
}

/** The extra programmes in a combination, each with its own compulsory groups and baskets for the cohort. */
export function additionalParts(data: CurriculumData, combination: Combination, year: number): ProgrammePart[] {
  const parts: ProgrammePart[] = [];
  if (combination.secondDegree) {
    const cfg = resolveDegree(data, combination.secondDegree, year);
    if (cfg) {
      parts.push({
        key: `degree-${combination.secondDegree}`,
        id: combination.secondDegree,
        type: 'degree',
        kind: 'Second degree',
        name: cfg.programmeName,
        units: cfg.totalUnits,
        required: cfg.requiredCourses,
        baskets: [],
        coverage: cfg.courseCoverage,
        verified: cfg.courseCohortVerified,
        notes: ['Single-degree reference curriculum: confirm waivers and substitutions under your approved double-degree programme.', ...cfg.notes],
        sources: cfg.sources,
      });
    }
  }
  for (const [kind, ids] of [
    ['major', combination.secondMajors],
    ['minor', combination.minors],
    ['specialisation', combination.specialisations ?? []],
  ] as const) {
    for (const id of ids) {
      const entry = additionalList(data, kind).find((x) => x.id === id);
      if (!entry) continue;
      const v = versionFor(entry.versions, year);
      parts.push({
        key: `${kind}-${id}`,
        id,
        type: kind,
        kind: ADDITIONAL_LABEL[kind],
        name: entry.name,
        units: v?.units ?? entry.minimumUnits ?? null,
        required: v?.required ?? [],
        baskets: v?.baskets ?? [],
        coverage: v?.coverage ?? 'unresearched',
        verified: (v?.verifiedCohorts ?? []).includes(year),
        ...(v?.countsIn ? { countsIn: v.countsIn } : {}),
        notes: [...(entry.notes ?? []), ...(v?.notes ?? [])],
        sources: [...(v?.sources ?? []), ...(entry.source ? ([['Programme listing', entry.source]] as Source[]) : [])],
      });
    }
  }
  return parts;
}

/* ----- Course metadata and semester guidance ----- */

/** Course metadata from the bundled catalogue, using the newest record not after the given year. */
export function courseInfo(data: CurriculumData, code: string, year: number) {
  const cat = data.courses ?? {};
  const all = Object.keys(cat).map(Number);
  // Newest record up to that year, else the first one after it: the catalogue starts later than the oldest intakes.
  const years = [...all.filter((y) => y <= year).sort((a, b) => b - a), ...all.filter((y) => y > year).sort((a, b) => a - b)];
  for (const y of years) {
    const c = cat[y]?.[code];
    if (c) return { ...c, year: y, dated: y !== year };
  }
  return null;
}

export interface Timing {
  sem: string | null;
  kind: 'official-sample' | 'other-cohort-sample' | 'year-guidance' | 'chs-first-year' | 'none';
  label: string;
  source: string | null;
}

/** Official semester guidance for a compulsory course, when NUS publishes one for the programme and cohort. */
export function officialTiming(data: CurriculumData, degreeId: string, year: number, code: string): Timing {
  const id = canonicalDegree(data, degreeId);
  const entry = data.guidance.schedules.find((x) => x.programmes.includes(id) && x.cohorts.includes(year) && x.semesters[code]);
  if (entry) {
    const kind = entry.kind === 'sample' ? 'official-sample' : entry.kind === 'reference' ? 'other-cohort-sample' : 'year-guidance';
    const label =
      entry.kind === 'sample'
        ? 'Official sample schedule'
        : entry.kind === 'reference'
          ? 'Official sample from another cohort; verify the timing'
          : 'Official year guidance; the semester is a suggestion';
    return { sem: entry.semesters[code] ?? null, kind, label: `${label}. ${entry.note}`, source: entry.source };
  }
  const p = programmeById(data, degreeId);
  const chs = data.guidance.chsFirstYear;
  if (p?.family === 'chs' && id.startsWith('fass-') && chs?.codes.includes(code)) {
    return { sem: ['HSA1000', 'HSS1000'].includes(code) ? 'Y1S1' : 'Y1S2', kind: 'chs-first-year', label: chs.note, source: chs.source };
  }
  return { sem: null, kind: 'none', label: 'No official semester for this course and cohort.', source: null };
}

/** The category a compulsory course counts towards in the primary degree, including approved GE overlaps. */
/** GE course code prefixes and the pillar each clears. */
const GE_PILLAR_PREFIX: readonly [string, string][] = [
  ['GEA', 'Data Literacy'],
  ['GEI', 'Digital Literacy'],
  ['GEX', 'Critique & Expression'],
  ['GEC', 'Cultures & Connections'],
  ['GES', 'Singapore Studies'],
  ['GEN', 'Communities & Engagement'],
];

/** The General Education pillar a course clears for this degree, if any: a GE course, or a recognised substitute such as CS1010A. */
export function pillarFor(data: CurriculumData, degree: ResolvedDegree, code: string): string | null {
  const overlap = data.guidance.overlaps?.find((x) => x.families.includes(degree.family) && x.codes.includes(code));
  if (overlap?.pillar) return overlap.pillar;
  const residential = residentialPillarCategory(degree, code);
  if (residential)
    return { 'GE-CC': 'Cultures & Connections', 'GE-CN': 'Communities & Engagement', 'GE-CE': 'Critique & Expression', 'GE-SS': 'Singapore Studies' }[residential] ?? null;
  const pillar = GE_PILLAR_PREFIX.find(([p]) => code.startsWith(p))?.[1] ?? null;
  // Law, Medicine, Dentistry and part-time degrees have no GE pillars, so a GE course clears nothing there.
  return pillar && hasPillar(degree, pillar) ? pillar : null;
}

/** The pillar a common-curriculum course the degree names (ES2660 for Critique & Expression) stands for, once another course the student has clears it (GEX1000). */
export function pillarClearedElsewhere(data: CurriculumData, degree: ResolvedDegree, group: RequiredGroup, have: ReadonlySet<string>): string | null {
  if (group.category !== 'COMMON' || group.codes.some((c) => have.has(c))) return null;
  const pillars = new Set(group.codes.map((c) => pillarFor(data, degree, c)));
  const [pillar] = pillars;
  if (pillars.size !== 1 || !pillar) return null;
  return [...have].some((c) => pillarFor(data, degree, c) === pillar) ? pillar : null;
}

/** A required course that needs one of this group's courses first (CS2040 needs a CS1010 course), or null. */
export function neededBy(data: CurriculumData, degree: ResolvedDegree, group: RequiredGroup, year: number): string | null {
  for (const g of degree.requiredCourses) {
    if (g === group) continue;
    const by = g.codes.find((c) => group.codes.some((x) => JSON.stringify(courseInfo(data, c, year)?.prereqTree ?? '').includes(`"${x}`)));
    if (by) return by;
  }
  return null;
}

/** Whether a named pillar course is no longer needed: another course clears the pillar and no required course needs it first. */
export function pillarCoveredElsewhere(data: CurriculumData, degree: ResolvedDegree, group: RequiredGroup, have: ReadonlySet<string>, year: number): boolean {
  return pillarClearedElsewhere(data, degree, group, have) !== null && neededBy(data, degree, group, year) === null;
}

/** Whether the degree asks for this GE pillar, as its own category or a named compulsory group. */
function hasPillar(degree: ResolvedDegree, pillar: string): boolean {
  return Object.values(degree.categories).some((c) => c.includes(pillar)) || degree.requiredCourses.some((r) => r.name.includes(pillar));
}

export function requiredCategory(data: CurriculumData, degree: ResolvedDegree, code: string, group?: RequiredGroup): { category: string; pillar: string | null } {
  const utcpCategory =
    degree.utcp &&
    degree.requirements
      .filter((r) => r.id.startsWith('utcp-'))
      .flatMap((r) => r.lists ?? [])
      .find((l) => l.codes.includes(code))?.category;
  if (utcpCategory) return { category: utcpCategory, pillar: null };
  const r = degree.requiredCourses.find((x) => x.codes.includes(code)) ?? group;
  const overlap = r ? data.guidance.overlaps?.find((x) => x.families.includes(degree.family) && x.codes.includes(code)) : undefined;
  let cat = overlap?.category ?? r?.category ?? '';
  if (degree.family === 'soc' && code === 'IS1108') cat = 'ETH';
  if (!degree.categories[cat]) cat = r?.category && degree.categories[r.category] ? r.category : '';
  return { category: cat, pillar: overlap?.pillar ?? null };
}
