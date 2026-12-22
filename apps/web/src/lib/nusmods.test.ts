import { academicYear, currentAcademicYearStart } from '@plannerpromax/nusmods';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from './db';

const HOUR = 3_600_000;
const year = currentAcademicYearStart();
const ay = academicYear(year);
const course = (code: string) => ({ moduleCode: code, title: code, semesters: [1] });
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** A fresh copy of the module with NUSMods answering through `fetch`. */
async function load(fetch: (url: string) => Promise<Response>) {
  vi.resetModules();
  const spy = vi.fn(fetch);
  vi.stubGlobal('fetch', spy);
  return { ...(await import('./nusmods')), spy };
}
beforeEach(() => db.cache.clear());
afterEach(() => vi.unstubAllGlobals());

describe('NUSMods course list', () => {
  const saved = (hours: number) => db.cache.put({ key: `list:${ay}`, fetchedAt: Date.now() - hours * HOUR, value: [course('OLD1000')] });

  it('is kept for a day, then fetched again', async () => {
    await saved(23);
    const { getModuleList, spy } = await load(async () => reply([course('NEW1000')]));
    expect((await getModuleList(year)).value[0]?.moduleCode).toBe('OLD1000');
    expect(spy).not.toHaveBeenCalled();
    await saved(25);
    expect((await getModuleList(year)).value[0]?.moduleCode).toBe('NEW1000');
  });

  it('falls back to the saved list when NUSMods is unreachable', async () => {
    await saved(48);
    const { getModuleList } = await load(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect((await getModuleList(year)).value[0]?.moduleCode).toBe('OLD1000');
  });
});
