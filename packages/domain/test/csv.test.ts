import { describe, expect, it } from 'vitest';
import { parseModuleCsv, parseSemesterText } from '../src';

describe('parseSemesterText', () => {
  it.each([
    ['Y1S1', 'Y1S1'],
    ['Y1 Sem 2', 'Y1S2'],
    ['Year 3 Semester 1', 'Y3S1'],
    ['y2 st', 'Y2ST'],
    ['Y4 Special Term', 'Y4ST'],
    ['Sem 1', null],
  ])('%s', (text, id) => expect(parseSemesterText(text)).toBe(id));
});

describe('parseModuleCsv', () => {
  it('reads CSV with loose headers and quotes', () => {
    const r = parseModuleCsv('Module Code,Title,Semester,MCs,Grade\nCS1010A,"Programming, Methodology",Y1 Sem 1,4,A-\nis1108,,Y1S1,,\n');
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { code: 'CS1010A', sem: 'Y1S1', units: 4, grade: 'A-', title: 'Programming, Methodology' },
      { code: 'IS1108', sem: 'Y1S1', units: null, grade: '', title: '' },
    ]);
  });

  it('finds the code column when a title column comes first', () => {
    expect(parseModuleCsv('Module Title,Module Code,Semester\nProgramming,CS1010A,Y1S1').rows[0]).toMatchObject({ code: 'CS1010A', title: 'Programming' });
  });

  it('reads tab-separated paste and reports bad rows', () => {
    const r = parseModuleCsv('Code\tSem\tGrade\nBT1101\tY1S2\tB+\nhello\tY1S2\t\nMA1521\tlater\t\nBT1101\tY2S1\t');
    expect(r.rows.map((x) => x.code)).toEqual(['BT1101']);
    expect(r.errors).toHaveLength(3);
  });

  it('needs code and semester columns', () => {
    expect(parseModuleCsv('Title,Grade\nX,A').errors[0]).toMatch(/header row/);
  });
});
