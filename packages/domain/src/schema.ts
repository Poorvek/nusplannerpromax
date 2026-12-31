import { z } from 'zod';
import { FAILING_RESULTS, isPendingResult, isSpecialResult, RESULT_GRADES, LETTER_GRADES } from './grades';

const semesterIdSchema = z.string().regex(/^Y\d{1,2}(S1|S2|ST)$/, 'Unknown semester id');
const moduleCodeSchema = z.string().regex(/^[A-Z][A-Z0-9-]{1,23}$/, 'Module codes are uppercase letters and digits');

export const gradingBasisSchema = z.enum(['G', 'CSU', 'EXCH']);

/** Host courses beyond the first, for one NUS course that needs several. */
const hostExtrasSchema = z
  .array(z.object({ name: z.string().max(1000), credits: z.number().min(0).nullable() }))
  .max(4)
  .optional();

/** What a mapping looks like at a university the student is not mapping for right now. */
export const hostOptionSchema = z.object({
  hostCourse: z.string().max(1000),
  hostCredits: z.number().min(0).nullable(),
  hostFallback: z.string().max(1000),
  mappingStatus: z.enum(['', 'draft', 'submitted', 'approved', 'rejected']),
  units: z.number().min(0).max(100),
  hostExtras: hostExtrasSchema,
});
export type HostOption = z.infer<typeof hostOptionSchema>;

export const planModuleSchema = z.object({
  id: z.string().min(1).max(80),
  code: moduleCodeSchema,
  title: z.string().max(1000),
  units: z.number().min(0).max(100),
  sem: semesterIdSchema,
  category: z.string().min(1).max(80),
  grading: gradingBasisSchema,
  suEligible: z.boolean(),
  grade: z.enum(RESULT_GRADES),
  predicted: z.enum(['', ...LETTER_GRADES]),
  su: z.boolean(),
  final: z.boolean(),
  specialisation: z.boolean(),
  minor: z.string().max(80),
  minorSlot: z.string().max(200),
  exchange: z.boolean(),
  hostCourse: z.string().max(1000),
  hostCredits: z.number().min(0).nullable(),
  hostCreditSystem: z.string().max(40),
  hostExtras: hostExtrasSchema,
  note: z.string().max(10000),
  /** Year-long modules: units per semester. Must sum to `units` and include `sem`. */
  split: z.record(semesterIdSchema, z.number().min(0)).nullable(),
  /** How the semester was chosen: an official NUS sample, a generated suggestion, or by the student. */
  placement: z.enum(['official', 'suggested', 'manual']).default('manual'),
  /** Why it sits in this semester, and its source link, when generated. */
  placementNote: z.string().max(2000).default(''),
  placementSource: z.string().max(2000).default(''),
  /** Which programmes asked for it, e.g. "Primary degree" or "Minor: Entrepreneurship". */
  programmes: z.array(z.string().max(200)).max(20).default([]),
  /** Alternatives the student can swap to when it was picked from a choice group. */
  alternatives: z.array(moduleCodeSchema).max(200).default([]),
  /** Exchange course mapping progress, from first draft to faculty approval. */
  mappingStatus: z.enum(['', 'draft', 'submitted', 'approved', 'rejected']).default(''),
  /** Backup host course if the first choice is not approved or not offered. */
  hostFallback: z.string().max(1000).default(''),
  /** A past course filled in by setup from the degree's usual schedule that the student has not checked yet. Missing means confirmed. */
  assumed: z.boolean().optional(),
  /** Exchange only: what the host course counts as when there is no exact NUS course, e.g. "CS4xxx" or "UE level 4". */
  mappedAs: z.string().max(200).optional(),
  /** Exchange only: this course's mapping at the other universities being considered, by university name. */
  hostOptions: z.record(z.string().max(200), hostOptionSchema).optional(),
  /** Taken on exchange in the December break next to its semester, which stays a normal NUS semester. */
  winter: z.boolean().optional(),
});
export type PlanModule = z.infer<typeof planModuleSchema>;

export const internshipSchema = z.object({
  id: z.string().min(1),
  sem: semesterIdSchema,
  name: z.string().max(1000),
  code: z.string().max(40),
  period: z.string().max(1000),
  credit: z.string().max(1000),
  notes: z.string().max(10000),
  /** Result for an internship course, e.g. CS for CP3880. Missing or empty means none yet. */
  grade: z.string().max(4).optional(),
});
export type Internship = z.infer<typeof internshipSchema>;

/**
 * A space in the plan still to be filled with a real module: an elective, a GE pillar,
 * a minor basket pick or an exchange course. `codes` limits the choice; empty means any module.
 */
export const slotSchema = z.object({
  id: z.string().min(1).max(80),
  /** Null while it does not fit any semester: shown in a "not placed yet" tray. */
  sem: semesterIdSchema.nullable(),
  units: z.number().min(0).max(100),
  category: z.string().min(1).max(80),
  label: z.string().min(1).max(200),
  detail: z.string().max(2000).default(''),
  programme: z.string().max(200).default(''),
  codes: z.array(moduleCodeSchema).max(500).default([]),
  kind: z.enum(['elective', 'basket', 'exchange', 'internship']).default('elective'),
  /** The usual course for this space, added with one tap. The student can pick any of `codes` instead. */
  suggest: z.object({ code: moduleCodeSchema, title: z.string().max(300), units: z.number().min(0).max(100) }).optional(),
});
export type Slot = z.infer<typeof slotSchema>;

export const combinationSchema = z.object({
  secondDegree: z.string().max(120).nullable(),
  secondMajors: z.array(z.string().max(120)).max(10),
  minors: z.array(z.string().max(120)).max(10),
  /** Missing in plans saved before specialisations existed. */
  specialisations: z.array(z.string().max(120)).max(10).optional(),
  totalUnits: z.number().min(1).max(2000).nullable(),
  /** NUS College requirements apply to the primary degree. */
  nusCollege: z.boolean().optional(),
  residentialCollege: z.enum(['tembusu', 'rc4', 'capt', 'acacia']).optional(),
  utcp: z.boolean().optional(),
  utcpEngagement: z.boolean().optional(),
  utcpAcaciaApc: z.boolean().optional(),
});
export type PlanCombination = z.infer<typeof combinationSchema>;

/** Timetable choices per semester: module code to lesson type to class number. */
export const timetableSchema = z.record(
  semesterIdSchema,
  z.object({
    modules: z.record(moduleCodeSchema, z.record(z.string(), z.string())),
    /** Courses left off the timetable. They stay in the plan. */
    hidden: z.array(moduleCodeSchema).max(100).optional(),
    /** Courses the student teaches, with every class they take for each lesson type. Never in the plan, so they carry no units. */
    ta: z.record(moduleCodeSchema, z.record(z.string(), z.array(z.string()).max(200))).optional(),
    /** Plan entries of courses switched from taking to teaching, put back as they were if the student takes them after all. */
    taken: z.record(moduleCodeSchema, planModuleSchema).optional(),
  }),
);

/** "hostCredits host credits = nusUnits NUS units". Zero on either side means the student has not entered a rate yet. */
export const exchangeCreditSchema = z.object({
  system: z.string().max(40),
  hostCredits: z.number().min(0).max(1000),
  nusUnits: z.number().min(0).max(1000),
});
export type ExchangeCredit = z.infer<typeof exchangeCreditSchema>;

export const PLAN_SCHEMA_VERSION = 2 as const;

/**
 * Lifts a saved plan or backup to the current version; run it before parsing one.
 * Nothing to lift yet. Never change PLAN_SCHEMA_VERSION without adding the step from the old version here.
 */
export function migratePlan(raw: unknown): unknown {
  return raw;
}

export const planSchema = z
  .object({
    schemaVersion: z.literal(PLAN_SCHEMA_VERSION),
    id: z.string().min(1),
    name: z.string().min(1).max(120),
    createdAt: z.string(),
    updatedAt: z.string(),
    matricYear: z.number().int().min(2000).max(2100),
    durationYears: z.number().int().min(1).max(8),
    /** Built-in degree preset id, or null for a custom degree or none chosen yet. */
    degreeId: z.string().nullable(),
    /** Reserved for a student-defined degree. */
    customDegree: z.unknown().nullable(),
    /** Second degree, second majors and minors. Extra keys are kept. */
    combination: combinationSchema.loose().nullable().catch(null),
    currentSem: semesterIdSchema,
    gradesOut: z.boolean(),
    suTotal: z.number().min(0).max(200),
    suCarryCap: z.number().min(0).max(200),
    targetGpa: z.number().min(0).max(5),
    exchangeSems: z.array(semesterIdSchema),
    /** Host university per exchange semester, when known. */
    exchangeHosts: z.record(semesterIdSchema, z.string().max(200)).default({}),
    /** Universities the student is choosing between per exchange semester, the chosen host among them. Missing means just the host. */
    exchangeShortlist: z.record(semesterIdSchema, z.array(z.string().max(200)).max(10)).optional(),
    /** Host credit system and conversion rate per exchange semester, as the student's faculty gives it. */
    exchangeCredit: z.record(semesterIdSchema, exchangeCreditSchema).default({}),
    /** Conversion rates of universities the student switched away from, by university name. */
    exchangeRates: z.record(z.string().max(200), exchangeCreditSchema).optional(),
    /** Home faculty for SEP (BIZ, CDE, FASS, FoS, NUSC, SoC), or empty to guess from the degree. Decides which partner universities show. */
    sepFaculty: z.string().max(10).default(''),
    internships: z.array(internshipSchema),
    modules: z.array(planModuleSchema).max(5000),
    slots: z.array(slotSchema).max(500).default([]),
    /** Has A-level H2 Math or an equivalent, so entry-level bridging prerequisites are met. Missing means yes. */
    entryQualified: z.boolean().optional(),
    /** How the student entered NUS: A-level, polytechnic diploma, IB, NUS High or other. Empty when not asked. */
    entryPath: z.enum(['', 'alevel', 'poly', 'ib', 'nushs', 'other']).optional(),
    /** Hide GPA, target grades and letter grades on cards, for students who'd rather not see them. Missing means shown. */
    hideGpa: z.boolean().optional(),
    /** Whether the setup flow was completed; plans made before it existed count as done. */
    setupComplete: z.boolean().default(true),
    /** Planning limitations explicitly acknowledged for this degree combination and intake. */
    acknowledgedWarnings: z.array(z.string().max(500)).max(100).default([]),
    timetable: timetableSchema,
    /** Deadlines and to-dos the student adds on the Timeline, such as mapping submissions. */
    tasks: z
      .array(
        z.object({ id: z.string().min(1), title: z.string().min(1).max(300), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), sem: semesterIdSchema.nullable(), done: z.boolean() }),
      )
      .max(500)
      .default([]),
  })
  .superRefine((plan, ctx) => {
    const taken = new Set<string>();
    const attempts = new Set<string>();
    plan.modules.forEach((m, i) => {
      const at = ['modules', i];
      // Only a course that was failed or withdrawn from can be taken again, in another semester.
      const failed = m.final && FAILING_RESULTS.has(m.grade);
      if (attempts.has(`${m.code}:${m.sem}`) || (!failed && taken.has(m.code)))
        ctx.addIssue({ code: 'custom', path: [...at, 'code'], message: `${m.code} is already in your plan` });
      attempts.add(`${m.code}:${m.sem}`);
      if (!failed) taken.add(m.code);
      if (m.final && isPendingResult(m.grade)) ctx.addIssue({ code: 'custom', path: at, message: `${m.code}: an incomplete or in-progress course has no final result yet` });
      if (m.final && !m.grade) ctx.addIssue({ code: 'custom', path: at, message: `${m.code}: a final result needs a grade` });
      if (m.su && !(m.suEligible && m.grading === 'G')) ctx.addIssue({ code: 'custom', path: at, message: `${m.code}: S/U needs an S/U-eligible graded module` });
      if ((m.grade === 'S' || m.grade === 'U') && !m.su) ctx.addIssue({ code: 'custom', path: at, message: `${m.code}: an S or U result needs S/U turned on` });
      if (m.exchange && m.grading !== 'EXCH') ctx.addIssue({ code: 'custom', path: at, message: `${m.code}: exchange modules use EXCH grading` });
      if (m.grading === 'G' && (m.grade === 'CS' || m.grade === 'CU')) ctx.addIssue({ code: 'custom', path: at, message: `${m.code}: graded modules take letter grades or S/U` });
      if (m.grading !== 'G' && !['', 'CS', 'CU'].includes(m.grade) && !isSpecialResult(m.grade))
        ctx.addIssue({ code: 'custom', path: at, message: `${m.code}: credit-only modules take CS or CU` });
      if (m.split) {
        const sum = Object.values(m.split).reduce((a, b) => a + b, 0);
        if (Math.abs(sum - m.units) > 0.001 || !Object.hasOwn(m.split, m.sem))
          ctx.addIssue({ code: 'custom', path: [...at, 'split'], message: `${m.code}: split units must add up and include its semester` });
      }
    });
  });
export type Plan = z.infer<typeof planSchema>;

/** A plan with sensible defaults; callers fill in id, name and dates. */
export function emptyPlan(init: Pick<Plan, 'id' | 'name' | 'matricYear'> & Partial<Plan>): Plan {
  const now = new Date().toISOString();
  return {
    schemaVersion: PLAN_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    durationYears: 4,
    degreeId: null,
    customDegree: null,
    combination: null,
    currentSem: 'Y1S1',
    gradesOut: false,
    suTotal: 32,
    suCarryCap: 12,
    targetGpa: 4,
    exchangeSems: [],
    exchangeHosts: {},
    exchangeCredit: {},
    sepFaculty: '',
    internships: [],
    modules: [],
    slots: [],
    setupComplete: true,
    acknowledgedWarnings: [],
    timetable: {},
    tasks: [],
    ...init,
  };
}

/** A module with defaults for every field the schema requires. */
export function newModule(init: Pick<PlanModule, 'id' | 'code' | 'sem'> & Partial<PlanModule>): PlanModule {
  return {
    title: '',
    units: 4,
    category: 'UE',
    grading: 'G',
    suEligible: false,
    grade: '',
    predicted: '',
    su: false,
    final: false,
    specialisation: false,
    minor: '',
    minorSlot: '',
    exchange: false,
    hostCourse: '',
    hostCredits: null,
    hostCreditSystem: '',
    note: '',
    split: null,
    placement: 'manual',
    placementNote: '',
    placementSource: '',
    programmes: [],
    alternatives: [],
    mappingStatus: '',
    hostFallback: '',
    ...init,
  };
}
