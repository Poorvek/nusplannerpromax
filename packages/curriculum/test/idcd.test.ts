import { describe, expect, it } from 'vitest';
import { countIssues, listCategory } from '../src';

const idcd = {
  units: 12,
  constraints: [
    { categories: ['ID'], minCount: 2 },
    { categories: ['CD'], maxCount: 1 },
  ],
  lists: [
    { category: 'ID', codes: ['IS1128', 'HSI1000', 'DTK1234'] },
    { category: 'CD', codes: ['ACC1701', 'DAO2703'], prefixes: ['PC', 'LSM'] },
  ],
};
const m = (code: string, category = 'ID') => ({ code, category, units: 4 });

describe('ID/CD rules', () => {
  it('reads codes and prefixes from the lists', () => {
    expect(listCategory(idcd.lists, 'IS1128')).toBe('ID');
    expect(listCategory(idcd.lists, 'LSM1301')).toBe('CD');
    expect(listCategory(idcd.lists, 'CS2030')).toBeNull();
  });

  it('passes two ID courses and one CD course', () => {
    expect(countIssues(idcd, [m('IS1128'), m('HSI1000'), m('ACC1701', 'CD')])).toEqual([]);
  });

  it('flags a second CD course, counted by the list even when tagged ID', () => {
    expect(countIssues(idcd, [m('IS1128'), m('ACC1701'), m('DAO2703', 'CD')])).toEqual([
      'Take at least 2 ID courses (1 so far).',
      'Only 1 CD course can count (2 planned).',
      'ACC1701 is a CD course.',
    ]);
  });

  it('waits for the units to fill before asking for more ID courses', () => {
    expect(countIssues(idcd, [m('ACC1701', 'CD')])).toEqual([]);
  });

  it('flags a course that is on neither list', () => {
    expect(countIssues(idcd, [m('CS2030')])).toEqual(['CS2030 is not on the official list.']);
  });
});
