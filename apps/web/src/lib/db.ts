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
  key: 'activePlanId' | 'lastExportAt' | 'backupReminderDismissedAt' | 'planView';
  value: string;
}

export interface CacheEntry {
  key: string;
  fetchedAt: number;
  value: unknown;
}

/**
 * All user data lives in this IndexedDB database, on the user's device only.
 * Bump the version and add an upgrade() step for every schema change; never edit an old version.
 */
export class PlannerDatabase extends Dexie {
  plans!: EntityTable<Plan, 'id'>;
  snapshots!: EntityTable<Snapshot, 'id'>;
  meta!: EntityTable<MetaEntry, 'key'>;
  cache!: EntityTable<CacheEntry, 'key'>;

  constructor(name = 'plannermax') {
    super(name);
    this.version(1).stores({
      plans: 'id, updatedAt',
      snapshots: '++id, planId, createdAt, [planId+createdAt]',
      meta: 'key',
      cache: 'key, fetchedAt',
    });
  }
}

export const db = new PlannerDatabase();
