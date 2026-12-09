/**
 * Semester identifiers are relative to matriculation: Y1S1, Y1S2, Y1ST (special term), Y2S1 ...
 * They stay stable when the calendar year changes, so plans never need re-keying.
 */
export type SemesterType = 1 | 2 | 3;

export interface Semester {
  id: string;
  /** Short label, for example "Y2 Sem 1" or "Y1 Special term". */
  label: string;
  /** Calendar label, for example "AY2026/27 Sem 1". */
  academicLabel: string;
  /** Academic-year string NUSMods uses, for example "2026-2027". */
  nusmodsYear: string;
  year: number;
  type: SemesterType;
  index: number;
}

const SEMESTER_ID = /^Y(\d{1,2})(S1|S2|ST)$/;

export function parseSemesterId(id: string): { year: number; type: SemesterType } | null {
  const match = SEMESTER_ID.exec(id);
  if (!match) return null;
  const type: SemesterType = match[2] === 'S1' ? 1 : match[2] === 'S2' ? 2 : 3;
  return { year: Number(match[1]), type };
}

export function semesterId(year: number, type: SemesterType): string {
  return `Y${year}${type === 3 ? 'ST' : `S${type}`}`;
}

/** Every semester of a programme, in order, including special terms. */
export function buildSemesters(matricYear: number, durationYears = 4): Semester[] {
  const out: Semester[] = [];
  for (let year = 1; year <= durationYears; year++) {
    const start = matricYear + year - 1;
    const ay = `AY${start}/${String(start + 1).slice(2)}`;
    for (const type of [1, 2, 3] as const) {
      out.push({
        id: semesterId(year, type),
        label: type === 3 ? `Y${year} Special term` : `Y${year} Sem ${type}`,
        academicLabel: type === 3 ? `${ay} Special term` : `${ay} Sem ${type}`,
        nusmodsYear: `${start}-${start + 1}`,
        year,
        type,
        index: out.length,
      });
    }
  }
  return out;
}

/** Index lookup that tolerates unknown ids (returns -1). */
/** Where credit from before NUS sits, such as polytechnic advanced placement credits. It comes before every semester. */
export const BEFORE_NUS = 'Y0S1';

export function semesterIndex(semesters: readonly Semester[], id: string): number {
  return semesters.findIndex((s) => s.id === id);
}

export function studyYear(id: string): number {
  return parseSemesterId(id)?.year ?? 1;
}
