import { PLAN_SCHEMA_VERSION, type Plan } from '@plannerpromax/domain';
import { liveQuery } from 'dexie';
import { useSyncExternalStore } from 'react';
import { toast } from '@/components/toaster';
import { applySettings, BACKED_UP_META, readSettings, type Settings } from '@/lib/backup';
import { db } from '@/lib/db';
import { parseSyncState, type SyncState } from '@/lib/sync-state';
import { newId } from '@/lib/utils';
import { keysFor, newCode, seal, unseal, type Keys } from './code';
import { fingerprints, mergePlans, mergeSettings } from './merge';

/** Everything that syncs, as it is before encryption. */
export interface SyncDoc {
  v: 1;
  plans: Plan[];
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

// ── Status, for the screen ──

/** 'ok' also covers never having synced this visit. */
export type SyncStatus = { kind: 'ok' | 'busy' | 'offline' } | { kind: 'error'; message: string };
let status: SyncStatus = { kind: 'ok' };
const listeners = new Set<() => void>();
function setStatus(next: SyncStatus) {
  status = next;
  listeners.forEach((l) => l());
}
export const useSyncStatus = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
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
  // Saved by a newer version of the app. Reading it here could lose what this version does not know about.
  if (doc.v !== 1 || doc.plans.some((p) => p.schemaVersion > PLAN_SCHEMA_VERSION)) throw new Error('Your other device has a newer version. Reload this page.');
  return doc;
}

async function sealDoc(doc: SyncDoc, keys: Keys): Promise<string> {
  const data = await seal(doc, keys);
  if (data.length > DATA_MAX) throw new Error('Too much to sync. Delete a plan you no longer need.');
  return data;
}

// ── What this device remembers ──

const getState = async () => parseSyncState((await db.meta.get('sync'))?.value);
const putState = (state: SyncState) => db.meta.put({ key: 'sync', value: JSON.stringify(state) });

/** Changes the saved state, unless the student moved to another code in the meantime. */
const patchState = (code: string, patch: Partial<SyncState>) =>
  db.transaction('rw', db.meta, async () => {
    const now = await getState();
    if (now?.code === code) await putState({ ...now, ...patch });
  });

const readDoc = async (keep: Settings | null = null): Promise<SyncDoc> => ({
  v: 1,
  plans: await db.plans.toArray(),
  // Settings only a newer version knows about are passed along.
  settings: { ...keep, ...(await readSettings()) },
});

function differs(doc: SyncDoc, state: SyncState): boolean {
  const now = fingerprints(doc.plans);
  const ids = Object.keys(now);
  if (ids.length !== Object.keys(state.base).length || ids.some((id) => now[id] !== state.base[id])) return true;
  return Object.keys(doc.settings).some((key) => doc.settings[key] !== (state.settings?.[key] ?? null));
}

// ── One round of syncing ──

/** One at a time, across tabs too, so two rounds never work from the same starting point. */
let queue: Promise<unknown> = Promise.resolve();
function alone<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(async (): Promise<T> => (navigator.locks ? await navigator.locks.request('plannerpromax-sync', work) : await work()));
  queue = run.catch(() => undefined);
  return run;
}

/** Sends this device's data if it changed. False when another device saved first, so its changes have to come in before. */
async function push(state: SyncState, keys: Keys): Promise<boolean> {
  const doc = await readDoc(state.settings);
  if (!differs(doc, state)) return true;
  const data = await sealDoc(doc, keys);
  const sent = fingerprints(doc.plans);
  await patchState(state.code, { pending: sent });
  const reply = await call({ action: 'save', id: keys.id, revision: state.revision, data });
  if (reply.conflict) return false;
  await patchState(state.code, { revision: reply.revision!, base: sent, settings: doc.settings, pending: undefined, at: new Date().toISOString() });
  return true;
}

/** Brings stored data into this device, keeping the older side of any plan that changed on both. */
async function takeIn(state: SyncState, doc: SyncDoc, revision: number): Promise<void> {
  const local = await readSettings();
  const settings = mergeSettings(local, doc.settings, state.settings);
  if (Object.keys(settings).some((key) => settings[key] !== local[key])) await applySettings(settings);

  const notes = await db.transaction('rw', db.plans, db.snapshots, db.meta, async () => {
    const plans = await db.plans.toArray();
    const { put, remove, older } = mergePlans(plans, doc.plans, state.base, state.pending);
    const now = new Date().toISOString();
    const mine = new Map(plans.map((p) => [p.id, p]));
    // Into the undo history, so Undo steps back over these changes instead of dropping them.
    const replaced = put.flatMap((p) => mine.get(p.id) ?? []);
    await db.snapshots.bulkAdd(replaced.map((plan) => ({ planId: plan.id, createdAt: now, reason: 'Changes from your other device', plan })));
    await db.plans.bulkPut(put);

    await db.plans.bulkDelete(remove);
    await db.snapshots.where('planId').anyOf(remove).delete();
    const active = await db.meta.get('activePlanId');
    if (active && remove.includes(active.value)) await db.meta.delete('activePlanId');

    const names = new Set([...plans, ...put].map((p) => p.name));
    const copies = older.map((plan) => {
      let name = `${plan.name.slice(0, 100)} (older copy)`;
      for (let n = 2; names.has(name); n++) name = `${plan.name.slice(0, 100)} (older copy ${n})`;
      names.add(name);
      return { ...plan, id: newId(), name };
    });
    await db.plans.bulkAdd(copies);
    await patchState(state.code, { revision, base: fingerprints(doc.plans), settings: doc.settings, pending: undefined, at: now });
    return [
      ...older.map((p, i) => `“${p.name}” was changed on two devices. The other version is “${copies[i]!.name}”.`),
      ...remove.map((id) => `“${mine.get(id)!.name}” was deleted on your other device.`),
    ];
  });
  if (notes.length) toast(notes.join('\n'), { undo: false });
}

/** `edits` only uploads, and does nothing if there is nothing new here. */
async function round(edits: boolean): Promise<void> {
  let state = await getState();
  if (!state?.on || state.gone) return;
  const { code } = state;
  const keys = await keysFor(code);
  if (state.retire) {
    await call({ action: 'delete', id: (await keysFor(state.retire)).id });
    await patchState(code, { retire: undefined });
  }
  if (edits && !differs(await readDoc(state.settings), state)) return;
  setStatus({ kind: 'busy' });
  // Usually nothing else changed, so an edit goes straight up. Otherwise bring the changes in, then try again.
  let saved = edits && (await push(state, keys));
  for (let tries = 0; !saved && tries < 5; tries++) {
    state = (await getState())!;
    const reply = await call({ action: 'read', id: keys.id, revision: state.revision });
    if (reply.missing) return patchState(code, { gone: true }).then(() => undefined);
    if (reply.unchanged) await patchState(code, { at: new Date().toISOString() });
    else await takeIn(state, await openDoc(reply.data!, keys), reply.revision!);
    state = (await getState())!;
    // Turned off while this was running.
    if (state?.code !== code || !state.on) return;
    saved = await push(state, keys);
  }
}

let failedAt = 0;
/** Syncs now. Never throws: what went wrong is in the status. */
export function syncNow({ edits = false } = {}): Promise<void> {
  return alone(async () => {
    try {
      await round(edits);
      setStatus({ kind: 'ok' });
      failedAt = 0;
    } catch (e) {
      failedAt = Date.now();
      setStatus(e instanceof Offline ? { kind: 'offline' } : { kind: 'error', message: (e as Error).message });
    }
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

/** Starts sync with a new code, or carries on with the one this device paused. */
export async function turnOn(): Promise<void> {
  const state = await getState();
  if (state && !state.gone) await patchState(state.code, { on: true });
  else await alone(() => store());
  startSync();
  await syncNow();
}

/** Stops sync on this device. The code is kept, so turning it on again carries on. */
export async function turnOff(): Promise<void> {
  const state = await getState();
  if (state) await patchState(state.code, { on: false });
}

/** Saves this device's data under a new code. */
async function store(retire?: string): Promise<void> {
  const code = newCode();
  const keys = await keysFor(code);
  const doc = await readDoc();
  const { revision } = await call({ action: 'create', id: keys.id, data: await sealDoc(doc, keys) });
  await putState({ code, on: true, revision: revision!, base: fingerprints(doc.plans), settings: doc.settings, at: new Date().toISOString(), retire });
}

/** Moves to a new code and deletes what the old one opened, so whoever has it gets nothing more. */
export async function changeCode(): Promise<void> {
  await alone(async () => {
    // The other devices' latest first, or it would go with the old code.
    await round(false);
    const state = await getState();
    if (!state || state.gone) return;
    await store(state.code);
  });
  // Deletes the old data. Tried again on every sync until it works.
  await syncNow();
}

/** Deletes the stored data. The plans stay on every device. */
export const deleteSynced = () =>
  alone(async () => {
    const state = await getState();
    if (!state) return;
    for (const code of [state.code, state.retire]) if (code) await call({ action: 'delete', id: (await keysFor(code)).id });
    await db.meta.delete('sync');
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
  if (reply.missing) throw new Error('No plans found for this code. Check each character.');
  return { code, revision: reply.revision!, doc: await openDoc(reply.data!, keys) };
}

/** Joins this device to a code. Plans already here stay, and sync too. */
export async function join({ code, revision, doc }: Found): Promise<void> {
  await alone(async () => {
    const state = await getState();
    // Back to the code this device already had: carry on from where it was.
    if (state?.code === code) return patchState(code, { on: true, gone: undefined });
    const fresh: SyncState = { code, on: true, revision, base: {}, settings: null };
    await putState(fresh);
    await takeIn(fresh, doc, revision);
  });
  startSync();
  await syncNow();
}
