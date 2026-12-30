import { buildSemesters } from '@plannerpromax/domain';
import type { PlacedLesson } from '@plannerpromax/nusmods';
import { describe, expect, it } from 'vitest';
import { toIcs } from '@/lib/ics';
import { timetableEvents } from './timetable-calendar';

// Matriculated 2025, so Y2S2 is AY2026/27 Sem 2: classes from 11 Jan 2027, recess 20 to 28 Feb, reading week from 17 Apr.
const semesters = buildSemesters(2025);
const sem = semesters.find((s) => s.id === 'Y2S2')!;
const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
const lesson = (over: Partial<PlacedLesson> = {}): PlacedLesson => ({
  code: 'IS2218',
  classNo: '1',
  lessonType: 'Lecture',
  day: 'Tuesday',
  startTime: '1600',
  endTime: '1800',
  venue: 'LT11',
  weeks: all,
  ...over,
});
const only = (l: PlacedLesson) => timetableEvents(sem, [l], []).events[0]!;
/** The Singapore dates an event falls on. */
const dates = (e: ReturnType<typeof only>) => {
  const skipped = new Set(e.repeat?.except.map(Number));
  return Array.from({ length: e.repeat?.count ?? 1 }, (_, i) => Number(e.start) + i * 7 * 86_400_000)
    .filter((t) => !skipped.has(t))
    .map((t) => new Date(t + 8 * 3_600_000).toISOString().slice(0, 10));
};

describe('timetableEvents', () => {
  it('makes one repeating event at Singapore time, without recess week', () => {
    const e = only(lesson());
    expect(e).toMatchObject({ title: 'IS2218 Lecture', place: 'LT11', start: new Date('2027-01-12T08:00:00Z'), end: new Date('2027-01-12T10:00:00Z') });
    expect(dates(e)).toHaveLength(13);
    expect(dates(e)).not.toContain('2027-02-23');
    expect(dates(e).at(-1)).toBe('2027-04-13');
  });
  it('skips public holidays and the weeks a class does not meet', () => {
    expect(dates(only(lesson({ day: 'Wednesday' })))).not.toContain('2027-03-10');
    expect(dates(only(lesson({ weeks: [3, 5, 7] })))).toEqual(['2027-01-26', '2027-02-09', '2027-03-02']);
  });
  it('keeps the right day for a class before 8am', () => {
    expect(dates(only(lesson({ startTime: '0730', weeks: [1] })))).toEqual(['2027-01-12']);
  });
  it('follows a class with its own dates, every other week', () => {
    expect(dates(only(lesson({ weeks: { start: '2027-01-19', end: '2027-02-16', weekInterval: 2 } })))).toEqual(['2027-01-19', '2027-02-02', '2027-02-16']);
  });
  it('places special term classes by their own dates, and says which have none', () => {
    const st = semesters.find((s) => s.type === 3)!;
    const { events, undated } = timetableEvents(st, [lesson({ weeks: { start: '2027-05-11', end: '2027-05-25' } }), lesson({ code: 'CS1010S' })], []);
    expect(events.map(dates)).toEqual([['2027-05-11', '2027-05-18', '2027-05-25']]);
    expect(undated).toEqual(['CS1010S']);
  });
  it('adds exams, marks classes taught, and gives every event its own id', () => {
    const { events } = timetableEvents(
      sem,
      [lesson(), { ...lesson({ day: 'Friday' }), ta: true }],
      [{ code: 'IS2218', title: 'Test course', date: '2027-04-27T01:00:00.000Z', duration: 120 }],
    );
    expect(events.map((e) => e.title)).toEqual(['IS2218 Lecture', 'IS2218 Lecture (TA)', 'IS2218 exam']);
    expect(events[2]!.end).toEqual(new Date('2027-04-27T03:00:00Z'));
    expect(new Set(events.map((e) => e.uid)).size).toBe(3);
  });
  it('writes the repeats and skipped weeks into the file', () => {
    const ics = toIcs([only(lesson())], 'Y2 Sem 2 timetable', new Date('2026-12-31T00:00:00Z'));
    expect(ics).toContain('DTSTART:20270112T080000Z\r\nDTEND:20270112T100000Z\r\nRRULE:FREQ=WEEKLY;COUNT=14\r\nEXDATE:20270223T080000Z\r\n');
    expect(ics).toContain('LOCATION:LT11');
    expect(ics).not.toContain('VALARM');
  });
});
