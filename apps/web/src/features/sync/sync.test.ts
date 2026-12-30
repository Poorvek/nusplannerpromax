import { emptyPlan, type Plan } from '@plannerpromax/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleSync } from '../../../../../api/_lib/sync';
import { syncTestStorage } from '../../../../../api/_lib/testing/sync-storage';
import { db, type MetaEntry } from '@/lib/db';
import { plans } from '@/lib/plans';
import { parseSyncState } from '@/lib/sync-state';
import { CODE_LENGTH, keysFor, newCode, readCode, seal, showCode, unseal } from './code';
import { fingerprint, fingerprints, mergePlans, mergeSettings } from './merge';
import { changeCode, deleteSynced, findCode, join, syncNow, turnOff, turnOn } from './sync';

vi.mock('@/components/toaster', () => ({ toast: vi.fn() }));

const plan = (id: string, name: string, updatedAt = '2026-01-01T00:00:00.000Z'): Plan => ({
  ...emptyPlan({ id, name, matricYear: 2025, currentSem: 'Y2S1' }),
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt,
});
const later = '2026-01-02T00:00:00.000Z';

describe('codes', () => {
  it('reads a code however it was entered', () => {
    const code = newCode();
    expect(code).toHaveLength(CODE_LENGTH);
    expect(readCode(showCode(code).toLowerCase())).toBe(code);
    expect(readCode(` ${showCode(code).replaceAll('-', ' ')} `)).toBe(code);
    expect(readCode(`https://planner.test/settings#sync=${showCode(code)}`)).toBe(code);
  });

  it('opens data only with the code it was made with', async () => {
    const [a, b] = [await keysFor('K7QM2XPD9RTAW4HN'), await keysFor('K7QM2XPD9RTAW4HP')];
    const data = await seal({ hello: 'grades é' }, a);
    expect(atob(data)).not.toContain('grades');
    expect(a.id).toMatch(/^[0-9a-f]{64}$/);
    expect(a.id).not.toBe(b.id);
    expect(await unseal(data, a)).toEqual({ hello: 'grades é' });
    await expect(unseal(data, b)).rejects.toThrow();
  });
});

describe('mergePlans', () => {
  const was = plan('p', 'Plan');
  const base = fingerprints([was]);
  const mine = plan('p', 'Mine', later);
  const theirs = plan('p', 'Theirs', '2026-01-03T00:00:00.000Z');
  const nothing = { put: [], remove: [], older: [] };

  it('takes whichever side changed', () => {
    expect(mergePlans([was], [theirs], base)).toEqual({ ...nothing, put: [theirs] });
    expect(mergePlans([mine], [was], base)).toEqual(nothing);
    // Only the save time differs.
    expect(mergePlans([{ ...was, updatedAt: later }], [was], {})).toEqual(nothing);
  });

  it('keeps both sides of a plan changed on both', () => {
    expect(mergePlans([mine], [theirs], base)).toEqual({ ...nothing, put: [theirs], older: [mine] });
    expect(mergePlans([theirs], [mine], base)).toEqual({ ...nothing, older: [mine] });
  });

  it('follows deletions, except of a plan edited since', () => {
    expect(mergePlans([was], [], base)).toEqual({ ...nothing, remove: ['p'] });
    expect(mergePlans([], [was], base)).toEqual(nothing);
    expect(mergePlans([mine], [], base)).toEqual(nothing);
    expect(mergePlans([], [theirs], base)).toEqual({ ...nothing, put: [theirs] });
  });

  it('knows its own upload when the reply was lost', () => {
    expect(mergePlans([theirs], [mine], base, fingerprints([mine]))).toEqual(nothing);
  });

  it('ignores the order of fields', () => {
    const { name, ...rest } = was;
    expect(fingerprint({ ...rest, name })).toBe(fingerprint(was));
  });
});

it('merges settings one by one', () => {
  expect(mergeSettings({ a: '1', b: null, c: 'x' }, { a: '2', b: '2', z: 'new' }, null)).toEqual({ a: '2', b: '2', c: 'x' });
  expect(mergeSettings({ a: 'mine', b: null }, { a: 'theirs', b: 'theirs' }, { a: 'old', b: null })).toEqual({ a: 'mine', b: 'theirs' });
});

/** Two devices share the one fake database by swapping what is in it. */
describe('two devices', () => {
  let store: ReturnType<typeof syncTestStorage>;
  let online = true;
  type Device = { plans: Plan[]; meta: MetaEntry[]; local: [string, string][] };
  const blank = (): Device => ({ plans: [], meta: [], local: [] });
  let current: Device;

  async function use(next: Device) {
    if (current) Object.assign(current, { plans: await db.plans.toArray(), meta: await db.meta.toArray(), local: Object.entries({ ...localStorage }) });
    await Promise.all([db.plans.clear(), db.meta.clear(), db.snapshots.clear()]);
    localStorage.clear();
    await db.plans.bulkPut(next.plans);
    await db.meta.bulkPut(next.meta);
    next.local.forEach(([k, v]) => localStorage.setItem(k, v));
    current = next;
  }
  const state = async () => parseSyncState((await db.meta.get('sync'))?.value);
  const names = async () => (await db.plans.toArray()).map((p) => p.name).sort();
  const rename = (id: string, name: string) => plans.update(id, 'Renamed', (p) => void (p.name = name));

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout'], shouldAdvanceTime: false });
    store = syncTestStorage();
    online = true;
    const env = { SUPABASE_URL: 'https://storage.test', SUPABASE_SECRET_KEY: 'sb_secret_local_test' };
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
      if (!online) throw new TypeError('offline');
      return handleSync(new Request('https://planner.test/api/sync', { method: 'POST', body: init.body }), env, store.fetcher, () => true);
    });
  });
  afterEach(async () => {
    await use(blank());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function pair() {
    const [a, b] = [blank(), blank()];
    a.plans = [plan('p', 'Plan')];
    a.local = [['timetableView', 'weekly']];
    await use(a);
    await turnOn();
    const { code } = (await state())!;
    await use(b);
    await join(await findCode(code));
    return { a, b, code };
  }

  it('brings plans and settings to a new device, then carries edits both ways', async () => {
    const { a, b } = await pair();
    expect(await names()).toEqual(['Plan']);
    expect(localStorage.getItem('timetableView')).toBe('weekly');
    await rename('p', 'From B');
    localStorage.setItem('timetableView', 'normal');
    await syncNow({ edits: true });
    await use(a);
    await syncNow();
    expect(await names()).toEqual(['From B']);
    expect(localStorage.getItem('timetableView')).toBe('normal');
    // Undo steps back over what came in.
    expect(await plans.undo('p')).toBe('Changes from your other device');
    expect(await names()).toEqual(['Plan']);
    await syncNow({ edits: true });
    await use(b);
    await syncNow();
    expect(await names()).toEqual(['Plan']);
  });

  it('keeps plans the new device already had, on both', async () => {
    const { a, code } = await pair();
    const c = blank();
    c.plans = [plan('q', 'Already here')];
    await use(c);
    await join(await findCode(code));
    expect(await names()).toEqual(['Already here', 'Plan']);
    await use(a);
    await syncNow();
    expect(await names()).toEqual(['Already here', 'Plan']);
  });

  it('keeps both versions when a plan was edited on both while offline', async () => {
    const { a, b } = await pair();
    await use(a);
    online = false;
    await rename('p', 'A offline');
    await syncNow({ edits: true });
    online = true;
    await use(b);
    await rename('p', 'B later');
    await syncNow({ edits: true });
    await use(a);
    await syncNow();
    expect(await names()).toEqual(['A offline (older copy)', 'B later']);
    await use(b);
    await syncNow();
    expect(await names()).toEqual(['A offline (older copy)', 'B later']);
  });

  it('follows a deletion', async () => {
    const { a } = await pair();
    await plans.create({ name: 'Second', matricYear: 2025, currentSem: 'Y2S1' });
    await plans.remove('p');
    await syncNow({ edits: true });
    await use(a);
    await syncNow();
    expect(await names()).toEqual(['Second']);
  });

  it('stops the old code after a new one, and leaves the other device’s plans alone', async () => {
    const { a, code } = await pair();
    await changeCode();
    const next = (await state())!;
    expect(next.code).not.toBe(code);
    expect(next.retire).toBeUndefined();
    expect(store.rows.size).toBe(1);
    await expect(findCode(code)).rejects.toThrow('No plans found');
    await use(a);
    await rename('p', 'Kept here');
    await syncNow({ edits: true });
    expect((await state())!.gone).toBe(true);
    expect(await names()).toEqual(['Kept here']);
    expect(store.rows.size).toBe(1);
    await join(await findCode(next.code));
    expect((await state())!.gone).toBeUndefined();
  });

  it('sends nothing while off, and carries on when turned on again', async () => {
    const { a } = await pair();
    await turnOff();
    await rename('p', 'While off');
    await syncNow();
    expect([...store.rows.values()][0]!.revision).toBe(1);
    await turnOn();
    await use(a);
    await syncNow();
    expect(await names()).toEqual(['While off']);
  });

  it('deletes the stored data and keeps the plans', async () => {
    await pair();
    await deleteSynced();
    expect(store.rows.size).toBe(0);
    expect(await state()).toBeNull();
    expect(await names()).toEqual(['Plan']);
  });

  it('never replaces data from a newer version of the app', async () => {
    const { code } = await pair();
    const row = [...store.rows.values()][0]!;
    row.data = await seal({ v: 1, plans: [{ ...plan('p', 'Newer'), schemaVersion: 99 }], settings: {} }, await keysFor(code));
    row.revision = 9;
    const { data } = row;
    await rename('p', 'Older app');
    await syncNow({ edits: true });
    expect(row.data).toBe(data);
    expect(await names()).toEqual(['Older app']);
  });
});
