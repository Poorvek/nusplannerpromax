import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Cooked } from './cooked';
import { CookedMeter, STAGES } from './cooked-meter';

export const ONE_LINER = ['Fresh. Hydrated. Optimistic.', 'Running on coffee.', 'Send snacks. Send help.'] as const;

const KEY = 'plannermax.cookedHero';
const STEP_MS = 1200;
const HOLD_MS = 1500;
const FLIGHT_MS = 850;
const FADE_MS = 350;

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const stored = () => {
  try {
    return sessionStorage.getItem(KEY) === 'collapsed';
  } catch {
    return false;
  }
};
const store = (collapsed: boolean) => {
  try {
    if (collapsed) sessionStorage.setItem(KEY, 'collapsed');
    else sessionStorage.removeItem(KEY);
  } catch {
    /* private mode: just don't remember */
  }
};

/** Whether the popup is up: on the first open of Compare in a session, and again on Replay. */
export function useCookedPopup() {
  const [open, setOpen] = useState(() => !stored());
  const [run, setRun] = useState(0);
  const replay = useCallback(() => {
    store(false);
    setOpen(true);
    setRun((n) => n + 1);
  }, []);
  const close = useCallback(() => {
    store(true);
    setOpen(false);
  }, []);
  return { open, run, replay, close };
}

export const stageOf = (i: number) => STAGES[Math.max(0, Math.min(2, i))]!;

export interface PopupPlan {
  id: string;
  name: string;
  cooked: Cooked | null;
}

/** A clone of a big toaster that can fly on its own, with its own clip path ids. */
function cloneFlyer(f: HTMLElement, from: DOMRect) {
  const c = f.cloneNode(true) as HTMLElement;
  c.querySelectorAll('clipPath').forEach((p) => {
    const id = `${p.id}-fly`;
    c.querySelectorAll(`[clip-path="url(#${p.id})"]`).forEach((n) => n.setAttribute('clip-path', `url(#${id})`));
    p.id = id;
  });
  Object.assign(c.style, {
    position: 'fixed',
    zIndex: '70',
    margin: '0',
    pointerEvents: 'none',
    transformOrigin: '0 0',
    maxWidth: 'none',
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
  });
  return c;
}

/**
 * Centred popup with each plan's toaster, stepping up to its stage. Afterwards, or on Skip, Esc or a click
 * outside, the toasters fly into their slots in the table row while the popup fades away.
 */
export function CookedPopup({ plans, onClosed }: { plans: PopupPlan[]; onClosed: () => void }) {
  const [step, setStep] = useState(() => (reduced() ? 2 : 0));
  const root = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const leaving = useRef(false);
  const maxEnd = Math.max(0, ...plans.map((p) => (p.cooked ? STAGES.indexOf(p.cooked.stage) : 0)));
  const maxEndRef = useRef(maxEnd);
  maxEndRef.current = maxEnd;

  const minimise = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    const el = root.current;
    const figs = [...(el?.querySelectorAll<HTMLElement>('[data-cm-fig]') ?? [])];
    if (!el || reduced() || !figs.length) {
      onClosed();
      return;
    }
    // Fly the finished toasters, even when skipping early.
    flushSync(() => setStep(2));
    const clones: HTMLElement[] = [];
    const made = figs.map((f) => {
      const from = f.getBoundingClientRect();
      const to = document.querySelector(`[data-cm-slot="${f.dataset.cmFig}"]`)?.getBoundingClientRect();
      const c = cloneFlyer(f, from);
      document.body.appendChild(c);
      clones.push(c);
      f.style.visibility = 'hidden';
      const visible = !!to && to.bottom > 0 && to.top < window.innerHeight && to.right > 0 && to.left < window.innerWidth;
      const frames = visible
        ? [{ transform: 'none' }, { transform: `translate(${to.left - from.left}px,${to.top - from.top}px) scale(${to.width / from.width})` }]
        : [{ opacity: 1 }, { opacity: 0 }];
      return c.animate(frames, { duration: FLIGHT_MS, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'forwards' });
    });
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' });
    el.style.pointerEvents = 'none';
    void Promise.all(made.map((a) => a.finished))
      .catch(() => undefined)
      .then(() => {
        clones.forEach((c) => c.remove());
        onClosed();
      });
  }, [onClosed]);

  // Step up to each plan's stage, hold, then tuck away.
  useEffect(() => {
    if (reduced()) return;
    const t = [setTimeout(() => setStep(1), STEP_MS), setTimeout(() => setStep(2), STEP_MS * 2), setTimeout(minimise, STEP_MS * maxEndRef.current + HOLD_MS)];
    return () => t.forEach(clearTimeout);
  }, [minimise]);

  // The popup moves focus to Skip and hands it back afterwards.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    skip.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        minimise();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        skip.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [minimise]);

  return createPortal(
    <div ref={root} role="dialog" aria-modal="true" aria-label="Cooked meter" className="fixed inset-0 z-60 flex items-center justify-center p-3">
      <div className="absolute inset-0 bg-black/55" onClick={minimise} aria-hidden />
      <div className="relative flex max-h-full w-full max-w-3xl flex-col gap-4 overflow-y-auto rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-xl">
        <div className="flex items-center justify-between gap-3">
          <p className="m-0 text-lg font-semibold tracking-tight">Cooked meter</p>
          <Button ref={skip} size="sm" onClick={minimise}>
            Skip
          </Button>
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:justify-center sm:gap-6">
          {plans.map((p) => {
            const k = p.cooked;
            const end = k ? STAGES.indexOf(k.stage) : 0;
            const at = Math.min(step, end);
            return (
              <div key={p.id} className="flex min-w-0 flex-1 flex-row items-center gap-4 sm:flex-col sm:gap-2 sm:text-center">
                {k ? (
                  <>
                    <div data-cm-fig={p.id} className="aspect-square w-24 shrink-0 max-[375px]:w-20 sm:w-full sm:max-w-[200px]">
                      <CookedMeter stage={k.stage} score={k.score} hours={k.hours} shown={stageOf(at)} size="lg" />
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <p className="m-0 break-words text-[13px] font-semibold text-muted">{p.name}</p>
                      <p key={at} className={cn('cm-swap m-0 text-2xl font-semibold tracking-tight sm:text-3xl', at === 0 ? 'text-good' : at === 1 ? 'text-warn' : 'text-bad')}>
                        {STAGES[at]}
                      </p>
                      <p key={`l${at}`} className="cm-swap m-0 text-[15px]">
                        {ONE_LINER[at]}
                      </p>
                      <p className={cn('m-0 text-[13px] font-semibold transition-opacity duration-500', at < end && 'opacity-0')}>
                        {k.semLabel} · {k.hours} hrs a week
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="flex min-w-0 flex-col gap-0.5 sm:text-center">
                    <p className="m-0 break-words text-[13px] font-semibold text-muted">{p.name}</p>
                    <p className="m-0 text-[13px] text-muted">Nothing planned yet.</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
