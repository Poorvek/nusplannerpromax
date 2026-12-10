import { UNIT_BUCKETS, type UnitBreakdown } from '@plannerpromax/domain';
import { cn } from '@/lib/utils';

type BucketKey = (typeof UNIT_BUCKETS)[number]['key'];

/** One colour per bucket, used by every progress bar and legend. */
const BUCKET_DOT: Record<BucketKey, string> = {
  // Green is finished, orange is this semester, grey is lined up (darker) or still to pick (lighter), yellow needs action.
  done: 'bg-good',
  thisSem: 'bg-accent',
  planned: 'bg-ink/45',
  toPick: 'bg-ink/20',
  notPlaced: 'bg-amber',
};

/** Stacked bar in bucket order. Pass only the buckets you have; the rest of the bar stays empty. */
export function BreakdownBar({ target, values, className }: { target: number; values: Partial<Record<BucketKey, number>>; className?: string }) {
  const pct = (n: number) => `${target > 0 ? Math.max(0, Math.min(100, (n / target) * 100)) : 0}%`;
  return (
    <div aria-hidden className={cn('flex h-2 overflow-hidden rounded-full bg-line', className)}>
      {UNIT_BUCKETS.map((b) => (
        <div key={b.key} className={BUCKET_DOT[b.key]} style={{ width: pct(values[b.key] ?? 0) }} />
      ))}
    </div>
  );
}

/** The five buckets with their numbers. Same words and colours on Overview and Requirements. */
export function BreakdownStats({ b }: { b: UnitBreakdown }) {
  return (
    <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-5">
      {UNIT_BUCKETS.map(({ key, label }) => (
        <div key={key}>
          <dt className="flex items-center gap-1.5 text-[13px] text-muted">
            <span className={cn('size-2.5 rounded-full', BUCKET_DOT[key])} aria-hidden />
            {label}
          </dt>
          <dd className="m-0">
            <b className="text-[22px]">{b[key]}</b>
            <span className="text-muted">u</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Bar plus numbers for one breakdown. */
export function UnitBreakdownView({ b, className }: { b: UnitBreakdown; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-3.5', className)}>
      <BreakdownBar target={b.target ?? b.done + b.thisSem + b.planned + b.toPick + b.notPlaced} values={b} className="h-3.5" />
      <BreakdownStats b={b} />
    </div>
  );
}

/** One-line status for headlines: only units the plan doesn't cover need action; spaces are just choices to make, whenever. */
export function breakdownHeadline(b: UnitBreakdown): string {
  if (b.notPlaced > 0) return `${b.notPlaced}u short of your degree`;
  if (b.toPick > 0) return `${b.toPick}u of courses to pick`;
  return 'Every unit is planned';
}
