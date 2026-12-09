import { describe, expect, it } from 'vitest';
import { examCountdown, nextClass, teachingOver } from './next-class';

const lesson = (day: string, startTime: string, endTime: string, code = 'CS2030S', lessonType = 'Laboratory', venue = 'COM1-B112') =>
  ({ code, day, startTime, endTime, lessonType, venue, classNo: '1', weeks: [1] }) as never;

// 2026-12-09 is a Wednesday. 05:35Z = 13:35 in Singapore.
const now = new Date('2026-12-09T05:35:00Z');

describe('nextClass', () => {
  it('finds a later lesson today', () => {
    expect(nextClass([lesson('Wednesday', '1400', '1600')], now)?.text).toBe('CS2030S LAB · 2:00 pm · COM1-B112 · in 25 min');
  });
  it('uses the next day with a lesson', () => {
    expect(nextClass([lesson('Friday', '0900', '1000')], now)?.text).toBe('CS2030S LAB · 9:00 am · COM1-B112 · Fri');
  });
  it('is null with no lessons', () => {
    expect(nextClass([], now)).toBeNull();
  });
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
    ).toBe('CS2040S exam in 12 days · Mon 21 Dec, 1:00 pm');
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
