import { emptyPlan, type Plan } from '@plannerpromax/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleSync } from '../../../../../api/_lib/sync';
import { syncTestStorage } from '../../../../../api/_lib/testing/sync-storage';
import { db, type MetaEntry } from '@/lib/db';
import { plans } from '@/lib/plans';
import { parseSyncStates } from '@/lib/sync-state';
import { CODE_LENGTH, keysFor, newCode, readCode, seal, showCode, unseal } from './code';
import { fingerprint, mergePlan, mergeSettings } from './merge';
import { toast } from '@/components/toaster';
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

describe('mergePlan', () => {
  const was = plan('p', 'Plan');
  const base = fingerprint(was);
  const mine = plan('p', 'Mine', later);
  const theirs = plan('p', 'Theirs', '2026-01-03T00:00:00.000Z');

  it('takes whichever side changed', () => {
    expect(mergePlan(was, theirs, base)).toEqual({ save: theirs });
    expect(mergePlan(mine, was, base)).toEqual({});
    expect(mergePlan(undefined, theirs)).toEqual({ save: theirs });
    // Only the save time differs.
    expect(mergePlan({ ...was, updatedAt: later }, was)).toEqual({});
  });

  it('keeps both sides of a plan changed on both', () => {
    expect(mergePlan(mine, theirs, base)).toEqual({ save: theirs, older: mine });
    expect(mergePlan(theirs, mine, base)).toEqual({ older: mine });
  });

  it('knows its own upload when the reply was lost', () => {
    expect(mergePlan(theirs, mine, base, fingerprint(mine))).toEqual({});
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
  const state = async (id = 'p') => parseSyncStates((await db.meta.get('sync'))?.value)[id];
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
    await turnOn('p');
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

  it('syncs only the plan it was turned on for, and switches to it on the new device', async () => {
    const { a, code } = await pair();
    await use(a);
    await plans.create({ name: 'Private to A', matricYear: 2025, currentSem: 'Y2S1' });
    await syncNow({ edits: true });
    expect([...store.rows.values()][0]!.revision).toBe(1);
    const c = blank();
    c.plans = [plan('q', 'Already here', later)];
    await use(c);
    expect(await plans.activePlanId()).toBe('q');
    vi.mocked(toast).mockClear();
    await join(await findCode(code));
    expect(await names()).toEqual(['Already here', 'Plan']);
    expect(await plans.activePlanId()).toBe('p');
    expect(vi.mocked(toast).mock.calls).toEqual([['Switched to “Plan”. It now syncs on this device.', { undo: false }]]);
    expect(await state('q')).toBeUndefined();
    await rename('q', 'Edited here');
    await syncNow({ edits: true });
    await use(a);
    await syncNow();
    expect(await names()).toEqual(['Plan', 'Private to A']);
  });

  it('gives each plan its own code, and stops one without the other', async () => {
    const { b, code } = await pair();
    const { id } = await plans.create({ name: 'Second', matricYear: 2025, currentSem: 'Y2S1' });
    await turnOn(id);
    const second = (await state(id))!.code;
    expect(second).not.toBe(code);
    const c = blank();
    await use(c);
    await join(await findCode(second));
    expect(await names()).toEqual(['Second']);
    await use(b);
    await turnOff('p');
    await rename('p', 'Not sent');
    await rename(id, 'Sent');
    await syncNow({ edits: true });
    expect((await findCode(code)).doc.plan.name).toBe('Plan');
    expect((await findCode(second)).doc.plan.name).toBe('Sent');
  });

  it('starts off again after the first release, which had one code for everything', async () => {
    const a = blank();
    a.plans = [plan('p', 'Plan')];
    a.meta = [{ key: 'sync', value: JSON.stringify({ code: newCode(), on: true, revision: 3, base: {}, settings: {} }) }];
    await use(a);
    await syncNow();
    expect(await state()).toBeUndefined();
    await turnOn('p');
    expect((await state())!.on).toBe(true);
    expect(await names()).toEqual(['Plan']);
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
    // The copy is a plan of its own, so it stays where it was made.
    await use(b);
    await syncNow();
    expect(await names()).toEqual(['B later']);
  });

  it('deletes a plan on this device only, and its code brings it back', async () => {
    const { a, b, code } = await pair();
    await plans.remove('p');
    await syncNow({ edits: true });
    await syncNow();
    expect(await names()).toEqual([]);
    expect(await state()).toBeUndefined();
    await use(a);
    await syncNow();
    expect(await names()).toEqual(['Plan']);
    expect((await state())!.on).toBe(true);
    await rename('p', 'Still syncing');
    await syncNow({ edits: true });
    await use(b);
    await syncNow();
    expect(await names()).toEqual([]);
    await join(await findCode(code));
    expect(await names()).toEqual(['Still syncing']);
    // Deleted and joined again before the deletion was noticed.
    await plans.remove('p');
    await join(await findCode(code));
    expect(await names()).toEqual(['Still syncing']);
    expect(await plans.activePlanId()).toBe('p');
  });

  it('stops the old code after a new one, and leaves the other device’s plans alone', async () => {
    const { a, code } = await pair();
    await changeCode('p');
    const next = (await state())!;
    expect(next.code).not.toBe(code);
    expect(next.retire).toBeUndefined();
    expect(store.rows.size).toBe(1);
    await expect(findCode(code)).rejects.toThrow('No plan found');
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
    await turnOff('p');
    await rename('p', 'While off');
    await syncNow();
    expect([...store.rows.values()][0]!.revision).toBe(1);
    await turnOn('p');
    await use(a);
    await syncNow();
    expect(await names()).toEqual(['While off']);
  });

  it('deletes the stored data and keeps the plans', async () => {
    await pair();
    await deleteSynced('p');
    expect(store.rows.size).toBe(0);
    expect(await state()).toBeUndefined();
    expect(await names()).toEqual(['Plan']);
  });

  it('never replaces data from a newer version of the app', async () => {
    const { code } = await pair();
    const row = [...store.rows.values()][0]!;
    row.data = await seal({ v: 2, plan: { ...plan('p', 'Newer'), schemaVersion: 99 }, settings: {} }, await keysFor(code));
    row.revision = 9;
    const { data } = row;
    await rename('p', 'Older app');
    await syncNow({ edits: true });
    expect(row.data).toBe(data);
    expect(await names()).toEqual(['Older app']);
  });
});
