/** NUS letter grades and their grade points. CS/CU and S/U results carry no grade point. */
export const GRADE_POINTS = {
  'A+': 5,
  A: 5,
  'A-': 4.5,
  'B+': 4,
  B: 3.5,
  'B-': 3,
  'C+': 2.5,
  C: 2,
  'D+': 1.5,
  D: 1,
  F: 0,
} as const;

export type LetterGrade = keyof typeof GRADE_POINTS;
export const LETTER_GRADES = Object.keys(GRADE_POINTS) as LetterGrade[];

/** Results outside the usual ones: incomplete, in progress, withdrawn, and exempted through advanced placement. None has a grade point. */
export const SPECIAL_RESULTS = { IC: 'Incomplete', IP: 'In progress', W: 'Withdrew', EXE: 'Exempted' } as const;

/** Every result a module can record. An empty string means no result yet. */
export const RESULT_GRADES = ['', ...LETTER_GRADES, 'S', 'U', 'CS', 'CU', 'IC', 'IP', 'W', 'EXE'] as const;
export type ResultGrade = (typeof RESULT_GRADES)[number];

export const isLetterGrade = (grade: string): grade is LetterGrade => Object.hasOwn(GRADE_POINTS, grade);

export const gradePoint = (grade: string): number | undefined => (isLetterGrade(grade) ? GRADE_POINTS[grade] : undefined);

/** Results that mean the module was not passed (or was dropped with a W) and earns no units. */
export const FAILING_RESULTS: ReadonlySet<string> = new Set(['F', 'U', 'CU', 'W']);

export const isSpecialResult = (grade: string): grade is keyof typeof SPECIAL_RESULTS => Object.hasOwn(SPECIAL_RESULTS, grade);

/** Marks that stand in until the real result: the course is not finished. */
export const isPendingResult = (grade: string): boolean => grade === 'IC' || grade === 'IP';

/** What a letter grade becomes when S/U is exercised: D and above is S. */
export const suResult = (grade: string): 'S' | 'U' => {
  if (grade === 'S' || grade === 'U') return grade;
  const gp = gradePoint(grade);
  return gp !== undefined && gp >= 1 ? 'S' : 'U';
};

/**
 * Courses saved as letter-graded that NUSMods grades CS/CU only. Courses are often added before NUSMods answers,
 * so this repairs them once it does.
 */
export function needsCsuGrading(m: { grading: string; exchange?: boolean }, csu: boolean | undefined): boolean {
  return csu === true && m.grading === 'G' && !m.exchange;
}

/** Make a course CS/CU-graded: no target or S/U, and a letter result becomes CS (D or better) or CU. */
export function toCsuGrading(m: { grading: string; grade: string; predicted: string; su: boolean }): void {
  m.grading = 'CSU';
  m.predicted = '';
  m.su = false;
  if (m.grade === 'S' || m.grade === 'U') m.grade = m.grade === 'S' ? 'CS' : 'CU';
  else if (isLetterGrade(m.grade)) m.grade = GRADE_POINTS[m.grade] >= 1 ? 'CS' : 'CU';
}
