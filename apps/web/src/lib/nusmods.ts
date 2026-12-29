import { academicYear, createNusmodsClient, currentAcademicYearStart, NusmodsError, type ModuleDetail, type ModuleSummary } from '@plannerpromax/nusmods';
import { db } from './db';

export const nusmods = createNusmodsClient();

const DAY = 86_400_000;
const LIST_TTL = DAY;
const DETAIL_TTL = 3 * DAY;
/** For this much longer an old copy is shown at once, while a new one is fetched for next time. */
const DETAIL_GRACE = 3 * DAY;
/** A finished year's list no longer changes. */
const PAST_LIST_TTL = 60 * DAY;

// Requests already on their way are shared, and a "not found" is kept for the session,
// so many cards asking for one unpublished course make one request, not one each.
const pending = new Map<string, Promise<unknown>>();
const refreshing = new Set<string>();

function cached<T>(key: string, ttl: number, load: () => Promise<T>, grace = 0): Promise<T> {
  let p = pending.get(key) as Promise<T> | undefined;
  if (!p) {
    p = fetchCached(key, ttl, load, grace);
    pending.set(key, p);
    p.then(
      () => pending.delete(key),
      (e) => !(e instanceof NusmodsError && e.kind === 'not-found') && pending.delete(key),
    );
  }
  return p;
}

async function fetchCached<T>(key: string, ttl: number, load: () => Promise<T>, grace: number): Promise<T> {
  const hit = await db.cache.get(key);
  const age = hit ? Date.now() - hit.fetchedAt : Infinity;
  if (hit && age < ttl) return hit.value as T;
  const refresh = async () => {
    const value = await load();
    await db.cache.put({ key, fetchedAt: Date.now(), value });
    return value;
  };
  if (hit && age < ttl + grace) {
    if (!refreshing.has(key)) {
      refreshing.add(key);
      void refresh()
        .catch(() => undefined)
        .finally(() => refreshing.delete(key));
    }
    return hit.value as T;
  }
  try {
    return await refresh();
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

/** One year's course list. NUSMods saying a year isn't there yet is remembered as long as a list is, across reloads. */
function yearList(ay: string) {
  return cached(`list:${ay}`, LIST_TTL, async () => {
    const key = `unpublished:${ay}`;
    const miss = await db.cache.get(key);
    if (miss && Date.now() - miss.fetchedAt < LIST_TTL) throw new NusmodsError('NUSMods has not published this academic year.', 'not-found');
    try {
      return await nusmods.moduleList(ay);
    } catch (error) {
      // Only NUSMods' own "not found": being offline says nothing about the year.
      if (error instanceof NusmodsError && error.kind === 'not-found') await db.cache.put({ key, fetchedAt: Date.now(), value: null });
      throw error;
    }
  });
}

/** Whether a year after the current one is known to be missing, so its courses needn't be asked for one by one. */
async function unpublished(ay: string): Promise<boolean> {
  if (ay <= academicYear(currentAcademicYearStart())) return false;
  return yearList(ay).then(
    () => false,
    (error) => error instanceof NusmodsError && error.kind === 'not-found',
  );
}

export function getModuleList(startYear: number) {
  return withYearFallback(startYear, yearList);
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
  return withYearFallback(startYear, async (ay) => {
    if (await unpublished(ay)) throw new NusmodsError('NUSMods has not published this academic year.', 'not-found');
    return cached(`module:${ay}:${code}`, DETAIL_TTL, () => nusmods.module(ay, code), DETAIL_GRACE);
  });
}

/** Data for one semester of a year, falling back to the last year NUSMods has. */
function semesterFile<T>(kind: string, startYear: number, semester: number, load: (ay: string) => Promise<T>) {
  return withYearFallback(startYear, async (ay) => {
    if (await unpublished(ay)) throw new NusmodsError('NUSMods has not published this academic year.', 'not-found');
    return cached(`${kind}:${ay}:${semester}`, DETAIL_TTL, () => load(ay), DETAIL_GRACE);
  });
}

/** Names of the rooms with classes in a semester (NUSMods' semester number). */
export const getVenueList = (startYear: number, semester: number) => semesterFile('venues', startYear, semester, (ay) => nusmods.venueList(ay, semester));

/** Every room's classes in a semester. Large, so ask only when a room is opened. */
export const getVenueInfo = (startYear: number, semester: number) => semesterFile('venueInfo', startYear, semester, (ay) => nusmods.venueInfo(ay, semester));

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
