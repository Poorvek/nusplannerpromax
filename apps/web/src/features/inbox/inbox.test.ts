import { describe, expect, it } from 'vitest';
import { pageName, visibleReports, when, type Report } from './inbox';

const report = (id: string, status: Report['status'], type: Report['type'] = 'bug') => ({ id, status, type }) as Report;

describe('visibleReports', () => {
  const all = [report('a', 'new'), report('b', 'seen'), report('c', 'new', 'idea')];

  it('filters by status and type', () => {
    expect(visibleReports(all, 'new', 'all').map((r) => r.id)).toEqual(['a', 'c']);
    expect(visibleReports(all, 'new', 'idea').map((r) => r.id)).toEqual(['c']);
  });

  it('keeps the open report in the list after opening marks it seen', () => {
    expect(visibleReports(all, 'new', 'all', 'b').map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('labels', () => {
  it('names pages', () => {
    expect([pageName('/'), pageName('/requirements'), pageName('/settings'), pageName(undefined)]).toEqual(['Home', 'Degree', 'Settings', 'Unknown']);
  });

  it('shows recent times as ago, and older ones as a date', () => {
    const now = new Date('2026-12-15T12:00:00Z').getTime();
    expect(when('2026-12-15T11:59:40Z', now)).toBe('Just now');
    expect(when('2026-12-15T11:15:00Z', now)).toBe('45m ago');
    expect(when('2026-12-15T09:00:00Z', now)).toBe('3h ago');
    expect(when('2026-12-12T09:00:00Z', now)).toBe('12 Dec');
  });
});
