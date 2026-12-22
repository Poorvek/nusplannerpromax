import { buildSemesters, planSchema, type Plan, type Semester } from '@plannerpromax/domain';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { db } from './db';
import { plans } from './plans';

export type ActivePlanState = { status: 'loading' } | { status: 'empty' } | { status: 'ready'; plan: Plan; semesters: Semester[] };

/** The plan the user is working on, kept live: any write to IndexedDB re-renders its readers. */
export function useActivePlan(): ActivePlanState {
  const plan = useLiveQuery(async () => {
    const id = await plans.activePlanId();
    const raw = id ? await db.plans.get(id) : undefined;
    if (!raw) return null;
    // Plans saved by an older version gain new fields with their defaults when read.
    const parsed = planSchema.safeParse(raw);
    return parsed.success ? parsed.data : raw;
  });
  const semesters = useMemo(() => (plan ? buildSemesters(plan.matricYear, plan.durationYears) : []), [plan]);
  if (plan === undefined) return { status: 'loading' };
  if (plan === null) return { status: 'empty' };
  return { status: 'ready', plan, semesters };
}

export function useAllPlans(): Plan[] | undefined {
  return useLiveQuery(() => db.plans.orderBy('updatedAt').reverse().toArray());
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
