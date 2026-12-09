import type { Issue, PlanModule, Slot } from '@plannerpromax/domain';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { useContext } from 'react';
import { Badge } from '@/components/ui/badge';
import { PlanContext } from '@/lib/plan-context';
import { cn } from '@/lib/utils';

export function resultLabel(m: PlanModule, hideGrades = false): string | null {
  if (m.final) return hideGrades && !['S', 'U', 'CS', 'CU'].includes(m.grade) ? 'Done' : m.grade || 'Done';
  if (m.su) return 'S/U';
  if (m.predicted && !hideGrades) return `${m.predicted} target`;
  return null;
}

/** Where a course came from. Cards show a quiet dot for suggestions only; the sheet and list name every kind. */
export function PlacementBadge({ m, card, showManual }: { m: PlanModule; card?: boolean; showManual?: boolean }) {
  if (m.final || (m.placement === 'manual' && !showManual)) return null;
  if (card) {
    return m.placement === 'suggested' ? (
      <span className="size-1.5 shrink-0 rounded-full bg-accent/50" title={m.placementNote || 'Suggested semester'} role="img" aria-label="Suggested semester" />
    ) : null;
  }
  const label = m.placement === 'official' ? 'Official' : m.placement === 'manual' ? 'Your pick' : 'Suggested';
  return (
    <Badge tone={m.placement === 'official' ? 'good' : m.placement === 'manual' ? 'neutral' : 'accent'} title={m.placementNote}>
      {label}
    </Badge>
  );
}

/** One marker per meaning, used on cards, the list, the banner and the sheet: red circle = problem, yellow triangle = check. */
export function IssueMark({ severity, className }: { severity: Issue['severity']; className?: string }) {
  const Icon = severity === 'error' ? AlertCircle : AlertTriangle;
  return <Icon className={cn('size-4 shrink-0', severity === 'error' ? 'text-bad' : 'text-warn', className)} aria-hidden />;
}

export function issueCounts(issues: Iterable<Issue>): { problems: number; checks: number } {
  let problems = 0;
  let checks = 0;
  for (const i of issues) {
    if (i.severity === 'error') problems++;
    else checks++;
  }
  return { problems, checks };
}

export const problemsText = (n: number) => `${n} problem${n === 1 ? '' : 's'}`;
export const checksText = (n: number) => `${n} to check`;

export function IssueBadge({ issues }: { issues: Issue[] | undefined }) {
  if (!issues?.length) return null;
  const { problems, checks } = issueCounts(issues);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold" title={issues.map((i) => i.message).join('\n')}>
      {problems > 0 && (
        <span className="inline-flex items-center gap-0.5 text-bad">
          <IssueMark severity="error" />
          <span className="sr-only">{problemsText(problems)}</span>
          {problems > 1 && <span aria-hidden>{problems}</span>}
        </span>
      )}
      {checks > 0 && (
        <span className="inline-flex items-center gap-0.5 text-warn">
          <IssueMark severity="warning" />
          <span className="sr-only">{checksText(checks)}</span>
          {checks > 1 && <span aria-hidden>{checks}</span>}
        </span>
      )}
    </span>
  );
}

/** One course as a tappable row. Opens its sheet for details, moves and swaps. */
export function ModuleRow({ m, units, issues, onOpen }: { m: PlanModule; units: number; issues?: Issue[]; onOpen: () => void }) {
  const result = resultLabel(m, useContext(PlanContext)?.plan.hideGpa);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'flex min-h-11 w-full items-center gap-2 rounded-[10px] border bg-surface px-2.5 py-2 text-left text-[13px] hover:border-line-strong',
        issues?.some((i) => i.severity === 'error') ? 'border-bad/50' : issues?.length ? 'border-warn/50' : 'border-line',
      )}
    >
      <span className="min-w-0 flex-1">
        <b>{m.code}</b> <span className="text-muted">{m.title}</span>
      </span>
      <IssueBadge issues={issues} />
      <PlacementBadge m={m} card />
      {result && <Badge>{result}</Badge>}
      <span className="shrink-0 text-muted">{units}u</span>
    </button>
  );
}

/** An elective or basket space still to be filled. Internship credit is fixed, so it shows as a plain row. */
export function SlotRow({ slot, onPick }: { slot: Slot; onPick: () => void }) {
  if (slot.kind === 'internship') {
    return (
      <div className="flex min-h-11 w-full items-center gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-2 text-[13px]">
        <span className="min-w-0 flex-1 font-medium">{slot.label}</span>
        <Badge>Internship</Badge>
        <span className="shrink-0 text-muted">{slot.units}u</span>
      </div>
    );
  }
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
