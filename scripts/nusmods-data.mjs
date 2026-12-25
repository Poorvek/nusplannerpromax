// Shared by the maintainer scripts: reading compulsory courses from config/ and fetching from NUSMods.

import { readdirSync, readFileSync } from 'node:fs';

export const API = 'https://api.nusmods.com/v2';

export const acadYear = (year) => `${year}-${year + 1}`;

export const readConfig = (path) => JSON.parse(readFileSync(new URL(`../config/${path}`, import.meta.url), 'utf8'));

/** Every compulsory course group that applies to one cohort, across degrees, second majors, minors and specialisations. */
export function compulsoryGroups(year) {
  const bundles = readdirSync(new URL('../config/course-research/', import.meta.url))
    .filter((f) => f.endsWith('.json'))
    .flatMap((f) => readConfig(`course-research/${f}`).map((b) => ({ id: b.programmeId, versions: b.versions })));
  const extra = readConfig('additional-programmes.json');
  return [...bundles, ...extra.secondMajors, ...extra.minors, ...(extra.specialisations ?? [])].flatMap((p) => {
    const v = (p.versions ?? []).filter((x) => x.fromYear <= year).sort((a, b) => b.fromYear - a.fromYear)[0];
    return (v?.required ?? []).map((g) => ({ ...g, programme: p.id }));
  });
}

/** The parsed JSON, or null when there is no such page. */
export async function fetchJson(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      if (attempt === 3) throw new Error(`${url}: ${error.message}`);
      await new Promise((done) => setTimeout(done, attempt * 1000));
    }
  }
}

/** Runs `work` over the items, a few at a time, to be gentle on NUSMods. */
export async function inParallel(items, work, limit = 5) {
  const queue = [...items];
  const worker = async () => {
    while (queue.length) await work(queue.shift());
  };
  await Promise.all(Array.from({ length: limit }, worker));
}
