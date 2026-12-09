import { encodePlanForShare, type Plan } from '@plannerpromax/domain';

/** The read-only link for a plan. The plan sits in the URL hash, so it is never sent to a server. */
export async function shareUrl(plan: Plan): Promise<string> {
  return `${window.location.origin}/share#${await encodePlanForShare(plan)}`;
}

/** Copies the link. Returns a short message for the user. */
export async function copyShareLink(plan: Plan): Promise<string> {
  try {
    await navigator.clipboard.writeText(await shareUrl(plan));
    return 'Read-only link copied. Grades are not included.';
  } catch {
    return 'Could not copy the link.';
  }
}
