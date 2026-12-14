import { abbreviate, minutes, type PlacedLesson } from '@plannerpromax/nusmods';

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

export interface NextClass {
  text: string;
}

/** The semester's dates, when NUS has published them. Without them, lessons repeat every week from today. */
export interface TeachingTerm {
  classesStart: string;
  recess: [string, string];
  reading: [string, string];
  /** yyyy-mm-dd days with no classes. */
  holidays?: ReadonlySet<string>;
}

const dayNumber = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const isoOf = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);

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

function meetsOn(l: PlacedLesson, day: number, week: number): boolean {
  if (Array.isArray(l.weeks)) return l.weeks.length === 0 || l.weeks.includes(week);
  return day >= dayNumber(l.weeks.start) && day <= dayNumber(l.weeks.end);
}

/** "Mon 11 Jan", with the year when it is months away in another year. */
const shortDay = (day: number, today: number) => {
  const d = new Date(day * 86_400_000);
  const year = d.getUTCFullYear() !== new Date(today * 86_400_000).getUTCFullYear() && day - today > 60 ? ` ${d.getUTCFullYear()}` : '';
  return `${DAYS[(d.getUTCDay() + 6) % 7]!.slice(0, 3)} ${d.getUTCDate()} ${d.toLocaleString('en-SG', { month: 'short', timeZone: 'UTC' })}${year}`;
};

/**
 * The next lesson from `now` in Singapore time. With the semester's dates it skips days before classes start,
 * recess, reading week on, public holidays and weeks a lesson does not meet. Without them it looks a week ahead.
 */
export function nextClass(lessons: readonly (PlacedLesson & { code: string })[], now = new Date(), term?: TeachingTerm): NextClass | null {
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
    const candidates = lessons
      .filter((l) => l.day === day && (offset > 0 || minutes(l.endTime) > t.minutes) && (!term || meetsOn(l, dayNo, week)))
      .sort((a, b) => minutes(a.startTime) - minutes(b.startTime));
    const l = candidates[0];
    if (!l) continue;
    const until = offset * 1440 + minutes(l.startTime) - t.minutes;
    const when =
      until <= 0
        ? 'now'
        : until < 60
          ? `in ${until} min`
          : offset === 0
            ? `in ${Math.round(until / 60)} h`
            : offset === 1
              ? 'tomorrow'
              : offset < 7
                ? day.slice(0, 3)
                : shortDay(dayNo, t.dayNumber);
    const parts = [`${l.code} ${abbreviate(l.lessonType)}`, clock(l.startTime), l.venue, when].filter(Boolean);
    return { text: parts.join(' · ') };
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
