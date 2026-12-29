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

describe('course details', () => {
  const detail = (title: string) => ({ acadYear: ay, moduleCode: 'CS1010', title, moduleCredit: 4 });
  const saved = (days: number) => db.cache.put({ key: `module:${ay}:CS1010`, fetchedAt: Date.now() - days * 24 * HOUR, value: detail('Old') });

  it('show at once when a few days old, with the new copy ready for next time', async () => {
    await saved(4);
    const { getModule, spy } = await load(async () => reply(detail('New')));
    expect((await getModule(year, 'CS1010')).value.title).toBe('Old');
    await vi.waitFor(async () => expect((await getModule(year, 'CS1010')).value.title).toBe('New'));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('wait for the new copy when older than that', async () => {
    await saved(7);
    const { getModule } = await load(async () => reply(detail('New')));
    expect((await getModule(year, 'CS1010')).value.title).toBe('New');
  });
});

describe('a year NUSMods has not published', () => {
  const next = year + 1;
  const nextAy = academicYear(next);
  const detail = (acadYear: string, code: string) => ({ acadYear, moduleCode: code, title: code, moduleCredit: 4 });
  /** NUSMods with everything up to this year: lists, and every course but NEW1000. */
  const published = async (url: string) => {
    const [, ay, , file] = /v2\/([^/]+)\/(modules\/)?(.+)\.json/.exec(url)!;
    if (ay === nextAy) return reply({}, 404);
    if (file === 'moduleList') return reply([course('CS1010')]);
    return file === 'NEW1000' && ay === academicYear(year) ? reply({}, 404) : reply(detail(ay!, file!));
  };
  const asked = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map(([url]) => String(url).split('/v2/')[1]);

  it('is asked about once, however many courses and reloads', async () => {
    const first = await load(published);
    const got = await Promise.all(['CS1010', 'CS2030'].map((c) => first.getModule(next, c)));
    expect(got.map((g) => g.acadYear)).toEqual([ay, ay]);
    expect(asked(first.spy).filter((u) => u!.startsWith(nextAy))).toEqual([`${nextAy}/moduleList.json`]);
    const reload = await load(published);
    expect((await reload.getModule(next, 'CS2040')).acadYear).toBe(ay);
    expect((await reload.getModuleList(next)).acadYear).toBe(ay);
    expect(asked(reload.spy).filter((u) => u!.startsWith(nextAy))).toEqual([]);
  });

  it('is asked about again a day later', async () => {
    await (await load(published)).getModule(next, 'CS1010');
    const miss = (await db.cache.get(`unpublished:${nextAy}`))!;
    await db.cache.put({ ...miss, fetchedAt: Date.now() - 25 * HOUR });
    const { getModule } = await load(async (url) => reply(url.endsWith('moduleList.json') ? [course('CS1010')] : detail(nextAy, 'CS1010')));
    expect((await getModule(next, 'CS1010')).acadYear).toBe(nextAy);
  });

  it('is not assumed when NUSMods cannot be reached', async () => {
    const offline = await load(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(offline.getModule(next, 'CS1010')).rejects.toMatchObject({ kind: 'network' });
    expect(await db.cache.count()).toBe(0);
  });

  it('leaves a course missing from a published year to the years before it', async () => {
    const { getModule } = await load(published);
    expect((await getModule(next, 'NEW1000')).acadYear).toBe(academicYear(year - 1));
    expect((await getModule(next, 'CS1010')).acadYear).toBe(ay);
    expect(await db.cache.get(`unpublished:${ay}`)).toBeUndefined();
  });

  it('still shows the courses dropped before the latest year', async () => {
    const { getDroppedModules } = await load(async (url) => (url.includes(nextAy) ? reply({}, 404) : reply([course(url.includes(`/${ay}/`) ? 'CS1010' : 'OLD1000')])));
    expect(await getDroppedModules(next)).toMatchObject([{ moduleCode: 'OLD1000' }]);
  });
});
