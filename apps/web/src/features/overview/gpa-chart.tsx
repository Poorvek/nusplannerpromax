import type { GpaPoint } from '@plannerpromax/domain';
import { formatGpa } from '@/lib/utils';

const W = 320;
const H = 150;
const PAD = { top: 10, right: 10, bottom: 22, left: 26 };

/** Cumulative GPA as a line (dashed where it uses target grades), each semester's GPA as a dot, and the target as a guide. */
export function GpaChart({ points, target }: { points: GpaPoint[]; target: number }) {
  const values = [...points.flatMap((p) => [p.semester, p.cumulative]), ...(target > 0 ? [target] : [])];
  const lo = Math.max(0, Math.floor((Math.min(...values) - 0.25) * 2) / 2);
  const hi = 5;
  const step = hi - lo > 2.5 ? 1 : 0.5;
  const ticks: number[] = [];
  for (let v = hi; v >= lo - 1e-9; v -= step) ticks.push(Number(v.toFixed(2)));

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo)) * innerH;
  const path = (ps: { i: number; v: number }[]) => ps.map((p, n) => `${n ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');

  const indexed = points.map((p, i) => ({ ...p, i }));
  const actual = indexed.filter((p) => !p.projected);
  // The dashed part starts from the last real result so the line stays joined.
  const ahead = indexed.filter((p) => p.projected);
  const dashed = ahead.length ? [...actual.slice(-1), ...ahead] : [];
  const short = (label: string) => label.replace('Year ', 'Y').replace(' Sem ', 'S').replace('Sem ', 'S').replace(' Special term', 'ST');

  const summary = points.map((p) => `${p.label}: ${formatGpa(p.semester)} that semester, ${formatGpa(p.cumulative)} overall${p.projected ? ' (target grades)' : ''}`).join('. ');

  return (
    <figure className="m-0 flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label={summary}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[9px]">
              {t.toFixed(step < 1 ? 1 : 0)}
            </text>
          </g>
        ))}
        {target > 0 && target >= lo && <line x1={PAD.left} x2={W - PAD.right} y1={y(target)} y2={y(target)} className="stroke-good" strokeWidth={1.25} strokeDasharray="2 3" />}
        {actual.length > 1 && <path d={path(actual.map((p) => ({ i: p.i, v: p.cumulative })))} fill="none" className="stroke-ink" strokeWidth={2} strokeLinejoin="round" />}
        {dashed.length > 1 && <path d={path(dashed.map((p) => ({ i: p.i, v: p.cumulative })))} fill="none" className="stroke-ink" strokeWidth={2} strokeDasharray="5 4" />}
        {indexed.map((p) => (
          <g key={p.sem}>
            <circle cx={x(p.i)} cy={y(p.cumulative)} r={2.5} className="fill-ink" />
            <circle cx={x(p.i)} cy={y(p.semester)} r={3.5} className={p.projected ? 'fill-surface stroke-accent' : 'fill-accent stroke-accent'} strokeWidth={1.5}>
              <title>{`${p.label}: ${formatGpa(p.semester)} (overall ${formatGpa(p.cumulative)})`}</title>
            </circle>
            <text x={x(p.i)} y={H - 6} textAnchor="middle" className="fill-muted text-[9px]">
              {short(p.label)}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-ink" aria-hidden /> Overall
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-accent" aria-hidden /> Each semester
        </span>
        {ahead.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-ink" aria-hidden /> With target grades
          </span>
        )}
        {target > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dotted border-good" aria-hidden /> Target {target.toFixed(2)}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
