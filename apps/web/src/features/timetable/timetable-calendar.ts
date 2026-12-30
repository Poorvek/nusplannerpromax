import type { Semester } from '@plannerpromax/domain';
import { minutes, type PlacedLesson } from '@plannerpromax/nusmods';
import { dayNumber, isoOf, meetsOn, sgt, teachingWeek } from '@/features/overview/next-class';
import { holidayDates, semesterCalendar } from '@/lib/academic-calendar';
import type { IcsEvent } from '@/lib/ics';
import { DAYS } from './layout';

type CalendarLesson = PlacedLesson & { ta?: boolean };

/** An instant from a day number and minutes past midnight in Singapore. */
const at = (day: number, minute: number) => new Date(day * 86_400_000 + (minute - 8 * 60) * 60_000);

/**
 * The days a lesson meets: never in recess, from reading week on, or on a public holiday.
 * Without the semester's dates, only lessons that carry their own (special terms) can be placed.
 */
function meetings(l: PlacedLesson, sem: Semester): number[] {
  const cal = semesterCalendar(sem);
  const own = Array.isArray(l.weeks) ? null : l.weeks;
  if (!cal && !own) return [];
  const holidays = holidayDates();
  const [first, last] = cal ? [dayNumber(cal.classesStart), dayNumber(cal.reading[0]) - 1] : [dayNumber(own!.start), dayNumber(own!.end)];
  const out: number[] = [];
  for (let day = first; day <= last; day++) {
    const week = cal ? teachingWeek(day, cal) : 0;
    if (week !== null && DAYS[sgt(at(day, 0)).dayIndex] === l.day && !holidays.has(isoOf(day)) && meetsOn(l, day, week)) out.push(day);
  }
  return out;
}

/** The semester's lessons and exams as calendar events. A lesson is one repeating event, so it can be removed in one go. */
export function timetableEvents(
  sem: Semester,
  lessons: readonly CalendarLesson[],
  exams: readonly { code: string; title: string; date: string; duration: number }[],
): { events: IcsEvent[]; undated: string[] } {
  const undated = new Set<string>();
  const term = `${sem.nusmodsYear}-${sem.type}`;
  const events = lessons.flatMap((l): IcsEvent[] => {
    const days = meetings(l, sem);
    if (!days.length) {
      undated.add(l.code);
      return [];
    }
    const first = days[0]!;
    const count = (days.at(-1)! - first) / 7 + 1;
    const met = new Set(days);
    const start = minutes(l.startTime);
    return [
      {
        uid: [term, l.code, l.lessonType, l.classNo, isoOf(first), l.startTime, l.venue].join('-').replace(/[^\w-]+/g, '_'),
        title: `${l.code} ${l.lessonType}${l.ta ? ' (TA)' : ''}`,
        start: at(first, start),
        end: at(first, minutes(l.endTime)),
        ...(count > 1 && {
          repeat: {
            count,
            except: Array.from({ length: count }, (_, i) => first + i * 7)
              .filter((d) => !met.has(d))
              .map((d) => at(d, start)),
          },
        }),
        place: l.venue,
        note: `Class ${l.classNo}`,
      },
    ];
  });
  for (const e of exams) {
    const start = new Date(e.date);
    events.push({ uid: `${term}-${e.code}-exam`, title: `${e.code} exam`, start, end: new Date(start.getTime() + e.duration * 60_000), note: e.title });
  }
  return { events, undated: [...undated] };
}
