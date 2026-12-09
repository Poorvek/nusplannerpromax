import { describe, expect, it } from 'vitest';
import { completeChoice, defaultChoice, findClashes, parseShareUrl, resolveSharedChoice, shareUrl, type PlacedLesson } from '../src';
import type { Lesson } from '../src';

const lesson = (lessonType: string, classNo: string, day: string, startTime: string, endTime: string, weeks: number[] = [1, 2, 3]): Lesson => ({
  lessonType,
  classNo,
  day,
  startTime,
  endTime,
  venue: '',
  weeks,
});
const lessons = [lesson('Lecture', '1', 'Monday', '1000', '1200'), lesson('Tutorial', '08', 'Tuesday', '0900', '1000'), lesson('Tutorial', '02', 'Wednesday', '0900', '1000')];

describe('timetable', () => {
  it('defaults to the first class of each lesson type', () => {
    expect(defaultChoice(lessons)).toEqual({ Lecture: '1', Tutorial: '02' });
    expect(completeChoice(lessons, { Tutorial: '08', Lab: '9' })).toEqual({ Lecture: '1', Tutorial: '08' });
  });

  it('finds clashes only when days, times and weeks overlap', () => {
    const a: PlacedLesson = { ...lesson('Lecture', '1', 'Monday', '1000', '1200'), code: 'CS2030' };
    const b: PlacedLesson = { ...lesson('Tutorial', '3', 'Monday', '1100', '1200'), code: 'IS1108' };
    const c: PlacedLesson = { ...lesson('Tutorial', '4', 'Monday', '1200', '1300'), code: 'IS1108' };
    const d: PlacedLesson = { ...lesson('Lab', '1', 'Monday', '1000', '1100', [7, 8]), code: 'MA1521' };
    expect(findClashes([a, b, c, d]).map(([x, y]) => `${x.code}-${y.code}`)).toEqual(['CS2030-IS1108']);
  });

  it('round-trips share links, including the index form', () => {
    const url = shareUrl(2, { CS2030: { Lecture: '1', Laboratory: '08' } });
    expect(url).toBe('https://nusmods.com/timetable/sem-2/share?CS2030=LEC:1,LAB:08');
    expect(parseShareUrl(url)).toEqual({ semester: 2, modules: { CS2030: { Lecture: '1', Laboratory: '08' } } });
    const indexed = parseShareUrl('https://nusmods.com/timetable/sem-1/share?IS1108=TUT:(2)');
    expect(resolveSharedChoice(lessons, indexed!.modules.IS1108!)).toEqual({ Lecture: '1', Tutorial: '02' });
    expect(parseShareUrl('https://example.com/timetable/sem-1/share?A=1')).toBeNull();
  });
});
