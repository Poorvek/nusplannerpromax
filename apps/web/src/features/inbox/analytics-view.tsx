import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ChipGroup } from '@/components/ui/pickers';
import { cn } from '@/lib/utils';
import { change, deviceRows, facultyRows, pageRows, percent, RANGES, setupRows, shortDay, sourceRows, ticks, type Range, type Row, type Stats } from './analytics';
import { loadStats, type InboxError } from './inbox';

const VISITS = 'text-[#2a78d6] dark:text-[#3987e5]';
const VISITORS = 'text-[#ad5200] dark:text-[#d9730d]';

/** Anonymous visit counts, on the inbox's second tab. */
export function AnalyticsView({ refresh, onSignedOut }: { refresh: number; onSignedOut: () => void }) {
  const [days, setDays] = useState<Range>(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');
  const [again, setAgain] = useState(0);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let live = true;
    setBusy(true);
    setError('');
    loadStats(days)
      .then(
        (s) => live && setStats(s),
        (e: InboxError) => live && (e.status === 401 ? onSignedOut() : setError(e.message)),
      )
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [days, refresh, again]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-5xl flex-col gap-3.5 p-4 pb-[max(24px,env(safe-area-inset-bottom))] md:p-5">
        <ChipGroup label="Period" size="sm" options={RANGES.map((d) => ({ value: d, label: `${d} days` }))} value={days} onChange={setDays} />
        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-bad">
            {error}
            <Button onClick={() => setAgain((n) => n + 1)}>Try again</Button>
          </div>
        )}
        {!stats && !error && <p className="m-0 text-muted">Adding up visits...</p>}
        {stats && !stats.since && !error && (
          <div className="py-16 text-center">
            <p className="m-0 font-semibold">No visits yet</p>
            <p className="m-0 text-[13px] text-muted">Counts show up as people open the app.</p>
            <p className="m-0 text-[13px] text-muted">Your own visits on this device are not counted.</p>
          </div>
        )}
        {stats?.since && (
          <div className={cn('flex flex-col gap-3.5 transition-opacity', busy && 'opacity-60')} aria-busy={busy}>
            <Figures stats={stats} />
          </div>
        )}
      </div>
    </div>
  );
}

function Figures({ stats }: { stats: Stats }) {
  const { now, active, returned } = stats;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Unique visitors" value={now.visitors} change={change(stats, 'visitors')} days={stats.days} />
        <Tile label="Visits" value={now.visits} change={change(stats, 'visits')} days={stats.days} />
        <Tile label="New visitors" value={now.new} change={change(stats, 'new')} days={stats.days} />
        <Tile label="Plans created" value={now.plans} change={change(stats, 'plans')} days={stats.days} />
      </div>
      <Panel title="Visits and visitors each day" note={`Counting since ${shortDay(stats.since!)}.`}>
        <DailyChart daily={stats.daily} />
      </Panel>
      <div className="grid items-start gap-3.5 md:grid-cols-2">
        <Panel title="Active students" note="Opened the app and have a plan.">
          <dl className="m-0 grid grid-cols-3">
            {(
              [
                ['Today', active.day],
                ['Last 7 days', active.week],
                ['Last 30 days', active.month],
              ] as const
            ).map(([label, value], i) => (
              <div key={label} className={cn('flex flex-col-reverse', i > 0 && 'border-l border-line pl-3.5')}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="m-0 text-2xl font-semibold tracking-tight">{value.toLocaleString('en-GB')}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel title="Came back within a week" note="Of students who made a plan at least 7 days ago.">
          <p className="m-0 text-2xl font-semibold tracking-tight">{returned.of ? percent(returned.back, returned.of) : 'Too early'}</p>
          <p className="m-0 text-xs text-muted">{returned.of ? `${returned.back} of ${returned.of}` : 'Nobody to count yet.'}</p>
        </Panel>
        <Panel title="Setup: where people stop" note="Visitors who reached each step.">
          <Bars rows={setupRows(stats)} total={stats.setup[0] ?? 0} />
        </Panel>
        <Panel title="Pages used" note="Students with a plan who opened each page.">
          <Bars rows={pageRows(stats)} total={stats.planners} />
        </Panel>
        <Panel title="Where they came from" note="New visitors.">
          <Bars rows={sourceRows(stats)} total={now.new} />
        </Panel>
        <Panel title="Faculty" note="Students with a plan.">
          <Bars rows={facultyRows(stats)} total={stats.planners} />
        </Panel>
        <Panel title="Device" note="All visitors.">
          <Bars rows={deviceRows(stats)} total={now.visitors} />
        </Panel>
      </div>
    </>
  );
}

function Tile({ label, value, change: by, days }: { label: string; value: number; change: number | null; days: number }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3">
      <p className="m-0 text-[13px] text-muted">{label}</p>
      <p className="m-0 text-[28px] font-semibold leading-tight tracking-tight">{value.toLocaleString('en-GB')}</p>
      {by !== null && (
        <p className="m-0 text-xs text-muted">
          <span className={by > 0 ? 'text-good' : by < 0 ? 'text-bad' : undefined}>
            {by > 0 ? 'Up ' : by < 0 ? 'Down ' : ''}
            {Math.abs(by)}%
          </span>{' '}
          vs {days} days before
        </p>
      )}
    </div>
  );
}

function Panel({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3.5">
      <h2 className="m-0 text-sm font-semibold">{title}</h2>
      <p className="mb-2.5 mt-0 text-xs text-muted">{note}</p>
      {children}
    </section>
  );
}

function Bars({ rows, total }: { rows: Row[]; total: number }) {
  const max = Math.max(...rows.map((r) => r.count), 1);
  if (!rows.some((r) => r.count)) return <p className="m-0 text-[13px] text-muted">Nothing yet.</p>;
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {rows.map((r) => (
        <li key={r.name} className="text-[13px]">
          <span className="flex gap-3">
            <span className="min-w-0 flex-1 break-words">{r.name}</span>
            <span className="tabular-nums">
              {r.count.toLocaleString('en-GB')} <span className="ml-1 text-muted">{percent(r.count, total)}</span>
            </span>
          </span>
          <span aria-hidden className={cn('mt-0.5 block h-2 rounded-r bg-current', VISITORS)} style={{ width: `${(r.count / max) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
}

const HEIGHT = 210;
const PAD = { left: 34, right: 8, top: 10, bottom: 24 };

function DailyChart({ daily }: { daily: Stats['daily'] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined' || !box.current) return;
    const watch = new ResizeObserver(([e]) => setWidth(e!.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => setAt(null), [daily]);

  const last = daily.length - 1;
  const lines = ticks(Math.max(...daily.map((d) => d.visits)));
  const x = (i: number) => PAD.left + (i * (width - PAD.left - PAD.right)) / last;
  const y = (v: number) => PAD.top + (HEIGHT - PAD.top - PAD.bottom) * (1 - v / lines.at(-1)!);
  const path = (key: 'visits' | 'visitors') => daily.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d[key]).toFixed(1)}`).join('');
  const labels = width < 420 ? 3 : 5;
  const point = at === null ? null : daily[at];

  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    const left = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setAt(Math.min(last, Math.max(0, Math.round(((left - PAD.left) / (width - PAD.left - PAD.right)) * last))));
  };
  const onKey = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    setAt(Math.min(last, Math.max(0, (at ?? last) + by)));
  };

  return (
    <>
      <div className="mb-2 flex gap-4 text-xs text-muted">
        <Key className={VISITS}>Visits</Key>
        <Key className={VISITORS}>Unique visitors</Key>
      </div>
      <div ref={box} className="relative">
        <svg
          width="100%"
          height={HEIGHT}
          tabIndex={0}
          role="img"
          aria-label="Visits and unique visitors each day. The same numbers are in the table below."
          className="block touch-pan-y"
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setAt(null)}
          onFocus={() => setAt((i) => i ?? last)}
          onBlur={() => setAt(null)}
          onKeyDown={onKey}
        >
          {lines.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} className="stroke-line" />
              <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" className="fill-muted text-[11px] tabular-nums">
                {v.toLocaleString('en-GB')}
              </text>
            </g>
          ))}
          {Array.from({ length: labels }, (_, n) => {
            const i = Math.round((n * last) / (labels - 1));
            return (
              <text key={n} x={x(i)} y={HEIGHT - 6} textAnchor={n === 0 ? 'start' : n === labels - 1 ? 'end' : 'middle'} className="fill-muted text-[11px]">
                {shortDay(daily[i]!.day)}
              </text>
            );
          })}
          <path d={path('visits')} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" className={VISITS} />
          <path d={path('visitors')} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" className={VISITORS} />
          {point && (
            <>
              <line x1={x(at!)} x2={x(at!)} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="stroke-line-strong" />
              <circle cx={x(at!)} cy={y(point.visits)} r={5} fill="currentColor" strokeWidth={2} className={cn('stroke-surface', VISITS)} />
              <circle cx={x(at!)} cy={y(point.visitors)} r={5} fill="currentColor" strokeWidth={2} className={cn('stroke-surface', VISITORS)} />
            </>
          )}
        </svg>
        {point && (
          <div
            className="pointer-events-none absolute top-2 whitespace-nowrap rounded-[9px] border border-line-strong bg-surface px-2.5 py-1.5 text-xs shadow-lg"
            style={x(at!) > width / 2 ? { right: width - x(at!) + 12 } : { left: x(at!) + 12 }}
          >
            {shortDay(point.day)}
            <Key className={VISITS}>
              <b className="text-ink">{point.visits}</b> visits
            </Key>
            <Key className={VISITORS}>
              <b className="text-ink">{point.visitors}</b> visitors
            </Key>
          </div>
        )}
      </div>
      <details className="mt-1 text-xs">
        <summary className="cursor-pointer py-1.5 text-muted">Show as a table</summary>
        <div className="max-h-52 overflow-y-auto">
          <table className="w-full border-collapse tabular-nums">
            <thead>
              <tr>
                <th className="py-1 text-left">Day</th>
                <th className="py-1 text-right">Visits</th>
                <th className="py-1 text-right">Visitors</th>
              </tr>
            </thead>
            <tbody>
              {[...daily].reverse().map((d) => (
                <tr key={d.day} className="border-t border-line">
                  <td className="py-1">{shortDay(d.day)}</td>
                  <td className="py-1 text-right">{d.visits}</td>
                  <td className="py-1 text-right">{d.visitors}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

function Key({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={cn('h-0.5 w-3.5 rounded bg-current', className)} />
      <span>{children}</span>
    </span>
  );
}
