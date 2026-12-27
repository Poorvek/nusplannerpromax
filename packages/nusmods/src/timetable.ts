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

/** Weeks for a block, short: "Weeks 2–13", "Week 7", "Weeks 3, 5, 7…". Empty when the data has no week list. */
export function formatWeeks(weeks: Lesson['weeks']): string {
  const list = Array.isArray(weeks) ? weeks : (weeks.weeks ?? []);
  const w = [...new Set(list)].sort((a, b) => a - b);
  if (w.length === 0) return '';
  if (w.length === 1) return `Week ${w[0]}`;
  if (w.length > 2 && w.every((n, i) => i === 0 || n === w[i - 1]! + 1)) return `Weeks ${w[0]}–${w[w.length - 1]}`;
  return w.length <= 3 ? `Weeks ${w.join(', ')}` : `Weeks ${w.slice(0, 3).join(', ')}…`;
}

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

const sameClass = (a: PlacedLesson, b: PlacedLesson) => a.code === b.code && a.lessonType === b.lessonType && a.classNo === b.classNo;

function clashes(a: PlacedLesson, b: PlacedLesson): boolean {
  if (sameClass(a, b) || a.day !== b.day) return false;
  return minutes(a.startTime) < minutes(b.endTime) && minutes(b.startTime) < minutes(a.endTime) && weeksOverlap(a.weeks, b.weeks);
}

/** Pairs of chosen lessons that meet at the same time on the same day in at least one shared week. */
export function findClashes(lessons: readonly PlacedLesson[]): [PlacedLesson, PlacedLesson][] {
  const out: [PlacedLesson, PlacedLesson][] = [];
  for (let i = 0; i < lessons.length; i++) {
    for (let j = i + 1; j < lessons.length; j++) if (clashes(lessons[i]!, lessons[j]!)) out.push([lessons[i]!, lessons[j]!]);
  }
  return out;
}

/**
 * Classes of one lesson type that would clash with the rest of the timetable if swapped in.
 * `others` are the chosen lessons; the class being replaced (same code and lesson type) is ignored.
 */
export function clashingClasses(code: string, lessonType: string, candidates: readonly PlacedLesson[], others: readonly PlacedLesson[]): Set<string> {
  const rest = others.filter((o) => !(o.code === code && o.lessonType === lessonType));
  const out = new Set<string>();
  for (const c of candidates) if (c.code === code && c.lessonType === lessonType && rest.some((o) => clashes(c, o))) out.add(c.classNo);
  return out;
}

interface Slot {
  code: string;
  type: string;
  /** Candidate classes, each with its lessons. */
  options: { classNo: string; lessons: PlacedLesson[] }[];
}

/**
 * Picks a class for every lesson type of every module. Classes in `manual` stay as they are; the rest are chosen
 * so that nothing clashes when possible (fewest-options-first backtracking, first class wins ties).
 * When no clash-free combination exists, or the search hits `nodeLimit`, falls back to the fewest clashes.
 */
export function solveChoices(
  modules: readonly { code: string; lessons: readonly Lesson[] }[],
  manual: Record<string, ClassChoice | undefined> = {},
  nodeLimit = 20_000,
  /** Lessons already settled elsewhere, such as classes the student teaches. */
  busy: readonly PlacedLesson[] = [],
): Record<string, ClassChoice> {
  const out: Record<string, ClassChoice> = {};
  const fixed: PlacedLesson[] = [...busy];
  const free: Slot[] = [];
  for (const { code, lessons } of modules) {
    out[code] = {};
    for (const [type, classes] of Object.entries(lessonGroups(lessons))) {
      const options = Object.keys(classes)
        .sort(naturalSort)
        .map((classNo) => ({ classNo, lessons: classes[classNo]!.map((l) => ({ ...l, code })) }));
      const wanted = manual[code]?.[type];
      const pinned = options.find((o) => o.classNo === wanted) ?? (options.length === 1 ? options[0] : undefined);
      if (pinned) {
        out[code]![type] = pinned.classNo;
        fixed.push(...pinned.lessons);
      } else free.push({ code, type, options });
    }
  }
  free.sort((a, b) => a.options.length - b.options.length);

  const assigned = [...fixed];
  const count = (ls: PlacedLesson[]) => ls.reduce((n, l) => n + assigned.filter((a) => clashes(l, a)).length, 0);
  let nodes = 0;
  const search = (i: number): boolean => {
    if (i === free.length) return true;
    const slot = free[i]!;
    for (const o of slot.options) {
      if (++nodes > nodeLimit) return false;
      if (count(o.lessons) > 0) continue;
      assigned.push(...o.lessons);
      out[slot.code]![slot.type] = o.classNo;
      if (search(i + 1)) return true;
      assigned.length -= o.lessons.length;
      if (nodes > nodeLimit) return false;
    }
    return false;
  };
  if (search(0)) return out;

  assigned.length = fixed.length;
  for (const slot of free) {
    let best = slot.options[0]!;
    let bestCount = Infinity;
    for (const o of slot.options) {
      const n = count(o.lessons);
      if (n < bestCount) [best, bestCount] = [o, n];
    }
    out[slot.code]![slot.type] = best.classNo;
    assigned.push(...best.lessons);
  }
  return out;
}

/** NUSMods' path for each semester number. */
const SEM_PATH: Readonly<Record<number, string>> = { 1: 'sem-1', 2: 'sem-2', 3: 'st-i', 4: 'st-ii' };

/** Classes a student teaches: every class number they take, per lesson type. */
export type TaughtClasses = Record<string, string[]>;

/** The lessons of the classes a student teaches. */
export const taughtLessons = (lessons: readonly Lesson[], taught: TaughtClasses): Lesson[] => lessons.filter((l) => taught[l.lessonType]?.includes(l.classNo));

/**
 * https://nusmods.com/timetable/sem-1/share?CS2030=LEC:1,LAB:08&IS1108=TUT:3
 * Taught courses use NUSMods' own form, "CS1010=TUT:(4,5)&ta=CS1010": the numbers are places in the course's lesson list.
 */
export function shareUrl(
  semester: number,
  choices: Record<string, ClassChoice>,
  extra: { hidden?: readonly string[]; ta?: Record<string, { lessons: readonly Lesson[]; taught: TaughtClasses }> } = {},
): string {
  const ta = Object.entries(extra.ta ?? {});
  const query = Object.entries(choices)
    .map(
      ([code, c]) =>
        `${code}=${Object.entries(c)
          .map(([type, cls]) => `${abbreviate(type)}:${cls}`)
          .join(',')}`,
    )
    .concat(
      ta.map(([code, { lessons, taught }]) => {
        const places = Object.keys(taught).flatMap((type) => {
          const at = lessons.flatMap((l, i) => (l.lessonType === type && taught[type]!.includes(l.classNo) ? [i] : []));
          return at.length ? [`${abbreviate(type)}:(${at.join(',')})`] : [];
        });
        return `${code}=${places.join(';')}`;
      }),
      extra.hidden?.length ? `hidden=${extra.hidden.join(',')}` : [],
      ta.length ? `ta=${ta.map(([code]) => code).join(',')}` : [],
    )
    .join('&');
  return `https://nusmods.com/timetable/${SEM_PATH[semester]}/share?${query}`;
}

export interface ParsedShare {
  semester: number;
  /** Lesson types are full names; class numbers as written. Index form "(0,1)" is kept as "#0" for the caller to resolve. */
  modules: Record<string, ClassChoice>;
  hidden: string[];
  /** Taught courses, each with its classes as written: [lesson type, class]. Resolve them with `resolveTaught`. */
  ta: Record<string, [type: string, cls: string][]>;
}

const CODE = /^[A-Z]{2,4}\d{4}[A-Z]{0,3}$/;

/** "TUT:(4,5);LAB:(2|TUE|1600|...)" as pairs. A number in brackets is a place in the lesson list, kept as "#4". */
function taughtPairs(value: string): [string, string][] {
  return value.split(/[;,](?![^(]*\))/).flatMap((part) => {
    const i = part.indexOf(':');
    if (i < 0) return [];
    const type = ABBR_LESSON[part.slice(0, i)] ?? part.slice(0, i);
    const list = /^\((.*)\)$/.exec(part.slice(i + 1))?.[1];
    if (list === undefined) return [[type, part.slice(i + 1)] as [string, string]];
    return list.split(',').map((x): [string, string] => [type, /^\d+$/.test(x) ? `#${x}` : x.split('|')[0]!]);
  });
}

/** Reads a NUSMods share link. Returns null when it is not one. */
export function parseShareUrl(text: string): ParsedShare | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  const m = /^\/timetable\/(sem-([1-4])|st-i|st-ii)\/share$/.exec(url.pathname);
  if (url.protocol !== 'https:' || url.hostname !== 'nusmods.com' || !m) return null;
  const modules: Record<string, ClassChoice> = {};
  const hidden = url.searchParams.getAll('hidden').flatMap((v) => v.split(','));
  const ta: ParsedShare['ta'] = {};
  // "ta=CS1010,CS2030", or in older links "ta=CS1010(TUT:2,TUT:3)".
  for (const [, code, classes] of url.searchParams
    .getAll('ta')
    .join(',')
    .matchAll(/([A-Z0-9]+)(?:\(([^)]*)\))?/g))
    if (CODE.test(code!)) ta[code!] = taughtPairs(classes ?? url.searchParams.get(code!) ?? '');
  for (const [key, value] of url.searchParams.entries()) {
    const code = key.toUpperCase();
    if (!CODE.test(code) || ta[code]) continue;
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
  return { semester: m[2] ? Number(m[2]) : m[1] === 'st-i' ? 3 : 4, modules, hidden: hidden.filter((c) => CODE.test(c)), ta };
}

/** The classes of a taught course that really exist, from a parsed link. */
export function resolveTaught(lessons: readonly Lesson[], pairs: readonly [string, string][]): TaughtClasses {
  const out: TaughtClasses = {};
  for (const [type, cls] of pairs) {
    const l = cls.startsWith('#') ? lessons[Number(cls.slice(1))] : lessons.find((x) => x.lessonType === type && x.classNo === cls);
    if (l && l.lessonType === type && !out[type]?.includes(l.classNo)) (out[type] ??= []).push(l.classNo);
  }
  return out;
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
