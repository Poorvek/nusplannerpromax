import { countShared } from './rate-limit.js';
import { TRACKING_TOKEN, trackingHash } from './tracking-token.js';
import { json, rateLimiter, supabaseHeaders, type Env } from './feedback.js';
import { requestStorage, storageRows } from './storage.js';

export const RESOLUTION_LIMIT = 2000;
const allow = rateLimiter(60, 60_000);

/** A bearer link can read only its status and public note. The token stays out of request URLs. */
export async function handleFeedbackTracking(request: Request, env: Env, fetchImpl: typeof fetch = fetch, limit = allow): Promise<Response> {
  let response: Response;
  try {
    response = await readTracking(request, env, fetchImpl, limit);
  } catch {
    response = json(502, { error: 'Could not load this update. Please try again.' });
  }
  response.headers.set('cache-control', 'no-store');
  response.headers.set('referrer-policy', 'no-referrer');
  response.headers.set('x-robots-tag', 'noindex, nofollow');
  return response;
}

async function readTracking(request: Request, env: Env, fetchImpl: typeof fetch, limit: (key: string) => boolean): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Use POST.' });
  const origin = request.headers.get('origin');
  if (origin && (origin === 'null' || new URL(origin).host !== new URL(request.url).host)) return json(403, { error: 'Not allowed.' });
  if (Number(request.headers.get('content-length') ?? 0) > 1024) return json(413, { error: 'Too large.' });
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!limit(ip)) return json(429, { error: 'Too many checks. Please wait a minute.' });
  const body: unknown = await request.json().catch(() => null);
  const token = body && typeof body === 'object' ? (body as Record<string, unknown>).token : null;
  if (typeof token !== 'string' || !TRACKING_TOKEN.test(token)) return json(404, { error: 'This tracking link is invalid or no longer available.' });
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY;
  if (!url || !key) return json(503, { error: 'Feedback tracking is temporarily unavailable.' });
  const count = await countShared({ url, key }, { route: 'feedback-tracking', address: ip, seconds: 60 }, fetchImpl);
  if (count !== null && count > 60) return json(429, { error: 'Too many checks. Please wait a minute.' });
  const query = new URLSearchParams({ 'context->>tracking_hash': `eq.${trackingHash(token)}`, select: 'status,created_at,resolution_note:context->>resolution_note', limit: '1' });
  const res = await requestStorage(`${url}/rest/v1/feedback?${query}`, { headers: supabaseHeaders(key) }, fetchImpl);
  if (!res.ok) return json(502, { error: 'Could not load this update. Please try again.' });
  const [row] = await storageRows(res);
  if (!row) return json(404, { error: 'This tracking link is invalid or no longer available.' });
  if (!['new', 'seen', 'done'].includes(String(row.status)) || typeof row.created_at !== 'string') return json(502, { error: 'Could not load this update. Please try again.' });
  // Explicit projection also protects against storage returning unexpected columns.
  return json(200, {
    status: row.status,
    submittedAt: row.created_at,
    resolutionNote: typeof row.resolution_note === 'string' ? row.resolution_note.slice(0, RESOLUTION_LIMIT) : '',
  });
}
