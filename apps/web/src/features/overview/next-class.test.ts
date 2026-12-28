import { describe, expect, it } from 'vitest';
import { examCountdown, greeting, nextClassDay, teachingOver, teachingWeek, type TeachingTerm } from './next-class';

const lesson = (day: string, startTime: string, endTime: string, code = 'CS2030S', lessonType = 'Laboratory', venue = 'COM1-B112') =>
  ({ code, day, startTime, endTime, lessonType, venue, classNo: '1', weeks: [1] }) as never;

// 2026-12-09 is a Wednesday. 05:35Z = 13:35 in Singapore.
const now = new Date('2026-12-09T05:35:00Z');

/** "IS1128 1000 · Mon 11 Jan · in 25 min" */
const next = (...args: Parameters<typeof nextClassDay>) => {
  const d = nextClassDay(...args) as { date: string; when: string; next: { code: string; startTime: string } } | null;
  return d && `${d.next.code} ${d.next.startTime} · ${d.date} · ${d.when}`;
};

describe('nextClassDay', () => {
  it('finds a later lesson today', () => {
    expect(next([lesson('Wednesday', '1400', '1600')], now)).toBe('CS2030S 1400 · Wed 9 Dec · in 25 min');
  });
  it('uses the next day with a lesson', () => {
    expect(next([lesson('Friday', '0900', '1000')], now)).toBe('CS2030S 0900 · Fri 11 Dec · in 2 days');
  });
  it('shows next week when the only weekly class already ended today', () => {
    expect(next([lesson('Wednesday', '1000', '1200')], now)).toBe('CS2030S 1000 · Wed 16 Dec · in 7 days');
  });
  it('moves through the day: on now, then the next, then another day', () => {
    const day = [lesson('Wednesday', '1600', '1700', 'C'), lesson('Wednesday', '1300', '1400', 'A'), lesson('Wednesday', '1505', '1600', 'B')];
    const at = (iso: string) => nextClassDay(day, new Date(iso)) as unknown as { when: string; next: { code: string }; later: { code: string }[] };
    expect(at('2026-12-09T05:35:00Z')).toMatchObject({ when: 'Now, until 14:00', next: { code: 'A' }, later: [{ code: 'B' }, { code: 'C' }] });
    // 14:00: the first has just ended.
    expect(at('2026-12-09T06:00:00Z')).toMatchObject({ when: 'in 1 h 5 min', next: { code: 'B' }, later: [{ code: 'C' }] });
    expect(at('2026-12-09T09:00:00Z')).toMatchObject({ when: 'in 7 days', next: { code: 'A' } });
  });
  it('is null with no lessons', () => {
    expect(next([], now)).toBeNull();
  });
});

// AY2026/27 Semester 2: classes from Mon 11 Jan 2027, recess 20–28 Feb, reading week from 17 Apr.
const term: TeachingTerm = { classesStart: '2027-01-11', recess: ['2027-02-20', '2027-02-28'], reading: ['2027-04-17', '2027-04-23'], holidays: new Set(['2027-02-08']) };
const at = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const weekly = (day: string, weeks: number[], code = 'IS1128', lessonType = 'Lecture') =>
  ({ code, day, startTime: '1000', endTime: '1200', lessonType, venue: 'LT9', classNo: '1', weeks }) as never;
const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

describe('teachingWeek', () => {
  it('numbers weeks around recess', () => {
    expect(teachingWeek(at('2027-01-10'), term)).toBeNull();
    expect(teachingWeek(at('2027-01-11'), term)).toBe(1);
    expect(teachingWeek(at('2027-02-19'), term)).toBe(6);
    expect(teachingWeek(at('2027-02-22'), term)).toBeNull();
    expect(teachingWeek(at('2027-03-01'), term)).toBe(7);
    expect(teachingWeek(at('2027-04-16'), term)).toBe(13);
    expect(teachingWeek(at('2027-04-19'), term)).toBeNull();
  });
});

describe('nextClassDay with semester dates', () => {
  it('waits for the semester to start', () => {
    // Mon 14 Dec 2026, 01:00 in Singapore: the vacation.
    expect(next([weekly('Monday', all)], new Date('2026-12-13T17:00:00Z'), term)).toBe('IS1128 1000 · Mon 11 Jan · in 28 days');
  });
  it('adds the year when the semester is months away in another year', () => {
    const later: TeachingTerm = { classesStart: '2028-01-10', recess: ['2028-02-19', '2028-02-27'], reading: ['2028-04-15', '2028-04-21'] };
    expect(next([weekly('Tuesday', all)], new Date('2026-12-13T17:00:00Z'), later)).toBe('IS1128 1000 · Tue 11 Jan 2028 · in 393 days');
  });
  it('skips weeks a lesson does not meet', () => {
    // Tutorials from week 3: Mon 25 Jan.
    expect(next([weekly('Monday', [3, 4, 5], 'IS2109', 'Tutorial')], new Date('2027-01-11T00:00:00Z'), term)).toBe('IS2109 1000 · Mon 25 Jan · in 14 days');
  });
  it('skips recess week and public holidays', () => {
    // Fri 19 Feb 2027, after class: next Monday is recess, then Mon 1 Mar.
    expect(next([weekly('Monday', all)], new Date('2027-02-19T06:00:00Z'), term)).toBe('IS1128 1000 · Mon 1 Mar · in 10 days');
    // Sun 7 Feb: Monday 8 Feb is a holiday, so the next is Mon 15 Feb.
    expect(next([weekly('Monday', all)], new Date('2027-02-07T02:00:00Z'), term)).toBe('IS1128 1000 · Mon 15 Feb · in 8 days');
  });
  it('stops at reading week', () => {
    expect(next([weekly('Monday', all)], new Date('2027-04-16T06:00:00Z'), term)).toBeNull();
  });
  it('still says tomorrow and weekdays during term', () => {
    // Sun 10 Jan 2027, 10:00 in Singapore.
    expect(next([weekly('Monday', all)], new Date('2027-01-10T02:00:00Z'), term)).toBe('IS1128 1000 · Mon 11 Jan · tomorrow');
  });
});

describe('greeting', () => {
  it.each([
    ['04:59', 'Up late?'],
    ['05:00', 'Good morning'],
    ['12:00', 'Good afternoon'],
    ['18:00', 'Good evening'],
    ['23:00', 'Up late?'],
  ])('at %s says %s', (time, text) => expect(greeting(new Date(`2026-12-28T${time}:00+08:00`))).toBe(text));
});

describe('examCountdown', () => {
  it('counts days in Singapore time', () => {
    expect(
      examCountdown(
        [
          { code: 'CS2040S', date: '2026-12-21T05:00:00Z' },
          { code: 'X', date: '2026-12-01T05:00:00Z' },
        ],
        now,
      ),
    ).toBe('CS2040S exam in 12 days · Mon 21 Dec, 13:00');
  });
  it('is null when all exams are past', () => {
    expect(examCountdown([{ code: 'X', date: '2026-12-01T05:00:00Z' }], now)).toBeNull();
  });
});

describe('teachingOver', () => {
  const exams = [{ date: '2026-11-24T01:00:00.000Z' }, { date: '2026-12-01T05:00:00.000Z' }];
  it('keeps lessons during term', () => expect(teachingOver(exams, new Date('2026-11-10T00:00:00Z'))).toBe(false));
  it('stops lessons from reading week, a week before the first exam', () => expect(teachingOver(exams, new Date('2026-11-18T00:00:00Z'))).toBe(true));
  it('stays over after exams end', () => expect(teachingOver(exams, new Date('2026-12-09T00:00:00Z'))).toBe(true));
  it('cannot tell without exam dates', () => expect(teachingOver([], new Date('2026-12-09T00:00:00Z'))).toBe(false));
});
