import { describe, expect, it } from 'vitest';
import { evaluatePrereq, isOffered, programmeEntry } from '../src';
import { mod, plan, sems } from './fixtures';

it('sees when the prerequisite text lets a programme in without the courses', () => {
  // EE4204
  expect(
    programmeEntry(
      'If undertaking an Undergraduate Degree THEN ( must have completed 1 of EE2012/ST2334 at a grade of at least D OR (must be undertaking 2001CEGHON Bachelor of Engineering (Computer Engineering) (Hons) AND must be Year 2,3 or 4))',
    ),
  ).toBe(true);
  // HY2259: the programme is needed as well as the course
  expect(
    programmeEntry(
      'If undertaking an Undergraduate Degree THEN (must be undertaking 1 of 0106HYHON Bachelor of Arts - History (Hons), 0106HY1JDU FASS - Joint BA with UNC History (Hons) OR must be undertaking 0106HY2MJ History (2nd Major)) AND must have completed HY1101E at a grade of at least D',
    ),
  ).toBe(false);
  expect(programmeEntry('If undertaking an Undergraduate Degree THEN must have completed CE2134 at a grade of at least D')).toBe(false);
  expect(programmeEntry(undefined)).toBe(false);
});

describe('prerequisites (NUSMods prereqTree)', () => {
  const s = sems(2025);

  it('meets an OR rule with a wildcard leaf, as in IS3150', () => {
    const p = plan({ modules: [mod({ code: 'IS2101', sem: 'Y1S2', grade: 'A', final: true })] });
    expect(evaluatePrereq({ or: ['IS2101:D', 'ES2002:D', 'NTW%:D'] }, p, s, 'Y2S2').status).toBe('met');
    const viaWildcard = plan({ modules: [mod({ code: 'NTW2001', sem: 'Y1S1', grade: 'B', final: true })] });
    expect(evaluatePrereq({ or: ['IS2101:D', 'NTW%:D'] }, viaWildcard, s, 'Y2S2').status).toBe('met');
  });

  it('only counts modules finished before the target semester', () => {
    const p = plan({ modules: [mod({ code: 'CS2040', sem: 'Y2S1', predicted: 'B' })] });
    const r = evaluatePrereq('CS2040', p, s, 'Y2S1');
    expect(r.status).toBe('unmet');
    expect(r.missing).toEqual(['CS2040']);
    expect(evaluatePrereq('CS2040', p, s, 'Y2S2').status).toBe('met');
  });

  it('treats a minimum grade on an unfinished module as unknown', () => {
    const p = plan({ currentSem: 'Y2S1', modules: [mod({ code: 'CS2040', sem: 'Y2S1', predicted: 'B' })] });
    expect(evaluatePrereq('CS2040:C', p, s, 'Y2S2').status).toBe('unknown');
  });

  it('fails a minimum grade that was not reached and ignores failures', () => {
    const p = plan({
      modules: [mod({ code: 'MA1521', sem: 'Y1S1', grade: 'D', final: true }), mod({ code: 'CS1010', sem: 'Y1S1', grade: 'F', final: true })],
    });
    expect(evaluatePrereq('MA1521:C', p, s, 'Y2S1').status).toBe('unmet');
    expect(evaluatePrereq('CS1010', p, s, 'Y2S1').status).toBe('unmet');
  });

  it('supports AND and nOf rules', () => {
    const p = plan({
      modules: [mod({ code: 'IS1108', sem: 'Y1S1', grade: 'A', final: true }), mod({ code: 'IS2218', sem: 'Y1S1', grade: 'B', final: true })],
    });
    expect(evaluatePrereq({ and: ['IS1108', 'IS2218'] }, p, s, 'Y2S1').status).toBe('met');
    expect(evaluatePrereq({ nOf: [2, ['IS1108', 'IS2218', 'BT2102']] }, p, s, 'Y2S1').status).toBe('met');
    // "3 of any PS course" is one pattern that three courses meet.
    const ps = plan({ modules: ['PS1101E', 'PS2234', 'PS2240'].map((code) => mod({ id: code, code, sem: 'Y1S1' })) });
    expect(evaluatePrereq({ nOf: [3, ['PS%:D']] }, ps, s, 'Y2S1').status).toBe('met');
    expect(evaluatePrereq({ nOf: [4, ['PS%:D', 'PS2%:D']] }, ps, s, 'Y2S1').status).toBe('unmet');
    const r = evaluatePrereq({ nOf: [3, ['IS1108', 'IS2218', 'BT2102']] }, p, s, 'Y2S1');
    expect(r.status).toBe('unmet');
    expect(r.missing[0]).toMatch(/^3 of:/);
  });

  it('checks semester offering', () => {
    expect(isOffered([2], 2)).toBe(true);
    expect(isOffered([2], 1)).toBe(false);
    expect(isOffered([], 1)).toBe(true);
  });
});
