import { abbreviate, type PlacedLesson } from '@plannerpromax/nusmods';
import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { assignLanes, timeSpan } from './layout';

export type GridLesson = PlacedLesson & { colour: string; selected: boolean; options: number };

export interface GridProps {
  days: string[];
  lessons: GridLesson[];
  firstHour: number;
  hours: number[];
  clashing: Set<unknown>;
  picking: { code: string; type: string } | null;
  onLesson: (p: GridLesson) => void;
}

export const HOUR_H = 52; // vertical: pixels per hour
export const HOUR_W = 84; // horizontal: pixels per hour
const LANE_H = 58; // horizontal: pixels per lane, room for three lines
const LABEL_W = 52; // horizontal: day label column

const pad = (h: number) => `${String(h).padStart(2, '0')}:00`;

/** One tappable lesson. Filled when it is the chosen class, dashed outline when it is an alternative. */
function Lesson({ p, grid, style }: { p: GridLesson; grid: GridProps; style: CSSProperties }) {
  const isClash = p.selected && grid.clashing.has(p);
  const dimmed = grid.picking && p.selected && !(grid.picking.code === p.code && grid.picking.type === p.lessonType);
  return (
    <button
      type="button"
      onClick={() => grid.onLesson(p)}
      title={`${p.code} ${abbreviate(p.lessonType)} [${p.classNo}]${p.venue ? ` · ${p.venue}` : ''}`}
      aria-label={`${p.code} ${p.lessonType} class ${p.classNo}, ${p.day} ${p.startTime} to ${p.endTime}${p.venue ? `, ${p.venue}` : ''}${p.selected ? '' : '. Choose this class'}${isClash ? '. Clashes' : ''}`}
      className={cn(
        'absolute overflow-hidden rounded-md px-1 py-0.5 text-left text-[10px] leading-tight sm:text-[11px]',
        p.selected ? 'text-white' : 'border-2 border-dashed bg-surface/90',
        isClash && 'ring-2 ring-bad ring-offset-1 ring-offset-surface',
        dimmed && 'opacity-40',
      )}
      style={{
        ...style,
        background: p.selected ? p.colour : undefined,
        borderColor: p.selected ? undefined : p.colour,
        // Mixing with ink keeps outline-style text readable on light and dark surfaces.
        color: p.selected ? undefined : `color-mix(in srgb, ${p.colour} 65%, var(--color-ink))`,
      }}
    >
      {/* One line each, cut with an ellipsis rather than wrapping out of the block. The label above has it all. */}
      <b className="block truncate">{p.code}</b>
      <span className="block truncate">
        {abbreviate(p.lessonType)} [{p.classNo}]
      </span>
      {p.venue && <span className="hidden truncate sm:block">{p.venue}</span>}
    </button>
  );
}

const keyOf = (p: GridLesson, i: number) => `${p.code}-${p.lessonType}-${p.classNo}-${i}`;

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
            {placed.map(({ item, lane }, i) => {
              const { from, length } = timeSpan(item, firstHour);
              return (
                <Lesson
                  key={keyOf(item, i)}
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
  const width = hours.length * HOUR_W;
  return (
    <div style={{ width: LABEL_W + width }}>
      <div className="flex">
        <div className="sticky left-0 z-20 shrink-0 bg-surface" style={{ width: LABEL_W }} />
        <div className="relative h-5 shrink-0" style={{ width }}>
          {hours.map((h, i) => (
            // The first label starts at the edge so the day column does not hide half of it.
            <span key={h} className={cn('absolute text-[10px] text-muted', i > 0 && '-translate-x-1/2')} style={{ left: i * HOUR_W }}>
              {pad(h)}
            </span>
          ))}
        </div>
      </div>
      {days.map((day) => {
        const { placed, lanes } = assignLanes(lessons.filter((p) => p.day === day));
        const height = lanes * LANE_H;
        return (
          <div key={day} className="flex border-t border-line">
            <div className="sticky left-0 z-20 flex shrink-0 items-center bg-surface pr-1 text-xs font-semibold text-muted" style={{ width: LABEL_W }}>
              {day.slice(0, 3)}
            </div>
            <div data-whack-day={day} className="relative shrink-0" style={{ width, height }}>
              {hours.map((h, i) => (
                <div key={h} className="absolute inset-y-0 border-l border-line/70" style={{ left: i * HOUR_W }} />
              ))}
              {placed.map(({ item, lane }, i) => {
                const { from, length } = timeSpan(item, firstHour);
                return (
                  <Lesson key={keyOf(item, i)} p={item} grid={grid} style={{ left: from * HOUR_W + 1, width: length * HOUR_W - 2, top: lane * LANE_H + 2, height: LANE_H - 4 }} />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
