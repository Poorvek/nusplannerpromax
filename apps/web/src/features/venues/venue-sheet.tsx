import type { Semester } from '@plannerpromax/domain';
import { abbreviate, courseUrl, formatWeeks, type VenueInfo } from '@plannerpromax/nusmods';
import { ExternalLink, Search, X } from 'lucide-react';
import { BusBadges } from './bus-badges';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { ChipGroup } from '@/components/ui/pickers';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { getVenueInfo } from '@/lib/nusmods';
import { usePlan } from '@/lib/plan-context';
import { cn } from '@/lib/utils';
import { clock, sgt } from '../overview/next-class';
import { DAYS } from '../timetable/layout';
import { nusmodsSem } from '../timetable/use-semester-lessons';
import { VenueResults } from './venue-results';
import { openVenue, useOpenVenue, type VenueRef } from './venue-store';
import { dayBlocks, stopsNear, useVenueBook, venueNote, venueOf } from './venues';

/** Bus stops listed under the map; the rest are on it. */
const NEAREST = 3;

const VenueMap = lazy(() => import('./venue-map'));

/** A room: where it is on the map, and what is on there. Mounted once in the app shell. */
export function VenueSheet() {
  const { semesters } = usePlan();
  const venue = useOpenVenue();
  // Kept while the sheet slides away.
  const [shown, setShown] = useState<VenueRef | null>(null);
  useEffect(() => {
    if (venue) setShown(venue);
  }, [venue]);
  // Leaving the app shell (a new plan) closes it.
  useEffect(() => () => openVenue(null), []);
  const [query, setQuery] = useState('');
  useEffect(() => setQuery(''), [venue]);
  const ref = venue ?? shown;
  const sem = semesters.find((s) => s.id === ref?.sem) ?? semesters[0]!;
  return (
    <Sheet open={venue !== null} onOpenChange={(o) => !o && openVenue(null)}>
      <SheetContent
        aria-describedby="venue-note"
        // Only the part under the search scrolls, so the search and Close stay in reach.
        className={cn('overflow-hidden pb-0 pt-2 sm:pb-0 sm:pt-2.5', query && 'max-sm:h-[90dvh]')}
        // Focusing the search would bring up a phone's keyboard over the map.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        // Escape clears a search before it closes the panel.
        onEscapeKeyDown={(e) => {
          if (!query) return;
          e.preventDefault();
          setQuery('');
        }}
      >
        {ref && <Panel venue={ref} sem={sem} query={query} setQuery={setQuery} />}
      </SheetContent>
    </Sheet>
  );
}

/** A search for other places over the room's details; its results take their place. */
function Panel({ venue, sem, query, setQuery }: { venue: VenueRef; sem: Semester; query: string; setQuery: (q: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const searching = Boolean(query.trim());
  return (
    <>
      <form
        role="search"
        className="relative mr-9 shrink-0"
        onSubmit={(e) => {
          e.preventDefault();
          // Enter opens the best match.
          if (searching) body.current?.querySelector('button')?.click();
        }}
      >
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <Input
          ref={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search another place"
          aria-label="Search another place"
          enterKeyHint="go"
          autoComplete="off"
          className="pl-9 pr-11 max-sm:min-h-11"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              input.current?.focus();
            }}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </form>
      <div
        ref={body}
        key={`${venue.code} ${sem.id} ${searching}`}
        className="-mx-4 mt-2 min-h-0 flex-1 overflow-y-auto px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-2 sm:-mx-5 sm:px-5 sm:pb-5"
      >
        {searching ? (
          <div className="[&_ul]:max-h-none">
            <DialogTitle className="sr-only">Search another place</DialogTitle>
            <VenueResults
              query={query}
              startYear={Number(sem.nusmodsYear.slice(0, 4))}
              semester={nusmodsSem(sem)}
              onPick={(code) => {
                setQuery('');
                openVenue({ code, sem: sem.id });
              }}
            />
          </div>
        ) : (
          <Details code={venue.code} sem={sem} />
        )}
      </div>
    </>
  );
}

function Details({ code, sem }: { code: string; sem: Semester }) {
  const book = useVenueBook(true);
  const venue = book && venueOf(book, code);
  const [stop, setStop] = useState<string | null>(null);
  const stops = useMemo(() => (book && venue?.at ? stopsNear(book, venue.at) : []), [book, venue?.at?.[0], venue?.at?.[1]]);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <DialogTitle>{code}</DialogTitle>
        <DialogDescription id="venue-note">{(venue && venueNote(venue)) || 'Room'}</DialogDescription>
      </div>
      {venue &&
        (venue.at ? (
          <div className="flex flex-col gap-2">
            <Suspense fallback={<div className="h-72 rounded-xl border border-line bg-canvas" />}>
              <VenueMap at={venue.at} label={code} stops={stops} stop={stop} />
            </Suspense>
            <div className="flex items-center justify-between gap-3">
              <p className="m-0 text-xs text-muted">{venue.building ? 'The pin is the building, not the room.' : ''}</p>
              <Button asChild size="sm" className="shrink-0">
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${venue.at.join(',')}`} target="_blank" rel="noreferrer">
                  Directions in Google Maps <ExternalLink aria-hidden />
                  <span className="sr-only">(new tab)</span>
                </a>
              </Button>
            </div>
          </div>
        ) : (
          <p className="m-0 rounded-xl bg-canvas px-3 py-2.5 text-[13px] text-muted">No map location for this room yet.</p>
        ))}
      {stops.length > 0 && (
        <section aria-labelledby="venue-stops" className="flex flex-col gap-2">
          <h3 id="venue-stops" className="m-0 text-sm font-semibold">
            Nearest bus stops
          </h3>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
            {stops.slice(0, NEAREST).map((s) => (
              <li key={s.name}>
                <button
                  type="button"
                  onClick={() => setStop(s.name)}
                  aria-pressed={stop === s.name}
                  className="flex min-h-11 w-full items-center gap-3 rounded-lg bg-canvas px-3 py-1.5 text-left hover:text-accent"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{s.name}</span>
                    <span className="block text-xs text-muted">{s.metres < 1000 ? `${s.metres} m` : `${(s.metres / 1000).toFixed(1)} km`} away</span>
                  </span>
                  <BusBadges buses={s.buses} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Classes code={code} sem={sem} />
    </div>
  );
}

/** Every class NUSMods lists in the room, one day at a time, with the gaps between them. */
function Classes({ code, sem }: { code: string; sem: Semester }) {
  const [info, setInfo] = useState<{ days: VenueInfo[string]; acadYear: string } | null>(null);
  const [error, setError] = useState('');
  const today = sgt(new Date()).dayIndex;
  const [day, setDay] = useState<string>(DAYS[today < 6 ? today : 0]!);
  useEffect(() => {
    let cancelled = false;
    getVenueInfo(Number(sem.nusmodsYear.slice(0, 4)), nusmodsSem(sem))
      .then(({ value, acadYear }) => !cancelled && setInfo({ days: value[code] ?? [], acadYear }))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [code, sem]);

  const days = DAYS.filter((d, i) => i < 5 || d === day || info?.days.some((x) => x.day === d));
  return (
    <section aria-labelledby="venue-classes" className="flex flex-col gap-2.5">
      <div>
        <h3 id="venue-classes" className="m-0 text-sm font-semibold">
          Classes in {sem.label}
        </h3>
        {info && info.acadYear !== sem.nusmodsYear && <p className="m-0 text-xs text-muted">From AY{info.acadYear}, the latest on NUSMods.</p>}
      </div>
      {error ? (
        <p role="alert" className="m-0 text-[13px] text-bad">
          {error}
        </p>
      ) : !info ? (
        <p role="status" className="m-0 text-[13px] text-muted">
          Loading classes...
        </p>
      ) : info.days.length === 0 ? (
        <p className="m-0 text-[13px] text-muted">No classes listed here this semester.</p>
      ) : (
        <>
          <ChipGroup label="Day" size="sm" options={days.map((d) => ({ value: d, label: d.slice(0, 3), hint: d }))} value={day} onChange={setDay} />
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
            {dayBlocks(info.days, day).map(({ start, end, item }) => {
              const url = item && courseUrl(item.moduleCode);
              return (
                <li
                  key={`${start} ${end} ${item?.moduleCode} ${item?.classNo} ${item && JSON.stringify(item.weeks)}`}
                  className={cn('flex items-center gap-3 rounded-lg px-3', item ? 'min-h-10 bg-canvas' : 'min-h-8 text-muted')}
                >
                  <span className="w-[92px] shrink-0 tabular-nums text-muted">
                    {clock(start)}–{clock(end)}
                  </span>
                  {item ? (
                    <>
                      <span className="min-w-0 flex-1 truncate">
                        {url ? (
                          <a href={url} target="_blank" rel="noreferrer" className="font-semibold">
                            {item.moduleCode}
                          </a>
                        ) : (
                          <b>{item.moduleCode}</b>
                        )}{' '}
                        <span className="text-muted">
                          {abbreviate(item.lessonType)} [{item.classNo}]
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">{formatWeeks(item.weeks)}</span>
                    </>
                  ) : (
                    <span className="text-good">Free</span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="m-0 text-xs text-muted">Free means no class is listed. The room may still be booked or locked.</p>
        </>
      )}
    </section>
  );
}
