import { useLiveQuery } from 'dexie-react-hooks';
import type { Settings } from './backup';
import { db } from './db';

/** What this device knows about one synced plan: each has a code of its own. Kept apart from the sync code itself, so pages can check it without loading that. */
export interface SyncState {
  code: string;
  /** Off pauses sync here and keeps the code. */
  on: boolean;
  /** The stored version this device last saw. */
  revision: number;
  /** The plan as it was in that version, to tell which side changed since. Missing before the first sync. */
  base?: string;
  /** Null until the first sync, when the stored settings win. */
  settings: Settings | null;
  /** What was last sent, kept until the reply arrives in case the reply is lost. */
  pending?: string;
  /** When it last synced. */
  at?: string;
  /** The code was replaced or its data deleted on another device. */
  gone?: boolean;
  /** A replaced code whose old data still has to be deleted. */
  retire?: string;
}

/** By plan id. The first release had one code for all plans. Its state is dropped, so sync starts off again and the plans stay. */
export function parseSyncStates(value: string | undefined): Record<string, SyncState> {
  const states = value ? (JSON.parse(value) as Record<string, SyncState>) : {};
  return typeof states.code === 'string' ? {} : states;
}

/** Undefined while loading, null when this plan was never synced. */
export function useSyncState(planId: string): SyncState | null | undefined {
  return useLiveQuery(async () => parseSyncStates((await db.meta.get('sync'))?.value)[planId] ?? null, [planId]);
}

/**
 * The QR code is a link, /settings#sync=<code>, so a phone's own camera can open it too. The code is after the #, which
 * is never sent to a server. Taken out of the address before anything else reads or saves it.
 */
let linkCode = '';
const linked = typeof location === 'undefined' ? null : /^#sync=([\w-]+)$/.exec(location.hash);
if (linked) {
  linkCode = linked[1]!;
  history.replaceState(history.state, '', `${location.pathname}#data`);
}
export const codeFromLink = () => linkCode;
export const forgetLinkCode = () => void (linkCode = '');
