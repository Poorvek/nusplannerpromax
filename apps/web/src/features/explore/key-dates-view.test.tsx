import { buildSemesters, emptyPlan } from '@plannerpromax/domain';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { KeyDates } from './key-dates-view';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** The list as it reads down the page: month headings, titles and the line for today. */
function show(now: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
  const { container } = render(<KeyDates plan={emptyPlan({ id: 'p', name: 'p', matricYear: 2025, currentSem: 'Y2S2' })} semesters={buildSemesters(2025)} update={() => {}} />);
  return () =>
    [...container.querySelectorAll('section > h3, section li')].map((e) => e.getAttribute('aria-label') ?? e.querySelector('span.font-medium')?.textContent ?? e.textContent);
}

it('puts today after what has already started and before what comes next, under its own month', () => {
  const rows = show('2027-01-01T04:00:00Z');
  expect(rows().slice(0, 5)).toEqual(['December 2026', 'Academic Plan Declaration', 'January 2027', 'Today, 1 Jan', 'Select Courses, Round 1: results']);
});

it('keeps one heading a month and one line for today when past dates are shown', () => {
  const rows = show('2027-01-06T04:00:00Z');
  fireEvent.click(screen.getByRole('button', { name: /Show past/ }));
  const list = rows();
  expect(list.filter((r) => r === 'January 2027')).toHaveLength(1);
  expect(list.filter((r) => r?.startsWith('Today'))).toHaveLength(1);
  const today = list.indexOf('Today, 6 Jan');
  expect(list.indexOf('Select Courses, Round 2')).toBeLessThan(today);
  expect(list.indexOf('Select Courses, Round 3')).toBeGreaterThan(today);
});
