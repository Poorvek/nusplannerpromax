import { describe, expect, it } from 'vitest';
import { freshnessWarnings } from '../../../scripts/freshness.mjs';

const sem = { classesStart: '2027-01-11', exams: ['2027-04-24', '2027-05-08'], courseReg: [] };
const data: Parameters<typeof freshnessWarnings>[1] = {
  calendar: { years: { '2026': { sem2: sem } } },
  festivalYears: [2027],
  catalogueYears: [2026],
  latestResearchedCohort: 2026,
};
const on = (day: string, over: Partial<Parameters<typeof freshnessWarnings>[1]> = {}) => freshnessWarnings(day, { ...data, ...over }).join('\n');

describe('freshnessWarnings', () => {
  it('is quiet while nothing is due', () => {
    expect(on('2027-01-15')).toBe('');
  });

  it('asks for results and S/U dates from 60 days before the exams until 60 days after', () => {
    expect(on('2027-02-22')).toBe('');
    expect(on('2027-02-23')).toContain('AY2026 Semester 2: no results release date');
    expect(on('2027-02-23')).toContain('no S/U declaration period');
    expect(on('2027-07-08')).not.toContain('Semester 2');
  });

  it('asks for a CourseReg schedule before classes start', () => {
    const calendar = { years: { '2026': { sem2: { classesStart: '2027-01-11' } } } };
    expect(on('2026-12-25', { calendar, festivalYears: [2026, 2027] })).toContain('no CourseReg schedule');
    expect(on('2027-01-11', { calendar })).toBe('');
  });

  it('asks for the next academic year 60 days before it starts', () => {
    expect(on('2027-06-01')).not.toContain('AY2027');
    const due = on('2027-06-02');
    expect(due).toContain('academic calendar has no AY2027');
    expect(due).toContain('course catalogue has no AY2027');
    expect(due).toContain('AY2027 intake has not been researched');
  });

  it("asks for next year's festivals from October", () => {
    const only = { catalogueYears: [2026, 2027], latestResearchedCohort: 2027, calendar: { years: { '2027': {} } } };
    expect(on('2027-09-30', only)).toBe('');
    expect(on('2027-10-01', only)).toContain('No moving festival dates for 2028');
  });
});
