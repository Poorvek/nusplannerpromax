// Rebuilds one academic year of the bundled course catalogue from the public NUSMods v2 API.
// Usage: node scripts/build-course-catalogue.mjs --year 2026 --cache <dir> --out <file> [--codes CS2040,MA1521]
// Writes the committed catalogue with that year replaced to --out. Rerun with the same --cache to resume.
// With --codes it writes only those courses, to check a sample.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { API, acadYear, compulsoryGroups, fetchJson, inParallel } from './nusmods-data.mjs';

const { values } = parseArgs({
  options: { year: { type: 'string' }, cache: { type: 'string' }, out: { type: 'string' }, codes: { type: 'string' }, residential: { type: 'boolean' } },
});
const year = Number(values.year);
if (!Number.isInteger(year) || !values.cache || !values.out) {
  console.error('Usage: node scripts/build-course-catalogue.mjs --year 2026 --cache <dir> --out <file> [--codes A,B]');
  process.exit(1);
}

const catalogue = JSON.parse(readFileSync(new URL('../config/course-catalogue.json', import.meta.url), 'utf8'));
const cache = join(resolve(values.cache), acadYear(year));
mkdirSync(cache, { recursive: true });

async function detail(code) {
  const file = join(cache, `${code}.json`);
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    // not cached yet
  }
  const found = await fetchJson(`${API}/${acadYear(year)}/modules/${code}.json`);
  writeFileSync(file, JSON.stringify(found)); // null remembers that NUSMods has no page for it
  return found;
}

/** True unless the registry's rule is only "COURSES (n) ..." lists of exact codes, which the planner can check itself. Wildcards such as "NTW%" need a person. */
function needsManualCheck(d) {
  if (!d.prerequisiteRule) return Boolean(d.prerequisite);
  const rest = d.prerequisiteRule.replace(/^PROGRAM_TYPES IF_IN Undergraduate Degree THEN/, '').replace(/COURSES \(\d+\) [A-Z0-9:+-]+(, [A-Z0-9:+-]+)*/g, '');
  return !/^(AND|OR|[()\s])*$/.test(rest);
}

const entry = (d, code) => ({
  t: d.title,
  u: Number(d.moduleCredit),
  s: d.semesterData.map((s) => s.semester),
  rawPrerequisite: d.prerequisite ?? '',
  rawPreclusion: d.preclusion ?? '',
  rawCorequisite: d.corequisite ?? '',
  prereqTree: d.prereqTree ?? null,
  manualPrerequisite: needsManualCheck(d),
  source: `${API}/${acadYear(year)}/modules/${code}.json`,
});

/** Course codes a prerequisite tree names. Cohort conditions and patterns such as "CS1010%" are not codes. */
function codesInTree(node) {
  if (typeof node === 'string') {
    const code = node.split(':')[0];
    return /^[A-Z]{2,4}\d{4}[A-Z]{0,3}$/.test(code) ? [code] : [];
  }
  return node && typeof node === 'object' ? Object.values(node).flatMap(codesInTree) : [];
}

// Courses already bundled for this year (or the newest earlier one), plus every compulsory course in config/.
const base = Object.keys(catalogue)
  .map(Number)
  .filter((y) => y <= year);
const sample = values.codes?.split(',').map((c) => c.trim());
// RC courses are not generally compulsory for a degree, so discover their offerings separately.
const residential = values.residential
  ? (await fetchJson(`${API}/${acadYear(year)}/moduleList.json`))?.filter((m) => /^(UT[CSW]|RV[CNX]|RVSS)\d/.test(m.moduleCode)).map((m) => m.moduleCode)
  : null;
if (values.residential && !residential?.length) throw new Error(`No residential courses published for ${acadYear(year)}`);
const wanted = sample ?? residential ?? [...Object.keys(catalogue[Math.max(...base)] ?? {}), ...compulsoryGroups(year).flatMap((g) => g.codes)];

const section = {};
const missing = [];
const seen = new Set();
let queue = [...new Set(wanted)];
while (queue.length) {
  queue.forEach((c) => seen.add(c));
  const next = [];
  await inParallel(queue, async (code) => {
    const d = await detail(code);
    if (!d) return missing.push(code);
    section[code] = entry(d, code);
    // a full build also pulls in prerequisites of prerequisites
    if (!sample && !values.residential) next.push(...codesInTree(d.prereqTree));
  });
  queue = [...new Set(next)].filter((c) => !seen.has(c));
}

if (!Object.keys(section).length) {
  console.error(`NUSMods has none of these courses for AY${acadYear(year)}. Nothing written.`);
  process.exit(1);
}

const merged = values.residential ? { ...catalogue[year], ...section } : section;
const sorted = Object.fromEntries(
  Object.keys(merged)
    .sort()
    .map((c) => [c, merged[c]]),
);
writeFileSync(resolve(values.out), `${JSON.stringify(sample ? { [year]: sorted } : { ...catalogue, [year]: sorted }, null, 2)}\n`);
console.log(`${Object.keys(sorted).length} courses for AY${acadYear(year)} written to ${resolve(values.out)}`);
if (values.residential) console.log(`${Object.keys(section).length} residential course offerings refreshed.`);
if (missing.length) console.log(`Not on NUSMods for that year (left out): ${missing.sort().join(', ')}`);
