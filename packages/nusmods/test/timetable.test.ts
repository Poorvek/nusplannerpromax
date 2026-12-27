import { describe, expect, it } from 'vitest';
import {
  formatWeeks,
  completeChoice,
  defaultChoice,
  findClashes,
  clashingClasses,
  parseShareUrl,
  solveChoices,
  resolveSharedChoice,
  resolveTaught,
  shareUrl,
  type PlacedLesson,
} from '../src';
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
    expect(parseShareUrl(url)).toEqual({ semester: 2, modules: { CS2030: { Lecture: '1', Laboratory: '08' } }, hidden: [], ta: {} });
    const indexed = parseShareUrl('https://nusmods.com/timetable/sem-1/share?IS1108=TUT:(2)');
    expect(resolveSharedChoice(lessons, indexed!.modules.IS1108!)).toEqual({ Lecture: '1', Tutorial: '02' });
    // Special terms have their own path names
    expect(shareUrl(3, {})).toContain('/timetable/st-i/share');
    expect(parseShareUrl('https://nusmods.com/timetable/st-ii/share?CS1010=LEC:1')?.semester).toBe(4);
    expect(parseShareUrl('https://example.com/timetable/sem-1/share?A=1')).toBeNull();
  });

  describe('solveChoices', () => {
    const lec = lesson('Lecture', '1', 'Monday', '0900', '1000');
    const tut = (no: string, day: string, start: string, end: string, weeks?: number[]) => lesson('Tutorial', no, day, start, end, weeks);
    const clashCount = (mods: { code: string; lessons: Lesson[] }[], c: Record<string, Record<string, string>>) =>
      findClashes(mods.flatMap((m) => m.lessons.filter((l) => c[m.code]![l.lessonType] === l.classNo).map((l) => ({ ...l, code: m.code })))).length;

    it('avoids a clash the first-class default would hit', () => {
      const mods = [
        { code: 'A', lessons: [lec] },
        { code: 'B', lessons: [tut('01', 'Monday', '0900', '1000'), tut('02', 'Tuesday', '0900', '1000')] },
      ];
      const out = solveChoices(mods, {});
      expect(out.B).toEqual({ Tutorial: '02' });
      expect(clashCount(mods, out)).toBe(0);
    });

    it('backtracks when an early choice blocks a later one', () => {
      const mods = [
        { code: 'A', lessons: [tut('01', 'Monday', '0900', '1000'), tut('02', 'Tuesday', '0900', '1000'), tut('03', 'Friday', '0900', '1000')] },
        { code: 'B', lessons: [tut('01', 'Monday', '0900', '1000'), tut('02', 'Tuesday', '0900', '1000')] },
        { code: 'C', lessons: [tut('01', 'Monday', '0900', '1000'), tut('02', 'Wednesday', '0900', '1000')] },
      ];
      expect(clashCount(mods, solveChoices(mods, {}))).toBe(0);
    });

    it('ignores lessons that do not share weeks', () => {
      const mods = [
        { code: 'A', lessons: [lec] },
        { code: 'B', lessons: [tut('01', 'Monday', '0900', '1000', [7, 8]), tut('02', 'Tuesday', '0900', '1000')] },
      ];
      expect(solveChoices(mods, {}).B).toEqual({ Tutorial: '01' });
    });

    it('falls back to the first class when everything clashes', () => {
      const mods = [
        { code: 'A', lessons: [lec] },
        { code: 'B', lessons: [tut('01', 'Monday', '0900', '1000'), tut('02', 'Monday', '0930', '1030')] },
      ];
      const out = solveChoices(mods, {});
      expect(out.B).toEqual({ Tutorial: '01' });
      expect(clashCount(mods, out)).toBe(1);
    });

    it('keeps manual choices, even clashing ones, and plans around them', () => {
      const mods = [
        { code: 'A', lessons: [tut('01', 'Monday', '0900', '1000'), tut('02', 'Tuesday', '0900', '1000')] },
        { code: 'B', lessons: [tut('01', 'Monday', '0900', '1000'), tut('02', 'Tuesday', '0900', '1000')] },
      ];
      expect(solveChoices(mods, { A: { Tutorial: '01' } })).toEqual({ A: { Tutorial: '01' }, B: { Tutorial: '02' } });
      expect(solveChoices(mods, { A: { Tutorial: '01' }, B: { Tutorial: '01' } }).B).toEqual({ Tutorial: '01' });
    });

    it('stops at the node limit and still returns a full choice', () => {
      const mods = [{ code: 'A', lessons: [tut('01', 'Monday', '0900', '1000'), tut('02', 'Tuesday', '0900', '1000')] }];
      expect(solveChoices(mods, {}, 0)).toEqual({ A: { Tutorial: '01' } });
    });
  });
});

describe('hidden and taught courses in share links', () => {
  const l = (lessonType: string, classNo: string, day = 'Monday') => ({ lessonType, classNo, day, startTime: '1000', endTime: '1100', venue: 'LT1', weeks: [1] });
  const taught = [l('Lecture', '1'), l('Tutorial', '01'), l('Tutorial', '02'), l('Tutorial', '02', 'Friday'), l('Laboratory', 'B1')];

  it('writes them the way NUSMods does, and reads them back', () => {
    const url = shareUrl(1, { CS2030: { Lecture: '1' } }, { hidden: ['CS2030'], ta: { CS1010S: { lessons: taught, taught: { Tutorial: ['01', '02'], Laboratory: ['B1'] } } } });
    expect(url).toBe('https://nusmods.com/timetable/sem-1/share?CS2030=LEC:1&CS1010S=TUT:(1,2,3);LAB:(4)&hidden=CS2030&ta=CS1010S');
    const parsed = parseShareUrl(url)!;
    expect(parsed.hidden).toEqual(['CS2030']);
    // Not a course being taken.
    expect(Object.keys(parsed.modules)).toEqual(['CS2030']);
    expect(resolveTaught(taught, parsed.ta.CS1010S!)).toEqual({ Tutorial: ['01', '02'], Laboratory: ['B1'] });
  });

  it('reads the older and newer forms, and drops classes that no longer exist', () => {
    const read = (query: string) => resolveTaught(taught, parseShareUrl(`https://nusmods.com/timetable/sem-1/share?${query}`)!.ta.CS1010S!);
    expect(read('ta=CS1010S(TUT:01,TUT:99,LAB:B1),CS2107(TUT:8)')).toEqual({ Tutorial: ['01'], Laboratory: ['B1'] });
    expect(read('CS1010S=TUT:(02|MON|1000|1100|LT1|1);LAB:(B1|MON|1000|1100|LT1|1)&ta=CS1010S')).toEqual({ Tutorial: ['02'], Laboratory: ['B1'] });
    expect(read('CS1010S=&ta=CS1010S')).toEqual({});
  });

  it('plans the other courses around classes the student teaches', () => {
    const lessons = [l('Tutorial', '1'), l('Tutorial', '2', 'Friday')];
    expect(solveChoices([{ code: 'A', lessons }], {}, 20_000, [{ ...l('Tutorial', '9'), code: 'TA' }]).A).toEqual({ Tutorial: '2' });
  });
});

describe('formatWeeks', () => {
  it('writes ranges, single weeks and short lists compactly', () => {
    expect(formatWeeks([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])).toBe('Weeks 2–13');
    expect(formatWeeks([7])).toBe('Week 7');
    expect(formatWeeks([4, 5])).toBe('Weeks 4, 5');
    expect(formatWeeks([13, 3, 5])).toBe('Weeks 3, 5, 13');
  });
  it('cuts long gapped lists and handles missing weeks', () => {
    expect(formatWeeks([3, 5, 7, 9, 11, 13])).toBe('Weeks 3, 5, 7…');
    expect(formatWeeks([])).toBe('');
    expect(formatWeeks({ start: '2026-01-01', end: '2026-02-01' })).toBe('');
    expect(formatWeeks({ start: '2026-01-01', end: '2026-02-01', weeks: [1, 2, 3] })).toBe('Weeks 1–3');
  });
});

describe('clashingClasses', () => {
  const at = (code: string, lessonType: string, classNo: string, day: string, startTime: string, endTime: string) =>
    ({ code, lessonType, classNo, day, startTime, endTime, weeks: [1, 2, 3], venue: '' }) as unknown as PlacedLesson;

  it('flags the classes that overlap another course, ignoring the class being replaced', () => {
    const chosen = [at('IS3103', 'Recitation', 'G02', 'Monday', '1200', '1500'), at('IS1128', 'Lecture', '1', 'Monday', '1000', '1200')];
    const candidates = [
      at('IS3103', 'Recitation', 'G01', 'Monday', '0900', '1200'), // overlaps IS1128
      at('IS3103', 'Recitation', 'G03', 'Monday', '1500', '1800'), // free
      at('IS3103', 'Recitation', 'G04', 'Monday', '1300', '1400'), // only overlaps the class it replaces
    ];
    expect([...clashingClasses('IS3103', 'Recitation', candidates, chosen)]).toEqual(['G01']);
  });
});
