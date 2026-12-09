import { abbreviate, minutes, type PlacedLesson } from '@plannerpromax/nusmods';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SGT_OFFSET = 8 * 3_600_000;

/** Singapore wall-clock parts for an instant. Singapore has no daylight saving, so a fixed offset is exact. */
function sgt(now: Date) {
  const d = new Date(now.getTime() + SGT_OFFSET);
  return { dayIndex: (d.getUTCDay() + 6) % 7, minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), dayNumber: Math.floor(d.getTime() / 86_400_000) };
}

export const clock = (hhmm: string) => {
  const m = minutes(hhmm);
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

export interface NextClass {
  text: string;
}

/**
 * The next lesson from `now` in Singapore time: later today, else the next day with a lesson.
 * Teaching weeks are ignored (we do not know the semester start date here), so a lesson that only
 * runs in some weeks may be listed on a week it does not meet.
 */
export function nextClass(lessons: readonly (PlacedLesson & { code: string })[], now = new Date()): NextClass | null {
  const t = sgt(now);
  for (let offset = 0; offset < 7; offset++) {
    const day = DAYS[(t.dayIndex + offset) % 7]!;
    const candidates = lessons
      .filter((l) => l.day === day && (offset > 0 || minutes(l.endTime) > t.minutes))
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
              : day.slice(0, 3);
    const parts = [`${l.code} ${abbreviate(l.lessonType)}`, clock(l.startTime), l.venue, when].filter(Boolean);
    return { text: parts.join(' · ') };
  }
  return null;
}

/** "CS2040S exam in 12 days · Tue 2 May, 1 pm" for the nearest exam that has not started yet. */
export function examCountdown(exams: readonly { code: string; date: string }[], now = new Date()): string | null {
  const next = exams
    .filter((e) => Date.parse(e.date) > now.getTime())
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0];
  if (!next) return null;
  const days = sgt(new Date(next.date)).dayNumber - sgt(now).dayNumber;
  const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
  const fmt = (o: Intl.DateTimeFormatOptions) => new Date(next.date).toLocaleString('en-SG', { timeZone: 'Asia/Singapore', ...o });
  const date = `${fmt({ weekday: 'short' })} ${fmt({ day: 'numeric', month: 'short' })}, ${fmt({ hour: 'numeric', minute: '2-digit' }).toLowerCase()}`;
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
