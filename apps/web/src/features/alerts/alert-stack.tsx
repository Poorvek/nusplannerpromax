import { AlertCircle, AlertTriangle, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { FixButton, type FixItem } from '@/features/plan/plan-items';
import { cn } from '@/lib/utils';

const canHover = () => window.matchMedia?.('(hover: hover)').matches ?? false;

/** "IS4262: Prerequisites not met" splits into a bold title and a line under it; other alerts are one line. */
function split(text: string): [string, string] {
  const at = text.indexOf(': ');
  return at > 0 && at < 24 ? [text.slice(0, at), text.slice(at + 2)] : [text, ''];
}

function Pill({ item, onDismiss, onFix }: { item: FixItem; onDismiss: () => void; onFix: () => void }) {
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
      <span className={cn('grid size-7 shrink-0 place-items-center rounded-[9px] text-white', bad ? 'bg-bad' : 'bg-warn')}>
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 leading-snug">
        <b className="block">{title}</b>
        {detail && <span className="block text-muted">{detail}</span>}
      </span>
      <span className="flex shrink-0 items-center" onClick={onFix}>
        <FixButton item={item} />
      </span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={`Dismiss: ${item.text}`}
        className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink md:size-8"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

/**
 * What needs sorting out, folded into one slim pill in the empty strip at the top of the page, so it covers nothing.
 * Hover (or tap) drops the alerts down over the page. × hides one until it changes or a new term starts.
 * On phones the pill is replaced by the bell in the top bar.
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
  // A tap outside or Escape folds it away. The phone bell toggles it itself.
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (!ref.current?.contains(t) && !t.closest('[data-alerts-toggle]')) onOpenChange(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onOpenChange(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open, onOpenChange]);

  if (items.length === 0 && dismissedCount === 0 && !open) return null;
  const top = items[0];
  const bad = top?.severity === 'error';
  const [title, detail] = top ? split(top.text) : ['', ''];
  return (
    <div
      ref={ref}
      role="region"
      aria-label="To sort out"
      className={cn('z-30', className)}
      onMouseEnter={() => canHover() && onOpenChange(true)}
      onMouseLeave={() => canHover() && onOpenChange(false)}
    >
      {top ? (
        <button
          type="button"
          onClick={() => onOpenChange(canHover() || !open)}
          aria-expanded={open}
          className={cn(
            'hidden h-8 max-w-[440px] items-center gap-2 rounded-full border px-3 text-[13px] shadow-[0_1px_2px_rgb(0_0_0/.06)] md:flex',
            bad ? 'border-bad/30 bg-bad-soft' : 'border-warn/30 bg-warn-soft',
          )}
        >
          <span aria-hidden className={cn('size-2 shrink-0 rounded-full', bad ? 'bg-bad' : 'bg-warn')} />
          <span className="min-w-0 truncate">
            <b>{title}</b>
            {detail && <span className="text-muted"> · {detail}</span>}
          </span>
          {items.length > 1 && <span className="shrink-0 font-medium text-muted">+{items.length - 1}</span>}
          <span className="shrink-0 border-l border-ink/10 pl-2 text-muted">
            Health <b className={healthTone(health)}>{health}</b>
          </span>
        </button>
      ) : (
        // Everything dismissed: a quiet way back to them.
        <button
          type="button"
          onClick={() => onOpenChange(canHover() || !open)}
          aria-expanded={open}
          className="hidden h-8 items-center rounded-full border border-line bg-surface px-3 text-[13px] text-muted hover:text-ink md:flex"
        >
          {dismissedCount} dismissed
        </button>
      )}
      {open && (
        // Padding, not margin, bridges the gap under the pill so moving the mouse down keeps it open.
        <div
          className={cn(
            'fixed inset-x-3 top-[calc(3.25rem+env(safe-area-inset-top))] md:absolute md:inset-x-auto md:left-1/2 md:top-full md:w-[360px] md:-translate-x-1/2 md:pt-2',
            // Two or three alerts sit side by side where the screen is wide enough.
            items.length >= 2 && 'lg:w-[600px]',
            items.length >= 3 && 'xl:w-[900px]',
          )}
        >
          <div className="flex animate-pop-in flex-col gap-2">
            <div className="flex items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-1 text-xs text-muted shadow-sm">
              <span>{items.length > 0 ? `${items.length} to sort out` : 'Nothing new to sort out'}</span>
              <span>
                Plan health <b className={healthTone(health)}>{health}</b>/100
              </span>
            </div>
            <ul className={cn('m-0 grid list-none gap-2 p-0', items.length >= 2 && 'lg:grid-cols-2', items.length >= 3 && 'xl:grid-cols-3')}>
              {items.map((item) => (
                <li key={item.key} className="flex rounded-2xl bg-surface [&>*]:flex-1">
                  <Pill item={item} onDismiss={() => onDismiss(item)} onFix={() => onOpenChange(false)} />
                </li>
              ))}
            </ul>
            {dismissedCount > 0 && (
              <button
                type="button"
                onClick={onRestore}
                className="min-h-9 self-center rounded-full border border-line bg-surface px-3 text-xs font-medium text-muted shadow-sm hover:text-ink"
              >
                Show {dismissedCount} dismissed
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const healthTone = (n: number) => (n >= 80 ? 'text-good' : n >= 50 ? 'text-warn' : 'text-bad');
