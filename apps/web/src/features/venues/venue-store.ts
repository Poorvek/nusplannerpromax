import { useSyncExternalStore } from 'react';

/** A room to show, and the plan semester whose classes to list. */
export interface VenueRef {
  code: string;
  sem: string;
}

let current: VenueRef | null = null;
const listeners = new Set<() => void>();

/** Opens the room's details from anywhere: a lesson, search. Null closes them. */
export function openVenue(venue: VenueRef | null) {
  current = venue;
  listeners.forEach((l) => l());
}

export const useOpenVenue = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => current,
  );
