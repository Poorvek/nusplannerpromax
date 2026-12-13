import { describe, expect, it } from 'vitest';
import type { AcademicCalendar } from '@/lib/academic-calendar';
import { buildDeck, daysUntil, emptySlots, examSeason, pickCapstone, type PoolCourse } from './pool';

const r = (a: string, b: string): [string, string] => [a, b];
const sem1 = { classesStart: '2026-08-10', recess: r('2026-09-19', '2026-09-27'), reading: r('2026-11-14', '2026-11-20'), exams: r('2026-11-21', '2026-12-05'), wGrade: r('', '') };
const calendar: AcademicCalendar = { sources: [], years: { '2026': { sem1, holidays: [] } } };
const sem = { nusmodsYear: '2026-2027', type: 1 as const };
const at = (iso: string) => new Date(`${iso}T04:00:00Z`);

const c = (code: string, title = 'Course'): PoolCourse => ({ code, title, colour: '#123456' });
const current = [c('IS2109'), c('IS3103')];
const all = [...current, c('IS4108', 'Capstone project'), c('CS1010')];

describe('examSeason', () => {
  it('is reading or exam inside those ranges and null outside', () => {
    expect(examSeason(sem, at('2026-11-14'), calendar)).toBe('reading');
    expect(examSeason(sem, at('2026-11-20'), calendar)).toBe('reading');
    expect(examSeason(sem, at('2026-11-21'), calendar)).toBe('exam');
    expect(examSeason(sem, at('2026-12-05'), calendar)).toBe('exam');
    expect(examSeason(sem, at('2026-12-06'), calendar)).toBeNull();
    expect(examSeason(sem, at('2026-10-01'), calendar)).toBeNull();
  });
  it('is null for special terms and unknown years', () => {
    expect(examSeason({ ...sem, type: 3 }, at('2026-11-15'), calendar)).toBeNull();
    expect(examSeason({ nusmodsYear: '2030-2031', type: 1 }, at('2026-11-15'), calendar)).toBeNull();
  });
});

describe('buildDeck pool', () => {
  const exams = [{ code: 'IS3103', date: '2026-11-27T01:00:00Z' }];
  it('uses only the current semester in exam season', () => {
    const d = buildDeck({ season: 'exam', allCourses: all, currentCourses: current, exams, now: at('2026-11-23') })!;
    expect(d.normal.map((m) => m.code)).toEqual(['IS2109', 'IS3103']);
    expect(d.normal[0]!.aria).toBe('Whack IS2109');
  });
  it('uses every course the rest of the year', () => {
    const d = buildDeck({ season: null, allCourses: all, currentCourses: current, exams: [], now: at('2026-10-01') })!;
    expect(d.normal.map((m) => m.code)).toEqual(['IS2109', 'IS3103', 'IS4108', 'CS1010']);
  });
  it('is null without courses', () => {
    expect(buildDeck({ season: null, allCourses: [], currentCourses: [], exams: [], now: new Date() })).toBeNull();
  });
});

describe('buildDeck golden and trap', () => {
  const now = at('2026-11-23');
  it('gold is the nearest upcoming exam of the semester in exam season', () => {
    const exams = [
      { code: 'IS3103', date: '2026-11-27T01:00:00Z' },
      { code: 'IS2109', date: '2026-11-25T01:00:00Z' },
      { code: 'IS4108', date: '2026-11-24T01:00:00Z' },
      { code: 'IS1128', date: '2026-11-20T01:00:00Z' },
    ];
    const d = buildDeck({ season: 'exam', allCourses: all, currentCourses: current, exams, now })!;
    expect(d.golden).toMatchObject({ code: 'IS2109', sub: 'exam in 2 days', kind: 'golden' });
    expect(d.trap.code).toBe('Sleep 💤');
  });
  it('gold falls back to the capstone with no exam dates, and is the capstone outside exam season', () => {
    const noExam = buildDeck({ season: 'exam', allCourses: all, currentCourses: current, exams: [], now })!;
    expect(noExam.golden?.code).toBe('IS3103');
    const off = buildDeck({ season: null, allCourses: all, currentCourses: current, exams: [], now })!;
    expect(off.golden?.code).toBe('IS4108');
  });
  it('the trap is an exam card of a planned course outside exam season, else Sleep', () => {
    const exams = [{ code: 'IS2109', date: '2027-04-26T01:00:00Z' }];
    const d = buildDeck({ season: null, allCourses: all, currentCourses: current, exams, now: at('2026-10-01') })!;
    expect(d.trap).toMatchObject({ kind: 'trap', code: 'IS2109 exam', sub: '26 Apr' });
    expect(buildDeck({ season: null, allCourses: all, currentCourses: current, exams: [], now })!.trap.code).toBe('Sleep 💤');
  });
});

describe('helpers', () => {
  it('picks a named capstone, else the highest level', () => {
    expect(pickCapstone([c('IS4108'), c('CS1010', 'Capstone')])?.code).toBe('CS1010');
    expect(pickCapstone([c('CS1010'), c('IS3103'), c('IS2109')])?.code).toBe('IS3103');
    expect(pickCapstone([])).toBeUndefined();
  });
  it('counts Singapore days', () => {
    expect(daysUntil('2026-11-25T01:00:00Z', at('2026-11-23'))).toBe(2);
  });
  it('finds slots with no class', () => {
    const slots = emptySlots(['Monday'], [8, 9, 10, 11], [{ day: 'Monday', startTime: '0900', endTime: '1100' }]);
    expect(slots.map((s) => s.hour)).toEqual([8, 11]);
  });
});
