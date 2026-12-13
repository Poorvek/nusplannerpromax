import { AlertCircle, AlertTriangle, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FixButton, type FixItem } from '@/features/plan/plan-items';
import { cn } from '@/lib/utils';

const canHover = () => window.matchMedia?.('(hover: hover)').matches ?? false;

/** "IS4262: Prerequisites not met" splits into a bold title and a line under it; other alerts are one line. */
function split(text: string): [string, string] {
  const at = text.indexOf(': ');
  return at > 0 && at < 24 ? [text.slice(0, at), text.slice(at + 2)] : [text, ''];
}

function Pill({ item, onDismiss, onFix, hidden, clamp }: { item: FixItem; onDismiss: () => void; onFix: () => void; hidden?: boolean; clamp?: boolean }) {
  const [title, detail] = split(item.text);
  const bad = item.severity === 'error';
  const Icon = bad ? AlertCircle : AlertTriangle;
  return (
    <div
      className={cn(
        'flex items-center gap-2.5 rounded-2xl border py-2 pl-2.5 pr-1.5 text-[13px] shadow-[0_1px_2px_rgb(0_0_0/.06),0_8px_24px_rgb(0_0_0/.08)]',
        bad ? 'border-bad/25 bg-bad-soft' : 'border-warn/25 bg-warn-soft',
      )}
    >
      <span className={cn('grid size-7 shrink-0 place-items-center rounded-[9px] text-white', bad ? 'bg-bad' : 'bg-warn', hidden && 'invisible')}>
        <Icon className="size-4" aria-hidden />
      </span>
      <span className={cn('min-w-0 flex-1 leading-snug', hidden && 'invisible')}>
        <b className={cn('block', clamp && 'truncate')}>{title}</b>
        {detail && <span className={cn('block text-muted', clamp && 'truncate')}>{detail}</span>}
      </span>
      <span className={cn('flex shrink-0 items-center', hidden && 'invisible')} onClick={onFix}>
        <FixButton item={item} />
      </span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={`Dismiss: ${item.text}`}
        tabIndex={hidden ? -1 : undefined}
        className={cn('grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink md:size-8', hidden && 'invisible')}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

/**
 * What needs sorting out, as a pile of pills like iOS notifications: the worst on top, the rest peeking behind.
 * Hover (or tap) fans them out. × hides one until it changes or a new term starts.
 */
export function AlertStack({
  items,
  health,
  dismissedCount,
  open,
  onOpenChange,
  onDismiss,
  onRestore,
  className,
}: {
  items: FixItem[];
  health: number;
  dismissedCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDismiss: (item: FixItem) => void;
  onRestore: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // A tap outside folds the pile back up.
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onOpenChange(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open, onOpenChange]);

  if (items.length === 0 && !(open && dismissedCount > 0)) return null;
  const behind = Math.min(items.length - 1, 2);
  return (
    <div
      ref={ref}
      role="region"
      aria-label="To sort out"
      // Holds the folded pile's space so it covers nothing; opened, the pills float over the page.
      className={cn('relative z-30', className)}
      style={{ height: behind > 0 ? 118 : 60 }}
      onMouseEnter={() => canHover() && onOpenChange(true)}
      onMouseLeave={() => canHover() && onOpenChange(false)}
      onClick={(e) => !(e.target as HTMLElement).closest('button,a') && onOpenChange(!open)}
    >
      <div className="absolute inset-x-0 top-0">
        <div
          className={cn(
            'mb-1.5 flex items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-1 text-xs text-muted transition-opacity duration-200',
            open ? 'opacity-100' : 'pointer-events-none h-0 overflow-hidden border-0 p-0 opacity-0',
          )}
        >
          <span>{items.length} to sort out</span>
          <span>
            Plan health <b className={health >= 80 ? 'text-good' : health >= 50 ? 'text-warn' : 'text-bad'}>{health}</b>/100
          </span>
        </div>
        <ul className="relative m-0 flex list-none flex-col p-0">
          {items.map((item, i) => (
            <li
              key={item.key}
              style={open || i === 0 ? undefined : { transform: `translateY(${Math.min(i, 2) * 12}px) scale(${1 - Math.min(i, 3) * 0.06})`, zIndex: -i, opacity: i > 2 ? 0 : 1 }}
              className={cn(
                'rounded-2xl bg-surface transition-[transform,opacity,margin] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]',
                i > 0 && (open ? 'mt-2' : '-mt-[54px]'),
                !open && i > 2 && 'pointer-events-none',
              )}
              aria-hidden={!open && i > 0 ? true : undefined}
            >
              <Pill item={item} clamp={!open} hidden={!open && i > 0} onDismiss={() => onDismiss(item)} onFix={() => onOpenChange(false)} />
            </li>
          ))}
        </ul>
        {!open && behind > 0 && <p className="m-0 mt-7 text-center text-[11px] text-muted">+{items.length - 1} more</p>}
        {open && dismissedCount > 0 && (
          <button type="button" onClick={onRestore} className="mt-1 min-h-9 w-full rounded-lg text-center text-xs font-medium text-muted hover:text-ink">
            Show {dismissedCount} dismissed
          </button>
        )}
      </div>
    </div>
  );
}
