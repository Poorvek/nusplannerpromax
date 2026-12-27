import { z } from 'zod';
import { moduleDetailSchema, moduleListSchema, venueInfoSchema, type ModuleDetail, type ModuleSummary, type VenueInfo } from './schemas';

export const NUSMODS_API = 'https://api.nusmods.com/v2';

/** "2026-2027" for the academic year starting in August 2026. */
export const academicYear = (startYear: number): string => `${startYear}-${startYear + 1}`;

/** The academic year in progress on a date (NUS years start in August). */
export const currentAcademicYearStart = (date = new Date()): number => (date.getMonth() >= 7 ? date.getFullYear() : date.getFullYear() - 1);

const MODULE_CODE = /^[A-Z]{2,8}\d{4,5}[A-Z0-9]{0,4}$/;

/** A course's page on nusmods.com, or null when the code isn't an NUS one. */
export const courseUrl = (code: string): string | null => (MODULE_CODE.test(code) ? `https://nusmods.com/courses/${code}` : null);

export class NusmodsError extends Error {
  constructor(
    message: string,
    readonly kind: 'not-found' | 'network' | 'invalid',
  ) {
    super(message);
    this.name = 'NusmodsError';
  }
}

export interface NusmodsClientOptions {
  fetch?: typeof fetch;
  baseUrl?: string;
  timeoutMs?: number;
}

/**
 * Read-only client for the public NUSMods API. Responses are validated, never trusted.
 * Requests send no credentials or referrer, so the user's plan never leaves the device.
 * The browser's own cache is always checked against the server: callers decide how long to keep data.
 */
export function createNusmodsClient(options: NusmodsClientOptions = {}) {
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  const base = options.baseUrl ?? NUSMODS_API;
  const timeoutMs = options.timeoutMs ?? 10_000;

  async function getJson(path: string, signal?: AbortSignal, wait = timeoutMs): Promise<unknown> {
    const timeout = AbortSignal.timeout(wait);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let response: Response;
    try {
      response = await doFetch(`${base}${path}`, { signal: combined, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-cache' });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new NusmodsError('NUSMods could not be reached. Check your connection and try again.', 'network');
    }
    if (response.status === 404) throw new NusmodsError('Not found on NUSMods for that academic year.', 'not-found');
    if (!response.ok) throw new NusmodsError(`NUSMods returned an error (${response.status}).`, 'network');
    return response.json();
  }

  return {
    async moduleList(acadYear: string, signal?: AbortSignal): Promise<ModuleSummary[]> {
      const parsed = moduleListSchema.safeParse(await getJson(`/${acadYear}/moduleList.json`, signal));
      if (!parsed.success) throw new NusmodsError('NUSMods sent a module list in an unexpected format.', 'invalid');
      return parsed.data;
    },

    async module(acadYear: string, code: string, signal?: AbortSignal): Promise<ModuleDetail> {
      const normalised = code.trim().toUpperCase();
      if (!MODULE_CODE.test(normalised)) throw new NusmodsError(`${code} is not a valid module code.`, 'invalid');
      const parsed = moduleDetailSchema.safeParse(await getJson(`/${acadYear}/modules/${normalised}.json`, signal));
      if (!parsed.success || parsed.data.moduleCode !== normalised) throw new NusmodsError(`NUSMods sent unexpected details for ${normalised}.`, 'invalid');
      return parsed.data;
    },

    /** Names of the rooms with classes that semester. */
    async venueList(acadYear: string, semester: number, signal?: AbortSignal): Promise<string[]> {
      const parsed = z.array(z.string()).safeParse(await getJson(`/${acadYear}/semesters/${semester}/venues.json`, signal));
      if (!parsed.success) throw new NusmodsError('NUSMods sent a room list in an unexpected format.', 'invalid');
      return parsed.data;
    },

    /** Every room's classes that semester. About 2 MB, so it gets longer to arrive. */
    async venueInfo(acadYear: string, semester: number, signal?: AbortSignal): Promise<VenueInfo> {
      const parsed = venueInfoSchema.safeParse(await getJson(`/${acadYear}/semesters/${semester}/venueInformation.json`, signal, timeoutMs * 4));
      if (!parsed.success) throw new NusmodsError('NUSMods sent room details in an unexpected format.', 'invalid');
      return parsed.data;
    },
  };
}

export type NusmodsClient = ReturnType<typeof createNusmodsClient>;
