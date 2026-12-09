import type { ExchangeCredit, Plan } from '@plannerpromax/domain';
import data from '../../../../../config/sep-credit-transfer.json';

/**
 * Partner universities and their regular semester workloads, from the NUS SEP Credit Transfer Calculator.
 * NUS units for a course = PU credits x 20 / workload, rounded up.
 */
export interface SepUniversity {
  name: string;
  country: string;
  /** 'U-wide', or the faculty that runs a faculty-level exchange with it. */
  levels: string[];
  workload: number;
  /** What the university calls its credits, e.g. ECTS or credit hours. */
  unit: string;
}

export const SEP_UNIVERSITIES: readonly SepUniversity[] = data.universities;
export const SEP_SOURCE = data.source;
export const SEP_FAQ = data.faq;
/** The system id saved on a semester's rate when it came from the calculator. */
export const SEP_SYSTEM = 'SEP';

export const SEP_FACULTIES = [
  { value: 'BIZ', label: 'Business' },
  { value: 'CDE', label: 'CDE' },
  { value: 'FASS', label: 'FASS' },
  { value: 'FoS', label: 'Science' },
  { value: 'NUSC', label: 'NUS College' },
  { value: 'SoC', label: 'Computing' },
  { value: 'other', label: 'Other' },
] as const;

/** Home faculty from the degree id, as the calculator's Step 1 asks. Others see U-wide universities only. */
export function guessSepFaculty(degreeId: string | null): string {
  const id = degreeId ?? '';
  if (id.startsWith('soc-')) return 'SoC';
  if (id.startsWith('biz-')) return 'BIZ';
  if (id.startsWith('cde-')) return 'CDE';
  if (/(^|-)fass-/.test(id)) return 'FASS';
  if (/(^|-)fos-/.test(id)) return 'FoS';
  return 'other';
}

export const sepFacultyOf = (plan: Pick<Plan, 'sepFaculty' | 'degreeId'>) => plan.sepFaculty || guessSepFaculty(plan.degreeId);

/** What the calculator offers a student: U-wide universities plus their own faculty's. */
export const sepUniversitiesFor = (faculty: string) => SEP_UNIVERSITIES.filter((u) => u.levels.includes('U-wide') || u.levels.includes(faculty));

const norm = (s: string) => s.trim().toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ');

/** The calculator's entry for a host name, if it is one the student can pick. */
export function findSep(name: string, faculty: string): SepUniversity | null {
  const n = norm(name);
  if (!n) return null;
  return sepUniversitiesFor(faculty).find((u) => norm(u.name) === n) ?? null;
}

/** The calculator's rate as a semester rate: `workload` host credits = 20 NUS units. */
export const sepCredit = (u: SepUniversity): ExchangeCredit => ({ system: SEP_SYSTEM, hostCredits: u.workload, nusUnits: 20 });
