import { useSyncExternalStore } from 'react';

/** A picture to send. A page is taken twice, so showing grades never needs a second trip to that page. */
export type Shot = { from: 'page'; page: string; blurred: string; clear: string } | { from: 'upload'; src: string };

/** 'picking' is while the form steps aside so the student can go to the page they want a screenshot of. */
export type FeedbackView = 'closed' | 'form' | 'picking';

/** What the form shows. Lives in memory, so any button can open it. */
let view: FeedbackView = 'closed';
/** Kept while picking a page, because the form unmounts. Dropped when feedback is closed. */
let kept: { shot: Shot | null; attachPlan?: boolean } = { shot: null };
const listeners = new Set<() => void>();

function setView(value: FeedbackView) {
  view = value;
  listeners.forEach((l) => l());
}

export function closeFeedback() {
  kept = { shot: null };
  setView('closed');
}

export const openFeedback = () => setView('form');

/** Hides the form until a page is captured or the student cancels. */
export function pickPage(attachPlan: boolean) {
  kept = { shot: null, attachPlan };
  setView('picking');
}

/** Brings the form back, with the new screenshot if one was taken. */
export function donePicking(shot: Shot | null) {
  kept = { ...kept, shot };
  setView('form');
}

export const keptForm = () => kept;

export function useFeedbackView(): FeedbackView {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => view,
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
    if (draft && (draft.message || draft.email || draft.type !== EMPTY_DRAFT.type)) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}
