import type { Plan, Semester, UnitBreakdown } from '@plannerpromax/domain';
import { abbreviate } from '@plannerpromax/nusmods';
import { Link } from '@tanstack/react-router';
import { Navigation } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useFestive } from '@/features/festive/festive-decor';
import { hasRoom } from '@/features/timetable/timetable-grid';
import { examOf, useSemesterLessons } from '@/features/timetable/use-semester-lessons';
import { useNow } from '@/lib/hooks';
import { openVenue } from '@/features/venues/venue-store';
import { clock, greeting, nextClassDay, teachingOver } from './next-class';
import { BreakdownBar, breakdownHeadline } from './unit-breakdown';
import { termOf } from './up-next';

/** Later classes listed before "+2 more". */
const LATER = 3;

/** The top of Home: a greeting, the class on now or next, the way there, the rest of that day, and how the degree stands. */
export function TodayCard({ plan, semester, units, target }: { plan: Plan; semester: Semester; units: UnitBreakdown; target: number }) {
  const festive = useFestive();
  const { codes, taught, loaded, chosen } = useSemesterLessons(plan, semester);
  const now = useNow();
  // Until every course is in, a later class could pass for the next one.
  const loading = [...codes, ...taught].some((c) => !loaded[c] || loaded[c].status === 'loading');
  const exams = codes.flatMap((code) => examOf(loaded[code], semester) ?? []);
  const day = loading || teachingOver(exams, now) ? null : nextClassDay(chosen, now, termOf(semester));
  const go = (venue: string) => openVenue({ code: venue, sem: semester.id });
  const { next, later } = day ?? { next: null, later: [] };
  return (
    <header className="glass-card @container rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3.5 md:px-5">
      <div className="flex flex-col gap-3 @4xl:flex-row @4xl:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-2 @xl:flex-row @xl:items-center @xl:gap-6">
          <div className="min-w-0 @xl:flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5">
              <h1 className="m-0 text-[22px] font-semibold leading-tight tracking-tight md:text-[26px]">{greeting(now)}</h1>
              {festive && <span className="text-[13px] font-semibold text-muted">{festive.greeting}</span>}
            </div>
            <p className="m-0 mt-0.5 text-[13px] text-muted">
              {day ? (
                <>
                  {day.offset === 0 ? 'Today' : 'Next class'} · {day.date} · <b className="font-semibold text-accent">{day.when}</b>
                </>
              ) : loading ? (
                'Loading your classes...'
              ) : (
                'No classes coming up.'
              )}
            </p>
          </div>
          {next && (
            <div className="flex min-w-0 items-center justify-between gap-4 @xl:flex-1">
              <div className="min-w-0">
                <p className="m-0 truncate text-lg font-semibold leading-snug">
                  {next.code} <span className="font-normal text-muted">{abbreviate(next.lessonType)}</span>
                </p>
                <p className="m-0 truncate text-[13px]">
                  {clock(next.startTime)}–{clock(next.endTime)}
                  {next.venue && ` · ${hasRoom(next) ? next.venue : 'Online'}`}
                </p>
              </div>
              {hasRoom(next) && (
                <Button variant="primary" size="sm" className="shrink-0" onClick={() => go(next.venue)} aria-label={`Get there: ${next.venue}`}>
                  <Navigation aria-hidden /> Get there
                </Button>
              )}
            </div>
          )}
        </div>
        {later.length > 0 && (
          <div className="flex shrink-0 flex-col border-t border-line pt-2 @4xl:w-[256px] @4xl:border-l @4xl:border-t-0 @4xl:pl-6 @4xl:pt-0">
            <h2 className="m-0 mb-0.5 text-xs font-semibold text-muted">After that</h2>
            <ul className="m-0 flex list-none flex-col p-0 text-[13px]">
              {later.slice(0, LATER).map((l) => {
                const row = (
                  <>
                    <span className="w-10 shrink-0 tabular-nums text-muted">{clock(l.startTime)}</span>
                    <span className="min-w-0 truncate">
                      <b>{l.code}</b> {abbreviate(l.lessonType)}
                      {l.venue && <span className="text-muted"> · {hasRoom(l) ? l.venue : 'Online'}</span>}
                    </span>
                  </>
                );
                const line = 'flex min-h-11 w-full items-center gap-2 text-left sm:min-h-6';
                return (
                  <li key={`${l.code} ${l.lessonType} ${l.classNo} ${l.startTime} ${l.venue}`}>
                    {hasRoom(l) ? (
                      <button type="button" onClick={() => go(l.venue)} title={`Get to ${l.venue}`} className={`${line} hover:text-accent`}>
                        {row}
                      </button>
                    ) : (
                      <span className={line}>{row}</span>
                    )}
                  </li>
                );
              })}
            </ul>
            {later.length > LATER && <p className="m-0 text-xs text-muted">+{later.length - LATER} more</p>}
          </div>
        )}
      </div>
      <Link
        to="/plan"
        className="mt-3 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-[13px] font-medium text-ink no-underline hover:text-accent"
      >
        {breakdownHeadline(units)}
        <BreakdownBar target={target} values={units} className="min-w-40 flex-1" />
      </Link>
    </header>
  );
}
