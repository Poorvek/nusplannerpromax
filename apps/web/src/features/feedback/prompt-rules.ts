const DAY = 86_400_000;
export const FIRST_ASK_AFTER_DAYS = 3;
export const ASK_EVERY_DAYS = 7;

/**
 * Whether to show the weekly feedback prompt.
 * Not in the first few days, at most once a week, and never again once feedback was sent.
 */
export function feedbackPromptDue({ sentAt, dismissedAt, firstUsedAt }: { sentAt?: string; dismissedAt?: string; firstUsedAt?: string }, now: number): boolean {
  if (sentAt || !firstUsedAt) return false;
  if (now - Date.parse(firstUsedAt) < FIRST_ASK_AFTER_DAYS * DAY) return false;
  return !dismissedAt || now - Date.parse(dismissedAt) >= ASK_EVERY_DAYS * DAY;
}
