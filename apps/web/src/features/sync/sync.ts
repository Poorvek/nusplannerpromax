import { PLAN_SCHEMA_VERSION, type Plan } from '@plannerpromax/domain';
import { liveQuery } from 'dexie';
import { useSyncExternalStore } from 'react';
import { toast } from '@/components/toaster';
import { applySettings, BACKED_UP_META, readSettings, type Settings } from '@/lib/backup';
import { db } from '@/lib/db';
import { plans } from '@/lib/plans';
import { parseSyncStates, type SyncState } from '@/lib/sync-state';
import { newId } from '@/lib/utils';
import { keysFor, newCode, seal, unseal, type Keys } from './code';
import { fingerprint, mergePlan, mergeSettings } from './merge';

/** What one code holds, as it is before encryption. Version 1 held every plan on the device. */
export interface SyncDoc {
  v: 2;
  plan: Plan;
  settings: Settings;
}

/** How long after the last edit to upload. */
const EDIT_DELAY = 3000;
const TICK = 5000;
const RETRY_AFTER = 30_000;
/** Matches the server's limit. */
const DATA_MAX = 400_000;
/** Browsers allow about 64 KB for a request that outlives its page. */
const KEEPALIVE_MAX = 60_000;

// ── Status of each plan, for the screen ──

/** 'ok' also covers never having synced this visit. */
export type SyncStatus = { kind: 'ok' | 'busy' | 'offline' } | { kind: 'error'; message: string };
const OK: SyncStatus = { kind: 'ok' };
const statuses = new Map<string, SyncStatus>();
const listeners = new Set<() => void>();
function setStatus(id: string, next: SyncStatus) {
  statuses.set(id, next);
  listeners.forEach((l) => l());
}
export const useSyncStatus = (id: string) =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => statuses.get(id) ?? OK,
  );

// ── Server ──

class Offline extends Error {}

type Reply = { missing?: true; conflict?: true; unchanged?: true; revision?: number; data?: string };

async function call(body: { action: 'read' | 'create' | 'save' | 'delete'; id: string; revision?: number; data?: string }): Promise<Reply> {
  const text = JSON.stringify(body);
  let res: Response;
  try {
    res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: text,
      keepalive: text.length < KEEPALIVE_MAX,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Offline('You are offline. Try again when you are connected.');
  }
  const reply = (await res.json().catch(() => ({}))) as Reply & { error?: string };
  if (res.ok || reply.missing || reply.conflict) return reply;
  throw new Error(reply.error ?? 'Could not reach sync. Please try again.');
}

async function openDoc(data: string, keys: Keys): Promise<SyncDoc> {
  const doc = (await unseal(data, keys)) as SyncDoc;
  if ((doc.v as number) === 1) throw new Error('This code is from an older version. Turn sync on again on your other device.');
  // Saved by a newer version of the app. Reading it here could lose what this version does not know about.
  if (doc.v !== 2 || doc.plan.schemaVersion > PLAN_SCHEMA_VERSION) throw new Error('Your other device has a newer version. Reload this page.');
  return doc;
}

async function sealDoc(doc: SyncDoc, keys: Keys): Promise<string> {
  const data = await seal(doc, keys);
  if (data.length > DATA_MAX) throw new Error('This plan is too big to sync.');
  return data;
}

// ── What this device remembers ──

const getStates = async () => parseSyncStates((await db.meta.get('sync'))?.value);
const getState = async (id: string): Promise<SyncState | undefined> => (await getStates())[id];
/** Saves a plan's state, or forgets it. */
const putState = (id: string, state: SyncState | undefined) =>
  db.transaction('rw', db.meta, async () => {
    await db.meta.put({ key: 'sync', value: JSON.stringify({ ...(await getStates()), [id]: state }) });
  });

/** Changes the saved state, unless the student moved to another code in the meantime. */
const patchState = (id: string, code: string, patch: Partial<SyncState>) =>
  db.transaction('rw', db.meta, async () => {
    const now = await getState(id);
    if (now?.code === code) await putState(id, { ...now, ...patch });
  });

const readDoc = async (plan: Plan, keep: Settings | null = null): Promise<SyncDoc> => ({
  v: 2,
  plan,
  // Settings only a newer version knows about are passed along.
  settings: { ...keep, ...(await readSettings()) },
});

function differs(doc: SyncDoc, state: SyncState): boolean {
  return fingerprint(doc.plan) !== state.base || Object.keys(doc.settings).some((key) => doc.settings[key] !== (state.settings?.[key] ?? null));
}

// ── One round of syncing ──

/** One at a time, across tabs too, so two rounds never work from the same starting point. */
let queue: Promise<unknown> = Promise.resolve();
function alone<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(async (): Promise<T> => (navigator.locks ? await navigator.locks.request('plannerpromax-sync', work) : await work()));
  queue = run.catch(() => undefined);
  return run;
}

/** Sends this device's side if it changed. False when another device saved first, so its changes have to come in before. */
async function push(id: string, state: SyncState, keys: Keys): Promise<boolean> {
  const plan = await db.plans.get(id);
  // Deleted meanwhile. The next round forgets it.
  if (!plan) return true;
  const doc = await readDoc(plan, state.settings);
  if (!differs(doc, state)) return true;
  const data = await sealDoc(doc, keys);
  const sent = fingerprint(plan);
  await patchState(id, state.code, { pending: sent });
  const reply = await call({ action: 'save', id: keys.id, revision: state.revision, data });
  if (reply.conflict) return false;
  await patchState(id, state.code, { revision: reply.revision!, base: sent, settings: doc.settings, pending: undefined, at: new Date().toISOString() });
  return true;
}

/** Brings the stored plan into this device, keeping the older side if it changed on both. Returns what the student should know. */
async function takeIn(id: string, state: SyncState, doc: SyncDoc, revision: number): Promise<string[]> {
  const local = await readSettings();
  const settings = mergeSettings(local, doc.settings, state.settings);
  if (Object.keys(settings).some((key) => settings[key] !== local[key])) await applySettings(settings);

  return db.transaction('rw', db.plans, db.snapshots, db.meta, async () => {
    const mine = await db.plans.get(id);
    // Deleted here while this was on its way.
    if (!mine && state.base !== undefined) return [];
    const { save, older } = mergePlan(mine, doc.plan, state.base, state.pending);
    const at = new Date().toISOString();
    // Into the undo history, so Undo steps back over these changes instead of dropping them.
    if (save && mine) await db.snapshots.add({ planId: id, createdAt: at, reason: 'Changes from your other device', plan: mine });
    if (save) await db.plans.put(save);
    await patchState(id, state.code, { revision, base: fingerprint(doc.plan), settings: doc.settings, pending: undefined, at });
    if (!older) return [];

    const names = new Set((await db.plans.toArray()).map((p) => p.name));
    let name = `${older.name.slice(0, 100)} (older copy)`;
    for (let n = 2; names.has(name); n++) name = `${older.name.slice(0, 100)} (older copy ${n})`;
    await db.plans.add({ ...older, id: newId(), name });
    return [`“${older.name}” was changed on two devices. The other version is “${name}”.`];
  });
}

const tell = (notes: string[]) => void (notes.length && toast(notes.join('\n'), { undo: false }));

/** `edits` only uploads, and does nothing if there is nothing new here. */
async function round(id: string, edits: boolean): Promise<void> {
  let state = await getState(id);
  if (!state) return;
  const { code } = state;
  if (state.retire) {
    await call({ action: 'delete', id: (await keysFor(state.retire)).id });
    await patchState(id, code, { retire: undefined });
  }
  const plan = await db.plans.get(id);
  // Deleting a plan here only stops its sync here. The stored copy and the other devices keep it.
  if (!plan) return putState(id, undefined);
  if (!state.on || state.gone) return;
  if (edits && !differs(await readDoc(plan, state.settings), state)) return;
  const keys = await keysFor(code);
  setStatus(id, { kind: 'busy' });
  // Usually nothing else changed, so an edit goes straight up. Otherwise bring the changes in, then try again.
  let saved = edits && (await push(id, state, keys));
  for (let tries = 0; !saved && tries < 5; tries++) {
    state = (await getState(id))!;
    const reply = await call({ action: 'read', id: keys.id, revision: state.revision });
    if (reply.missing) return patchState(id, code, { gone: true }).then(() => undefined);
    if (reply.unchanged) await patchState(id, code, { at: new Date().toISOString() });
    else tell(await takeIn(id, state, await openDoc(reply.data!, keys), reply.revision!));
    state = await getState(id);
    // Turned off while this was running.
    if (state?.code !== code || !state.on) return;
    saved = await push(id, state, keys);
  }
}

let failedAt = 0;
/** Syncs every plan that is on. Never throws: what went wrong is in each plan's status. */
export function syncNow({ edits = false } = {}): Promise<void> {
  return alone(async () => {
    let failed = false;
    for (const id of Object.keys(await getStates())) {
      try {
        await round(id, edits);
        setStatus(id, OK);
      } catch (e) {
        failed = true;
        setStatus(id, e instanceof Offline ? { kind: 'offline' } : { kind: 'error', message: (e as Error).message });
      }
    }
    failedAt = failed ? Date.now() : 0;
  });
}

// ── What sets it off ──

let started = false;
/** Keeps this device in step from now on: when the app opens or comes back to the front, and shortly after an edit. */
export function startSync(): void {
  if (started) return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow({ edits: true }), EDIT_DELAY);
  };
  liveQuery(() => Promise.all([db.plans.toArray(), db.meta.bulkGet([...BACKED_UP_META])])).subscribe({ next: soon, error: () => undefined });

  // Most settings are in localStorage, which does not tell its own tab about changes.
  let seen = '';
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (failedAt && Date.now() - failedAt > RETRY_AFTER) void syncNow();
    void readSettings().then((s) => {
      const now = JSON.stringify(s);
      if (seen && seen !== now) soon();
      seen = now;
    });
  }, TICK);

  let pulledAt = 0;
  const pull = () => {
    // Coming back to a tab fires more than one of these.
    if (Date.now() - pulledAt < 2000) return;
    pulledAt = Date.now();
    void syncNow();
  };
  window.addEventListener('focus', pull);
  window.addEventListener('online', () => void syncNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') return pull();
    // Leaving: send what is waiting now, as the page may not come back.
    clearTimeout(timer);
    void syncNow({ edits: true });
  });
  pull();
}

// ── What the student does ──

/** Starts sync for a plan with a new code, or carries on with the one this device paused. */
export async function turnOn(id: string): Promise<void> {
  const state = await getState(id);
  if (state && !state.gone) await patchState(id, state.code, { on: true });
  else await alone(() => store(id));
  startSync();
  await syncNow();
}

/** Stops sync for a plan on this device. The code is kept, so turning it on again carries on. */
export async function turnOff(id: string): Promise<void> {
  const state = await getState(id);
  if (state) await patchState(id, state.code, { on: false });
}

/** Saves a plan under a new code. */
async function store(id: string, retire?: string): Promise<void> {
  const code = newCode();
  const keys = await keysFor(code);
  const plan = await db.plans.get(id);
  if (!plan) return;
  const doc = await readDoc(plan);
  const { revision } = await call({ action: 'create', id: keys.id, data: await sealDoc(doc, keys) });
  await putState(id, { code, on: true, revision: revision!, base: fingerprint(plan), settings: doc.settings, at: new Date().toISOString(), retire });
}

/** Moves to a new code and deletes what the old one opened, so whoever has it gets nothing more. */
export async function changeCode(id: string): Promise<void> {
  await alone(async () => {
    // The other devices' latest first, or it would go with the old code.
    await round(id, false);
    const state = await getState(id);
    if (!state || state.gone) return;
    await store(id, state.code);
  });
  // Deletes the old data. Tried again on every sync until it works.
  await syncNow();
}

/** Deletes a plan's stored data. The plan stays on every device. */
export const deleteSynced = (id: string) =>
  alone(async () => {
    const state = await getState(id);
    if (!state) return;
    for (const code of [state.code, state.retire]) if (code) await call({ action: 'delete', id: (await keysFor(code)).id });
    await putState(id, undefined);
  });

export interface Found {
  code: string;
  revision: number;
  doc: SyncDoc;
}

/** Looks up a code without changing anything here. */
export async function findCode(code: string): Promise<Found> {
  const keys = await keysFor(code);
  const reply = await call({ action: 'read', id: keys.id });
  if (reply.missing) throw new Error('No plan found for this code. Check each character.');
  return { code, revision: reply.revision!, doc: await openDoc(reply.data!, keys) };
}

/** Brings a code's plan onto this device, keeps it in step and switches to it. Other plans here stay as they are. */
export async function join({ code, revision, doc }: Found): Promise<void> {
  const { plan } = doc;
  await alone(async () => {
    let notes: string[] = [];
    // Back to the code this plan already had: carry on from where it was.
    if ((await db.plans.get(plan.id)) && (await getState(plan.id))?.code === code) await patchState(plan.id, code, { on: true, gone: undefined });
    else {
      const fresh: SyncState = { code, on: true, revision, settings: null };
      await putState(plan.id, fresh);
      notes = await takeIn(plan.id, fresh, doc, revision);
    }
    await plans.setActive(plan.id);
    tell([`Switched to “${plan.name}”. It now syncs on this device.`, ...notes]);
  });
  startSync();
  await syncNow();
}
