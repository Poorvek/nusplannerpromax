// Rebuilds config/venues.json from NUSMods' rooms and bus stops: `node scripts/build-venues.mjs`.
import { writeFileSync } from 'node:fs';

const SOURCE = 'https://raw.githubusercontent.com/nusmodifications/nusmods/master/website/src/data';
/** A room further than this from the middle of its building has a wrong pin, so its building's is used instead. */
const MAX_METRES = 250;

const get = async (file) => {
  const res = await fetch(`${SOURCE}/${file}`);
  if (!res.ok) throw new Error(`NUSMods returned ${res.status} for ${file}`);
  return res.json();
};
const [rooms, stops] = await Promise.all([get('venues.json'), get('bus-stops.json')]);

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 110_600, (a[1] - b[1]) * 111_300);
const round = (n) => Math.round(n * 1e5) / 1e5;

const byBuilding = {};
for (const [code, r] of Object.entries(rooms)) if (r.location && code.includes('-')) (byBuilding[code.split('-')[0]] ??= []).push([round(r.location.y), round(r.location.x)]);
const buildings = Object.fromEntries(Object.entries(byBuilding).map(([b, at]) => [b, [median(at.map((p) => p[0])), median(at.map((p) => p[1]))]]));

const venues = {};
let moved = 0;
for (const [code, r] of Object.entries(rooms).sort(([a], [b]) => a.localeCompare(b))) {
  let at = r.location ? [round(r.location.y), round(r.location.x)] : [];
  const building = code.split('-')[0];
  if (at.length && byBuilding[building]?.length >= 3 && metres(at, buildings[building]) > MAX_METRES) {
    at = [];
    moved++;
  }
  venues[code] = [r.roomName ?? '', r.floor == null ? '' : String(r.floor), ...at];
}
// [latitude, longitude, ...buses], shuttles first. Public buses are plain numbers.
const busStops = Object.fromEntries(
  stops.map((s) => {
    const buses = s.shuttles.map((b) => b.name.replace('PUB:', ''));
    return [s.caption, [round(s.latitude), round(s.longitude), ...buses.sort((a, b) => /^\d/.test(a) - /^\d/.test(b) || a.localeCompare(b, 'en', { numeric: true }))]];
  }),
);
const out = {
  source: 'NUSMods (https://github.com/nusmodifications/nusmods), MIT License, Copyright (c) 2014 - Present, NUSModifications',
  fetchedOn: new Date().toISOString().slice(0, 10),
  buildings,
  venues,
};
// One room a line keeps later updates readable.
const lines = (o) =>
  Object.entries(o)
    .map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
    .join(',\n');
writeFileSync(
  new URL('../config/venues.json', import.meta.url),
  `{\n  "source": ${JSON.stringify(out.source)},\n  "fetchedOn": "${out.fetchedOn}",\n  "buildings": {\n${lines(buildings)}\n  },\n  "venues": {\n${lines(venues)}\n  },\n  "stops": {\n${lines(busStops)}\n  }\n}\n`,
);
console.log(`${Object.keys(venues).length} rooms, ${Object.keys(buildings).length} buildings, ${moved} wrong pins dropped, ${Object.keys(busStops).length} bus stops.`);
