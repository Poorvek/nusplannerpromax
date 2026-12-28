import { buildSemesters } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { semesterCalendar } from '@/lib/academic-calendar';
import { dayNumber } from '../overview/next-class';
import { buildWeek, currentMonday, examBlock, lessonsIn, weekBounds } from './weeks';

const sem = buildSemesters(2026).find((s) => s.id === 'Y1S2')!;
const cal = semesterCalendar(sem)!;
const exams = [examBlock({ code: 'MA2001', date: '2027-04-29T05:00:00.000Z', duration: 120, colour: '#000', clash: false })];
const week = (iso: string, mine = exams) => buildWeek(sem, dayNumber(iso), mine)!;
const lesson = (venue: string, weeks: number[], day = 'Tuesday') => ({
  code: 'ST2334',
  lessonType: 'Tutorial',
  classNo: '3',
  day,
  startTime: '1000',
  endTime: '1100',
  venue,
  weeks,
});

describe('dated weeks', () => {
  it('runs from the first week of classes to the last week of exams', () => {
    expect(weekBounds(cal)).toEqual([dayNumber('2027-01-11'), dayNumber('2027-05-03')]);
  });

  it('opens on this week, and at the weekend on the next', () => {
    const on = (iso: string, busy = false) => currentMonday(cal, new Date(`${iso}T12:00:00+08:00`), busy);
    expect(on('2027-02-17')).toBe(dayNumber('2027-02-15'));
    expect(on('2027-01-16')).toBe(dayNumber('2027-01-18'));
    expect(on('2027-01-16', true)).toBe(dayNumber('2027-01-11'));
    expect(on('2027-05-08')).toBe(dayNumber('2027-05-03'));
    expect(on('2027-01-10')).toBe(dayNumber('2027-01-11'));
    expect(on('2026-12-29')).toBeNull();
    expect(on('2027-06-01')).toBeNull();
  });

  it('names each week and the days off in it', () => {
    expect([week('2027-02-15').label, week('2027-02-15').range]).toEqual(['Week 6', '15–19 Feb']);
    expect(week('2027-03-29').range).toBe('29 Mar – 2 Apr');
    expect(week('2027-02-08').off).toEqual({ Monday: { label: 'Chinese New Year', tone: 'rest' } });
    expect(week('2027-02-22').off.Friday?.label).toBe('Recess week');
    expect(week('2027-04-19').label).toBe('Reading week');
  });

  it('puts exams on their day, and calls the days after the last one free', () => {
    const w = week('2027-04-26');
    expect(w.exams).toMatchObject([{ code: 'MA2001', day: 'Thursday', startTime: '1300', endTime: '1500' }]);
    expect([w.off.Monday?.label, w.off.Thursday, w.off.Friday?.label]).toEqual(['No exam', undefined, 'Free']);
    expect(week('2027-04-26', []).off.Monday?.label).toBe('Exams');
  });

  it('shows only what meets that week, and names the classes that sit it out', () => {
    const lessons = [lesson('S16-0522', [3]), lesson('S16-06118', [4, 5, 6])];
    const seen = (iso: string) => {
      const { shown, away } = lessonsIn(lessons, sem, week(iso));
      return [shown.map((l) => l.venue), away.length];
    };
    expect(seen('2027-01-11')).toEqual([[], 1]);
    expect(seen('2027-01-25')).toEqual([['S16-0522'], 0]);
    expect(seen('2027-02-01')).toEqual([['S16-06118'], 0]);
    // Recess week explains itself.
    expect(seen('2027-02-22')).toEqual([[], 0]);
  });
});
