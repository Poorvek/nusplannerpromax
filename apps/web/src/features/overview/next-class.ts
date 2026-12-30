import { minutes, type PlacedLesson } from '@plannerpromax/nusmods';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SGT_OFFSET = 8 * 3_600_000;

/** Singapore wall-clock parts for an instant. Singapore has no daylight saving, so a fixed offset is exact. */
export function sgt(now: Date) {
  const d = new Date(now.getTime() + SGT_OFFSET);
  return { dayIndex: (d.getUTCDay() + 6) % 7, minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), dayNumber: Math.floor(d.getTime() / 86_400_000) };
}

export const clock = (hhmm: string) => {
  const m = minutes(hhmm);
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** By the hour in Singapore. */
export function greeting(now: Date): string {
  const h = Math.floor(sgt(now).minutes / 60);
  return h < 5 || h >= 23 ? 'Up late?' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** A day with classes still to come. */
export interface ClassDay<T> {
  /** 0 is today. */
  offset: number;
  /** "Mon 11 Jan", with the year when it is months away in another year. */
  date: string;
  /** The class on now, or the next one. */
  next: T;
  /** "Now, until 12:00", "in 25 min", "tomorrow", "in 14 days". */
  when: string;
  /** The classes after it that day, in order. */
  later: T[];
}

/** The semester's dates, when NUS has published them. Without them, lessons repeat every week from today. */
export interface TeachingTerm {
  classesStart: string;
  recess: [string, string];
  reading: [string, string];
  /** yyyy-mm-dd days with no classes. */
  holidays?: ReadonlySet<string>;
}

/** Days since 1970 for a yyyy-mm-dd date, and back. */
export const dayNumber = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
export const isoOf = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);

/**
 * The teaching week (1 to 13) a day falls in, or null on days without classes: before the semester,
 * recess week, and from reading week on. Week 7 is the week after recess.
 */
export function teachingWeek(day: number, term: TeachingTerm): number | null {
  const start = dayNumber(term.classesStart);
  const [recessStart, recessEnd] = term.recess.map(dayNumber) as [number, number];
  if (day < start || day >= dayNumber(term.reading[0]) || (day >= recessStart && day <= recessEnd)) return null;
  return Math.floor((day - start) / 7) + 1 - (day > recessEnd ? 1 : 0);
}

/** Whether a lesson meets on a day of the given teaching week. */
export function meetsOn(l: PlacedLesson, day: number, week: number): boolean {
  if (Array.isArray(l.weeks)) return l.weeks.length === 0 || l.weeks.includes(week);
  const { start, end, weekInterval = 1, weeks } = l.weeks;
  if (day < dayNumber(start) || day > dayNumber(end)) return false;
  // Weeks since the first one: some of these lessons meet every other week, or in listed weeks only.
  const since = Math.floor((day - dayNumber(start)) / 7);
  return weeks?.length ? weeks.includes(since + 1) : since % weekInterval === 0;
}

/** "Mon 11 Jan", with the year when it is months away in another year. */
const shortDay = (day: number, today: number) => {
  const d = new Date(day * 86_400_000);
  const year = d.getUTCFullYear() !== new Date(today * 86_400_000).getUTCFullYear() && day - today > 60 ? ` ${d.getUTCFullYear()}` : '';
  return `${DAYS[(d.getUTCDay() + 6) % 7]!.slice(0, 3)} ${d.getUTCDate()} ${d.toLocaleString('en-SG', { month: 'short', timeZone: 'UTC' })}${year}`;
};

/**
 * The first day from `now`, in Singapore time, with a class that has not ended. With the semester's dates it skips days before
 * classes start, recess, reading week on, public holidays and weeks a lesson does not meet. Without them it looks a week ahead.
 */
export function nextClassDay<T extends PlacedLesson>(lessons: readonly T[], now = new Date(), term?: TeachingTerm): ClassDay<T> | null {
  const t = sgt(now);
  // Without dates, 8 days so a weekly class that already ended today shows next week.
  const horizon = term ? Math.max(0, dayNumber(term.reading[0]) - t.dayNumber) : 8;
  for (let offset = 0; offset < horizon; offset++) {
    const dayNo = t.dayNumber + offset;
    const day = DAYS[(t.dayIndex + offset) % 7]!;
    let week = 0;
    if (term) {
      const w = teachingWeek(dayNo, term);
      if (w === null || term.holidays?.has(isoOf(dayNo))) continue;
      week = w;
    }
    const [next, ...later] = lessons
      .filter((l) => l.day === day && (offset > 0 || minutes(l.endTime) > t.minutes) && (!term || meetsOn(l, dayNo, week)))
      .sort((a, b) => minutes(a.startTime) - minutes(b.startTime));
    if (!next) continue;
    const until = minutes(next.startTime) - t.minutes;
    const when =
      offset > 0
        ? offset === 1
          ? 'tomorrow'
          : `in ${offset} days`
        : until <= 0
          ? `Now, until ${clock(next.endTime)}`
          : `in ${[until >= 60 && `${Math.floor(until / 60)} h`, until % 60 > 0 && `${until % 60} min`].filter(Boolean).join(' ')}`;
    return { offset, date: shortDay(dayNo, t.dayNumber), next, when, later };
  }
  return null;
}

/** "CS2040S exam in 12 days · Tue 2 May, 13:00" for the nearest exam that has not started yet. */
export function examCountdown(exams: readonly { code: string; date: string }[], now = new Date()): string | null {
  const next = exams.filter((e) => Date.parse(e.date) > now.getTime()).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0];
  if (!next) return null;
  const days = sgt(new Date(next.date)).dayNumber - sgt(now).dayNumber;
  const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
  const fmt = (o: Intl.DateTimeFormatOptions) => new Date(next.date).toLocaleString('en-SG', { timeZone: 'Asia/Singapore', ...o });
  const date = `${fmt({ weekday: 'short' })} ${fmt({ day: 'numeric', month: 'short' })}, ${fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
  return `${next.code} exam ${when} · ${date}`;
}

/**
 * Whether lessons have stopped for the semester. NUS has a reading week before exams, so classes are over
 * from a week before the first exam. Without exam dates we can't tell, so lessons keep showing.
 */
export function teachingOver(exams: readonly { date: string }[], now = new Date()): boolean {
  const first = Math.min(...exams.map((e) => Date.parse(e.date)).filter((t) => !Number.isNaN(t)));
  return Number.isFinite(first) && now.getTime() >= first - 7 * 86_400_000;
}
