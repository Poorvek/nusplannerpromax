import { abbreviate, formatWeeks, type PlacedLesson } from '@plannerpromax/nusmods';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { ArrowLeftRight, Navigation } from 'lucide-react';
import { useEffect, useRef, type CSSProperties } from 'react';
import { ACTION } from '@/components/course-link';
import { useHoverMenu } from '@/lib/use-hover-menu';
import { cn } from '@/lib/utils';
import { assignLanes, spoken, timeSpan } from './layout';
import './timetable.css';

export type GridLesson = PlacedLesson & { colour: string; selected: boolean; options: number; /** A class the student teaches: any number can be picked. */ ta?: boolean };

export interface GridProps {
  days: string[];
  lessons: GridLesson[];
  firstHour: number;
  hours: number[];
  clashing: Set<unknown>;
  /** Class numbers of the lesson being switched that would clash if swapped in. */
  ghostClash: Set<string>;
  picking: { code: string; type: string } | null;
  /** The class just swapped in, so its block can settle and take focus. */
  settled: { code: string; type: string; classNo: string } | null;
  /** The course pointed at in the lists below: its blocks stand out and the rest fade. */
  lit?: string | null;
  /** Switches classes: starts, picks one, or finishes. */
  onLesson: (p: GridLesson) => void;
  onDirections: (p: GridLesson) => void;
  /** Today and the minute of the day in Singapore, only on a teaching day of this semester. */
  now?: { day: string; minute: number } | null;
}

/** Where the current time sits, in hours from the top of the grid, or null outside it. */
function nowOffset(grid: GridProps, day: string): number | null {
  if (!grid.now || grid.now.day !== day) return null;
  const at = grid.now.minute / 60 - grid.firstHour;
  return at >= 0 && at <= grid.hours.length ? at : null;
}

/** A thin accent line with a dot at its start, through whatever lesson is on now. */
function NowLine({ at, vertical, hours = 1 }: { at: number; vertical: boolean; hours?: number }) {
  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute z-10 bg-accent', vertical ? 'inset-x-0 h-0.5' : 'inset-y-0 w-0.5')}
      style={vertical ? { top: at * HOUR_H - 1 } : { left: `calc(${(at / hours) * 100}% - 1px)` }}
    >
      <span className={cn('absolute size-2 rounded-full bg-accent', vertical ? '-left-1 -top-[3px]' : '-left-[3px] -top-1')} />
    </div>
  );
}

export const HOUR_H = 52; // vertical: pixels per hour
export const HOUR_W = 84; // horizontal: pixels per hour
const LANE_H = 72; // horizontal: pixels per lane, room for four lines
const LABEL_W = 52; // horizontal: day label column

const pad = (h: number) => `${String(h).padStart(2, '0')}:00`;

/** Online classes have no room to walk to. */
const hasRoom = (p: GridLesson) => Boolean(p.venue) && !/^e-/i.test(p.venue);

/** One lesson. Hover or tap offers another class or directions to its room. In switching mode: the current class is raised, alternatives are ghost cards, other courses fade. */
function Lesson({ p, grid, style }: { p: GridLesson; grid: GridProps; style: CSSProperties }) {
  const isClash = p.selected && grid.clashing.has(p);
  const { picking, settled } = grid;
  const inPick = !!picking && picking.code === p.code && picking.type === p.lessonType;
  const state = !picking ? 'normal' : !inPick ? 'other' : p.selected ? 'current' : 'ghost';
  const wouldClash = state === 'ghost' && grid.ghostClash.has(p.classNo);
  const justSwapped = p.selected && !!settled && settled.code === p.code && settled.type === p.lessonType && settled.classNo === p.classNo;
  const ref = useRef<HTMLButtonElement>(null);
  // The block is new after a swap, so focus lands on it as it mounts.
  useEffect(() => {
    if (justSwapped) ref.current?.focus({ preventScroll: true });
  }, [justSwapped]);
  const menu = useHoverMenu();
  const canSwitch = p.options > 1 || Boolean(p.ta);
  const weeks = formatWeeks(p.weeks);
  const name = `${p.code} ${p.lessonType} ${p.classNo}, ${p.day} ${spoken(p.startTime)} to ${spoken(p.endTime)}`;
  const action =
    state === 'ghost'
      ? `, ${p.ta ? 'add' : 'swap to'} this class${wouldClash ? '. Clashes with another class' : ''}`
      : state === 'current'
        ? p.ta
          ? ', picked. Tap to remove'
          : ', selected. Tap to finish'
        : `${p.ta ? ', teaching' : ''}${p.venue ? `, ${p.venue}` : ''}`;
  const block = (
    <button
      ref={ref}
      type="button"
      {...(state === 'normal' ? menu.trigger : { onClick: () => grid.onLesson(p) })}
      data-state={state}
      data-lit={grid.lit ? (grid.lit === p.code ? 'on' : 'off') : undefined}
      data-settle={justSwapped ? '' : undefined}
      data-clash={wouldClash ? '' : undefined}
      aria-label={`${name}${action}${isClash ? '. Clashes' : ''}`}
      className={cn('lesson absolute overflow-hidden text-left', isClash && 'ring-2 ring-bad ring-offset-1 ring-offset-surface')}
      style={{ ...style, '--c': p.colour } as CSSProperties}
    >
      {/* One line each, cut with an ellipsis rather than wrapping out of the block. Smaller blocks drop venue and weeks. */}
      <b className="l-code truncate">
        {p.code}
        {p.ta && ' (TA)'}
      </b>
      <span className="l-type truncate">
        {abbreviate(p.lessonType)} [{p.classNo}]
      </span>
      {p.venue && <span className="l-venue truncate">{p.venue}</span>}
      {weeks && <span className="l-weeks truncate">{weeks}</span>}
      {state === 'ghost' && (
        <span className="l-swap" aria-hidden>
          {wouldClash ? 'Clash' : p.ta ? 'Add' : 'Swap'}
        </span>
      )}
    </button>
  );
  const act = (run: (p: GridLesson) => void) => () => {
    menu.setOpen(false);
    run(p);
  };
  // The same wrapper in every state, so the block keeps focus when switching starts.
  return (
    <PopoverPrimitive.Root open={state === 'normal' && menu.open} onOpenChange={(o) => menu.setOpen(o && state === 'normal')}>
      <PopoverPrimitive.Trigger asChild aria-haspopup={undefined}>
        {block}
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          side="top"
          sideOffset={4}
          collisionPadding={12}
          aria-label={`${p.code} ${p.lessonType} options`}
          {...menu.content}
          className="z-[45] flex items-center gap-1.5 rounded-full border border-line bg-surface p-1 shadow-lg outline-none"
        >
          {canSwitch ? (
            <button type="button" onClick={act(grid.onLesson)} className={cn(ACTION, 'border-accent bg-accent text-inverse')}>
              <ArrowLeftRight className="size-3.5" aria-hidden /> {p.ta ? 'Change classes' : 'Switch class'}
            </button>
          ) : (
            <span className="px-3 text-xs text-muted">Only class</span>
          )}
          {hasRoom(p) && (
            <button
              type="button"
              onClick={act(grid.onDirections)}
              className={cn(ACTION, 'border-line-strong bg-surface text-ink [animation-delay:45ms] hover:border-accent hover:text-accent')}
            >
              <Navigation className="size-3.5" aria-hidden /> Directions
            </button>
          )}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

// Separate meetings can share a time but use different rooms or teaching weeks.
const keyOf = (p: GridLesson) => JSON.stringify([p.code, p.lessonType, p.classNo, p.day, p.startTime, p.endTime, p.venue, p.weeks]);

/** Days across the top, time going down. */
export function VerticalGrid(grid: GridProps) {
  const { days, lessons, firstHour, hours } = grid;
  const height = hours.length * HOUR_H;
  return (
    <div className="grid min-w-[340px]" style={{ gridTemplateColumns: `36px repeat(${days.length}, minmax(0, 1fr))` }}>
      <div />
      {days.map((d) => (
        <div key={d} className="pb-1.5 text-center text-xs font-semibold text-muted">
          <span className="sm:hidden">{d.slice(0, 3)}</span>
          <span className="hidden sm:inline">{d}</span>
        </div>
      ))}
      <div className="relative" style={{ height }}>
        {hours.map((h, i) => (
          <span key={h} className="absolute right-1.5 -translate-y-1/2 text-[10px] text-muted" style={{ top: i * HOUR_H }}>
            {pad(h)}
          </span>
        ))}
      </div>
      {days.map((day) => {
        const { placed, lanes } = assignLanes(lessons.filter((p) => p.day === day));
        return (
          <div key={day} data-whack-day={day} className="relative border-l border-line" style={{ height }}>
            {hours.map((h, i) => (
              <div key={h} className="absolute inset-x-0 border-t border-line/70" style={{ top: i * HOUR_H }} />
            ))}
            {nowOffset(grid, day) !== null && <NowLine at={nowOffset(grid, day)!} vertical />}
            {placed.map(({ item, lane }) => {
              const { from, length } = timeSpan(item, firstHour);
              return (
                <Lesson
                  key={keyOf(item)}
                  p={item}
                  grid={grid}
                  style={{ top: from * HOUR_H + 1, height: length * HOUR_H - 2, left: `calc(${(lane * 100) / lanes}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/** Days down the side, time running left to right. Scrolls sideways; day labels stay in view. */
export function HorizontalGrid(grid: GridProps) {
  const { days, lessons, firstHour, hours } = grid;
  // Hours stretch to fill the card; below HOUR_W each, the grid scrolls sideways instead.
  const minWidth = hours.length * HOUR_W;
  const pct = (h: number) => `${(h / hours.length) * 100}%`;
  return (
    <div className="w-full" style={{ minWidth: LABEL_W + minWidth }}>
      <div className="flex">
        <div className="sticky left-0 z-20 shrink-0 bg-surface" style={{ width: LABEL_W }} />
        <div className="relative h-5 flex-1" style={{ minWidth }}>
          {hours.map((h, i) => (
            // The first label starts at the edge so the day column does not hide half of it.
            <span key={h} className={cn('absolute text-[10px] text-muted', i > 0 && '-translate-x-1/2')} style={{ left: pct(i) }}>
              {pad(h)}
            </span>
          ))}
        </div>
      </div>
      {days.map((day) => {
        const { placed, lanes } = assignLanes(lessons.filter((p) => p.day === day));
        const height = lanes * LANE_H;
        const now = nowOffset(grid, day);
        return (
          <div key={day} className="flex border-t border-line">
            <div className="sticky left-0 z-20 flex shrink-0 items-center bg-surface pr-1 text-xs font-semibold text-muted" style={{ width: LABEL_W }}>
              {day.slice(0, 3)}
            </div>
            <div data-whack-day={day} className="relative flex-1" style={{ minWidth, height }}>
              {hours.map((h, i) => (
                <div key={h} className="absolute inset-y-0 border-l border-line/70" style={{ left: pct(i) }} />
              ))}
              {now !== null && <NowLine at={now} vertical={false} hours={hours.length} />}
              {placed.map(({ item, lane }) => {
                const { from, length } = timeSpan(item, firstHour);
                return (
                  <Lesson
                    key={keyOf(item)}
                    p={item}
                    grid={grid}
                    style={{ left: `calc(${pct(from)} + 1px)`, width: `calc(${pct(length)} - 2px)`, top: lane * LANE_H + 2, height: LANE_H - 4 }}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
