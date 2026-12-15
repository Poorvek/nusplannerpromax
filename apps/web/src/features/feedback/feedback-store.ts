import { useSyncExternalStore } from 'react';

/** Whether the feedback sheet is open. Lives in memory, so any button can open it. */
let open = false;
const listeners = new Set<() => void>();

export function setFeedbackOpen(value: boolean) {
  open = value;
  listeners.forEach((l) => l());
}

export const openFeedback = () => setFeedbackOpen(true);

export function useFeedbackOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
  );
}

export type FeedbackKind = 'bug' | 'idea' | 'data' | 'other';
export interface Draft {
  type: FeedbackKind;
  message: string;
  email: string;
}

const DRAFT_KEY = 'plannerpromax-feedback-draft';
export const EMPTY_DRAFT: Draft = { type: 'bug', message: '', email: '' };

/** The unsent message survives closing the sheet or going offline. Storage can be blocked, so failures are ignored. */
export function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? { ...EMPTY_DRAFT, ...(JSON.parse(raw) as Partial<Draft>) } : EMPTY_DRAFT;
  } catch {
    return EMPTY_DRAFT;
  }
}

export function saveDraft(draft: Draft | null) {
  try {
    if (draft && (draft.message || draft.email)) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}
