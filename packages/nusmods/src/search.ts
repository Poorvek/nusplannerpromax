import type { ModuleSummary } from './schemas';

export interface SearchOptions {
  limit?: number;
  /** Only modules offered in this semester type (1, 2, 3 or 4 for the two special terms). */
  semester?: number;
}

/**
 * Rank modules for a query typed into the module picker.
 * Exact code first, then code prefix, then words found in the title. Case-insensitive.
 */
export function searchModules(list: readonly ModuleSummary[], query: string, options: SearchOptions = {}): ModuleSummary[] {
  const q = query.trim().toUpperCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  const limit = options.limit ?? 20;
  const scored: { m: ModuleSummary; score: number }[] = [];
  for (const m of list) {
    if (options.semester !== undefined && !m.semesters.includes(options.semester)) continue;
    const code = m.moduleCode.toUpperCase();
    const title = m.title.toUpperCase();
    let score = 0;
    if (code === q) score = 1000;
    else if (code.startsWith(q)) score = 500 - code.length;
    else if (words.every((w) => title.includes(w) || code.includes(w))) score = 100 - title.indexOf(words[0]!) / 100;
    if (score > 0) scored.push({ m, score });
  }
  scored.sort((a, b) => b.score - a.score || a.m.moduleCode.localeCompare(b.m.moduleCode));
  return scored.slice(0, limit).map((s) => s.m);
}
