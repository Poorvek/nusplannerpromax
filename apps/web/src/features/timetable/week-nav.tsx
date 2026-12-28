import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Week } from './weeks';

export interface WeekSteps {
  week: Week;
  /** Undefined at either end of the semester. */
  onPrevious?: () => void;
  onNext?: () => void;
  /** Undefined while the current week is shown, or outside the semester. */
  onThisWeek?: () => void;
}

/** "‹ Week 6 · 15–19 Feb ›". On phones the dates sit under the week, with room for thumbs. */
export function WeekNav({ week, onPrevious, onNext, phone, className }: WeekSteps & { phone?: boolean; className?: string }) {
  const arrow = (label: string, Icon: typeof ChevronLeft, go?: () => void) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={!go}
      onClick={go}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full text-muted hover:text-ink disabled:opacity-30',
        phone ? 'size-11' : 'size-10 border border-line-strong',
      )}
    >
      <Icon className={phone ? 'size-4' : 'size-5'} aria-hidden />
    </button>
  );
  return (
    <div className={cn('flex min-w-0 items-center', phone ? 'flex-1' : 'justify-center gap-4', className)}>
      {arrow('Previous week', ChevronLeft, onPrevious)}
      <div aria-live="polite" className={cn('whitespace-nowrap', phone ? 'min-w-0 flex-1 text-center text-[15px] leading-tight' : 'text-xl leading-tight tracking-tight')}>
        <b className="font-semibold">{week.label}</b> <span className={cn('text-muted', phone ? 'block text-xs' : 'text-base tracking-normal')}>{week.range}</span>
      </div>
      {arrow('Next week', ChevronRight, onNext)}
    </div>
  );
}
