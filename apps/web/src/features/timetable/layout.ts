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

/** Saturated fills that keep white text readable on both light and dark pages. */
export const COLOURS = ['#c2410c', '#2563eb', '#047857', '#9333ea', '#dc2626', '#0369a1', '#a16207', '#db2777', '#0f766e', '#4f46e5', '#4d7c0f', '#be123c'];
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The hours the grid covers: 08:00 to 18:00 at least, wider if a lesson falls outside. */
export function hourRange(lessons: PlacedLesson[]) {
  const start = Math.min(8 * 60, ...lessons.map((p) => minutes(p.startTime)));
  const end = Math.max(18 * 60, ...lessons.map((p) => minutes(p.endTime)));
  const firstHour = Math.floor(start / 60);
  return { firstHour, hours: Array.from({ length: Math.ceil(end / 60) - firstHour }, (_, i) => firstHour + i) };
}

/** Sorts a day's lessons and gives overlapping ones their own lane so they sit side by side. */
export function assignLanes<T extends PlacedLesson>(day: T[]) {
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
export function timeSpan(p: PlacedLesson, firstHour: number) {
  return { from: (minutes(p.startTime) - firstHour * 60) / 60, length: (minutes(p.endTime) - minutes(p.startTime)) / 60 };
}

/** "0900" as "9", "1430" as "14:30", for screen readers. */
export const spoken = (hhmm: string) => {
  const h = Number(hhmm.slice(0, 2));
  const m = hhmm.slice(2, 4);
  return m === '00' ? `${h}` : `${h}:${m}`;
};
