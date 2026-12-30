import type { Plan } from '@plannerpromax/domain';
import type { Settings } from '@/lib/backup';

/** A plan as text that is the same for the same content. When it was saved does not count as a change. */
export function fingerprint(plan: Plan): string {
  const sorted = (_: string, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
  return JSON.stringify({ ...plan, updatedAt: undefined }, sorted);
}

export const fingerprints = (plans: Plan[]): Record<string, string> => Object.fromEntries(plans.map((p) => [p.id, fingerprint(p)]));

export interface Merged {
  /** Plans to save here. */
  put: Plan[];
  /** Ids to delete here. */
  remove: string[];
  /** The older side of plans that changed on both. */
  older: Plan[];
}

/**
 * Brings the stored plans into this device's. `base` is what both had at the last sync, so it shows who changed what:
 * a change beats no change, an edit beats a deletion, and of two edits the newest wins with the other handed back.
 * `pending` is what this device last sent without hearing back. If that is what is stored, it is our own, not a rival edit.
 */
export function mergePlans(local: Plan[], remote: Plan[], base: Record<string, string>, pending: Record<string, string> = {}): Merged {
  const out: Merged = { put: [], remove: [], older: [] };
  const theirs = new Map(remote.map((p) => [p.id, p]));
  const ours = new Map(local.map((p) => [p.id, p]));
  for (const id of new Set([...ours.keys(), ...theirs.keys()])) {
    const [l, r] = [ours.get(id), theirs.get(id)];
    const [lNow, rNow] = [l && fingerprint(l), r && fingerprint(r)];
    const was = rNow !== undefined && rNow === pending[id] ? rNow : base[id];
    if (lNow === rNow) continue;
    if (!r) {
      if (lNow === was) out.remove.push(id);
    } else if (!l) {
      if (rNow !== was) out.put.push(r);
    } else if (lNow === was) out.put.push(r);
    else if (rNow !== was) {
      if (r.updatedAt > l.updatedAt) {
        out.put.push(r);
        out.older.push(l);
      } else out.older.push(r);
    }
  }
  return out;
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
