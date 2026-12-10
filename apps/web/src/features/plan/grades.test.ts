import { newModule, suAllowed } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { factsFromDetail } from '@/lib/course-facts';
import { resultOptions } from './plan-items';

const course = (over = {}) => newModule({ id: 'm', code: 'GESS1025', sem: 'Y2S1', units: 4, ...over });

describe('grade choices', () => {
  it('offer only CS/CU for a course NUSMods grades that way', () => {
    expect(resultOptions(course(), true)).toEqual(['CS', 'CU']);
    expect(resultOptions(course({ grading: 'CSU' }))).toEqual(['CS', 'CU']);
    expect(resultOptions(course())).toContain('A+');
  });

  it('read CS/CU grading from NUSMods', () => {
    const detail = { moduleCode: 'GESS1025', semesterData: [], gradingBasisDescription: 'Completed Satisfactory/Unsatisfactory' };
    expect(factsFromDetail(detail as never).csu).toBe(true);
    expect(factsFromDetail({ ...detail, gradingBasisDescription: 'Graded' } as never).csu).toBe(false);
  });

  it('offer S/U only where NUS allows it', () => {
    // Level 2000 with a prerequisite, and NUSMods silent: no S/U.
    expect(suAllowed('IS2108', { prereqTree: 'CS2030' })).toBe(false);
    expect(suAllowed('IS2218', {})).toBe(true);
    expect(suAllowed('IS2108', { su: true, prereqTree: 'CS2030' })).toBe(true);
    expect(resultOptions(course({ code: 'IS2108' }), false, false)).not.toContain('S');
    expect(resultOptions(course({ code: 'IS2108' }), false, false)).toContain('A');
  });
});
