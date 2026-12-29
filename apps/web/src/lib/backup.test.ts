import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { wallpaper } from './appearance';
import { BACKED_UP, exportPlanFile, importBackupFile } from './backup';
import { db } from './db';
import { EXTRAS_KEY, setExtra } from './extras';
import { plans } from './plans';
import { setTheme, THEME_KEY } from './theme';

beforeEach(() => localStorage.clear());
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setTheme('light');
  await Promise.all([db.plans.clear(), db.snapshots.clear(), db.meta.clear()]);
});

async function backup(): Promise<File> {
  const plan = await plans.create({ name: 'Main', matricYear: 2025, currentSem: 'Y2S1' });
  let blob: Blob | undefined;
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => ((blob = b), 'blob:x'), revokeObjectURL: () => undefined }));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  await exportPlanFile(plan);
  return fileOf(await readBlob(blob!));
}
const readBlob = (b: Blob) =>
  new Promise<string>((done) => {
    const r = new FileReader();
    r.onload = () => done(r.result as string);
    r.readAsText(b);
  });
const fileOf = (text: string) => ({ size: text.length, text: async () => text }) as File;

it('carries settings to another device, and can put the old ones back', async () => {
  setTheme('dark');
  wallpaper.set('Dusk');
  setExtra('compactPhone', true);
  await db.meta.put({ key: 'planView', value: 'list' });
  const file = await backup();

  localStorage.clear();
  await db.meta.clear();
  setTheme('light');
  localStorage.setItem('timetableView', 'weekly');
  const { plan, undoSettings } = await importBackupFile(file, 'x');
  expect(plan).not.toHaveProperty('settings');
  expect(localStorage.getItem('plannerpromax:background')).toBe('Dusk');
  expect(JSON.parse(localStorage.getItem(EXTRAS_KEY)!).compactPhone).toBe(true);
  expect(document.documentElement.classList.contains('dark')).toBe(true);
  expect((await db.meta.get('planView'))?.value).toBe('list');
  // Never changed in the backup, so back to the default.
  expect(localStorage.getItem('timetableView')).toBeNull();

  await undoSettings!();
  expect(localStorage.getItem('plannerpromax:background')).toBeNull();
  expect(localStorage.getItem('timetableView')).toBe('weekly');
  expect(document.documentElement.classList.contains('dark')).toBe(false);
  expect(await db.meta.get('planView')).toBeUndefined();
});

it('leaves private and unknown entries out, both ways', async () => {
  localStorage.setItem('plannerpromax-feedback-draft', '{"email":"a@b.c"}');
  localStorage.setItem('plannerpromax:visit', 'id|1');
  const text = await (await backup()).text();
  expect(text).not.toMatch(/a@b\.c|plannerpromax:visit/);
  await importBackupFile(fileOf(JSON.stringify({ ...JSON.parse(text), settings: { 'plannerpromax:visit': 'other|2', activePlanId: 'x', [THEME_KEY]: 5 } })), 'x');
  expect(localStorage.getItem('plannerpromax:visit')).toBe('id|1');
  expect((await db.meta.get('activePlanId'))?.value).not.toBe('x');
});

it('leaves settings alone for an older backup or a file that is not one', async () => {
  const { settings: _, ...old } = JSON.parse(await (await backup()).text());
  wallpaper.set('Iris');
  expect((await importBackupFile(fileOf(JSON.stringify(old)), 'x')).undoSettings).toBeUndefined();
  await expect(importBackupFile(fileOf(JSON.stringify({ settings: { 'plannerpromax:background': 'Dusk' } })), 'x')).rejects.toThrow(/not an NUS PlannerProMax backup/);
  expect(localStorage.getItem('plannerpromax:background')).toBe('Iris');
});

it('covers every preference in appearance.ts', () => {
  const names = [...readFileSync(join(__dirname, 'appearance.ts'), 'utf8').matchAll(/= preference\('([^']+)'/g)].map((m) => 'plannerpromax:' + m[1]);
  expect(names.length).toBeGreaterThan(0);
  expect(BACKED_UP).toEqual(expect.arrayContaining(names));
});

it.each([true, undefined])('keeps NUS College as %s through a backup', async (nusCollege) => {
  const combination = { secondDegree: null, secondMajors: [], minors: [], totalUnits: null, ...(nusCollege ? { nusCollege } : {}) };
  const made = await plans.create({ name: 'NUSC', matricYear: 2025, currentSem: 'Y1S1', degreeId: 'soc-cs', combination });
  let blob: Blob | undefined;
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => ((blob = b), 'blob:x'), revokeObjectURL: () => undefined }));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  await exportPlanFile(made);
  const { plan } = await importBackupFile(fileOf(await readBlob(blob!)), 'x');
  expect(plan.combination).toEqual(combination);
});
