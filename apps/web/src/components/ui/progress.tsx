import { cn } from '@/lib/utils';

/** Stacked bar: done (solid), planned (accent), to pick (light). Values in the same unit as `target`. */
export function StackedProgress({ target, done, planned, toPick = 0, className }: { target: number; done: number; planned: number; toPick?: number; className?: string }) {
  const pct = (n: number) => `${target > 0 ? Math.max(0, Math.min(100, (n / target) * 100)) : 0}%`;
  return (
    <div aria-hidden className={cn('flex h-2 overflow-hidden rounded-full bg-line', className)}>
      <div className="bg-ink" style={{ width: pct(done) }} />
      <div className="bg-accent" style={{ width: pct(planned) }} />
      <div className="bg-accent/25" style={{ width: pct(toPick) }} />
    </div>
  );
}
