import { minutes, type PlacedLesson } from '@plannerpromax/nusmods';

export type Layout = 'vertical' | 'horizontal';
export const LAYOUT_KEY = 'timetableLayout';

export function readLayout(): Layout {
  try {
    return localStorage.getItem(LAYOUT_KEY) === 'horizontal' ? 'horizontal' : 'vertical';
  } catch {
    return 'vertical';
  }
}

export function saveLayout(layout: Layout) {
  try {
    localStorage.setItem(LAYOUT_KEY, layout);
  } catch {
    // Private mode or storage full: the choice just will not persist.
  }
}

/** Normal: every class of the semester on one plain week. Weekly: real dates, with only what is on that week. */
export type View = 'normal' | 'weekly';
export const VIEW_KEY = 'timetableView';

export function readView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'weekly' ? 'weekly' : 'normal';
  } catch {
    return 'normal';
  }
}

export function saveView(view: View) {
  try {
    localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Private mode or storage full: the choice just will not persist.
  }
}

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type Timed = Pick<PlacedLesson, 'startTime' | 'endTime'>;

/** Hours from the first class to an hour after the last, so the last block has room. An empty week shows 08:00 to 18:00. */
export function hourRange(lessons: readonly Timed[]) {
  const start = lessons.length ? Math.min(...lessons.map((p) => minutes(p.startTime))) : 8 * 60;
  const end = lessons.length ? Math.max(...lessons.map((p) => minutes(p.endTime))) + 60 : 18 * 60;
  const firstHour = Math.floor(start / 60);
  return { firstHour, hours: Array.from({ length: Math.ceil(end / 60) - firstHour }, (_, i) => firstHour + i) };
}

/** Sorts a day's lessons and gives overlapping ones their own lane so they sit side by side. */
export function assignLanes<T extends Timed>(day: T[]) {
  const items = [...day].sort((a, b) => minutes(a.startTime) - minutes(b.startTime));
  const laneEnds: number[] = [];
  const placed = items.map((item) => {
    let lane = laneEnds.findIndex((endAt) => endAt <= minutes(item.startTime));
    if (lane < 0) lane = laneEnds.push(0) - 1;
    laneEnds[lane] = minutes(item.endTime);
    return { item, lane };
  });
  return { placed, lanes: Math.max(1, laneEnds.length) };
}

/** Where a lesson sits along the time axis, in hours from the first hour shown. */
export function timeSpan(p: Timed, firstHour: number) {
  return { from: (minutes(p.startTime) - firstHour * 60) / 60, length: (minutes(p.endTime) - minutes(p.startTime)) / 60 };
}

/** "0900" as "9", "1430" as "14:30", for screen readers. */
export const spoken = (hhmm: string) => {
  const h = Number(hhmm.slice(0, 2));
  const m = hhmm.slice(2, 4);
  return m === '00' ? `${h}` : `${h}:${m}`;
};
