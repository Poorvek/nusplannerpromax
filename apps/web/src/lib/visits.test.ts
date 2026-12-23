import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import catalogue from '../../../../config/catalogue.json';
import { currentVisit, facultyOf, recordVisit, skipOwnVisits, visitSource } from './visits';

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('visits', () => {
  it('stays one visit while active, and starts another after 30 minutes away', () => {
    const minute = 60_000;
    const first = currentVisit(0);
    expect(currentVisit(20 * minute)).toBe(first);
    expect(currentVisit(45 * minute)).toBe(first);
    expect(currentVisit(80 * minute)).not.toBe(first);
  });

  it('reads the source from a tagged link first, then the linking site', () => {
    expect(visitSource('?from=linkedin', 'https://t.me/x', 'app.test')).toBe('linkedin');
    expect(visitSource('', 'https://t.me/x', 'app.test')).toBe('t.me');
    expect(visitSource('', 'https://app.test/plan', 'app.test')).toBe('');
    expect(visitSource('', '', 'app.test')).toBe('');
  });

  it('sends nothing in development or on devices that open the inbox', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchImpl);
    recordVisit({ page: '/' }, false);
    await new Promise((r) => setTimeout(r));
    expect(fetchImpl).not.toHaveBeenCalled();
    recordVisit({ page: '/plan', hasPlan: true, faculty: 'soc' }, true);
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(Object.keys(JSON.parse(init.body as string)).sort()).toEqual(['faculty', 'hasPlan', 'page', 'source', 'visit']);
    skipOwnVisits();
    recordVisit({ page: '/' }, true);
    await new Promise((r) => setTimeout(r));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('finds a faculty for every degree', async () => {
    for (const f of catalogue.faculties) {
      const expected = ['fass', 'fos'].includes(f.id) ? 'chs' : f.id;
      expect(await facultyOf(f.degrees[0]!.id)).toBe(expected);
    }
    expect(await facultyOf('custom')).toBe('other');
    expect(await facultyOf(null)).toBe('other');
  });
});
