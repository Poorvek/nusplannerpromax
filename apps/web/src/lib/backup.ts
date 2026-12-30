import type { Plan } from '@plannerpromax/domain';
import { db, type MetaEntry } from './db';
import { plans } from './plans';

/**
 * The settings and preferences a backup carries, by where they are kept.
 * A list, not everything stored: people share backups, so visit ids, feedback drafts, dismissed notes and the sync code stay out.
 * Sync carries the same list.
 * Add new preferences here.
 */
export const BACKED_UP = [
  'plannerpromax:theme',
  'plannerpromax:background',
  'plannerpromax:dock',
  'plannerpromax:desktop-nav',
  'plannerpromax:dock-visibility',
  'plannerpromax:dock-lock',
  'plannerpromax:timetable-palette',
  'plannerpromax:extras',
  'plannerpromax:greeting-open',
  'plannerpromax:home-more-open',
  'plannerpromax:whack-muted',
  'timetableLayout',
  'timetableView',
  'keyDatesView',
];
export const BACKED_UP_META = ['planView', 'sidebarCollapsed'] as const satisfies readonly MetaEntry['key'][];

/** Null means never changed, so restoring brings back the default too. */
export type Settings = Record<string, string | null>;

export async function readSettings(): Promise<Settings> {
  const out: Settings = {};
  try {
    for (const key of BACKED_UP) out[key] = localStorage.getItem(key);
  } catch {
    /* private mode: nothing saved */
  }
  for (const key of BACKED_UP_META) out[key] = (await db.meta.get(key))?.value ?? null;
  return out;
}

/** Only known settings are taken from the file. Each reader falls back to its default on a value it does not know. */
export async function applySettings(settings: Record<string, unknown>): Promise<void> {
  const usable = (key: string) => settings[key] === null || (typeof settings[key] === 'string' && settings[key].length < 1000);
  try {
    for (const key of BACKED_UP.filter(usable)) {
      const value = settings[key] as string | null;
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      // The same event another tab would send, so what is on screen follows.
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }));
    }
  } catch {
    /* private mode: the plan still imports */
  }
  for (const key of BACKED_UP_META.filter(usable)) {
    const value = settings[key] as string | null;
    if (value === null) await db.meta.delete(key);
    else await db.meta.put({ key, value });
  }
}

export async function exportPlanFile(plan: Plan): Promise<void> {
  const blob = new Blob([JSON.stringify({ ...plan, settings: await readSettings() }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = plan.name.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'plan';
  a.href = url;
  a.download = `plannerpromax-${safeName}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  await db.meta.put({ key: 'lastExportAt', value: new Date().toISOString() });
}

export async function readJsonFile(file: File): Promise<unknown> {
  if (file.size > 5_000_000) throw new Error('That file is larger than 5 MB, so it is probably not a plan backup.');
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error('That file is not valid JSON.');
  }
}

/** Adds the plan in a backup file and takes on its settings. Backups from before settings were included leave them alone. */
export async function importBackupFile(file: File, fallbackName: string): Promise<{ plan: Plan; undoSettings?: () => Promise<void> }> {
  const raw = await readJsonFile(file);
  const plan = await plans.importBackup(raw, fallbackName);
  const settings = (raw as { settings?: unknown }).settings;
  if (!settings || typeof settings !== 'object') return { plan };
  const before = await readSettings();
  await applySettings(settings as Record<string, unknown>);
  return { plan, undoSettings: () => applySettings(before) };
}
