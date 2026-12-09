import type { Issue, PlanModule, Slot } from '@plannermax/domain';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function resultLabel(m: PlanModule): string | null {
  if (m.final) return m.grade || 'Done';
  if (m.su) return 'S/U';
  if (m.predicted) return `${m.predicted} target`;
  return null;
}

export function PlacementBadge({ m }: { m: PlanModule }) {
  if (m.final || m.placement === 'manual') return null;
  return (
    <Badge tone={m.placement === 'official' ? 'good' : 'accent'} title={m.placementNote}>
      {m.placement === 'official' ? 'Official' : 'Suggested'}
    </Badge>
  );
}

export function IssueBadge({ issues }: { issues: Issue[] | undefined }) {
  if (!issues?.length) return null;
  const errors = issues.filter((i) => i.severity === 'error').length;
  const Icon = errors ? AlertCircle : AlertTriangle;
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', errors ? 'text-bad' : 'text-warn')} title={issues.map((i) => i.message).join('\n')}>
      <Icon className="size-4" aria-hidden />
      <span className="sr-only">{errors ? `${errors} problem${errors > 1 ? 's' : ''}` : 'Check'}</span>
      {issues.length > 1 && <span aria-hidden>{issues.length}</span>}
    </span>
  );
}

/** One module as a tappable row. Opens its sheet for details, moves and swaps. */
export function ModuleRow({ m, units, issues, onOpen }: { m: PlanModule; units: number; issues?: Issue[]; onOpen: () => void }) {
  const result = resultLabel(m);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'flex min-h-11 w-full items-center gap-2 rounded-[10px] border bg-surface px-2.5 py-2 text-left text-[13px] hover:border-line-strong',
        issues?.some((i) => i.severity === 'error') ? 'border-bad/50' : 'border-line',
      )}
    >
      <span className="min-w-0 flex-1">
        <b>{m.code}</b> <span className="text-muted">{m.title}</span>
      </span>
      <IssueBadge issues={issues} />
      <PlacementBadge m={m} />
      {result && <Badge>{result}</Badge>}
      <span className="shrink-0 text-muted">{units}u</span>
    </button>
  );
}

/** An elective or basket space still to be filled. */
export function SlotRow({ slot, onPick }: { slot: Slot; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onPick}
      className="flex min-h-11 w-full items-center gap-2 rounded-[10px] border-[1.5px] border-dashed border-[#c9c9c2] px-2.5 py-2 text-left text-[13px] text-muted hover:border-accent hover:text-accent"
    >
      <span className="min-w-0 flex-1">
        <span className="font-medium text-ink">Pick: </span>
        {slot.label}
        {slot.kind === 'exchange' && ' (exchange)'}
      </span>
      <span className="shrink-0">{slot.units}u</span>
    </button>
  );
}
