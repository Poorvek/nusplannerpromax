// @vitest-environment jsdom
import { buildSemesters, emptyPlan } from '@plannerpromax/domain';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useFestive } from '@/features/festive/festive-decor';
import { useSemesterLessons } from '@/features/timetable/use-semester-lessons';
import { setExtra } from '@/lib/extras';
import { openVenue } from '@/features/venues/venue-store';
import { TodayCard } from './today-card';

vi.mock('@/features/timetable/use-semester-lessons', () => ({ useSemesterLessons: vi.fn(), examOf: () => undefined }));
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: ReactNode }) => <a href="/plan">{children}</a> }));
vi.mock('@/features/festive/festive-decor', () => ({ useFestive: vi.fn(() => null) }));
let phone = false;
vi.mock('@/lib/hooks', async (load) => ({ ...(await load<object>()), usePhone: () => phone }));
vi.mock('@/features/venues/venue-store', () => ({ openVenue: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  phone = false;
});

const lesson = (code: string, startTime: string, endTime: string, venue: string) => ({
  code,
  day: 'Monday',
  startTime,
  endTime,
  venue,
  lessonType: 'Lecture',
  classNo: '1',
  weeks: [1, 2],
});
const plan = emptyPlan({ id: 'p', name: 'P', matricYear: 2026, currentSem: 'Y1S2' });
const semester = buildSemesters(2026).find((s) => s.id === 'Y1S2')!;
const show = (status: string) => {
  vi.mocked(useSemesterLessons).mockReturnValue({
    codes: ['IS1128', 'IS2109'],
    taught: [],
    loaded: { IS1128: { status: 'ready' }, IS2109: { status } },
    chosen: [lesson('IS1128', '1000', '1200', 'LT9'), lesson('IS2109', '1400', '1500', 'E-Learn_C')],
  } as never);
  return render(<TodayCard plan={plan} semester={semester} units={{ done: 60, thisSem: 16, planned: 72, toPick: 0, notPlaced: 12, target: 160 }} target={160} />);
};

it('shows the class next up with the way there, and the rest of the day', () => {
  // Mon 11 Jan 2027, 09:30 in Singapore: the first day of classes.
  vi.useFakeTimers({ now: new Date('2027-01-11T01:30:00Z') });
  show('ready');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Good morning');
  expect(screen.getByRole('banner').textContent).toContain('Today · Mon 11 Jan · in 30 min');
  fireEvent.click(screen.getByRole('button', { name: 'Directions to LT9' }));
  expect(openVenue).toHaveBeenCalledWith({ code: 'LT9', sem: 'Y1S2' });
  // The rest opens on demand, so the timetable stays in view.
  expect(screen.queryByRole('listitem')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Rest of the day and degree' }));
  expect(screen.getByRole('link').textContent).toBe('12u short of your degree');
  // Nowhere to walk to for an online class.
  expect(screen.getByRole('listitem').textContent).toContain('IS2109 LEC · Online');
  expect(screen.getAllByRole('button')).toHaveLength(2);
});

it('lists the rest of the day on phones, unless the one-day timetable already does', () => {
  vi.useFakeTimers({ now: new Date('2027-01-11T01:30:00Z') });
  phone = true;
  show('ready');
  fireEvent.click(screen.getByRole('button', { name: 'Rest of the day and degree' }));
  expect(screen.getByRole('listitem').textContent).toContain('IS2109');
  act(() => setExtra('compactPhone', true));
  expect(screen.queryByRole('listitem')).toBeNull();
  act(() => setExtra('compactPhone', false));
});

it('waits for every course, so a later class never passes for the next one', () => {
  expect(show('loading').container.textContent).toContain('Loading your classes');
  expect(screen.queryByText('IS1128')).toBeNull();
});

it('keeps the time-of-day greeting on festive days, with the festival beside it', () => {
  vi.useFakeTimers({ now: new Date('2027-05-20T11:00:00+08:00') });
  vi.mocked(useFestive).mockReturnValueOnce({ festival: null, greeting: 'Happy Vesak Day' });
  show('ready');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Good morning');
  expect(screen.getByText('Happy Vesak Day')).toBeTruthy();
});
