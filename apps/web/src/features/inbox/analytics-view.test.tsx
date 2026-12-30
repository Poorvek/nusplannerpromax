import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsView } from './analytics-view';
import type { Stats } from './analytics';
import { loadStats } from './inbox';
vi.mock('./inbox', async (original) => ({ ...(await original<typeof import('./inbox')>()), loadStats: vi.fn() }));
const stats: Stats = {
  days: 30,
  since: '2026-12-01',
  now: { visits: 10, visitors: 7, new: 5, plans: 2 },
  before: { visits: 0, visitors: 0, new: 0, plans: 0 },
  daily: [{ day: '2026-12-30', visits: 10, visitors: 7 }],
  active: { day: 2, week: 3, month: 4 },
  returned: { of: 0, back: 0 },
  setup: [5, 4, 4, 3, 3, 2],
  planners: 4,
  pages: { '/plan': 3 },
  sources: { Direct: 5 },
  devices: { phone: 7 },
  faculties: { soc: 4 },
};
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('analytics dashboard states', () => {
  it('keeps a one-day chart finite and provides the same data as a table', async () => {
    vi.mocked(loadStats).mockResolvedValue(stats);
    render(<AnalyticsView refresh={0} onSignedOut={vi.fn()} />);
    const chart = await screen.findByRole('img', { name: /Visits and unique visitors/ });
    for (const path of chart.querySelectorAll('path')) expect(path.getAttribute('d')).not.toMatch(/NaN|Infinity/);
    fireEvent.focus(chart);
    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    expect(screen.getByText('Show as a table')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Visitors' })).toBeTruthy();
  });
  it('does not display the old period as if it were a failed newly selected period', async () => {
    vi.mocked(loadStats).mockResolvedValueOnce(stats).mockRejectedValueOnce(new Error('Could not load this period.'));
    render(<AnalyticsView refresh={0} onSignedOut={vi.fn()} />);
    await screen.findByRole('region', { name: 'Unique visitors' });
    fireEvent.click(screen.getByRole('radio', { name: '7 days' }));
    await screen.findByRole('alert');
    expect(screen.queryByRole('region', { name: 'Unique visitors' })).toBeNull();
    expect(loadStats).toHaveBeenLastCalledWith(7);
  });
  it('recovers after a failed period request and a retry', async () => {
    vi.mocked(loadStats)
      .mockRejectedValueOnce(new Error('Try later'))
      .mockResolvedValueOnce({ ...stats, daily: [] });
    render(<AnalyticsView refresh={0} onSignedOut={vi.fn()} />);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('No daily activity for this period.');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
