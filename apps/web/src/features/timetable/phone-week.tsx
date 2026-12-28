import { abbreviate, minutes } from '@plannerpromax/nusmods';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Maximize2, Navigation, X } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { clock, isoOf } from '../overview/next-class';
import { hasRoom, type GridLesson } from './timetable-grid';
import { WeekNav, type WeekSteps } from './week-nav';
import type { ExamBlock } from './weeks';

/** The compact phone view: the week as a strip of days, and the chosen day as a list. The whole grid is one tap away. */
export function PhoneWeek({
  days,
  day,
  onDay,
  today,
  steps,
  lessons,
  exams,
  clashing,
  lit,
  loading,
  onLesson,
  onDirections,
  onFull,
}: {
  days: string[];
  day: string;
  onDay: (day: string) => void;
  today: string | null;
  /** Left out for a semester without published dates. */
  steps: WeekSteps | null;
  lessons: readonly GridLesson[];
  exams: readonly ExamBlock[];
  clashing: ReadonlySet<unknown>;
  lit: string | null;
  loading: boolean;
  onLesson: (p: GridLesson) => void;
  onDirections: (p: GridLesson) => void;
  onFull: () => void;
}) {
  const week = steps?.week;
  const on = (d: string) => lessons.filter((p) => p.day === d && p.selected).sort((a, b) => minutes(a.startTime) - minutes(b.startTime));
  const examsOn = (d: string) => exams.filter((e) => e.day === d).sort((a, b) => minutes(a.startTime) - minutes(b.startTime));
  const off = week?.off[day];
  const classes = on(day);
  const papers = examsOn(day);
  const fade = (code: string) => cn('transition-opacity', lit && lit !== code && 'opacity-30');
  const time = (p: { startTime: string; endTime: string }) => (
    <span className="w-11 shrink-0 text-xs leading-snug tabular-nums text-muted">
      <span className="block text-[13px] text-ink">{clock(p.startTime)}</span>
      {clock(p.endTime)}
    </span>
  );
  return (
    <Card className="p-3">
      {steps && <WeekNav {...steps} phone className="-mt-1 mb-1" />}
      <div role="radiogroup" aria-label="Day" className="flex gap-1">
        {days.map((d) => {
          const date = week?.dates[d];
          const dots = [...examsOn(d), ...on(d)];
          const why = week?.off[d];
          return (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={d === day}
              aria-label={`${d}${date === undefined ? '' : ` ${Number(isoOf(date).slice(8))}`}, ${why ? why.label : dots.length ? `${dots.length} ${dots.length === 1 ? 'item' : 'items'}` : 'nothing on'}`}
              onClick={() => onDay(d)}
              className={cn(
                'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center rounded-xl py-1.5 text-xs',
                d === day ? 'bg-ink text-canvas' : d === today ? 'text-accent' : 'text-muted',
              )}
            >
              {d.slice(0, 3)}
              {date !== undefined && <b className={cn('text-lg leading-tight', d !== day && d !== today && 'text-ink')}>{Number(isoOf(date).slice(8))}</b>}
              <span aria-hidden className="mt-1 flex h-[7px] gap-[3px]">
                {why ? (
                  <span className="day-dot size-[7px] rounded-full" data-tone={why.tone} />
                ) : (
                  dots.slice(0, 5).map((x, i) => <span key={i} className="course-dot size-[7px] rounded-full" style={{ '--c': x.colour } as CSSProperties} />)
                )}
              </span>
            </button>
          );
        })}
      </div>
      <ul className="m-0 mt-2 flex list-none flex-col divide-y divide-line p-0 text-[13px]" aria-label={day}>
        {papers.map((e) => (
          <li key={e.code} className={cn('flex min-h-12 items-center gap-2.5', fade(e.code))}>
            <span aria-hidden className="course-dot h-8 w-1 shrink-0 rounded-full" style={{ '--c': e.colour } as CSSProperties} />
            {time(e)}
            <span>
              <b>{e.code}</b> Exam
            </span>
            {e.clash && <Badge tone="bad">Clash</Badge>}
          </li>
        ))}
        {classes.map((p) => (
          <li key={JSON.stringify([p.code, p.lessonType, p.classNo, p.startTime, p.venue, p.weeks])} className={cn('flex min-h-12 items-center gap-2.5', fade(p.code))}>
            <button
              type="button"
              onClick={() => onLesson(p)}
              aria-label={`${p.code} ${p.lessonType} ${p.classNo}, ${clock(p.startTime)} to ${clock(p.endTime)}, ${p.ta ? 'teaching, ' : ''}see other classes${clashing.has(p) ? '. Clashes' : ''}`}
              className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <span aria-hidden className="course-dot h-8 w-1 shrink-0 rounded-full" style={{ '--c': p.colour } as CSSProperties} />
              {time(p)}
              <span className="min-w-0 flex-1 leading-snug">
                <span className="flex items-center gap-1.5">
                  <b>{p.code}</b> {abbreviate(p.lessonType)} [{p.classNo}]{p.ta && <Badge tone="accent">TA</Badge>}
                  {clashing.has(p) && <Badge tone="bad">Clash</Badge>}
                </span>
                {p.venue && <span className="block truncate text-muted">{hasRoom(p) ? p.venue : 'Online'}</span>}
              </span>
            </button>
            {hasRoom(p) && (
              <button
                type="button"
                onClick={() => onDirections(p)}
                aria-label={`Directions to ${p.venue}`}
                className="-mr-1 grid size-11 shrink-0 place-items-center rounded-full text-accent hover:bg-ink/5"
              >
                <Navigation className="size-[18px]" aria-hidden />
              </button>
            )}
          </li>
        ))}
        {!papers.length && !classes.length && (
          <li role="status" className="flex min-h-12 items-center text-muted">
            {loading ? 'Loading classes…' : off ? off.label : 'No classes'}
          </li>
        )}
      </ul>
      <div className="mt-2 flex flex-wrap gap-2">
        {steps?.onThisWeek && (
          <Button className="min-h-11 flex-1 rounded-full" onClick={steps.onThisWeek}>
            This week
          </Button>
        )}
        <Button className="min-h-11 flex-1 rounded-full" onClick={onFull}>
          <Maximize2 aria-hidden /> Full week
        </Button>
      </div>
    </Card>
  );
}

/** Phones: the whole timetable on a page of its own. */
export function FullWeek({
  open,
  onClose,
  onEscape,
  heading,
  tools,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Handles Escape itself, e.g. to stop switching a class first. */
  onEscape: () => boolean;
  heading: ReactNode;
  tools: ReactNode;
  children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onEscapeKeyDown={(e) => onEscape() && e.preventDefault()}
          onOpenAutoFocus={(e) => {
            // Focus the page, not a button, so no control looks pressed.
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-surface pb-[max(16px,env(safe-area-inset-bottom))] outline-none data-[state=closed]:animate-sheet-down data-[state=open]:animate-sheet-up"
        >
          <DialogPrimitive.Title className="sr-only">Full week</DialogPrimitive.Title>
          <div className="sticky top-0 z-30 border-b border-line bg-surface px-2 pb-2 pt-[max(4px,env(safe-area-inset-top))]">
            <div className="flex items-center">
              <DialogPrimitive.Close aria-label="Close full week" className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-ink">
                <X className="size-5" aria-hidden />
              </DialogPrimitive.Close>
              {heading}
            </div>
            <div className="flex min-h-11 items-center justify-between gap-2 px-1.5">{tools}</div>
          </div>
          <div className="px-1 pt-3">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
