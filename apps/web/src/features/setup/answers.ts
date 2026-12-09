import { assumedHistory, type CurriculumData, type SetupAnswers } from '@plannerpromax/curriculum';
import { buildSemesters, semesterId, type Semester } from '@plannerpromax/domain';
import { currentAcademicYearStart } from '@plannerpromax/nusmods';

/** Setup answers plus the fields only the wizard needs. */
export interface WizardState extends SetupAnswers {
  name: string;
  facultyId: string;
  exchangeHosts: Record<string, string>;
  /** Faculty chosen for an optional second degree, so its degree list can be filtered. */
  secondFacultyId: string;
  /** True once the student picks the current semester themselves; until then it follows the date. */
  currentSemManual: boolean;
  /** Has A-level H2 Math or an equivalent. */
  entryQualified: boolean;
  /** How the student entered NUS; a polytechnic diploma brings advanced placement credits. */
  entryPath: '' | 'alevel' | 'poly' | 'ib' | 'nushs' | 'other';
  /** What the assumed history was derived from, so it is filled in once and redone only when that changes. */
  assumedFrom: string;
  /** Every course that was assumed, ticked or not, so an unticked one can be ticked again in the same place. */
  assumedPool: { code: string; title: string; units: number; sem: string }[];
  /** Past semesters the student has checked: touched a course there or tapped "Looks right". */
  reviewedSems: string[];
}

/**
 * Best guess at the current semester from today's date. NUS terms: Aug to Dec is Sem 1, Jan to Apr is Sem 2.
 * May to Jul is the special term; most students are then planning the coming Sem 1, so that is used.
 * Clamped to the programme: before matriculation gives Y1 Sem 1, after the last year gives its Sem 2.
 */
export function guessCurrentSem(matricYear: number, durationYears = 4, today = new Date()): string {
  const month = today.getMonth();
  const ayStart = currentAcademicYearStart(today);
  let year = ayStart - matricYear + 1;
  let type: 1 | 2 = month <= 3 ? 2 : 1;
  if (month >= 4 && month <= 6) year += 1;
  if (year < 1) [year, type] = [1, 1];
  if (year > durationYears) [year, type] = [durationYears, 2];
  return semesterId(year, type);
}

export function initialAnswers(): WizardState {
  const matricYear = currentAcademicYearStart();
  return {
    name: 'My plan',
    matricYear,
    facultyId: '',
    degreeId: '',
    secondFacultyId: '',
    combination: { secondDegree: null, secondMajors: [], minors: [], totalUnits: null },
    currentSem: guessCurrentSem(matricYear),
    currentSemManual: false,
    exchangeSems: [],
    exchangeHosts: {},
    internships: [],
    history: [],
    prefer: [],
    pinned: {},
    entryQualified: true,
    entryPath: '',
    assumedFrom: '',
    assumedPool: [],
    reviewedSems: [],
  };
}

/** Moves the current semester and drops answers that no longer make sense: past exchange, internships and picks, future history. */
export function moveCurrentSem(d: WizardState, semesters: readonly Semester[], id: string) {
  d.currentSem = id;
  const now = semesters.findIndex((s) => s.id === id);
  const past = (sem: string) => semesters.findIndex((s) => s.id === sem) < now;
  d.exchangeSems = d.exchangeSems.filter((s) => !past(s));
  d.internships = d.internships.filter((i) => !past(i.sem));
  d.history = d.history.filter((h) => past(h.sem));
  if (d.picks) d.picks = d.picks.filter((p) => !past(p.sem));
}

/** Re-guesses the current semester after the matriculation year or degree changes, unless the student picked one. */
export function followDate(d: WizardState, durationYears = 4, today = new Date()) {
  if (d.currentSemManual) return;
  moveCurrentSem(d, buildSemesters(d.matricYear, durationYears), guessCurrentSem(d.matricYear, durationYears, today));
}

/**
 * Fills past semesters with the courses the degree would normally have placed there, marked as assumed.
 * Runs once per degree, programmes, matriculation year and current semester: courses the student removed stay removed.
 */
export function fillAssumedHistory(data: CurriculumData, d: WizardState) {
  const key = JSON.stringify([d.degreeId, d.matricYear, d.currentSem, d.combination]);
  if (d.assumedFrom === key) return;
  d.assumedFrom = key;
  d.reviewedSems = [];
  d.history = d.history.filter((h) => !h.assumed);
  d.assumedPool = assumedHistory(data, d);
  d.history.push(...d.assumedPool.map((h) => ({ ...h, grade: '' as const, assumed: true })));
}

/** Records that the student has checked these semesters. */
export function markReviewed(d: WizardState, ...sems: string[]) {
  d.reviewedSems = [...new Set([...d.reviewedSems, ...sems])];
}

/** Past semesters, in order, that still hold assumed courses the student has not checked. */
export function unreviewedSems(a: WizardState, semesters: readonly Semester[]): Semester[] {
  return semesters.filter((s) => !a.reviewedSems.includes(s.id) && a.history.some((h) => h.sem === s.id && h.assumed));
}

/**
 * Moves a past course to another past semester. An assumed course stays ticked and becomes the student's own entry.
 * Both semesters count as checked.
 */
export function moveHistory(d: WizardState, code: string, sem: string) {
  const h = d.history.find((x) => x.code === code);
  if (!h || h.sem === sem) return;
  markReviewed(d, h.sem, sem);
  h.sem = sem;
  delete h.assumed;
}

export type Update = (change: (draft: WizardState) => void) => void;
