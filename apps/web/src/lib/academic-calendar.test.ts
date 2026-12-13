import { describe, expect, it } from 'vitest';
import { lastTermMilestone, type AcademicCalendar } from './academic-calendar';

const sem = (classesStart: string, examsEnd: string) => ({ classesStart, recess: ['', ''], reading: ['', ''], exams: ['', examsEnd], wGrade: ['', ''] }) as never;
const calendar: AcademicCalendar = { sources: [], years: { '2026': { sem1: sem('2026-08-10', '2026-12-05'), sem2: sem('2027-01-11', '2027-05-08'), holidays: [] } } };

describe('lastTermMilestone', () => {
  it('is the latest start of classes or end of exams so far', () => {
    expect(lastTermMilestone('2026-12-13', calendar)).toBe('2026-12-05');
    expect(lastTermMilestone('2027-01-11', calendar)).toBe('2027-01-11');
    expect(lastTermMilestone('2026-01-01', calendar)).toBeNull();
  });
});
