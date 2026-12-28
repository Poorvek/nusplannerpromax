import { MapPin } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getVenueList } from '@/lib/nusmods';
import { searchVenues, useVenueBook, venueNote, type Venue } from './venues';

/**
 * Rooms matching a search: ones with classes that semester, and any other room on the map. `semester` is NUSMods' number.
 * `beside` other results, short searches match the start of a room's code only, or most course codes would bring up rooms too.
 * Null while the rooms load.
 */
export function useVenueSearch(query: string, startYear: number, semester: number, on: boolean, beside = false): Venue[] | null {
  const book = useVenueBook(on);
  const [listed, setListed] = useState<string[]>([]);
  useEffect(() => {
    if (!on) return;
    let cancelled = false;
    getVenueList(startYear, semester)
      .then(({ value }) => !cancelled && setListed(value))
      // The bundled rooms can still be searched.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [on, startYear, semester]);
  const codes = useMemo(() => (book ? [...new Set([...listed, ...Object.keys(book.venues)])] : []), [book, listed]);
  const q = query.trim();
  return useMemo(() => {
    if (!book) return on ? null : [];
    if (!on || (beside && q.length < 2)) return [];
    return searchVenues(codes, book, q, 30, beside && q.length < 4);
  }, [on, book, codes, q, beside]);
}

export function VenueRow({ venue, onPick }: { venue: Venue; onPick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onPick} className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent-soft">
        <MapPin className="size-4 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          <b>{venue.code}</b> <span className="text-muted">{venueNote(venue)}</span>
        </span>
        <span className="shrink-0 text-xs text-muted">Venue</span>
      </button>
    </li>
  );
}

/** Rooms only, for the search inside the map panel. */
export function VenueResults({ query, startYear, semester, onPick }: { query: string; startYear: number; semester: number; onPick: (code: string) => void }) {
  const found = useVenueSearch(query, startYear, semester, true);
  if (!query.trim()) return <p className="m-0 py-2 text-[13px] text-muted">Try LT17, COM1 or seminar room.</p>;
  if (!found?.length) return <p className="m-0 py-2 text-[13px] text-muted">{found ? 'No venue matches that.' : 'Loading venues...'}</p>;
  return (
    <ul className="m-0 list-none overflow-y-auto p-0 max-sm:min-h-0 max-sm:flex-1 sm:max-h-[45vh]" aria-label="Venues">
      {found.map((v) => (
        <VenueRow key={v.code} venue={v} onPick={() => onPick(v.code)} />
      ))}
    </ul>
  );
}
