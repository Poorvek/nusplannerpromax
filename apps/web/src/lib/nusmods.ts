import { academicYear, createNusmodsClient, currentAcademicYearStart, NusmodsError, type ModuleDetail, type ModuleSummary } from '@plannerpromax/nusmods';
import { db } from './db';

export const nusmods = createNusmodsClient();

const DAY = 86_400_000;
const LIST_TTL = DAY;
const DETAIL_TTL = 3 * DAY;
/** A finished year's list no longer changes. */
const PAST_LIST_TTL = 60 * DAY;

// Requests already on their way are shared, and a "not found" is kept for the session,
// so many cards asking for one unpublished course make one request, not one each.
const pending = new Map<string, Promise<unknown>>();

function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  let p = pending.get(key) as Promise<T> | undefined;
  if (!p) {
    p = fetchCached(key, ttl, load);
    pending.set(key, p);
    p.then(
      () => pending.delete(key),
      (e) => !(e instanceof NusmodsError && e.kind === 'not-found') && pending.delete(key),
    );
  }
  return p;
}

async function fetchCached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = await db.cache.get(key);
  if (hit && Date.now() - hit.fetchedAt < ttl) return hit.value as T;
  try {
    const value = await load();
    await db.cache.put({ key, fetchedAt: Date.now(), value });
    return value;
  } catch (error) {
    // offline or NUSMods down: an old copy beats nothing
    if (hit) return hit.value as T;
    throw error;
  }
}

/**
 * Module data for a planned semester. Future academic years are not on NUSMods yet,
 * so fall back to the latest year that exists and say which year was used.
 */
async function withYearFallback<T>(startYear: number, load: (ay: string) => Promise<T>): Promise<{ value: T; acadYear: string }> {
  const latest = Math.min(startYear, currentAcademicYearStart() + 1);
  // Offline or NUSMods down: an older year may still be cached, so keep trying and report the first real failure.
  let failure: unknown;
  for (let year = latest; year >= latest - 3; year--) {
    try {
      return { value: await load(academicYear(year)), acadYear: academicYear(year) };
    } catch (error) {
      if (!(error instanceof NusmodsError && error.kind === 'not-found')) failure ??= error;
    }
  }
  throw failure ?? new NusmodsError('NUSMods has no data for this academic year or the three before it.', 'not-found');
}

export function getModuleList(startYear: number) {
  return withYearFallback(startYear, (ay) => cached(`list:${ay}`, LIST_TTL, () => nusmods.moduleList(ay)));
}

export interface DroppedModule extends ModuleSummary {
  /** The last academic year it ran in, e.g. "AY25/26". */
  lastRan: string;
}

/**
 * Courses that ran in the three years before the given one but are not in its list. NUSMods lists only what runs that year,
 * though a host course can still be mapped to them. Years that can't be reached are left out.
 */
export async function getDroppedModules(startYear: number): Promise<DroppedModule[]> {
  const { value: now, acadYear } = await getModuleList(startYear);
  const latest = Number(acadYear.slice(0, 4));
  const seen = new Set(now.map((m) => m.moduleCode));
  const years = [latest - 1, latest - 2, latest - 3];
  const lists = await Promise.all(years.map((y) => cached(`list:${academicYear(y)}`, PAST_LIST_TTL, () => nusmods.moduleList(academicYear(y))).catch(() => [])));
  const out: DroppedModule[] = [];
  lists.forEach((list, i) => {
    const lastRan = `AY${String(years[i]!).slice(2)}/${String(years[i]! + 1).slice(2)}`;
    for (const m of list) {
      if (seen.has(m.moduleCode)) continue;
      seen.add(m.moduleCode);
      out.push({ ...m, lastRan });
    }
  });
  return out;
}

export function getModule(startYear: number, code: string) {
  return withYearFallback(startYear, (ay) => cached(`module:${ay}:${code}`, DETAIL_TTL, () => nusmods.module(ay, code)));
}

/** How NUSMods grades a course: CS/CU only, or letters with S/U when allowed. Null when offline or unknown. */
export async function gradingBasis(startYear: number, code: string): Promise<{ csu: boolean; su: boolean } | null> {
  try {
    const m = (await getModule(startYear, code)).value;
    if (!m) return null;
    return { csu: /satisfactory/i.test(m.gradingBasisDescription ?? ''), su: Boolean(m.attributes?.su) };
  } catch {
    return null;
  }
}

export type { ModuleDetail, ModuleSummary };
