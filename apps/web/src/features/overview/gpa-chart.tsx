import type { GpaPoint } from '@plannerpromax/domain';
import { useEffect, useRef, useState } from 'react';
import { formatGpa } from '@/lib/utils';
import { areaPath, monotonePath, nearestIndex, niceDomain, ticks, visibleLabels } from './gpa-chart-math';

const H = 200;
const PAD = { top: 14, right: 20, bottom: 26, left: 32 };
const accent = { stopColor: 'var(--color-accent)' };

const short = (label: string) => label.replace('Year ', 'Y').replace(' Sem ', 'S').replace('Sem ', 'S').replace(' Special term', 'ST');

function trendSummary(points: GpaPoint[]): string {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const delta = last.cumulative - first.cumulative;
  const dir =
    points.length < 2 ? 'at' : Math.abs(delta) < 0.005 ? 'steady at' : delta > 0 ? `up from ${formatGpa(first.cumulative)} to` : `down from ${formatGpa(first.cumulative)} to`;
  return `Overall GPA ${dir} ${formatGpa(last.cumulative)} across ${points.length} semester${points.length === 1 ? '' : 's'}, ${first.label} to ${last.label}.`;
}

/** Overall GPA as a smooth line over a soft area, each semester as a dot, targets as a dashed continuation. */
export function GpaChart({ points, target, play = true }: { points: GpaPoint[]; target: number; play?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => e && e.contentRect.width > 0 && setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const showTarget = target > 0;
  const { lo, hi } = niceDomain([...points.flatMap((p) => [p.semester, p.cumulative]), ...(showTarget ? [target] : [])]);
  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const base = PAD.top + innerH;
  const x = (i: number) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo)) * innerH;

  const overall = points.map((p, i) => ({ x: x(i), y: y(p.cumulative) }));
  const lastActual = points.reduce((n, p, i) => (p.projected ? n : i), -1);
  const actualPts = overall.slice(0, lastActual + 1);
  const aheadPts = overall.slice(Math.max(lastActual, 0));
  const hasAhead = lastActual < points.length - 1;
  const shownLabels = new Set(visibleLabels(points.length, Math.max(2, Math.floor(innerW / 44))));
  const xs = points.map((_, i) => x(i));

  const on = play ? 'on' : 'off';
  const tip = active === null ? null : points[active]!;
  const tipLeft = active === null ? 0 : Math.min(Math.max(x(active), 62), width - 62);

  const pointerAt = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    setActive(nearestIndex(xs, e.clientX - r.left));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    setActive((a) => Math.min(points.length - 1, Math.max(0, (a ?? (step > 0 ? -1 : points.length)) + step)));
  };

  return (
    <figure className="m-0 flex flex-col gap-2">
      <div
        ref={box}
        className="gpa-chart relative touch-pan-y select-none outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-accent"
        data-play={on}
        role="group"
        tabIndex={0}
        aria-label="GPA chart. Use left and right arrows to read each semester."
        onPointerMove={pointerAt}
        onPointerDown={pointerAt}
        onPointerLeave={(e) => e.pointerType !== 'touch' && setActive(null)}
        onFocus={() => setActive((a) => a ?? points.length - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={onKey}
      >
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} className="block overflow-visible" role="img" aria-label={trendSummary(points)}>
          <defs>
            <linearGradient id="gpa-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ ...accent, stopOpacity: 0.18 }} />
              <stop offset="1" style={{ ...accent, stopOpacity: 0 }} />
            </linearGradient>
            <clipPath id="gpa-ahead-clip">
              <rect className="gpa-wipe" x={0} y={0} width={width} height={H} />
            </clipPath>
          </defs>

          {ticks(lo, hi).map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth={1} opacity={0.7} />
              <text x={PAD.left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[10px] tabular-nums">
                {t.toFixed(hi - lo > 2.5 ? 0 : 1)}
              </text>
            </g>
          ))}

          {showTarget && target >= lo && target <= hi && (
            <g>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(target)} y2={y(target)} className="stroke-good" strokeWidth={1} strokeDasharray="2 3" />
              <text x={width - PAD.right} y={y(target) - 5} textAnchor="end" className="fill-good text-[10px] font-medium">
                Target {Number(target.toFixed(2))}
              </text>
            </g>
          )}

          {points.length > 1 && <path d={areaPath(overall, base)} fill="url(#gpa-area)" className="gpa-area" />}

          {active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={base} className="stroke-line-strong" strokeWidth={1} />}

          {actualPts.length > 1 && <path d={monotonePath(actualPts)} pathLength={1} fill="none" className="gpa-line stroke-accent" strokeWidth={2.25} strokeLinecap="round" />}
          {hasAhead && aheadPts.length > 1 && (
            <g clipPath="url(#gpa-ahead-clip)">
              <path d={monotonePath(aheadPts)} fill="none" className="stroke-accent" strokeWidth={2.25} strokeDasharray="5 4" strokeLinecap="round" />
            </g>
          )}

          {points.map((p, i) => (
            <g key={p.sem} className="gpa-dot" style={{ animationDelay: `${650 + i * 70}ms` }}>
              <circle
                cx={x(i)}
                cy={y(p.semester)}
                r={active === i ? 4.5 : 3.25}
                strokeWidth={2}
                className={p.projected ? 'fill-surface stroke-muted' : 'fill-muted stroke-surface'}
                style={p.projected ? { strokeWidth: 1.5 } : undefined}
              />
              {active === i && <circle cx={x(i)} cy={y(p.cumulative)} r={4.5} className="fill-accent stroke-surface" strokeWidth={2} />}
            </g>
          ))}

          {points.map(
            (p, i) =>
              shownLabels.has(i) && (
                <text key={p.sem} x={x(i)} y={H - 7} textAnchor="middle" className={`text-[10px] ${active === i ? 'fill-ink font-semibold' : 'fill-muted'}`}>
                  {short(p.label)}
                </text>
              ),
          )}
        </svg>

        {tip && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 flex w-[118px] -translate-x-1/2 flex-col gap-0.5 rounded-xl border border-line-strong bg-surface px-3 py-2 text-xs shadow-lg"
            style={{ left: tipLeft, top: 0 }}
          >
            <b className="text-[13px]">{short(tip.label)}</b>
            <span className="text-muted">Semester {formatGpa(tip.semester)}</span>
            <span className="text-muted">Overall {formatGpa(tip.cumulative)}</span>
            {tip.projected && <span className="text-accent">Target grades</span>}
          </div>
        )}
      </div>

      <table className="sr-only">
        <caption>GPA by semester</caption>
        <thead>
          <tr>
            <th>Semester</th>
            <th>Semester GPA</th>
            <th>Overall GPA</th>
            <th>Basis</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.sem}>
              <td>{p.label}</td>
              <td>{formatGpa(p.semester)}</td>
              <td>{formatGpa(p.cumulative)}</td>
              <td>{p.projected ? 'Target grades' : 'Results'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-accent" aria-hidden /> Overall
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-muted" aria-hidden /> Each semester
        </span>
        {hasAhead && (
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-accent" aria-hidden /> With target grades
          </span>
        )}
      </figcaption>
    </figure>
  );
}
