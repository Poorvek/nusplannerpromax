import type { Lesson } from './schemas';

/** NUSMods' short names for lesson types, as used in share links. */
export const LESSON_ABBR: Record<string, string> = {
  Lecture: 'LEC',
  Tutorial: 'TUT',
  Laboratory: 'LAB',
  Recitation: 'REC',
  'Sectional Teaching': 'SEC',
  'Seminar-Style Module Class': 'SEM',
  'Packaged Lecture': 'PLEC',
  'Packaged Tutorial': 'PTUT',
  'Design Lecture': 'DLEC',
  'Tutorial Type 2': 'TUT2',
  'Tutorial Type 3': 'TUT3',
  Workshop: 'WS',
  'Mini-Project': 'MP',
};
const ABBR_LESSON = Object.fromEntries(Object.entries(LESSON_ABBR).map(([k, v]) => [v, k]));

export const abbreviate = (lessonType: string) => LESSON_ABBR[lessonType] ?? lessonType;

/** Chosen class number per lesson type, e.g. { Lecture: '1', Tutorial: '08' }. */
export type ClassChoice = Record<string, string>;

/** Lessons grouped by type, then by class number. A class can meet more than once a week. */
export function lessonGroups(lessons: readonly Lesson[]): Record<string, Record<string, Lesson[]>> {
  const out: Record<string, Record<string, Lesson[]>> = {};
  for (const l of lessons) ((out[l.lessonType] ??= {})[l.classNo] ??= []).push(l);
  return out;
}

const naturalSort = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** The first class of every lesson type: what NUSMods picks when you add a module. */
export function defaultChoice(lessons: readonly Lesson[]): ClassChoice {
  const out: ClassChoice = {};
  for (const [type, classes] of Object.entries(lessonGroups(lessons))) out[type] = Object.keys(classes).sort(naturalSort)[0]!;
  return out;
}

/** Fills in any lesson type without a valid choice, keeping valid ones. */
export function completeChoice(lessons: readonly Lesson[], choice: ClassChoice | undefined): ClassChoice {
  const groups = lessonGroups(lessons);
  const out = defaultChoice(lessons);
  for (const [type, cls] of Object.entries(choice ?? {})) if (groups[type]?.[cls]) out[type] = cls;
  return out;
}

export const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2, 4));

function weeksOverlap(a: Lesson['weeks'], b: Lesson['weeks']): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.some((w) => b.includes(w));
  return true; // date-range weeks: assume they can overlap rather than hide a clash
}

export interface PlacedLesson extends Lesson {
  code: string;
}

/** Pairs of chosen lessons that meet at the same time on the same day in at least one shared week. */
export function findClashes(lessons: readonly PlacedLesson[]): [PlacedLesson, PlacedLesson][] {
  const out: [PlacedLesson, PlacedLesson][] = [];
  for (let i = 0; i < lessons.length; i++) {
    for (let j = i + 1; j < lessons.length; j++) {
      const a = lessons[i]!;
      const b = lessons[j]!;
      if (a.code === b.code && a.lessonType === b.lessonType && a.classNo === b.classNo) continue;
      if (a.day !== b.day) continue;
      if (minutes(a.startTime) < minutes(b.endTime) && minutes(b.startTime) < minutes(a.endTime) && weeksOverlap(a.weeks, b.weeks)) out.push([a, b]);
    }
  }
  return out;
}

/** https://nusmods.com/timetable/sem-1/share?CS2030=LEC:1,LAB:08&IS1108=TUT:3 */
export function shareUrl(semester: number, choices: Record<string, ClassChoice>): string {
  const query = Object.entries(choices)
    .map(([code, c]) => `${code}=${Object.entries(c).map(([type, cls]) => `${abbreviate(type)}:${cls}`).join(',')}`)
    .join('&');
  return `https://nusmods.com/timetable/sem-${semester}/share?${query}`;
}

export interface ParsedShare {
  semester: number;
  /** Lesson types are full names; class numbers as written. Index form "(0,1)" is kept as "#0" for the caller to resolve. */
  modules: Record<string, ClassChoice>;
}

/** Reads a NUSMods share link. Returns null when it is not one. */
export function parseShareUrl(text: string): ParsedShare | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  const m = /^\/timetable\/sem-([1-4])\/share$/.exec(url.pathname);
  if (url.protocol !== 'https:' || url.hostname !== 'nusmods.com' || !m) return null;
  const modules: Record<string, ClassChoice> = {};
  for (const [key, value] of url.searchParams.entries()) {
    const code = key.toUpperCase();
    if (!/^[A-Z]{2,4}\d{4}[A-Z]{0,3}$/.test(code)) continue;
    const choice: ClassChoice = {};
    for (const part of value.split(/[;,](?![^(]*\))/)) {
      const i = part.indexOf(':');
      if (i < 0) continue;
      const abbr = part.slice(0, i);
      const rest = part.slice(i + 1);
      const index = /^\(([\d,]+)\)$/.exec(rest);
      choice[ABBR_LESSON[abbr] ?? abbr] = index ? `#${index[1]!.split(',')[0]}` : rest;
    }
    modules[code] = choice;
  }
  return { semester: Number(m[1]), modules };
}

/** Resolves a parsed choice against real lessons, including NUSMods' newer index form. */
export function resolveSharedChoice(lessons: readonly Lesson[], shared: ClassChoice): ClassChoice {
  const resolved: ClassChoice = {};
  for (const [type, cls] of Object.entries(shared)) {
    if (cls.startsWith('#')) {
      const l = lessons[Number(cls.slice(1))];
      if (l) resolved[l.lessonType] = l.classNo;
    } else resolved[type] = cls;
  }
  return completeChoice(lessons, resolved);
}
