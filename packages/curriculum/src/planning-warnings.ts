/** Known limits that need a visible warning, not just a successful planning check. */
export interface PlanningWarning {
  id: string;
  title: string;
  detail: string;
  source?: string;
}

const bulletin = (year: number) =>
  `https://www.nus.edu.sg/nusbulletin/ay${year}${String(year + 1).slice(2)}/programmes/yong-siew-toh-conservatory-of-music/undergraduate-education/`;

/** Cohort-specific limits rechecked against official NUS sources on 15 December 2026. */
export function curriculumWarnings(degreeId: string | null | undefined, year: number): PlanningWarning[] {
  let detail = '';
  let source = '';
  if (degreeId === 'music-audio' && year === 2023) {
    detail =
      'The NUS Bulletin lists 70 units of Audio Arts and Sciences courses under a 68-unit major heading. We could not reconcile this difference from official NUS sources. Confirm the applicable courses and credits with YST before relying on the totals.';
    source = bulletin(year);
  } else if (degreeId === 'music-voice' && (year === 2024 || year === 2025 || year === 2026)) {
    detail =
      'The NUS Bulletin lists MUA3191 as 4 units and MUA4191 as 8 units, but the course metadata used by the planner differs. We could not establish a definitive reconciliation from official NUS sources. Confirm your recital credits and major total with YST.';
    source = bulletin(year);
  } else if (degreeId === 'cde-architecture' && year === 2024) {
    detail =
      'The compulsory courses currently allocated to the Architecture major total 72 units against the planner’s 60-unit major target. The official cohort schedule does not resolve every category allocation. Confirm common-curriculum substitutions and your major allocation with the department.';
    source = 'https://cde.nus.edu.sg/arch/programmes/bachelor-of-arts-in-architecture/curriculum/';
  } else if (degreeId === 'cde-industrial-design' && (year === 2023 || year === 2024)) {
    detail =
      'The Industrial Design course list currently totals 62 major units against a 60-unit major target, including the 2-unit ID1300 course. The official curriculum diagrams do not give us a definitive reconciliation. Confirm the course allocation with the Department of Design.';
    source = 'https://cde.nus.edu.sg/dd/undergraduate/curriculum-and-programme-structure/';
  } else if ((degreeId === 'nursing-bsc' || degreeId === 'nursing-bsc-hons') && year >= 2023) {
    detail =
      'The courses on the official Nursing curriculum add up to 1 unit more than its stated total, 121 against 120 for the first three years. Confirm your unit total with Nursing.';
    source = 'https://medicine.nus.edu.sg/nursing/wp-content/uploads/sites/2/2023/07/AY2023-Curriculum-Structure-for-BSc-Nursing-_-Entry-Level_.pdf';
  }
  return detail ? [{ id: `curriculum-v1:${degreeId}:${year}`, title: 'Curriculum credits need confirmation', detail, source }] : [];
}

export interface PlanningSelection {
  degreeId: string | null;
  matricYear: number;
  combination?: { secondDegree: string | null } | null;
}

/** IDs include the selected degrees and intake, so acknowledging one combination does not hide another. */
export function planningWarnings(selection: PlanningSelection): PlanningWarning[] {
  const { degreeId, matricYear, combination } = selection;
  const second = combination?.secondDegree;
  return [
    ...(second
      ? [
          {
            id: `double-degree-v1:${degreeId}:${second}:${matricYear}`,
            title: 'Double-degree planning is experimental',
            detail:
              'This plan and its what-if results do not fully model double-degree unit totals, sharing rules, waivers or programme duration. A plan that appears to fit may still be incomplete. Confirm your combined requirements and graduation timeline with both faculties.',
          },
        ]
      : []),
    ...curriculumWarnings(degreeId, matricYear),
    ...(second && second !== degreeId ? curriculumWarnings(second, matricYear) : []),
  ];
}
