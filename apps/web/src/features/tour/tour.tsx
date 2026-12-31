import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { finishTour, useTourOpen } from './tour-store';

interface TourStep {
  title: string;
  body: ReactNode;
  /** Where to point, first visible match wins: the sidebar or dock, or the top bar. */
  anchors: string[];
  /** Skipped when nothing on screen matches, such as a card the student dismissed. */
  optional?: boolean;
}

/** The top bar button that lists the pages while the dock is hidden. */
const MENU = 'button[aria-label="Open navigation"]';

/** Anchors use existing roles, labels and links, so other screens need no tour hooks. */
export const TOUR_STEPS: TourStep[] = [
  {
    title: 'Home',
    body: 'Your next class, how to get there, and how far through the semester you are.\nTap a lesson for directions or other classes.\nSwitch to Weekly to step through real weeks, with holidays and your exams.\nPoint at or tap a course code to open it in Plan or NUSMods.',
    anchors: ['[role="radiogroup"][aria-label="Timetable semester"]', 'a[href="/"]'],
  },
  {
    title: 'Plan',
    body: 'Every semester side by side.\nDrag a course, or tap ••• to move, replace or remove it.\nRequirements with no room yet wait in “Still to schedule”.',
    anchors: ['a[href="/plan"]', MENU],
  },
  {
    title: 'Degree',
    body: 'See which requirements are done and what’s left.',
    anchors: ['a[href="/requirements"]', MENU],
  },
  {
    title: 'Explore',
    body: 'NUS dates for your semesters, from CourseReg to results day.\nWe’ll remind you on the day.\nTry a minor, exchange or finishing early without changing your plan.',
    anchors: ['a[href="/explore"]', MENU],
  },
  {
    title: 'Exchange',
    body: 'Map courses for each university you’re considering, then compare them.\nWe’ll suggest which courses suit your exchange.',
    anchors: ['a[href="/exchange"]', MENU],
    optional: true,
  },
  {
    title: 'Your dock',
    body: 'Drag it by this grip to any edge.\nIf it hides, move to that edge to bring it back.',
    anchors: ['.planner-dock button[aria-label^="Move dock"]'],
    optional: true,
  },
  {
    title: 'Search',
    body: 'Look up any NUS course, its prerequisites and reviews.\nOpen one to add it to a semester.\nFind a venue to see its map, bus stops and classes.\nShortcut: Ctrl K or ⌘K.',
    anchors: ['button[aria-label="Search courses and venues"]'],
  },
  {
    title: 'Settings and data',
    body: 'Add or remove a minor, second major or specialisation here.\nChange the theme, background and menu too.\nYour plan is saved in this browser only.\nTurn on sync or export a backup to keep it safe.\nFind new features in Help → What’s new.\nFound a problem? Send feedback under Help.',
    anchors: ['a[href="/settings"]', MENU],
  },
  {
    title: 'Next steps',
    body: 'What to do now, this week and later.\nTap the title to fold it, or dismiss it when you’re done.',
    anchors: ['[aria-label="Finish setting up"]'],
    optional: true,
  },
];

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findAnchor(anchors: string[]): HTMLElement | null {
  for (const selector of anchors) {
    let all: NodeListOf<HTMLElement>;
    try {
      all = document.querySelectorAll<HTMLElement>(selector);
    } catch {
      continue; // a browser without :has() support
    }
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const PAD = 6;
const GAP = 12;
const EDGE = 12;

/** Places the card beside the highlighted element, or in the middle of the screen when there is none. */
function cardPosition(box: Box | null, card: { w: number; h: number }, vw: number, vh: number) {
  let left = (vw - card.w) / 2;
  let top = (vh - card.h) / 2;
  if (box) {
    const below = box.top + box.height + PAD + GAP;
    const above = box.top - PAD - GAP - card.h;
    const right = box.left + box.width + PAD + GAP;
    if (below + card.h <= vh - EDGE) {
      top = below;
      left = box.left + box.width / 2 - card.w / 2;
    } else if (above >= EDGE) {
      top = above;
      left = box.left + box.width / 2 - card.w / 2;
    } else if (right + card.w <= vw - EDGE) {
      left = right;
      top = box.top + box.height / 2 - card.h / 2;
    } else {
      left = box.left - PAD - GAP - card.w;
      top = box.top + box.height / 2 - card.h / 2;
    }
  }
  return {
    left: Math.max(EDGE, Math.min(left, vw - EDGE - card.w)),
    top: Math.max(EDGE, Math.min(top, vh - EDGE - card.h)),
  };
}

/** A short guided tour: dims the page, highlights one part at a time and explains it. Mounted once in the app shell. */
export function Tour() {
  const open = useTourOpen();
  return open ? <TourOverlay /> : null;
}

function TourOverlay() {
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState({ w: 320, h: 180 });
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const steps = TOUR_STEPS.filter((s) => !s.optional || findAnchor(s.anchors));
  const step = steps[Math.min(index, steps.length - 1)]!;
  const last = index >= steps.length - 1;

  const close = useCallback(() => void finishTour(), []);
  const next = useCallback(() => (last ? close() : setIndex((i) => i + 1)), [last, close]);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  // Give focus back to where it was when the tour ends.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => before?.focus?.();
  }, []);

  // Find and follow the highlighted element.
  useLayoutEffect(() => {
    const el = findAnchor(step.anchors);
    el?.scrollIntoView?.({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
    const measure = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const target = el?.isConnected ? el : null;
      const r = target?.getBoundingClientRect();
      setBox(r && r.width > 0 && r.height > 0 ? { top: r.top, left: r.left, width: r.width, height: r.height } : null);
    };
    measure();
    const settle = window.setTimeout(measure, 350);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(settle);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step]);

  useLayoutEffect(() => {
    const r = cardRef.current?.getBoundingClientRect();
    if (r && r.width > 0 && (Math.abs(r.width - card.w) > 1 || Math.abs(r.height - card.h) > 1)) setCard({ w: r.width, h: r.height });
  });

  useEffect(() => primaryRef.current?.focus(), [index]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowLeft') back();
    else if (e.key === 'Tab') {
      // Keep focus inside the card.
      const items = cardRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])');
      if (!items?.length) return;
      const first = items[0]!;
      const end = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        end.focus();
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  const pos = cardPosition(box, card, viewport.w, viewport.h);
  const titleId = 'tour-title';
  const bodyId = 'tour-body';

  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={bodyId} className="fixed inset-0 z-[70]" onKeyDown={onKeyDown}>
      {box ? (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-xl ring-2 ring-white motion-safe:transition-all motion-safe:duration-200"
          style={{
            top: box.top - PAD,
            left: box.left - PAD,
            width: box.width + PAD * 2,
            height: box.height + PAD * 2,
            // Viewport units: Chrome drops very large pixel spreads.
            boxShadow: '0 0 0 200vmax rgb(0 0 0 / 0.5)',
          }}
        />
      ) : (
        <div aria-hidden className="absolute inset-0 bg-black/50" />
      )}
      <div
        ref={cardRef}
        className="absolute flex w-[min(320px,calc(100vw-24px))] flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-xl motion-safe:transition-[top,left] motion-safe:duration-200"
        style={{ top: pos.top, left: pos.left }}
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={titleId} className="m-0 text-base font-semibold">
            {step.title}
          </h2>
          <span className="shrink-0 text-xs text-muted">
            {index + 1} of {steps.length}
          </span>
        </div>
        <p id={bodyId} className="m-0 whitespace-pre-line text-[13px] text-muted">
          {step.body}
        </p>
        <div aria-hidden className="flex gap-1">
          {steps.map((s, i) => (
            <span key={s.title} className={cn('h-1.5 rounded-full motion-safe:transition-all', i === index ? 'w-4 bg-accent' : 'w-1.5 bg-line-strong')} />
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={close}>
            Skip
          </Button>
          <span className="flex gap-2">
            {index > 0 && (
              <Button size="sm" onClick={back}>
                <ArrowLeft aria-hidden /> Back
              </Button>
            )}
            <Button ref={primaryRef} size="sm" variant="primary" onClick={next}>
              {last ? 'Done' : 'Next'} {!last && <ArrowRight aria-hidden />}
            </Button>
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
