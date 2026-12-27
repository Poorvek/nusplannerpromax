import { encodePlanForShare, type Plan } from '@plannerpromax/domain';
import { trackingLink, validTrackingToken } from './tracking-link';
import { db } from '@/lib/db';
import type { Draft } from './feedback-store';

export interface Outgoing extends Draft {
  screenshot: string | null;
  attachPlan: boolean;
}

/** What is sent besides the message. Shown to the student in the sheet before sending. */
export function feedbackContext(plan: Plan, page: string) {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : 'Other';
  return {
    version: String(import.meta.env.VITE_BUILD_ID ?? 'dev').slice(0, 12),
    page,
    browser: `${browser} on ${os}`,
    screen: `${window.innerWidth}×${window.innerHeight}`,
    degree: plan.degreeId ?? (plan.customDegree ? 'custom' : 'none'),
    intake: `AY${plan.matricYear}/${String((plan.matricYear + 1) % 100).padStart(2, '0')}`,
  };
}

export type SendResult = { ok: true; trackingUrl?: string } | { ok: false; error: string };

export async function sendFeedback(plan: Plan, page: string, f: Outgoing): Promise<SendResult> {
  if (!navigator.onLine) return { ok: false, error: "You're offline." };
  try {
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: f.type,
        message: f.message,
        email: f.email,
        context: feedbackContext(plan, page),
        plan: f.attachPlan ? await encodePlanForShare(plan) : null,
        screenshot: f.screenshot,
        website: '',
      }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, error: body?.error ?? 'Could not send. Try again later.' };
    }
    const receipt = (await res.json().catch(() => null)) as { trackingToken?: unknown } | null;
    // a local-storage failure must not hide the receipt for feedback already accepted by the server
    await db.meta.put({ key: 'feedbackSentAt', value: new Date().toISOString() }).catch(() => {});
    return validTrackingToken(receipt?.trackingToken) ? { ok: true, trackingUrl: trackingLink(receipt.trackingToken) } : { ok: true };
  } catch {
    return { ok: false, error: 'Could not send. Check your connection.' };
  }
}
