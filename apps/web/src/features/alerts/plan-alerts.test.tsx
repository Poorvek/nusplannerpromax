import { buildSemesters, emptyPlan } from '@plannerpromax/domain';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PlanAlerts } from './plan-alerts';

vi.mock('@/features/overview/up-next', () => ({ useUpNext: () => [] }));
vi.mock('./use-alerts', async (load) => ({
  ...(await load<object>()),
  useAlerts: () => ({ items: [{ key: 'one', severity: 'warning', title: 'Under 18 units', detail: '' }], health: 80 }),
}));
let phone = false;
vi.mock('@/lib/hooks', async (load) => ({ ...(await load<object>()), useMedia: () => phone }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const show = () =>
  render(
    <PlanAlerts plan={emptyPlan({ id: 'p', name: 'Main', matricYear: 2025, currentSem: 'Y2S2' })} semesters={buildSemesters(2025, 4)} home={false}>
      {(bell) => bell}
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
