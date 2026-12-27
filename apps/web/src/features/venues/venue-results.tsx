import { MapPin } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getVenueList } from '@/lib/nusmods';
import { searchVenues, useVenueBook, venueNote } from './venues';

/** Rooms matching a search: ones with classes that semester, and any other room on the map. */
export function VenueResults({
  query,
  startYear,
  semester,
  onPick,
  brief,
}: {
  query: string;
  startYear: number;
  /** NUSMods' semester number. */
  semester: number;
  onPick: (code: string) => void;
  /** A few close matches beside course results, and nothing when there are none. */
  brief?: boolean;
}) {
  const book = useVenueBook(true);
  const [listed, setListed] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    getVenueList(startYear, semester)
      .then(({ value }) => !cancelled && setListed(value))
      // The bundled rooms can still be searched.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [startYear, semester]);
  const codes = useMemo(() => (book ? [...new Set([...listed, ...Object.keys(book.venues)])] : []), [book, listed]);
  const q = query.trim();
  const found = book && (!brief || q.length > 1) ? searchVenues(codes, book, q, brief ? 3 : 30, brief) : [];

  if (brief && !found.length) return null;
  if (!q || !found.length)
    return <p className="m-0 py-2 text-[13px] text-muted">{!q ? 'Try LT17, COM1 or seminar room.' : book ? 'No venue matches that.' : 'Loading venues...'}</p>;
  return (
    <ul className={brief ? 'm-0 list-none p-0' : 'm-0 list-none overflow-y-auto p-0 max-sm:min-h-0 max-sm:flex-1 sm:max-h-[45vh]'} aria-label="Venues">
      {found.map((v) => (
        <li key={v.code}>
          <button type="button" onClick={() => onPick(v.code)} className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent-soft">
            <MapPin className="size-4 shrink-0 text-accent" aria-hidden />
            <span className="min-w-0 truncate">
              <b>{v.code}</b> <span className="text-muted">{venueNote(v)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
