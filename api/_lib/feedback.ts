import { newTrackingToken, trackingHash } from './tracking-token.js';
import { countShared } from './rate-limit.js';
import { requestStorage, StorageError } from './storage.js';
import { alertNotSaved, alertTelegram } from './telegram.js';

/**
 * Feedback from the app: checks it, stores the screenshot in a private Supabase bucket and the rest in a table.
 * Supabase keys stay here on the server. See supabase/feedback.sql for the table and bucket.
 */

export const FEEDBACK_TYPES = ['bug', 'idea', 'data', 'other'] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export const LIMITS = {
  message: 4000,
  email: 200,
  plan: 30_000,
  contextField: 200,
  imageBytes: 2_500_000,
  bodyBytes: 4_000_000,
} as const;

const CONTEXT_KEYS = ['version', 'page', 'browser', 'screen', 'degree', 'intake'] as const;
export const BUCKET = 'feedback-screenshots';
const IMAGE = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Across all server instances. Generous per address: a whole campus can share one. */
const SHARED = { perAddressHourly: 30, screenshotsDaily: 200 };

export interface Feedback {
  type: FeedbackType;
  message: string;
  email: string | null;
  context: Partial<Record<(typeof CONTEXT_KEYS)[number], string>>;
  plan: string | null;
  image: { ext: 'png' | 'jpg'; mime: string; bytes: Uint8Array<ArrayBuffer> } | null;
}

export type Checked = { ok: true; value: Feedback } | { ok: false; error: string };

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Checks the body the app sends. Anything unknown is dropped; anything too big is refused. */
export function checkFeedback(body: unknown): Checked {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Bad request.' };
  const b = body as Record<string, unknown>;
  // Honeypot: a field people never see. Bots fill it in.
  if (typeof b.website === 'string' && b.website !== '') return { ok: false, error: 'Bad request.' };
  if (!FEEDBACK_TYPES.includes(b.type as FeedbackType)) return { ok: false, error: 'Pick a type.' };
  if (typeof b.message !== 'string' || !b.message.trim()) return { ok: false, error: 'Write a message.' };
  if (b.message.length > LIMITS.message) return { ok: false, error: 'Message is too long.' };

  const email = text(b.email, LIMITS.email);
  if (email && !EMAIL.test(email)) return { ok: false, error: 'Check the email address.' };

  const plan = typeof b.plan === 'string' && b.plan ? b.plan : null;
  if (plan && (plan.length > LIMITS.plan || !/^[A-Za-z0-9_-]+$/.test(plan))) return { ok: false, error: 'Plan is too large to attach.' };

  const context: Feedback['context'] = {};
  const raw = b.context && typeof b.context === 'object' ? (b.context as Record<string, unknown>) : {};
  for (const key of CONTEXT_KEYS) {
    const value = text(raw[key], LIMITS.contextField);
    if (value) context[key] = value;
  }

  let image: Feedback['image'] = null;
  if (typeof b.screenshot === 'string' && b.screenshot) {
    const m = IMAGE.exec(b.screenshot);
    if (!m) return { ok: false, error: 'Screenshot must be PNG or JPEG.' };
    const bytes = new Uint8Array(Buffer.from(m[2]!, 'base64'));
    if (bytes.length > LIMITS.imageBytes) return { ok: false, error: 'Screenshot is too large.' };
    image = m[1] === 'png' ? { ext: 'png', mime: 'image/png', bytes } : { ext: 'jpg', mime: 'image/jpeg', bytes };
  }

  return { ok: true, value: { type: b.type as FeedbackType, message: b.message.trim(), email: email || null, context, plan, image } };
}

/** A few messages per address per window, per server instance. Enough to stop a stuck button or a casual flood. */
export function rateLimiter(max = 5, windowMs = 10 * 60_000) {
  const hits = new Map<string, number[]>();
  return (key: string, now = Date.now()): boolean => {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) hits.clear();
    return true;
  };
}

export interface Env {
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  /** Opens the private inbox page. See inbox.ts. */
  FEEDBACK_INBOX_PASSWORD?: string;
  /** Optional alerts for new reports. See telegram.ts. */
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
}

export const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** New Supabase secret keys go in `apikey` only; older service_role JWTs also need the bearer header. */
export function supabaseHeaders(key: string): Record<string, string> {
  const value = key.trim();
  return value.startsWith('sb_') ? { apikey: value } : { apikey: value, authorization: `Bearer ${value}` };
}

const allow = rateLimiter();

/** Runs work after the reply is sent, so an alert never keeps the student waiting. Without one, the reply waits for it. */
type Later = (work: Promise<void>) => void | Promise<void>;

export async function handleFeedback(request: Request, env: Env, fetchImpl: typeof fetch = fetch, limit = allow, later: Later = (work) => work): Promise<Response> {
  let res: Response;
  try {
    res = await respondFeedback(request, env, fetchImpl, limit, later);
  } catch (error) {
    res = json(502, { error: error instanceof StorageError ? error.message : 'Could not save your feedback. Please try again.' });
  }
  if (res.status === 502) await later(alertNotSaved(env, fetchImpl));
  res.headers.set('cache-control', 'no-store');
  return res;
}

async function respondFeedback(request: Request, env: Env, fetchImpl: typeof fetch, limit: (key: string) => boolean, later: Later): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Use POST.' });

  // Only the app itself may post here.
  const origin = request.headers.get('origin');
  if (origin && (origin === 'null' || new URL(origin).host !== new URL(request.url).host)) return json(403, { error: 'Not allowed.' });

  if (Number(request.headers.get('content-length') ?? 0) > LIMITS.bodyBytes) return json(413, { error: 'Too large.' });

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!limit(ip)) return json(429, { error: 'Too many messages. Try again later.' });

  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY;
  if (!url || !key) return json(503, { error: 'Feedback is not set up yet.' });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'Bad request.' });
  }
  const checked = checkFeedback(body);
  if (!checked.ok) return json(400, { error: checked.error });
  const f = checked.value;

  const sent = await countShared({ url, key }, { route: 'feedback', address: ip, seconds: 3600 }, fetchImpl);
  if (sent !== null && sent > SHARED.perAddressHourly) return json(429, { error: 'Too many messages. Try again later.' });

  const id = crypto.randomUUID();
  const trackingToken = newTrackingToken();
  const headers = supabaseHeaders(key);
  let screenshotPath: string | null = null;

  // Past the daily ceiling on stored screenshots, the message is still saved, without its picture.
  const shots = f.image ? await countShared({ url, key }, { route: 'screenshots', seconds: 86_400 }, fetchImpl) : null;
  if (f.image && (shots === null || shots <= SHARED.screenshotsDaily)) {
    screenshotPath = `${id}.${f.image.ext}`;
    const res = await requestStorage(
      `${url}/storage/v1/object/${BUCKET}/${screenshotPath}`,
      {
        method: 'POST',
        headers: { ...headers, 'content-type': f.image.mime, 'x-upsert': 'false' },
        body: f.image.bytes,
      },
      fetchImpl,
    );
    if (!res.ok) return json(502, { error: 'Could not save the screenshot.' });
  }

  const res = await requestStorage(
    `${url}/rest/v1/feedback`,
    {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json', prefer: 'return=minimal' },
      body: JSON.stringify({
        id,
        type: f.type,
        message: f.message,
        email: f.email,
        context: { ...f.context, tracking_hash: trackingHash(trackingToken) },
        plan_code: f.plan,
        screenshot_path: screenshotPath,
      }),
    },
    fetchImpl,
  );
  if (!res.ok) return json(502, { error: 'Could not save your feedback.' });

  const { type, message, email, context } = f;
  const report = { id, created_at: new Date().toISOString(), type, message, email, context, screenshot_path: screenshotPath, status: 'new' };
  await later(alertTelegram(report, f.image && new Blob([f.image.bytes], { type: f.image.mime }), env, fetchImpl));
  return json(201, { ok: true, trackingToken });
}
