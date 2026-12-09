import { useSyncExternalStore } from 'react';

/** Whether the setup flow is open for an extra plan. Lives in memory: a reload simply returns to the current plan. */
let open = false;
const listeners = new Set<() => void>();

export function setNewPlanOpen(value: boolean) {
  open = value;
  listeners.forEach((l) => l());
}

export function useNewPlanOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
  );
}
