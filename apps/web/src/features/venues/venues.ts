import type { VenueClass, VenueInfo } from '@plannerpromax/nusmods';
import { minutes } from '@plannerpromax/nusmods';
import { useEffect, useState } from 'react';

/** config/venues.json. A room is [name, floor] or [name, floor, latitude, longitude]. */
export interface VenueBook {
  buildings: Record<string, number[]>;
  venues: Record<string, (string | number)[]>;
  /** [latitude, longitude, ...buses]. */
  stops: Record<string, (string | number)[]>;
}

let book: Promise<VenueBook> | undefined;
const loadBook = () => (book ??= import('../../../../../config/venues.json').then((m) => m.default as unknown as VenueBook));

export function useVenueBook(on: boolean): VenueBook | null {
  const [value, setValue] = useState<VenueBook | null>(null);
  useEffect(() => {
    if (on) void loadBook().then(setValue);
  }, [on]);
  return value;
}

export interface Venue {
  code: string;
  /** "Lecture Theatre 17", or empty when unknown. */
  name: string;
  floor: string;
  /** Latitude and longitude. */
  at: [number, number] | null;
  /** The pin is the building's, because the room has none of its own. */
  building: boolean;
}

export function venueOf(book: VenueBook, code: string): Venue {
  const [name = '', floor = '', lat, lng] = book.venues[code] ?? [];
  const own = typeof lat === 'number' && typeof lng === 'number';
  const near = own ? undefined : book.buildings[code.split('-')[0]!];
  return {
    code,
    name: String(name),
    floor: String(floor),
    at: own ? [lat, lng] : near ? [near[0]!, near[1]!] : null,
    building: Boolean(near),
  };
}

/** "Lecture Theatre 17 · Level 1", without repeating the code. */
export function venueNote({ code, name, floor }: Venue): string {
  const level = floor && (/^-?\d+$/.test(floor) ? (Number(floor) < 0 ? `Basement ${-Number(floor)}` : `Level ${floor}`) : `Level ${floor}`);
  return [name !== code && name, level].filter(Boolean).join(' · ');
}

export interface BusStop {
  name: string;
  at: [number, number];
  /** NUS shuttles, then public buses. */
  buses: string[];
  /** Straight-line distance from the room, to the nearest 10 m. */
  metres: number;
}

/** Every bus stop, nearest first. */
export function stopsNear(book: VenueBook, [lat, lng]: [number, number]): BusStop[] {
  return Object.entries(book.stops)
    .map(([name, [y, x, ...buses]]) => {
      const at: [number, number] = [Number(y), Number(x)];
      return { name, at, buses: buses.map(String), metres: Math.round(Math.hypot((at[0] - lat) * 110_600, (at[1] - lng) * 111_300) / 10) * 10 };
    })
    .sort((a, b) => a.metres - b.metres);
}

/** Colours painted on each shuttle's sign: background, text. */
const SHUTTLES: Record<string, [string, string]> = {
  A1: ['#c10000', '#fff'],
  A2: ['#ffcf09', '#000'],
  D1: ['#f9b3fe', '#000'],
  D2: ['#732172', '#fff'],
  K: ['#305597', '#fff'],
  P: ['#d9d9d9', '#000'],
  R1: ['#ff9a00', '#000'],
  R2: ['#008000', '#fff'],
};
export const busColours = (bus: string): [string, string] => SHUTTLES[bus] ?? ['#eee', '#000'];

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Rooms whose code or name matches, best first. Spaces and dashes don't matter: "lt 17", "com1 0204". `startsWith` keeps only codes beginning with it. */
export function searchVenues(codes: readonly string[], book: VenueBook, query: string, limit = 30, startsWith = false): Venue[] {
  const q = plain(query);
  if (!q) return [];
  const rank = (code: string) => {
    const c = plain(code);
    if (c === q) return 0;
    if (c.startsWith(q)) return 1;
    if (c.includes(q)) return 2;
    return plain(String(book.venues[code]?.[0] ?? '')).includes(q) ? 3 : -1;
  };
  return codes
    .map((code) => ({ code, r: rank(code) }))
    .filter((x) => x.r >= 0 && (!startsWith || x.r <= 1))
    .sort((a, b) => a.r - b.r || a.code.localeCompare(b.code, 'en', { numeric: true }))
    .slice(0, limit)
    .map((x) => venueOf(book, x.code));
}

export interface Block {
  start: string;
  end: string;
  /** Null when no class is listed. */
  item: VenueClass | null;
}

const DAY_START = '0800';
const DAY_END = '2200';

/** A room's day from 8am to 10pm: its classes in order, and the gaps between them. */
export function dayBlocks(info: VenueInfo[string] | undefined, day: string): Block[] {
  const classes = [...(info?.find((d) => d.day === day)?.classes ?? [])].sort((a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime));
  const out: Block[] = [];
  let free = DAY_START;
  for (const c of classes) {
    if (minutes(c.startTime) > minutes(free)) out.push({ start: free, end: c.startTime, item: null });
    out.push({ start: c.startTime, end: c.endTime, item: c });
    if (minutes(c.endTime) > minutes(free)) free = c.endTime;
  }
  if (minutes(free) < minutes(DAY_END)) out.push({ start: free, end: DAY_END, item: null });
  return out;
}
