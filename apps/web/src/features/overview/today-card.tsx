import type { Plan, Semester, UnitBreakdown } from '@plannerpromax/domain';
import { abbreviate } from '@plannerpromax/nusmods';
import { Link } from '@tanstack/react-router';
import { ChevronDown, Navigation } from 'lucide-react';
import { useState } from 'react';
import { useFestive } from '@/features/festive/festive-decor';
import { hasRoom } from '@/features/timetable/timetable-grid';
import { useTimetableColours } from '@/features/timetable/palettes';
import { examOf, useSemesterLessons } from '@/features/timetable/use-semester-lessons';
import { useExtras } from '@/lib/extras';
import { useNow, usePhone } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { openVenue } from '@/features/venues/venue-store';
import { clock, greeting, nextClassDay, sgt, teachingOver } from './next-class';
import { SemesterPath } from './semester-path';
import { away, dayLabel, examClock, examDay, semesterProgress } from './semester-progress';
import { BreakdownBar, breakdownHeadline } from './unit-breakdown';
import { termOf } from './up-next';

/** Later classes listed before "+2 more". */
const LATER = 3;
const OPEN_KEY = 'plannerpromax:greeting-open';

/** The top of Home, one slim row so the timetable shows below it: a greeting, the class on now or next, the way there and how far the semester has come. Opens to the rest of that day and how the degree stands. */
export function TodayCard({ plan, semester, units, target }: { plan: Plan; semester: Semester; units: UnitBreakdown; target: number }) {
  const festive = useFestive();
  const { codes, taught, loaded, chosen } = useSemesterLessons(plan, semester);
  const now = useNow();
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) === '1');
  const toggle = () => {
    localStorage.setItem(OPEN_KEY, open ? '0' : '1');
    setOpen(!open);
  };
  const phone = usePhone();
  const [{ compactPhone }] = useExtras();
  const colours = useTimetableColours();
  // Until every course is in, a later class could pass for the next one.
  const loading = [...codes, ...taught].some((c) => !loaded[c] || loaded[c].status === 'loading');
  // The same colours as the timetable below.
  const exams = codes.flatMap((code, i) => {
    const e = examOf(loaded[code], semester);
    return e ? [{ code, ...e, colour: colours[i % colours.length]! }] : [];
  });
  const progress = loading ? null : semesterProgress(semester, exams, now);
  const exam = exams.filter((e) => Date.parse(e.date) + e.duration * 60_000 > now.getTime()).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0];
  const day = loading || teachingOver(exams, now) ? null : nextClassDay(chosen, now, termOf(semester));
  const go = (venue: string) => openVenue({ code: venue, sem: semester.id });
  const { next, later } = day ?? { next: null, later: [] };
  return (
    <header className="glass-card @container relative z-[2] rounded-[var(--radius-card)] border border-line bg-surface px-4 py-2.5 md:px-5">
      <button
        type="button"
        aria-expanded={open}
        aria-label="Rest of the day and degree"
        title={open ? 'Less' : 'Rest of the day and degree'}
        onClick={toggle}
        className="absolute right-1 top-1 z-[1] grid size-11 place-items-center rounded-lg text-muted hover:text-ink"
      >
        <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      <div className="flex flex-col gap-1.5 @min-[800px]:pr-8 @min-[800px]:flex-row @min-[800px]:items-center @min-[800px]:gap-7">
        <div className="flex min-w-0 flex-col gap-2 @xl:flex-row @xl:items-center @xl:gap-7">
          <div className="min-w-0 @xl:shrink-0">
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
              ) : exam ? (
                <>
                  Next exam · {exam.code}, {dayLabel(examDay(exam.date))} {examClock(exam.date)} ·{' '}
                  <b className="font-semibold text-accent">{away(examDay(exam.date) - sgt(now).dayNumber)}</b>
                </>
              ) : exams.length > 0 && !progress?.outdated ? (
                'All done. Enjoy the break!'
              ) : (
                'No classes coming up.'
              )}
            </p>
          </div>
          {next && (
            <div className="flex min-w-0 items-center justify-between gap-4 @xl:border-l @xl:border-line @xl:pl-7">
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
                <button
                  type="button"
                  onClick={() => go(next.venue)}
                  aria-label={`Directions to ${next.venue}`}
                  title={`Directions to ${next.venue}`}
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-accent pr-0.5 text-inverse hover:brightness-110 sm:size-10"
                >
                  <Navigation className="size-[18px]" aria-hidden />
                </button>
              )}
            </div>
          )}
        </div>
        {progress && (
          // Without room beside the class, the hill waits in the part that opens. Phones have a slim bar instead.
          <div className={cn('min-w-0 @min-[800px]:ml-auto @min-[800px]:max-w-[340px] @min-[800px]:flex-1', !phone && 'hidden @min-[800px]:block')}>
            <SemesterPath progress={progress} />
          </div>
        )}
      </div>
      {open && (
        <>
          {progress && !phone && (
            <div className="mt-2 @min-[800px]:hidden">
              <SemesterPath progress={progress} />
            </div>
          )}
          {/* The compact phone timetable lists the whole day right below. */}
          {later.length > 0 && !(phone && compactPhone) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
              <h2 className="m-0 text-xs font-semibold text-muted">After that</h2>
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {later.slice(0, LATER).map((l) => {
                  const row = (
                    <>
                      <span className="tabular-nums text-muted">{clock(l.startTime)}</span>
                      <span>
                        <b>{l.code}</b> {abbreviate(l.lessonType)}
                        {l.venue && <span className="text-muted"> · {hasRoom(l) ? l.venue : 'Online'}</span>}
                      </span>
                    </>
                  );
                  const chip = 'flex min-h-8 items-center gap-1.5 rounded-full border border-line-strong px-3';
                  return (
                    <li key={`${l.code} ${l.lessonType} ${l.classNo} ${l.startTime} ${l.venue}`}>
                      {hasRoom(l) ? (
                        <button type="button" onClick={() => go(l.venue)} title={`Directions to ${l.venue}`} className={`${chip} hover:border-accent hover:text-accent`}>
                          {row}
                        </button>
                      ) : (
                        <span className={chip}>{row}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {later.length > LATER && <span className="text-xs text-muted">+{later.length - LATER} more</span>}
            </div>
          )}
          <Link
            to="/plan"
            className="mt-3 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-[13px] font-medium text-ink no-underline hover:text-accent"
          >
            {breakdownHeadline(units)}
            <BreakdownBar target={target} values={units} className="min-w-40 flex-1" />
          </Link>
        </>
      )}
    </header>
  );
}
