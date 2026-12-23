import { pageName } from './inbox';

type Totals = { visits: number; visitors: number; new: number; plans: number };

/** What visit_stats in supabase/analytics.sql returns. */
export interface Stats {
  days: number;
  /** The first day anything was counted. Null before the first visit. */
  since: string | null;
  now: Totals;
  before: Totals;
  daily: { day: string; visits: number; visitors: number }[];
  active: { day: number; week: number; month: number };
  returned: { of: number; back: number };
  setup: number[];
  planners: number;
  pages: Record<string, number>;
  sources: Record<string, number>;
  devices: Record<string, number>;
  faculties: Record<string, number>;
}

export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

export type Row = { name: string; count: number };

export const SETUP_NAMES = ['Your degree', 'Minors and second majors', 'Where you are now', 'Exchange and internships', 'What you have taken', 'Plan created'];

const FACULTY_NAMES: Record<string, string> = {
  chs: 'Humanities and Sciences',
  soc: 'Computing',
  cde: 'Design and Engineering',
  biz: 'Business',
  dentistry: 'Dentistry',
  law: 'Law',
  medicine: 'Medicine',
  nursing: 'Nursing',
  music: 'Music',
  scale: 'SCALE',
  other: 'Custom or no degree',
};
const DEVICE_NAMES: Record<string, string> = { phone: 'Phone', computer: 'Computer' };

/** Largest first. */
const rows = (counts: Record<string, number>, name: (key: string) => string): Row[] =>
  Object.entries(counts)
    .map(([key, count]) => ({ name: name(key), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

export const pageRows = (s: Stats) => rows(s.pages, pageName);
export const deviceRows = (s: Stats) => rows(s.devices, (k) => DEVICE_NAMES[k] ?? k);
export const facultyRows = (s: Stats) => rows(s.faculties, (k) => FACULTY_NAMES[k] ?? k);
export const setupRows = (s: Stats): Row[] => SETUP_NAMES.map((name, i) => ({ name, count: s.setup[i] ?? 0 }));

/** The top seven sources, with the rest added together. */
export function sourceRows(s: Stats): Row[] {
  const all = rows(s.sources, (k) => k);
  if (all.length <= 8) return all;
  return [...all.slice(0, 7), { name: 'Other sites', count: all.slice(7).reduce((sum, r) => sum + r.count, 0) }];
}

/** Change on the days before, in percent. Null when counting had not covered all of those days, or they were empty. */
export function change(s: Stats, key: keyof Totals): number | null {
  const first = s.daily[0]?.day;
  if (!s.since || !first || !s.before[key]) return null;
  const start = new Date(`${first}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - s.days);
  if (s.since > start.toISOString().slice(0, 10)) return null;
  return Math.round(((s.now[key] - s.before[key]) / s.before[key]) * 100);
}

export const percent = (count: number, total: number) => (total ? `${Math.round((count / total) * 100)}%` : '0%');

export const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Whole-number grid lines, at most five above zero. */
export function ticks(max: number): number[] {
  let step = 1;
  for (let i = 0; Math.max(max, 1) / step > 5; i++) step = [1, 2, 5][(i + 1) % 3]! * 10 ** Math.floor((i + 1) / 3);
  return Array.from({ length: Math.ceil(Math.max(max, 1) / step) + 1 }, (_, i) => i * step);
}
