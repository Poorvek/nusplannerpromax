import { buildSemesters, newModule } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openVenue } from '@/features/venues/venue-store';
import { db } from '@/lib/db';
import { setExtra } from '@/lib/extras';
import { plans } from '@/lib/plans';
import { LAYOUT_KEY, VIEW_KEY } from './layout';
import { TimetableView } from './timetable-view';

vi.mock('@/features/venues/venue-store', () => ({ openVenue: vi.fn() }));
const weeks = Array.from({ length: 13 }, (_, i) => i + 1);
const at = (classNo: string, lessonType: string, day: string, startTime: string, endTime: string, venue: string, w = weeks) => ({
  classNo,
  lessonType,
  day,
  startTime,
  endTime,
  venue,
  weeks: w,
});
const TIMETABLE: Record<string, object> = {
  CS1010: { timetable: [at('1', 'Lecture', 'Monday', '1000', '1200', 'LT19')], examDate: '2027-04-26T01:00:00.000Z', examDuration: 120 },
  ST2334: { timetable: [at('1', 'Tutorial', 'Tuesday', '1000', '1100', 'S16-0522', weeks.slice(2)), at('2', 'Tutorial', 'Friday', '1400', '1500', 'S16-0430', weeks.slice(2))] },
};
vi.mock('@/lib/nusmods', () => ({
  getModule: async (_year: number, code: string) => ({
    acadYear: '2026-2027',
    value: { acadYear: '2026-2027', moduleCode: code, title: 'Test course', moduleCredit: 4, semesterData: [{ semester: 2, ...TIMETABLE[code] }] },
  }),
}));

const semesters = buildSemesters(2026);
let phone = true;
beforeEach(() => {
  phone = true;
  localStorage.clear();
  localStorage.setItem(VIEW_KEY, 'weekly');
  setExtra('compactPhone', true);
  // Tue 16 Feb 2027, Week 6.
  vi.useFakeTimers({ now: new Date('2027-02-16T09:00:00+08:00'), toFake: ['Date'] });
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: phone && (q.includes('max-width') || q === '(hover: none)'), addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.mocked(openVenue).mockClear();
  await db.plans.clear();
  await db.snapshots.clear();
  await db.meta.clear();
});

async function show() {
  const stored = await plans.create({
    name: 'Phone',
    matricYear: 2026,
    currentSem: 'Y1S2',
    modules: ['CS1010', 'ST2334'].map((code) => newModule({ id: code, code, sem: 'Y1S2' })),
    timetable: { Y1S2: { modules: { ST2334: { Tutorial: '1' } } } },
  });
  function Live() {
    const current = useLiveQuery(() => db.plans.get(stored.id), [stored.id]);
    return current ? <TimetableView plan={current} semesters={semesters} /> : null;
  }
  render(<Live />);
  return async () => (await db.plans.get(stored.id))!;
}
const day = () => screen.getByRole('radiogroup', { name: 'Day' });

it('shows the whole timetable on phones unless they chose the compact one', async () => {
  setExtra('compactPhone', false);
  const saved = await show();
  fireEvent.click(await screen.findByRole('button', { name: /^ST2334 Tutorial 1/ }));
  expect(screen.queryByRole('radiogroup', { name: 'Day' })).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('button', { name: 'Directions' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /ST2334 Tutorial 2,.*swap to this class/ }));
  await waitFor(async () => expect((await saved()).timetable.Y1S2?.modules.ST2334).toEqual({ Tutorial: '2' }));
  expect(screen.getByText('Week 6')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
  fireEvent.click(screen.getByRole('button', { name: 'This week' }));
  expect(screen.getByText('Week 6')).toBeTruthy();
  fireEvent.click(screen.getByRole('radio', { name: 'Horizontal timetable' }));
  expect(document.querySelector('[data-layout]')!.getAttribute('data-layout')).toBe('horizontal');
  fireEvent.click(screen.getByRole('button', { name: 'Teach ST2334 instead' }));
  fireEvent.click(await screen.findByRole('radio', { name: /^Tutorial/ }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('opens on today, with directions beside each class', async () => {
  await show();
  await screen.findByRole('button', { name: /^ST2334 Tutorial 1/ });
  expect(screen.getByText('Week 6')).toBeTruthy();
  expect(within(day()).getByRole('radio', { name: 'Tuesday 16, 1 item' }).getAttribute('aria-checked')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Directions to S16-0522' }));
  expect(openVenue).toHaveBeenCalledWith({ code: 'S16-0522', sem: 'Y1S2' });
  fireEvent.click(within(day()).getByRole('radio', { name: /^Monday/ }));
  expect(screen.getByRole('button', { name: /^CS1010 Lecture 1/ })).toBeTruthy();
});

it('steps through weeks to holidays and exams, and back', async () => {
  await show();
  await screen.findByRole('button', { name: /^ST2334 Tutorial 1/ });
  fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
  expect(within(day()).getByRole('radio', { name: 'Monday 8, Chinese New Year' })).toBeTruthy();
  for (let i = 0; i < 11; i++) fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
  expect(screen.getByRole('list', { name: 'Monday' }).textContent).toContain('CS1010 Exam');
  fireEvent.click(screen.getByRole('button', { name: 'This week' }));
  expect(screen.getByText('Week 6')).toBeTruthy();
});

it('switches a class on the full week, from a tap on the day', async () => {
  const saved = await show();
  fireEvent.click(await screen.findByRole('button', { name: /^ST2334 Tutorial 1/ }));
  const page = await screen.findByRole('dialog', { name: 'Full week' });
  expect(within(page).getByRole('button', { name: 'Directions' })).toBeTruthy();
  fireEvent.click(within(page).getByRole('button', { name: /ST2334 Tutorial 2,.*swap to this class/ }));
  await waitFor(async () => expect((await saved()).timetable.Y1S2?.modules.ST2334).toEqual({ Tutorial: '2' }));
  fireEvent.click(within(page).getByRole('button', { name: 'Close full week' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(within(day()).getByRole('radio', { name: 'Friday 19, 1 item' })).toBeTruthy();
});

it('keeps both layouts, sharing and importing on the full week', async () => {
  await show();
  await screen.findByRole('button', { name: /^ST2334 Tutorial 1/ });
  fireEvent.click(screen.getByRole('button', { name: 'Full week' }));
  const page = await screen.findByRole('dialog', { name: 'Full week' });
  fireEvent.click(within(page).getByRole('radio', { name: 'Horizontal timetable' }));
  expect(page.querySelector('[data-layout]')!.getAttribute('data-layout')).toBe('horizontal');
  expect(localStorage.getItem(LAYOUT_KEY)).toBe('horizontal');
  fireEvent.click(within(page).getByRole('button', { name: 'Share / import' }));
  expect(await screen.findByRole('button', { name: 'Copy NUSMods link' })).toBeTruthy();
  expect(screen.getByLabelText('NUSMods share link')).toBeTruthy();
});

it('keeps teach, hide and remove, and picks taught classes on the full week', async () => {
  const saved = await show();
  fireEvent.click(await screen.findByRole('button', { name: 'Hide CS1010' }));
  await waitFor(async () => expect((await saved()).timetable.Y1S2?.hidden).toEqual(['CS1010']));
  fireEvent.click(screen.getByRole('button', { name: 'Teach ST2334 instead' }));
  fireEvent.click(await screen.findByRole('radio', { name: 'Tutorial · 1' }));
  const page = await screen.findByRole('dialog', { name: 'Full week' });
  fireEvent.click(within(page).getByRole('button', { name: /ST2334 Tutorial 2,.*add this class/ }));
  await waitFor(async () => expect((await saved()).timetable.Y1S2?.ta).toEqual({ ST2334: { Tutorial: ['1', '2'] } }));
  fireEvent.click(within(page).getByRole('button', { name: 'Close full week' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Remove CS1010 from your plan' }));
  await waitFor(async () => expect((await saved()).modules).toHaveLength(0));
});

it('starts on the normal view, with every class and no dates, and remembers a switch to weekly', async () => {
  localStorage.removeItem(VIEW_KEY);
  const saved = await show();
  await screen.findByRole('button', { name: /^ST2334 Tutorial 1/ });
  const view = () => screen.getByRole('radiogroup', { name: 'Timetable view' });
  expect(within(view()).getByRole('radio', { name: 'Normal view' }).getAttribute('aria-checked')).toBe('true');
  expect(screen.queryByText('Week 6')).toBeNull();
  // Today is still the day it opens on.
  expect(within(day()).getByRole('radio', { name: 'Tuesday, 1 item' }).getAttribute('aria-checked')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: /^ST2334 Tutorial 1/ }));
  const page = await screen.findByRole('dialog', { name: 'Full week' });
  fireEvent.click(within(page).getByRole('button', { name: /ST2334 Tutorial 2,.*swap to this class/ }));
  await waitFor(async () => expect((await saved()).timetable.Y1S2?.modules.ST2334).toEqual({ Tutorial: '2' }));
  fireEvent.click(within(page).getByRole('button', { name: 'Close full week' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(within(view()).getByRole('radio', { name: 'Weekly view' }));
  expect(screen.getByText('Week 6')).toBeTruthy();
  expect(localStorage.getItem(VIEW_KEY)).toBe('weekly');
});

it('shows only the lessons of the week in the weekly view, and all of them in the normal one', async () => {
  phone = false;
  const saved = await show();
  await screen.findByRole('button', { name: /ST2334 Tutorial 1,/ });
  expect(screen.queryByText('Not this week')).toBeNull();
  for (let i = 0; i < 5; i++) fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
  expect(screen.getAllByRole('button', { name: /CS1010 Lecture 1,/ })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'ST2334 Tutorial 1, not this week, see other classes' }));
  fireEvent.click(screen.getByRole('button', { name: /ST2334 Tutorial 2,.*swap to this class/ }));
  await waitFor(async () => expect((await saved()).timetable.Y1S2?.modules.ST2334).toEqual({ Tutorial: '2' }));
  fireEvent.click(await screen.findByRole('radio', { name: 'Normal view' }));
  expect(screen.queryByText('Week 1')).toBeNull();
  expect(screen.queryByText('Not this week')).toBeNull();
  expect(screen.getByRole('button', { name: /ST2334 Tutorial 2,/ })).toBeTruthy();
});
