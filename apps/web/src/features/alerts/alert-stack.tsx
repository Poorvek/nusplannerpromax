import { useAlertHover } from './use-alert-hover';
import { Link } from '@tanstack/react-router';
import { AlertCircle, AlertTriangle, CalendarDays, GraduationCap, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { UpNextItem } from '@/features/overview/up-next';
import { FixButton, type FixItem } from '@/features/plan/plan-items';
import { cn } from '@/lib/utils';

const canHover = () => window.matchMedia?.('(hover: hover)').matches ?? false;

/** "IS4262: Prerequisites not met" splits into a bold title and a line under it; other alerts are one line. */
function split(text: string): [string, string] {
  const at = text.indexOf(': ');
  return at > 0 && at < 24 ? [text.slice(0, at), text.slice(at + 2)] : [text, ''];
}

function Pill({ item, onDismiss, onFix }: { item: FixItem; onDismiss: () => void; onFix: () => void }) {
  const [title, detail] = split(item.brief ?? item.text);
  const bad = item.severity === 'error';
  const Icon = bad ? AlertCircle : AlertTriangle;
  return (
    <div
      className={cn(
        'flex items-center gap-2.5 rounded-2xl border py-2 pl-2.5 pr-1.5 text-[13px] shadow-[0_1px_2px_rgb(0_0_0/.06),0_8px_24px_rgb(0_0_0/.08)]',
        bad ? 'border-bad/25 bg-bad-soft/60' : 'border-warn/25 bg-warn-soft/60',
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
        <FixButton item={{ ...item, text: item.brief ?? item.text }} />
      </span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={`Dismiss: ${item.brief ?? item.text}`}
        className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink md:size-8"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

// Whether the list is dropped down, so floating cards elsewhere can step aside.
let listOpen = false;
const listeners = new Set<() => void>();
const setListOpen = (next: boolean) => {
  listOpen = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useAlertListOpen = () => useSyncExternalStore(subscribe, () => listOpen);

const INFO_ICON = { date: CalendarDays, exam: GraduationCap } as const;
/** How long each line shows in the island before the next one slides in. */
const SLIDE_MS = 5000;

/**
 * What needs sorting out, folded into one slim pill in the empty strip at the top of the page, so it covers nothing.
 * On Home it is a dynamic island: it also cycles through the next key date and exam.
 * Hover (or tap) drops everything down over the page. × hides an alert until it changes or a new term starts.
 * On phones the pill is replaced by the bell in the top bar.
 */
export function AlertStack({
  items,
  info = [],
  health,
  dismissedCount,
  open,
  onOpenChange,
  onDismiss,
  onRestore,
  className,
}: {
  items: FixItem[];
  /** Useful lines for Home: key date, exam. */
  info?: UpNextItem[];
  health: number;
  dismissedCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDismiss: (item: FixItem) => void;
  onRestore: () => void;
  className?: string;
}) {
  const hover = useAlertHover(open, onOpenChange);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    setListOpen(true);
    return () => setListOpen(false);
  }, [open]);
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

  // The pill shows the worst alert first, then each useful line in turn.
  const top = items[0];
  const slides = [...(top ? [{ alert: top } as const] : []), ...info.map((i) => ({ info: i }) as const)];
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    if (open || slides.length < 2) return;
    const t = window.setInterval(() => setSlide((n) => n + 1), SLIDE_MS);
    return () => window.clearInterval(t);
  }, [open, slides.length]);

  if (slides.length === 0 && dismissedCount === 0 && !open) return null;
  const current = slides[slide % Math.max(slides.length, 1)];
  const toggle = () => onOpenChange(canHover() || !open);
  return (
    <div ref={ref} role="region" aria-label="To sort out" className={cn(open ? 'z-[55]' : 'z-30', className)} {...hover}>
      {current ? (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className={cn(
            // Fills the bar with its line in the middle, and folds as search opens beside it.
            'hidden h-9 w-full items-center justify-center gap-2 overflow-hidden rounded-full border px-3.5 text-[13px] shadow-[0_1px_2px_rgb(0_0_0/.06)] transition-colors duration-300 md:flex',
            'alert' in current ? (current.alert.severity === 'error' ? 'border-bad/30 bg-bad-soft' : 'border-warn/30 bg-warn-soft') : 'border-line bg-surface',
          )}
        >
          <span key={slide % slides.length} className="flex min-w-0 animate-page-in items-center gap-2">
            {'alert' in current ? <AlertLine item={current.alert} /> : <InfoLine item={current.info} />}
          </span>
          {items.length > 1 && <span className="shrink-0 font-medium text-muted">+{items.length - 1}</span>}
          {items.length > 0 && (
            <span className="shrink-0 border-l border-ink/10 pl-2 text-muted">
              Health <b className={healthTone(health)}>{health}</b>
            </span>
          )}
        </button>
      ) : (
        // Everything dismissed: a quiet way back to them.
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="mx-auto hidden h-9 items-center rounded-full border border-line bg-surface px-3 text-[13px] text-muted hover:text-ink md:flex"
        >
          {dismissedCount} dismissed
        </button>
      )}
      {open && (
        // Padding, not margin, bridges the gap under the pill so moving the mouse down keeps it open.
        <div
          className={cn(
            // Phones: above the page's own cards, and a long list scrolls between the top bar and the tabs.
            'z-[55] max-md:max-h-[calc(100dvh-8.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-md:overflow-y-auto max-md:overscroll-contain',
            'fixed inset-x-3 top-[calc(3.25rem+env(safe-area-inset-top))] md:absolute md:inset-x-auto md:left-1/2 md:top-full md:w-[360px] md:-translate-x-1/2 md:pt-2',
            // Two or three alerts sit side by side where the screen is wide enough.
            items.length >= 2 && 'lg:w-[600px]',
            items.length >= 3 && 'xl:w-[900px]',
          )}
        >
          <div className="glass-menu notification-menu flex animate-pop-in flex-col gap-2 rounded-[20px] p-2">
            <div className="flex items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-1 text-xs text-muted shadow-sm">
              <span>{items.length > 0 ? `${items.length} to sort out` : dismissedCount > 0 ? 'Nothing new to sort out' : 'Coming up'}</span>
              <span>
                Plan health <b className={healthTone(health)}>{health}</b>/100
              </span>
            </div>
            {items.length > 0 && (
              <ul className={cn('m-0 grid list-none gap-2 p-0', items.length >= 2 && 'lg:grid-cols-2', items.length >= 3 && 'xl:grid-cols-3')}>
                {items.map((item) => (
                  <li key={item.key} className="flex rounded-2xl [&>*]:flex-1">
                    <Pill item={item} onDismiss={() => onDismiss(item)} onFix={() => onOpenChange(false)} />
                  </li>
                ))}
              </ul>
            )}
            {info.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-2 rounded-2xl border border-line bg-surface px-3.5 py-3 text-[13px] shadow-[0_8px_24px_rgb(0_0_0/.08)]">
                {info.map((i) => (
                  <li key={i.key} className="flex items-start gap-2.5">
                    <InfoLine item={i} wrap />
                  </li>
                ))}
                <li>
                  <Link to="/explore" onClick={() => onOpenChange(false)} className="-my-2.5 inline-block py-2.5 text-xs font-medium text-accent">
                    All dates
                  </Link>
                </li>
              </ul>
            )}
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

function AlertLine({ item }: { item: FixItem }) {
  const [title, detail] = split(item.brief ?? item.text);
  return (
    <>
      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', item.severity === 'error' ? 'bg-bad' : 'bg-warn')} />
      <span className="min-w-0 truncate">
        <b>{title}</b>
        {detail && <span className="text-muted"> · {detail}</span>}
      </span>
    </>
  );
}

function InfoLine({ item, wrap }: { item: UpNextItem; wrap?: boolean }) {
  const Icon = INFO_ICON[item.key];
  return (
    <>
      <Icon className={cn('size-4 shrink-0 text-accent', wrap && 'mt-0.5')} aria-hidden />
      <span className={cn('min-w-0', !wrap && 'truncate')}>{item.text}</span>
      {!wrap &&
        item.then?.map((line, i) => (
          <span key={line} className={cn('date-more hidden shrink-[20] truncate text-muted', i === 0 ? 'lg:block' : 'xl:block')}>
            {line}
          </span>
        ))}
    </>
  );
}

const healthTone = (n: number) => (n >= 80 ? 'text-good' : n >= 50 ? 'text-warn' : 'text-bad');
