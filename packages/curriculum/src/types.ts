/**
 * Shapes of the researched curriculum data in the repository's config/ folder.
 * Only the fields this package reads are typed; the files carry more for provenance.
 */
export type Source = [label: string, url: string];

export interface RequiredGroup {
  id: string;
  name: string;
  codes: string[];
  /** How many distinct codes from `codes` are needed. Defaults to 1. */
  choose?: number;
  units?: number | null;
  category?: string;
  source?: string;
  /** Any course with one of these prefixes also counts. Such an open group is never filled by the draft. */
  prefixes?: string[];
}

export interface ManualCheck {
  name: string;
  detail: string;
  source?: string;
}

export interface DegreeListing {
  id: string;
  name: string;
  family: string;
  startYear?: number;
  endYear?: number;
  years?: number;
  durationYears?: number;
  source?: string;
  notes?: string[];
  courseProgrammeId?: string;
  versions?: { fromYear: number; name?: string; overrides?: Record<string, unknown> }[];
}

export interface Faculty {
  id: string;
  name: string;
  source?: string;
  degrees: DegreeListing[];
}

export interface Catalogue {
  schemaVersion: number;
  researchedOn: string;
  supportedFrom: number;
  latestResearchedCohort: number;
  faculties: Faculty[];
  otherAcademicUnits?: { name: string; source?: string }[];
}

export interface Requirement {
  id: string;
  name: string;
  group?: string;
  units: number | null;
  categories: string[];
  codes: string[];
  /** Course counts within the requirement, e.g. at least 2 ID courses and at most 1 CD course. */
  constraints?: CountRule[];
  /** Official course lists per category, where the faculty publishes them. */
  lists?: CourseList[];
}

export interface CountRule {
  categories: string[];
  minCount?: number;
  maxCount?: number;
}

export interface CourseList {
  category: string;
  codes: string[];
  /** Any course whose code starts with one of these counts too. */
  prefixes?: string[];
  /** Codes or patterns the prefixes would match but that do not count, e.g. project courses. */
  exclude?: string[];
  source?: string;
}

/**
 * Whether a code fits a pattern. A pattern with a digit matches by its start ("MA3288" also matches MA3288R,
 * "LSM22" matches LSM2201); a bare subject matches that subject's courses only ("GE" matches GE3201, not GEA1000).
 */
export function codeMatches(pattern: string, code: string): boolean {
  return /\d/.test(pattern) ? code.startsWith(pattern) : new RegExp(`^${pattern}\\d`).test(code);
}

/** The category an official list puts a course in, if any. */
export function listCategory(lists: readonly CourseList[] | undefined, code: string): string | null {
  for (const l of lists ?? []) {
    if ((l.exclude ?? []).some((p) => codeMatches(p, code))) continue;
    if (l.codes.includes(code) || (l.prefixes ?? []).some((p) => new RegExp(`^${p}\\d`).test(code))) return l.category;
  }
  return null;
}

/** A set of courses picked by code or pattern, for a major's unit rules. */
export interface CourseSet {
  name: string;
  codes?: string[];
  prefixes?: string[];
}

/** Unit rules across a whole major, core and electives together. */
export interface MajorRules {
  /** At least this many units at this level or above (level 4 = 4000-level courses). */
  levels?: { level: number; minUnits: number }[];
  /** At least this many units from a set of courses. */
  atLeast?: (CourseSet & { minUnits: number })[];
  /** At most this many units from a set can count towards the major. */
  atMost?: (CourseSet & { maxUnits: number })[];
}

export function inCourseSet(set: CourseSet, code: string): boolean {
  return (set.codes ?? []).includes(code) || (set.prefixes ?? []).some((p) => codeMatches(p, code));
}

export interface FrameworkConfig {
  id: string;
  name: string;
  totalUnits: number | null;
  categories: Record<string, string>;
  requirements: Requirement[];
  sources: Source[];
  notes?: string[];
  suDefaults?: { total: number; carryCap: number; windowYears?: number };
  durationYears?: number;
  gradingSystem?: string;
  prereq?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface FrameworkVersion {
  fromYear: number;
  referenceYear?: number;
  verifiedCohorts?: number[];
  config: FrameworkConfig;
}

export interface FacultyFramework {
  family: string;
  versions: FrameworkVersion[];
}

export interface CourseBundleVersion {
  fromYear: number;
  verifiedCohorts?: number[];
  sources?: Source[];
  required?: RequiredGroup[];
  prerequisites?: Record<string, unknown>;
  notes?: string[];
  includes?: string[];
  manual?: ManualCheck[];
  coverage?: string;
  /** Courses that count as major or programme electives, by code or subject prefix. Category defaults to the major's elective category. */
  electives?: (Omit<CourseList, 'category'> & { category?: string; rule?: string })[];
  majorRules?: MajorRules;
}

export interface CourseBundle {
  programmeId: string;
  versions: CourseBundleVersion[];
}

export interface Basket {
  name: string;
  detail?: string;
  codes?: string[];
  source?: string;
}

export interface AdditionalProgramme {
  id: string;
  name: string;
  faculty?: string;
  source?: string;
  type?: string;
  minimumUnits?: number;
  startYear?: number;
  endYear?: number;
  primaryProgrammeIds?: string[];
  /** Degrees whose students cannot take this programme. */
  excludedPrimaryIds?: string[];
  /** A track inside an umbrella programme, e.g. one language of the Language Studies minor. */
  parentId?: string;
  track?: string;
  notes?: string[];
  versions?: {
    fromYear: number;
    verifiedCohorts?: number[];
    units?: number;
    required?: RequiredGroup[];
    baskets?: Basket[];
    basketRules?: unknown;
    coverage?: string;
    /** Specialisations: whether their courses fill the major's electives or sit on top of it in unrestricted electives. */
    countsIn?: 'major' | 'ue';
    notes?: string[];
    sources?: Source[];
  }[];
}

export interface AdditionalProgrammes {
  notes?: string[];
  sources?: Source[];
  secondMajors: AdditionalProgramme[];
  minors: AdditionalProgramme[];
  /** Optional focus areas inside one degree; `primaryProgrammeIds` names the degrees that offer each. */
  specialisations?: AdditionalProgramme[];
}

export interface StudySchedule {
  programmes: string[];
  cohorts: number[];
  source: string;
  kind: 'sample' | 'reference' | 'year-window';
  semesters: Record<string, string>;
  note: string;
}

export interface StudyGuidance {
  schedules: StudySchedule[];
  overlaps?: { families: string[]; codes: string[]; pillar: string; category: string; source: string }[];
  chsFirstYear?: { codes: string[]; note: string; source: string };
}

/** One course's metadata from config/course-catalogue.json, keyed by cohort year then code. */
export interface CatalogueCourse {
  /** Title */
  t: string;
  /** NUS units */
  u: number;
  /** Semesters offered: 1, 2, 3 (special term 1), 4 (special term 2) */
  s: number[];
  prereqTree?: unknown;
}

export type CourseCatalogue = Record<string, Record<string, CatalogueCourse>>;

/** A requirement NUS College adds, with the names of its categories. */
export interface NusCollegeComponent extends Requirement {
  labels: Record<string, string>;
  check?: ManualCheck;
}

/** NUS College requirements for one home degree track and range of matriculation years (config/nus-college.json). */
export interface NusCollegeTrack {
  id: string;
  families: string[];
  /** Only these programmes of the families, where one differs from the rest. */
  programmes?: string[];
  except?: string[];
  from: number;
  to: number;
  source: string;
  /** Keys of the components NUS College requires; one a home course fulfils is left out. */
  nusc: string[];
  /** Units of each home requirement that remains, by id. Others outside the major are fulfilled by NUS College. */
  home: Record<string, number>;
  /** A home compulsory group naming any of these courses is fulfilled by NUS College. */
  drop: string[];
  /** Home courses that count towards the major instead. */
  majorCourses?: string[];
  /** Whether GE Cultures & Connections still needs a listed NUS College course or a GEC course. */
  cc?: boolean;
  dropChecks?: string[];
  checks?: ManualCheck[];
}

export interface NusCollege {
  checks: ManualCheck[];
  culturesAndConnections: RequiredGroup;
  components: Record<string, NusCollegeComponent>;
  tracks: NusCollegeTrack[];
}

/** Everything the resolver needs. Loaded once and passed in, so the logic stays pure and testable. */
export interface CurriculumData {
  nusCollege?: NusCollege;
  catalogue: Catalogue;
  frameworks: Record<string, FrameworkVersion[]>;
  courseBundles: CourseBundle[];
  additional: AdditionalProgrammes;
  guidance: StudyGuidance;
  courses?: CourseCatalogue;
}
