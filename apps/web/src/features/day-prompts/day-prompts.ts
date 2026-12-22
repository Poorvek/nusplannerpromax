import { resultSemester, type Plan, type PlanModule, type Semester } from '@plannerpromax/domain';
import { keyDates, shortDate, todaySgt, type KeyDate } from '@/features/explore/key-dates';
import { academicCalendar, type AcademicCalendar } from '@/lib/academic-calendar';

export interface DayPrompt {
  /** Remembered once dismissed. */
  key: string;
  title: string;
  /** One idea each. */
  lines: string[];
  action: { label: string; grades: string } | { label: string; to: '/' | '/plan' | '/explore'; sem?: string };
}

/** How long after results day students are still asked for their grades. */
const RESULTS_DAYS = 14;
const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
const clock = (iso: string) => iso.slice(11, 16);

/** Courses whose NUS results come out with a semester. Exchange results come from the partner university, later. */
export const coursesWithResults = (plan: Plan, semesters: readonly Semester[], sem: string): PlanModule[] =>
  plan.modules.filter((m) => !m.exchange && resultSemester(m, semesters) === sem);

/**
 * What to tell the student today, most urgent first: results that are out, and dates that open or close today and need them to act.
 * Classes, breaks and holidays need nothing done, so they never prompt.
 */
export function dayPrompts(plan: Plan, semesters: readonly Semester[], now: Date, calendar: AcademicCalendar = academicCalendar): DayPrompt[] {
  const today = todaySgt(now);
  const time = new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(11, 16);
  const dates = keyDates(plan, semesters, calendar, { now, showPast: true });
  const found: { rank: number; prompt: DayPrompt }[] = [];
  const add = (rank: number, d: KeyDate, prompt: Omit<DayPrompt, 'key'>, stage = '') => found.push({ rank, prompt: { key: `${d.id}:${d.date}${stage}`, ...prompt } });

  for (const d of dates) {
    const start = d.date.slice(0, 10);
    const until = d.end ?? d.date;
    const opens = start === today;
    // Over once the closing time passes; whole days last all day.
    const closes = until.slice(0, 10) === today && (!until.includes('T') || time < clock(until));
    const range = Boolean(d.end) && until.slice(0, 10) !== start;

    if (d.kind === 'results') {
      const age = daysBetween(start, today);
      const sem = semesters.find((s) => s.id === d.semId)!;
      if (age < 0 || age > RESULTS_DAYS || !coursesWithResults(plan, semesters, sem.id).some((m) => !m.final)) continue;
      // "Not now" on the day itself asks once more later.
      add(
        0,
        d,
        {
          title: `${sem.label} results are out${age === 0 ? ' today' : ''}`,
          lines: ['Add your grades to keep your plan up to date.'],
          action: { label: 'Add grades', grades: sem.id },
        },
        age === 0 ? ':day' : '',
      );
    } else if (d.id.startsWith('su:')) {
      if (closes && coursesWithResults(plan, semesters, d.semId!).some((m) => m.grading === 'G'))
        add(1, d, { title: 'S/U declaration closes today', lines: [`Declare on myEduRec by ${clock(until)}.`], action: { label: 'See S/U options', to: '/' } });
    } else if (d.id.startsWith('drop')) {
      if (closes)
        add(2, d, {
          title: `Last day to drop without ${d.id.startsWith('drop-w') ? 'a W' : 'an F'}`,
          lines: [d.note ?? ''],
          action: { label: 'See my courses', to: '/plan', sem: d.semId },
        });
    } else if (d.id.startsWith('coursereg:')) {
      const action = { label: 'See my courses', to: '/plan', sem: d.semId } as const;
      if (closes && (range || time >= clock(d.date))) add(1, d, { title: `${d.title} closes today`, lines: [`Closes ${clock(until)} on CourseReg.`], action }, ':close');
      else if (opens && (range || closes)) {
        const results = dates.filter((x) => x.id.startsWith('coursereg-results:') && x.date.slice(0, 10) === today);
        const lines = [
          `${clock(d.date)} to ${range ? `${shortDate(until)}, ` : ''}${clock(until)}.`,
          ...(d.note && d.note !== semesters.find((s) => s.id === d.semId)?.label ? [`${d.note}.`] : []),
          ...results.map((r) => `${r.title} at ${clock(r.date)}.`),
        ];
        add(3, d, { title: `${d.title} opens today`, lines, action });
      }
    } else if (d.id.startsWith('apply:')) {
      if (d.rough || !(opens || closes)) continue;
      const title = !range ? d.title : closes ? `${d.title} close today` : `${d.title} open today`;
      add(closes ? 1 : 3, d, { title, lines: [d.note ?? ''], action: { label: 'See key dates', to: '/explore' } }, range && closes ? ':close' : '');
    } else if (d.kind === 'mine' && opens && !d.done) {
      add(2, d, { title: d.title, lines: ['Due today.'], action: { label: 'See key dates', to: '/explore' } });
    }
  }
  return found.sort((a, b) => a.rank - b.rank).map((f) => f.prompt);
}
