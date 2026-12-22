import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { KeyDate, KeyDateKind } from './key-dates';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_MS = 86_400_000;

/** Dot colour per kind. Recess and exam weeks also tint the whole day. */
export const KIND_DOT: Record<KeyDateKind, string> = {
  coursereg: 'bg-accent',
  classes: 'bg-ink',
  exams: 'bg-bad',
  results: 'bg-good',
  break: 'bg-good',
  deadline: 'bg-amber',
  holiday: 'bg-muted',
  plan: 'bg-line-strong',
  mine: 'bg-line-strong',
};
const TINT: Partial<Record<KeyDateKind, string>> = { exams: 'bg-bad-soft', break: 'bg-good-soft' };
const LEGEND: [KeyDateKind, string][] = [
  ['coursereg', 'CourseReg'],
  ['classes', 'Classes'],
  ['break', 'Break'],
  ['exams', 'Exams'],
  ['results', 'Results'],
  ['deadline', 'Deadline'],
  ['holiday', 'Holiday'],
];

const toNum = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY_MS);
const toIso = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

interface DayInfo {
  dots: KeyDateKind[];
  tint: KeyDateKind | null;
  events: KeyDate[];
}

/**
 * What falls on each day. Multi-day breaks and exams tint their days.
 * Other spans longer than 3 days mark only their first and last day, and a term of classes only its first.
 */
export function daysOf(items: readonly KeyDate[]): Map<string, DayInfo> {
  const map = new Map<string, DayInfo>();
  const at = (iso: string) => {
    let d = map.get(iso);
    if (!d) map.set(iso, (d = { dots: [], tint: null, events: [] }));
    return d;
  };
  for (const e of items) {
    const from = toNum(e.date);
    const to = Math.min(toNum(e.end ?? e.date), from + 120);
    const long = to > from;
    for (let n = from; n <= to; n++) {
      if (e.kind === 'classes' && long && n > from) break;
      if (to - from > 3 && !TINT[e.kind] && n > from && n < to) continue;
      const d = at(toIso(n));
      d.events.push(e);
      if (long && TINT[e.kind]) d.tint ??= e.kind;
      else if (!d.dots.includes(e.kind)) d.dots.push(e.kind);
    }
  }
  return map;
}

/** Month grid of key dates: dots by kind, tinted break and exam weeks, and the chosen day's items listed below. */
export function KeyDatesCalendar({ items, today, renderRow }: { items: readonly KeyDate[]; today: string; renderRow: (d: KeyDate) => ReactNode }) {
  const days = useMemo(() => daysOf(items), [items]);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [selected, setSelected] = useState(today);

  const months = items.map((e) => e.date.slice(0, 7)).sort();
  const first = months[0] ?? month;
  const last = [...items.map((e) => (e.end ?? e.date).slice(0, 7))].sort().at(-1) ?? month;
  const shift = (by: number) => {
    const [y, m] = month.split('-').map(Number) as [number, number];
    const d = new Date(Date.UTC(y, m - 1 + by, 1));
    setMonth(d.toISOString().slice(0, 7));
  };

  // Weeks start on Monday, like NUS teaching weeks.
  const start = toNum(`${month}-01`);
  const lead = (new Date(start * DAY_MS).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + daysInMonth) / 7) * 7 }, (_, i) => toIso(start - lead + i));
  const chosen = days.get(selected)?.events ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,340px)] lg:items-start">
      <div className="rounded-2xl border border-line bg-surface p-2 sm:p-4">
        <div className="mb-3 flex items-center justify-between">
          <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => shift(-1)} disabled={month <= first}>
            <ChevronLeft aria-hidden />
          </Button>
          <h3 className="m-0 text-[15px] font-semibold" aria-live="polite">
            {MONTHS[Number(month.slice(5, 7)) - 1]} {month.slice(0, 4)}
          </h3>
          <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => shift(1)} disabled={month >= last}>
            <ChevronRight aria-hidden />
          </Button>
        </div>
        <div role="grid" aria-label="Key dates calendar" className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {WEEKDAYS.map((w) => (
            <span key={w} role="columnheader" className="pb-1 text-center text-[11px] font-medium text-muted">
              {w}
            </span>
          ))}
          {cells.map((iso) => {
            const info = days.get(iso);
            const outside = iso.slice(0, 7) !== month;
            const isToday = iso === today;
            const isSel = iso === selected;
            const names = info?.events.map((e) => e.title).join(', ');
            return (
              <button
                key={iso}
                type="button"
                role="gridcell"
                aria-selected={isSel}
                aria-label={`${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}${names ? `: ${names}` : ''}`}
                onClick={() => {
                  setSelected(iso);
                  if (outside) setMonth(iso.slice(0, 7));
                }}
                className={cn(
                  'relative flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg text-[13px] transition-colors sm:min-h-12',
                  info?.tint && !isSel && TINT[info.tint],
                  outside && 'text-muted/60',
                  isSel ? 'bg-ink font-semibold text-inverse' : 'hover:bg-canvas',
                  isToday && !isSel && 'font-semibold text-accent ring-1 ring-accent',
                )}
              >
                {Number(iso.slice(8))}
                <span className="flex h-1.5 gap-0.5" aria-hidden>
                  {info?.dots.slice(0, 3).map((k) => (
                    <span key={k} className={cn('size-1.5 rounded-full', KIND_DOT[k], isSel && 'ring-1 ring-inverse')} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-muted">
          {LEGEND.map(([k, label]) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className={cn('size-2 rounded-full', KIND_DOT[k])} aria-hidden />
              {label}
            </span>
          ))}
        </div>
      </div>

      <section aria-label={`On ${selected}`} className="flex flex-col gap-1.5">
        <h3 className="m-0 text-xs font-semibold uppercase tracking-wider text-muted">
          {Number(selected.slice(8))} {MONTHS[Number(selected.slice(5, 7)) - 1]} {selected.slice(0, 4)}
        </h3>
        {chosen.length ? <ul className="m-0 flex list-none flex-col gap-1.5 p-0">{chosen.map(renderRow)}</ul> : <p className="m-0 text-[13px] text-muted">Nothing on this day.</p>}
      </section>
    </div>
  );
}
