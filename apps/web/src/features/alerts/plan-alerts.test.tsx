import { buildSemesters, emptyPlan } from '@plannerpromax/domain';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { PlanAlerts } from './plan-alerts';

vi.mock('@/features/overview/up-next', () => ({ useUpNext: () => [{ key: 'exam', text: 'CS2040S exam in 3 days' }] }));
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: ReactNode }) => <a>{children}</a> }));
vi.mock('./use-alerts', async (load) => ({
  ...(await load<object>()),
  useAlerts: () => ({ items: [{ key: 'one', severity: 'warning', text: 'Under 18 units' }], health: 80 }),
}));
let phone = false;
vi.mock('@/lib/hooks', async (load) => ({ ...(await load<object>()), useMedia: () => phone }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const show = () =>
  render(
    <PlanAlerts plan={emptyPlan({ id: 'p', name: 'Main', matricYear: 2025, currentSem: 'Y2S2' })} semesters={buildSemesters(2025, 4)}>
      {(bell, stack) => (
        <>
          {bell}
          {stack}
        </>
      )}
    </PlanAlerts>,
  );
const bell = () => screen.getByRole('button', { name: '1 to sort out' }).getAttribute('aria-expanded');

it('opens for a new alert on a computer, but not over the page on a phone', () => {
  phone = false;
  show();
  expect(bell()).toBe('true');
  cleanup();
  localStorage.clear();
  phone = true;
  show();
  expect(bell()).toBe('false');
});

it('lists the next dates under the alerts, on whichever page it is', () => {
  phone = false;
  show();
  expect(screen.getByText('CS2040S exam in 3 days')).toBeTruthy();
});
