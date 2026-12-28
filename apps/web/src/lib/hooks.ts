import { buildSemesters, migratePlan, planSchema, type Plan, type Semester } from '@plannerpromax/domain';
import { useRouterState } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { db } from './db';
import { plans } from './plans';

export type ActivePlanState = { status: 'loading' } | { status: 'empty' } | { status: 'ready'; plan: Plan; semesters: Semester[]; problems?: string[] };

/** The plan the user is working on, kept live: any write to IndexedDB re-renders its readers. */
export function useActivePlan(): ActivePlanState {
  const stored = useLiveQuery(async () => {
    const id = await plans.activePlanId();
    const raw = id ? await db.plans.get(id) : undefined;
    if (!raw) return null;
    // Plans saved by an older version gain new fields with their defaults when read.
    const lifted = migratePlan(raw) as Plan;
    const parsed = planSchema.safeParse(lifted);
    // A plan that fails is still shown, so nothing looks lost, along with what is wrong with it.
    return parsed.success ? { plan: parsed.data } : { plan: lifted, problems: parsed.error.issues.map((i) => i.message) };
  });
  const plan = stored && stored.plan;
  const semesters = useMemo(() => (plan ? buildSemesters(plan.matricYear, plan.durationYears) : []), [plan]);
  if (stored === undefined) return { status: 'loading' };
  if (stored === null) return { status: 'empty' };
  return { status: 'ready', plan: stored.plan, semesters, problems: stored.problems };
}

export function useAllPlans(): Plan[] | undefined {
  return useLiveQuery(async () => (await db.plans.orderBy('updatedAt').reverse().toArray()).map((p) => migratePlan(p) as Plan));
}

export function useMeta(key: 'lastExportAt' | 'backupReminderDismissedAt' | 'planView'): string | undefined {
  return useLiveQuery(async () => (await db.meta.get(key))?.value, [key]);
}

/** Whether a media query matches, kept live. */
export function useMedia(query: string): boolean {
  const mq = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null);
  return useSyncExternalStore(
    (cb) => {
      const m = mq();
      m?.addEventListener('change', cb);
      return () => m?.removeEventListener('change', cb);
    },
    () => mq()?.matches ?? false,
    () => false,
  );
}

/** Below Tailwind's sm breakpoint. */
export const usePhone = () => useMedia('(max-width: 639px)');

/** The part of the page not covered by the on-screen keyboard. Phones slide the keyboard over the page without resizing it. */
export function useVisibleArea(on: boolean): { top: number; height: number } | null {
  const [area, setArea] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!on || !view) return;
    const read = () => setArea({ top: view.offsetTop, height: view.height });
    read();
    view.addEventListener('resize', read);
    view.addEventListener('scroll', read);
    return () => {
      view.removeEventListener('resize', read);
      view.removeEventListener('scroll', read);
    };
  }, [on]);
  return on ? area : null;
}

/** Whether another popup is open, so a prompt can wait instead of stacking on top of it. `own` marks the prompt's own popups. */
export function useOtherDialog(on: boolean, own: string): boolean {
  const [other, setOther] = useState(false);
  useEffect(() => {
    if (!on) return;
    const check = () => setOther(document.querySelector(`[role="dialog"]:not([${own}])`) !== null);
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true });
    return () => observer.disconnect();
  }, [on, own]);
  return other;
}

/** How long a page may still be filling in after a link lands on one of its cards. */
const LANDING_MS = 3_000;

/**
 * Brings the card a link points at (/#su) into view, and keeps it there while the page around it loads,
 * until the student scrolls or taps. Following the same link again lands again.
 */
export function useLandOn(id: string, ready = true) {
  const visit = useRouterState({ select: (s) => s.location.state.__TSR_key ?? s.location.href });
  const landed = useRef('');
  useEffect(() => {
    if (!id || !ready || landed.current === visit) return;
    const go = () => document.getElementById(id)?.scrollIntoView?.({ block: 'start' });
    const frame = requestAnimationFrame(() => {
      go();
      document.getElementById(id)?.focus({ preventScroll: true });
    });
    const resized = 'ResizeObserver' in window ? new ResizeObserver(go) : null;
    resized?.observe(document.body);
    const stop = () => {
      landed.current = visit;
      resized?.disconnect();
    };
    const timer = setTimeout(stop, LANDING_MS);
    const touches = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    for (const t of touches) window.addEventListener(t, stop, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      resized?.disconnect();
      for (const t of touches) window.removeEventListener(t, stop);
    };
  }, [id, ready, visit]);
}

/** The time, kept current: every half minute, and at once when a phone wakes or the tab comes back. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}
