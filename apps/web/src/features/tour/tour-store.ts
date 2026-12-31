import { useSyncExternalStore } from 'react';
import { db } from '@/lib/db';
import { RELEASE_NOTICE_ID } from '@/features/settings/releases';

/** Whether the guided tour is showing. Lives in memory; completion is stored in db.meta 'tourDoneAt'. */
let open = false;
const listeners = new Set<() => void>();

function setOpen(value: boolean) {
  open = value;
  listeners.forEach((l) => l());
}

/** Opens the tour, for example from Settings, whether or not it was seen before. */
export function openTour() {
  setOpen(true);
}

/** Closes the tour and remembers it was seen, so it is not offered again after the next setup. */
export async function finishTour() {
  setOpen(false);
  await db.meta.put({ key: 'tourDoneAt', value: new Date().toISOString() });
}

/** Opens the tour right after setup, unless the student has already seen it. */
export async function startTourAfterSetup() {
  if (!(await db.meta.get('tourDoneAt'))) {
    // new users start on this release, so there is no update to announce yet
    await db.meta.put({ key: 'releaseNoticeSeen', value: RELEASE_NOTICE_ID });
    setOpen(true);
  }
}

export function useTourOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
  );
}
