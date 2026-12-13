import type { Semester } from '@plannerpromax/domain';
import { academicCalendar, type AcademicCalendar, type SemesterCalendar } from '@/lib/academic-calendar';

export type Season = 'reading' | 'exam' | null;
export type CardKind = 'normal' | 'golden' | 'trap';

export interface PoolCourse {
  code: string;
  title: string;
  colour: string;
}

export interface ExamInfo {
  code: string;
  /** ISO instant, as NUSMods gives it. */
  date: string;
}

export interface ModCard {
  id: string;
  kind: CardKind;
  /** Big line on the card. */
  code: string;
  /** Small line under it. */
  sub: string;
  colour: string;
  aria: string;
}

export interface Deck {
  normal: ModCard[];
  golden: ModCard | null;
  trap: ModCard;
}

const SGT_OFFSET = 8 * 3_600_000;
const DAY_MS = 86_400_000;
const TRAP_RED = '#ff4d5e';
const GOLD = '#ffb800';

/** Today in Singapore as yyyy-mm-dd. */
export const sgtDay = (now: Date) => new Date(now.getTime() + SGT_OFFSET).toISOString().slice(0, 10);

export function semesterCalendar(sem: Pick<Semester, 'nusmodsYear' | 'type'>, calendar: AcademicCalendar = academicCalendar): SemesterCalendar | undefined {
  const year = calendar.years[sem.nusmodsYear.slice(0, 4)];
  return sem.type === 1 ? year?.sem1 : sem.type === 2 ? year?.sem2 : undefined;
}

/** Reading week or the exam period of a semester, by the official calendar. Special terms have neither. */
export function examSeason(sem: Pick<Semester, 'nusmodsYear' | 'type'> | undefined, now: Date, calendar: AcademicCalendar = academicCalendar): Season {
  const cal = sem && semesterCalendar(sem, calendar);
  if (!cal) return null;
  const today = sgtDay(now);
  if (today >= cal.reading[0] && today <= cal.reading[1]) return 'reading';
  if (today >= cal.exams[0] && today <= cal.exams[1]) return 'exam';
  return null;
}

/** The course level from its number: IS4108 is 4, CS1010 is 1. */
export function levelOf(code: string): number {
  const m = /\d/.exec(code);
  return m ? Number(m[0]) : 0;
}

/** A course that names itself a capstone or thesis, else the highest level, else the last by code. */
export function pickCapstone(courses: readonly PoolCourse[]): PoolCourse | undefined {
  const named = courses.find((c) => /capstone|dissertation|thesis|honours project/i.test(c.title));
  if (named) return named;
  return [...courses].sort((a, b) => levelOf(a.code) - levelOf(b.code) || a.code.localeCompare(b.code)).at(-1);
}

/** Whole Singapore days from now to the date. */
export const daysUntil = (iso: string, now: Date) => Math.floor((Date.parse(iso) + SGT_OFFSET) / DAY_MS) - Math.floor((now.getTime() + SGT_OFFSET) / DAY_MS);

const when = (days: number) => (days <= 0 ? 'exam today' : days === 1 ? 'exam tomorrow' : `exam in ${days} days`);

/** "26 Apr" */
export const examDay = (iso: string) => new Date(iso).toLocaleString('en-SG', { timeZone: 'Asia/Singapore', day: 'numeric', month: 'short' });

const nearestExam = (exams: readonly ExamInfo[], now: Date, codes?: ReadonlySet<string>) =>
  exams.filter((e) => Date.parse(e.date) > now.getTime() && (!codes || codes.has(e.code))).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0];

/**
 * The cards a round can show.
 * In reading week or the exam period: only this semester's courses. Otherwise every course in the plan.
 * Gold: the nearest exam in exam season, else the capstone. Trap: Sleep in exam season, else an exam card.
 * `exams` are the exam dates of the courses the cards come from.
 */
export function buildDeck(opts: { season: Season; allCourses: readonly PoolCourse[]; currentCourses: readonly PoolCourse[]; exams: readonly ExamInfo[]; now: Date }): Deck | null {
  const { season, allCourses, currentCourses, exams, now } = opts;
  const pool = season ? currentCourses : allCourses;
  if (!pool.length) return null;
  const normal = pool.map<ModCard>((c) => ({ id: `n-${c.code}`, kind: 'normal', code: c.code, sub: c.title, colour: c.colour, aria: `Whack ${c.code}` }));

  let golden: ModCard | null = null;
  const poolCodes = new Set(pool.map((c) => c.code));
  const exam = season ? nearestExam(exams, now, poolCodes) : undefined;
  if (exam) {
    const label = `${exam.code} · ${when(daysUntil(exam.date, now))}`;
    golden = { id: 'golden', kind: 'golden', code: exam.code, sub: when(daysUntil(exam.date, now)), colour: GOLD, aria: `Whack ${label}, bonus` };
  } else {
    const cap = pickCapstone(pool);
    if (cap) golden = { id: 'golden', kind: 'golden', code: cap.code, sub: 'Bonus +3', colour: GOLD, aria: `Whack ${cap.code}, bonus` };
  }

  let trap: ModCard = { id: 'trap', kind: 'trap', code: 'Sleep 💤', sub: 'Costs 2', colour: TRAP_RED, aria: 'Avoid Sleep, it costs points' };
  if (!season) {
    const upcoming = nearestExam(exams, now, new Set(allCourses.map((c) => c.code))) ?? exams.find((e) => allCourses.some((c) => c.code === e.code));
    if (upcoming)
      trap = { id: 'trap', kind: 'trap', code: `${upcoming.code} exam`, sub: examDay(upcoming.date), colour: TRAP_RED, aria: `Avoid ${upcoming.code} exam, it costs points` };
  }
  return { normal, golden, trap };
}

/** Hour slots with no chosen class, as "Day-hour" keys. */
export function emptySlots(
  days: readonly string[],
  hours: readonly number[],
  lessons: readonly { day: string; startTime: string; endTime: string }[],
): { day: string; hour: number }[] {
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(2, 4));
  const out: { day: string; hour: number }[] = [];
  for (const day of days) {
    const today = lessons.filter((l) => l.day === day);
    for (const hour of hours) if (!today.some((l) => mins(l.startTime) < (hour + 1) * 60 && mins(l.endTime) > hour * 60)) out.push({ day, hour });
  }
  return out;
}
