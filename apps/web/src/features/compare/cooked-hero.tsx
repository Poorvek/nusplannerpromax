import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { cn } from '@/lib/utils';
import { STAGES } from './cooked-meter';

export const ONE_LINER = ['Fresh. Hydrated. Optimistic.', 'Running on coffee.', 'Send snacks. Send help.'] as const;

const KEY = 'plannermax.cookedHero';
const STEP_MS = 1200;
const FLIGHT_MS = 900;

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

/**
 * Big toasters on the first open of Compare, then "Got it" tucks them into the table row.
 * `step` is the stage every toaster has reached so far (0 to 2).
 */
export function useCookedHero() {
  const [open, setOpen] = useState(() => !stored());
  const [step, setStep] = useState(() => (stored() ? 2 : 0));
  const [run, setRun] = useState(0);
  const [instant, setInstant] = useState(false);
  const [flying, setFlying] = useState(false);
  const flyers = useRef<HTMLElement[]>([]);

  useEffect(() => {
    if (!open) return;
    if (reduced()) {
      setStep(2);
      return;
    }
    setStep(0);
    const t = [setTimeout(() => setStep(1), STEP_MS), setTimeout(() => setStep(2), STEP_MS * 2)];
    return () => t.forEach(clearTimeout);
  }, [open, run]);

  useEffect(
    () => () => {
      flyers.current.forEach((f) => f.remove());
    },
    [],
  );

  const replay = useCallback(() => {
    flyers.current.forEach((f) => f.remove());
    flyers.current = [];
    store(false);
    setFlying(false);
    setOpen(true);
    setRun((n) => n + 1);
  }, []);

  const dismiss = useCallback(() => {
    store(true);
    const figs = [...document.querySelectorAll<HTMLElement>('[data-cm-fig]')];
    if (reduced() || !figs.length) {
      setOpen(false);
      return;
    }
    flushSync(() => setStep(2));
    const first = figs.map((f) => f.getBoundingClientRect());
    // Measure where the slots end up once the hero is gone, without showing it.
    flushSync(() => {
      setInstant(true);
      setOpen(false);
    });
    const last = figs.map((f) => document.querySelector(`[data-cm-slot="${f.dataset.cmFig}"]`)?.getBoundingClientRect());
    flushSync(() => setOpen(true));
    const made = figs.map((f, i) => {
      const c = f.cloneNode(true) as HTMLElement;
      // The clone needs its own clip path, or it would share the hidden original's.
      c.querySelectorAll('clipPath').forEach((p) => {
        const id = `${p.id}-fly`;
        c.querySelectorAll(`[clip-path="url(#${p.id})"]`).forEach((n) => n.setAttribute('clip-path', `url(#${id})`));
        p.id = id;
      });
      Object.assign(c.style, {
        position: 'fixed',
        zIndex: '50',
        margin: '0',
        pointerEvents: 'none',
        transformOrigin: '0 0',
        maxWidth: 'none',
        left: `${first[i]!.left}px`,
        top: `${first[i]!.top}px`,
        width: `${first[i]!.width}px`,
        height: `${first[i]!.height}px`,
      });
      document.body.appendChild(c);
      f.style.visibility = 'hidden';
      return c;
    });
    flyers.current = made;
    flushSync(() => {
      setInstant(false);
      setFlying(true);
    });
    void document.body.offsetHeight; // commit the open layout before collapsing, so it animates
    setOpen(false);
    Promise.all(
      made.map((c, i) => {
        const to = last[i];
        if (!to) return Promise.resolve();
        const s = to.width / first[i]!.width;
        return c.animate([{ transform: 'none' }, { transform: `translate(${to.left - first[i]!.left}px,${to.top - first[i]!.top}px) scale(${s})` }], {
          duration: FLIGHT_MS,
          easing: 'cubic-bezier(.6,0,.2,1)',
          fill: 'forwards',
        }).finished;
      }),
    )
      .catch(() => undefined)
      .then(() => {
        made.forEach((c) => c.remove());
        if (flyers.current === made) {
          flyers.current = [];
          setFlying(false);
        }
      });
  }, []);

  return { open, step, instant, flying, dismiss, replay };
}

/** Folds its children away smoothly, or instantly while `instant`. */
export function HeroCollapse({ open, instant, children }: { open: boolean; instant: boolean; children: ReactNode }) {
  return (
    <div
      className={cn('grid', !instant && 'transition-[grid-template-rows,opacity,margin] duration-700 ease-in-out', open ? 'grid-rows-[1fr]' : '-mt-5 grid-rows-[0fr] opacity-0')}
      inert={!open}
    >
      <div className="min-h-0 overflow-hidden">
        <div className="p-1">{children}</div>
      </div>
    </div>
  );
}

export const stageOf = (i: number) => STAGES[Math.max(0, Math.min(2, i))]!;
