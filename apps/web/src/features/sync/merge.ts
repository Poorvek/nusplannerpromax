import type { Plan } from '@plannerpromax/domain';
import type { Settings } from '@/lib/backup';

/** A plan as text that is the same for the same content. When it was saved does not count as a change. */
export function fingerprint(plan: Plan): string {
  const sorted = (_: string, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
  return JSON.stringify({ ...plan, updatedAt: undefined }, sorted);
}

export interface Merged {
  /** The stored plan, to save here. */
  save?: Plan;
  /** The side that lost, when both changed. */
  older?: Plan;
}

/**
 * Brings the stored plan into this device's. `base` is what both had at the last sync, so it shows who changed what:
 * a change beats no change, and of two edits the newest wins with the other handed back.
 * `pending` is what this device last sent without hearing back. If that is what is stored, it is our own, not a rival edit.
 */
export function mergePlan(local: Plan | undefined, remote: Plan, base?: string, pending?: string): Merged {
  if (!local) return { save: remote };
  const [ours, theirs] = [fingerprint(local), fingerprint(remote)];
  if (ours === theirs || theirs === base || theirs === pending) return {};
  if (ours === base) return { save: remote };
  return remote.updatedAt > local.updatedAt ? { save: remote, older: local } : { older: remote };
}

/** Setting by setting: one changed here since the last sync stays, the rest follow the stored ones. */
export function mergeSettings(local: Settings, remote: Settings, base: Settings | null): Settings {
  const out: Settings = {};
  for (const key of Object.keys(local)) {
    const changedHere = base !== null && local[key] !== (base[key] ?? null);
    out[key] = changedHere || remote[key] === undefined ? local[key]! : remote[key];
  }
  return out;
}
