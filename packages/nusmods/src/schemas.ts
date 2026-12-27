import { z } from 'zod';

/** One row of /v2/{acadYear}/moduleList.json: enough to search and filter. */
export const moduleSummarySchema = z.object({
  moduleCode: z.string(),
  title: z.string(),
  semesters: z.array(z.number().int()),
});
export type ModuleSummary = z.infer<typeof moduleSummarySchema>;
export const moduleListSchema = z.array(moduleSummarySchema);

/** Lesson weeks are a list, or a date range for lessons outside the usual 13 weeks. */
const weeksSchema = z.union([z.array(z.number()), z.object({ start: z.string(), end: z.string(), weekInterval: z.number().optional(), weeks: z.array(z.number()).optional() })]);

export const lessonSchema = z.object({
  classNo: z.string(),
  lessonType: z.string(),
  day: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  venue: z.string().default(''),
  weeks: weeksSchema,
  size: z.number().optional(),
});
export type Lesson = z.infer<typeof lessonSchema>;

export const semesterDataSchema = z.object({
  semester: z.number().int(),
  timetable: z.array(lessonSchema).default([]),
  examDate: z.string().optional(),
  examDuration: z.number().optional(),
});
export type SemesterData = z.infer<typeof semesterDataSchema>;

/** /v2/{acadYear}/semesters/{n}/venueInformation.json: every room's classes, by day. Half-hour availability is left out. */
export const venueInfoSchema = z.record(
  z.string(),
  z.array(z.object({ day: z.string(), classes: z.array(lessonSchema.omit({ venue: true, size: true }).extend({ moduleCode: z.string() })) })),
);
export type VenueInfo = z.infer<typeof venueInfoSchema>;
export type VenueClass = VenueInfo[string][number]['classes'][number];

/**
 * Prerequisite trees mix course rules (and / or / nOf / "CODE:GRADE") with cohort and programme
 * conditions, and NUSMods adds new kinds over time. They are kept as-is and interpreted by the domain package,
 * so a new condition type never makes a whole module unreadable.
 */
const prereqTreeSchema = z.unknown();

/** /v2/{acadYear}/modules/{code}.json. Unknown extra fields are kept so the app can grow into them. */
export const moduleDetailSchema = z
  .object({
    acadYear: z.string(),
    moduleCode: z.string(),
    title: z.string(),
    moduleCredit: z.coerce.number().min(0),
    description: z.string().optional(),
    department: z.string().optional(),
    faculty: z.string().optional(),
    gradingBasisDescription: z.string().optional(),
    prerequisite: z.string().optional(),
    preclusion: z.string().optional(),
    corequisite: z.string().optional(),
    prereqTree: prereqTreeSchema.optional(),
    attributes: z.record(z.string(), z.boolean()).optional(),
    workload: z.union([z.array(z.number()), z.string()]).optional(),
    semesterData: z.array(semesterDataSchema).default([]),
  })
  .loose();
export type ModuleDetail = z.infer<typeof moduleDetailSchema>;
