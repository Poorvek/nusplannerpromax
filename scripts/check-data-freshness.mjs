// Warns when hand-kept data is about to run out. Never fails.
// Usage: node scripts/check-data-freshness.mjs [--today 2027-03-01]

import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { freshnessWarnings } from './freshness.mjs';
import { readConfig } from './nusmods-data.mjs';

const { values } = parseArgs({ options: { today: { type: 'string' } } });
const today = values.today ?? new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' });
const festivals = readFileSync(new URL('../apps/web/src/features/festive/festivals.ts', import.meta.url), 'utf8');

const warnings = freshnessWarnings(today, {
  calendar: readConfig('academic-calendar.json'),
  festivalYears: [...new Set([...festivals.matchAll(/from: '(\d{4})-/g)].map((m) => Number(m[1])))],
  catalogueYears: Object.keys(readConfig('course-catalogue.json')).map(Number),
  latestResearchedCohort: readConfig('catalogue.json').latestResearchedCohort,
});

console.log(`## Data freshness on ${today}\n`);
console.log(warnings.length ? warnings.map((w) => `- ${w}`).join('\n') : 'Nothing is about to run out.');
