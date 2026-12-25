// Compares the latest intake's compulsory courses in config/ with NUSMods. Reports only; changes nothing.
// Usage: node scripts/check-compulsory-courses.mjs

import { API, acadYear, compulsoryGroups, fetchJson, readConfig } from './nusmods-data.mjs';

const year = readConfig('catalogue.json').latestResearchedCohort;
const list = async (y) => new Map(((await fetchJson(`${API}/${acadYear(y)}/moduleInfo.json`)) ?? []).map((m) => [m.moduleCode, m]));
const [now, before] = [await list(year), await list(year - 1)];
if (!now.size) throw new Error(`NUSMods has no course list for AY${acadYear(year)}.`);

const offered = (m) => Boolean(m?.semesterData.length);
const dropped = new Map();
const units = [];
const unknown = new Set();
const groups = compulsoryGroups(year);

for (const g of groups) {
  const where = `${g.programme} / ${g.id}`;
  for (const code of g.codes) {
    const m = now.get(code);
    const old = before.get(code);
    // courses in neither year (much of medicine and law) say nothing about change
    if (!m && !old) unknown.add(code);
    else if (!m || (!offered(m) && offered(old))) {
      const why = m ? 'no semester listed this year' : 'gone from the course list';
      dropped.set(`${code} (${why})`, [...(dropped.get(`${code} (${why})`) ?? []), g.codes.length > (g.choose ?? 1) ? `${where}, one of ${g.codes.length}` : where]);
    }
  }
  if (g.units == null) continue;
  const known = g.codes.flatMap((c) => (now.has(c) ? [Number(now.get(c).moduleCredit)] : [])).sort((a, b) => a - b);
  const n = g.choose ?? 1;
  if (known.length < n) continue;
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const [least, most] = [sum(known.slice(0, n)), sum(known.slice(-n))];
  if (g.units < least || g.units > most) units.push(`${where}: config says ${g.units} units, NUSMods gives ${least === most ? least : `${least} to ${most}`}`);
}

const bullets = (items) => (items.length ? items.map((i) => `- ${i}`).join('\n') : 'None.');
console.log(`## Compulsory courses against NUSMods AY${acadYear(year)}\n`);
console.log(`${groups.length} compulsory groups checked.\n`);
console.log(`### No longer offered (${dropped.size})\n\n${bullets([...dropped].sort().map(([code, at]) => `${code}: ${at.join('; ')}`))}\n`);
console.log(`### Units differ (${units.length})\n\n${bullets(units.sort())}\n`);
console.log(`### Not on NUSMods in AY${acadYear(year - 1)} or AY${acadYear(year)} (${unknown.size})\n\n${[...unknown].sort().join(', ') || 'None.'}`);
