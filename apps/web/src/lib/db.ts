import type { Plan } from '@plannerpromax/domain';
import Dexie, { type EntityTable } from 'dexie';

export interface Snapshot {
  id?: number;
  planId: string;
  createdAt: string;
  /** What the change was, for the undo history ("Added IS3150 to Y2 Sem 2"). */
  reason: string;
  plan: Plan;
}

export interface MetaEntry {
  key:
    | 'activePlanId'
    | 'lastExportAt'
    | 'backupReminderDismissedAt'
    | 'planView'
    | 'tourDoneAt'
    | 'releaseNoticeSeen'
    | 'installPromptDismissedAt'
    | 'setupReminderDismissedAt'
    | 'sidebarCollapsed'
    | 'feedbackSentAt'
    | 'feedbackPromptDismissedAt'
    | 'dayPromptsDismissed'
    /** Each synced plan's code and what was last synced. See sync-state.ts. */
    | 'sync';
  value: string;
}

export interface CacheEntry {
  key: string;
  fetchedAt: number;
  value: unknown;
}

/**
 * All user data lives in this IndexedDB database, on the user's device only, unless they turn on sync (features/sync).
 * Bump the version and add an upgrade() step for every schema change; never edit an old version.
 */
export class PlannerDatabase extends Dexie {
  plans!: EntityTable<Plan, 'id'>;
  snapshots!: EntityTable<Snapshot, 'id'>;
  meta!: EntityTable<MetaEntry, 'key'>;
  cache!: EntityTable<CacheEntry, 'key'>;

  constructor(name = 'plannerpromax', legacyName: string | null = 'plannermax') {
    super(name);
    this.version(1).stores(STORES);
    // The app used to be called PlannerMax. Copy plans from its database once, so nobody loses their work.
    // The old database is left in place as a fallback.
    if (legacyName) this.on('ready', () => copyLegacy(this, legacyName));
  }
}

const STORES = {
  plans: 'id, updatedAt',
  snapshots: '++id, planId, createdAt, [planId+createdAt]',
  meta: 'key',
  cache: 'key, fetchedAt',
};

async function copyLegacy(target: PlannerDatabase, legacyName: string): Promise<void> {
  if ((await target.plans.count()) > 0 || !(await Dexie.exists(legacyName))) return;
  const old = new Dexie(legacyName);
  old.version(1).stores(STORES);
  try {
    const [plans, snapshots, meta] = await Promise.all([old.table('plans').toArray(), old.table('snapshots').toArray(), old.table('meta').toArray()]);
    await target.transaction('rw', target.plans, target.snapshots, target.meta, async () => {
      await target.plans.bulkPut(plans);
      await target.snapshots.bulkPut(snapshots);
      await target.meta.bulkPut(meta);
    });
  } finally {
    old.close();
  }
}

export const db = new PlannerDatabase();
