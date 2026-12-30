import type { ResolvedDegree } from './resolve';
import type { ManualCheck } from './types';

const BULLETIN = 'https://www.nus.edu.sg/nusbulletin/ay202627/programmes/residential-college-programmes/university-town-college-programme/';
const RVRC = 'https://rvrc.nus.edu.sg/rvrc-programme/';

/** Course eligibility and mapping notes, rather than assuming that living in a college clears GE. */
export function residentialCourse(code: string): { college: string; detail: string; source: string } | null {
  if (/^(RVC|RVN|RVX|RVSS)\d/.test(code))
    return {
      college: 'Ridge View Residential College',
      detail:
        'RVRC students only. RVC, RVN, RVX and RVSS courses map to Cultures & Connections, Communities & Engagement, Critique & Expression and Singapore Studies respectively. Faculty substitutions need separate checks; SoC’s RVX exemption from ES2660 starts with the AY2026/27 cohort.',
      source: RVRC,
    };
  if (!/^UT[CSW]\d/.test(code)) return null;
  const college = /^UT[CS][12]1/.test(code)
    ? 'Tembusu College'
    : /^UT[CS][12]4/.test(code)
      ? 'College of Alice & Peter Tan'
      : /^UT[CS][12]7/.test(code)
        ? 'Residential College 4'
        : /^UT[CS][12]8/.test(code)
          ? 'Acacia College'
          : 'UTown College Programme';
  return {
    college,
    detail: /^UTC285[12]$/.test(code)
      ? 'Acacia students only. UTC2851 and UTC2852 are approved Digital Literacy courses. UTC2851 may replace CS1010/CS1101S for specified majors from AY2025/26; check your degree’s approved pathway before changing compulsory courses.'
      : 'UTCP students only. A Junior Seminar, an Ideas & Exposition course and two Senior Seminars fulfil four GE pillars as a block; an individual course does not automatically clear all four. Check the Singapore Studies and community engagement components, the fifth Data/Digital Literacy course and your faculty’s approved substitutions. Incomplete UTCP exit mappings require approval.',
    source: BULLETIN,
  };
}

/** Only unambiguous course-to-pillar mappings; UTCP is approved as a block, not by prefix. */
export function residentialPillarCategory(degree: Pick<ResolvedDegree, 'categories' | 'family' | 'requestedCohort'>, code: string): string | null {
  const category = /^RVC\d/.test(code) ? 'GE-CC' : /^RVN2\d/.test(code) ? 'GE-CN' : /^RVX1\d/.test(code) ? 'GE-CE' : /^RVSS\d/.test(code) ? 'GE-SS' : null;
  // Earlier SoC cohorts must keep their faculty communication requirement.
  if (category === 'GE-CE' && degree.family === 'soc' && degree.requestedCohort < 2026) return null;
  return category && degree.categories[category] ? category : null;
}

/** Surface the approval work on Degree whenever residential courses are present. */
export function residentialChecks(codes: readonly string[]): ManualCheck[] {
  const notes = codes.map(residentialCourse).filter((n) => n !== null);
  return [...new Map(notes.map((n) => [n.detail, { name: `${n.college}: graduation mapping`, detail: n.detail, source: n.source }])).values()];
}
