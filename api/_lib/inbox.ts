/**
 * The private feedback inbox: sign in with one shared password, read reports and change their status.
 * The password stays here on the server. The browser gets a signed cookie that scripts cannot read.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { RESOLUTION_LIMIT } from './feedback-tracking.js';
import { BUCKET, json, rateLimiter, supabaseHeaders, type Env } from './feedback.js';
import { countShared } from './rate-limit.js';
import { requestStorage, storageRows, StorageError } from './storage.js';

export const STATUSES = ['new', 'seen', 'done'] as const;
const COOKIE = 'feedback_inbox';
const SESSION_SECONDS = 30 * 24 * 60 * 60;
/** Reports sent to the page at once, newest first. */
export const LIST_LIMIT = 500;
/** Failed sign-ins per address in 10 minutes, across all server instances. */
const SHARED_FAILURES = 10;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const SHOT = /^[0-9a-f-]{36}\.(png|jpg)$/;

type Secrets = { url: string; key: string; password: string };

const digest = (s: string) => createHash('sha256').update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/** Signed with the password too, so changing it signs everyone out. */
const sign = (expires: string, s: Secrets) => createHmac('sha256', `${s.key}\n${s.password}`).update(expires).digest('hex');

const cookie = (value: string, maxAge: number) => `${COOKIE}=${value}; Path=/api/inbox; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

function signedIn(request: Request, s: Secrets, now: number): boolean {
  const value = request.headers
    .get('cookie')
    ?.split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  const [expires, signature] = value?.split('.') ?? [];
  if (!expires || !signature) return false;
  return same(signature, sign(expires, s)) && Number(expires) > now;
}

const allow = rateLimiter();

export async function handleInbox(request: Request, env: Env, fetchImpl: typeof fetch = fetch, limit = allow, now = Date.now()): Promise<Response> {
  let res: Response;
  try {
    res = await respond(request, env, fetchImpl, limit, now);
  } catch (error) {
    // Return a readable failure instead of the host's plain-text HTTP 500 page.
    const name = error instanceof Error && ['TypeError', 'RangeError', 'SyntaxError'].includes(error.name) ? ` (${error.name})` : '';
    const detail = error instanceof StorageError && error.hostname ? ` Storage host: ${error.hostname}. Check the Supabase project URL and whether the project is paused.` : '';
    res = json(502, { error: error instanceof StorageError ? error.message + detail : `Could not open the inbox${name}. Please try again.` });
  }
  if (!res.headers.has('cache-control')) res.headers.set('cache-control', 'no-store');
  return res;
}

async function respond(request: Request, env: Env, fetchImpl: typeof fetch, limit: (key: string) => boolean, now: number): Promise<Response> {
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY;
  const password = env.FEEDBACK_INBOX_PASSWORD;
  if (!url || !key || !password) return json(503, { error: 'The inbox is not set up yet.' });
  const secrets = { url, key, password };

  if (request.method === 'GET') {
    if (!signedIn(request, secrets, now)) return json(401, { error: 'Sign in first.' });
    const query = new URL(request.url).searchParams;
    const shot = query.get('shot');
    const plan = query.get('plan');
    const days = query.get('stats');
    if (shot !== null) return screenshot(shot, secrets, fetchImpl);
    if (plan !== null) return planCode(plan, secrets, fetchImpl);
    if (days !== null) return stats(days, secrets, fetchImpl);
    return list(secrets, fetchImpl);
  }
  if (request.method !== 'POST') return json(405, { error: 'Not allowed.' });

  // Only the inbox page itself may post here.
  const origin = request.headers.get('origin');
  if (origin && (origin === 'null' || new URL(origin).host !== new URL(request.url).host)) return json(403, { error: 'Not allowed.' });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

  if (body?.action === 'sign-in') {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const tooMany = () => json(429, { error: 'Too many tries. Wait 10 minutes.' });
    if (!limit(ip)) return tooMany();
    // Counted before the password is checked, so guesses sent at once cannot slip past. A right password is given back.
    const attempt = { route: 'inbox', address: ip, seconds: 600 };
    const tries = await countShared(secrets, attempt, fetchImpl);
    if (tries !== null && tries > SHARED_FAILURES) return tooMany();
    if (typeof body.password !== 'string' || !same(body.password, password)) return json(401, { error: 'Wrong password.' });
    if (tries !== null) await countShared(secrets, { ...attempt, add: -1 }, fetchImpl);
    const expires = String(now + SESSION_SECONDS * 1000);
    const res = json(200, { ok: true });
    res.headers.set('set-cookie', cookie(`${expires}.${sign(expires, secrets)}`, SESSION_SECONDS));
    return res;
  }
  if (body?.action === 'sign-out') {
    const res = json(200, { ok: true });
    res.headers.set('set-cookie', cookie('', 0));
    return res;
  }

  if (!signedIn(request, secrets, now)) return json(401, { error: 'Sign in first.' });
  if (body?.action === 'resolution') {
    const { id, note, revision } = body;
    if (
      typeof id !== 'string' ||
      !UUID.test(id) ||
      typeof note !== 'string' ||
      note.length > RESOLUTION_LIMIT ||
      (revision !== null && (typeof revision !== 'string' || !UUID.test(revision)))
    )
      return json(400, { error: 'Bad request.' });
    const read = await requestStorage(`${url}/rest/v1/feedback?id=eq.${id}&select=context`, { headers: supabaseHeaders(key) }, fetchImpl);
    if (!read.ok) return json(502, { error: 'Could not load the report.' });
    const [row] = await storageRows(read);
    if (!row) return json(404, { error: 'Report not found.' });
    const context = row.context && typeof row.context === 'object' && !Array.isArray(row.context) ? (row.context as Record<string, unknown>) : {};
    if ((context.resolution_revision ?? null) !== revision) return json(409, { error: 'The note changed. Refresh the inbox before saving again.' });
    const nextRevision = crypto.randomUUID();
    // compare the revision atomically so another admin's note cannot be overwritten
    const guard = revision === null ? 'is.null' : `eq.${revision}`;
    const patch = await requestStorage(
      `${url}/rest/v1/feedback?id=eq.${id}&context->>resolution_revision=${guard}&select=id`,
      {
        method: 'PATCH',
        headers: { ...supabaseHeaders(key), 'content-type': 'application/json', prefer: 'return=representation' },
        body: JSON.stringify({ context: { ...context, resolution_note: note.trim(), resolution_revision: nextRevision } }),
      },
      fetchImpl,
    );
    if (!patch.ok) return json(502, { error: 'Could not save the note.' });
    if ((await storageRows(patch)).length !== 1) return json(409, { error: 'The note changed. Refresh the inbox before saving again.' });
    return json(200, { note: note.trim(), revision: nextRevision });
  }
  if (body?.action === 'status') {
    const { id, status } = body;
    if (typeof id !== 'string' || !UUID.test(id) || !STATUSES.includes(status as (typeof STATUSES)[number])) return json(400, { error: 'Bad request.' });
    const res = await requestStorage(
      `${url}/rest/v1/feedback?id=eq.${id}`,
      {
        method: 'PATCH',
        headers: { ...supabaseHeaders(key), 'content-type': 'application/json', prefer: 'return=minimal' },
        body: JSON.stringify({ status }),
      },
      fetchImpl,
    );
    return res.ok ? json(200, { ok: true }) : json(502, { error: 'Could not save that.' });
  }
  return json(400, { error: 'Bad request.' });
}

/** Everything but the plan codes, which are long and only needed one at a time. */
async function list({ url, key }: Secrets, fetchImpl: typeof fetch): Promise<Response> {
  const get = (query: string) => requestStorage(`${url}/rest/v1/feedback?${query}&order=created_at.desc&limit=${LIST_LIMIT}`, { headers: supabaseHeaders(key) }, fetchImpl);
  const [rows, withPlan] = await Promise.all([get('select=id,created_at,type,message,email,context,screenshot_path,status'), get('select=id&plan_code=not.is.null')]);
  if (!rows.ok || !withPlan.ok) return json(502, { error: 'Could not load the reports.' });
  const plans = new Set((await storageRows(withPlan)).map((r) => r.id));
  const reports = (await storageRows(rows)).map((r) => {
    const context = r.context && typeof r.context === 'object' && !Array.isArray(r.context) ? { ...(r.context as Record<string, unknown>) } : {};
    const has_tracking = typeof context.tracking_hash === 'string' && /^[a-f0-9]{64}$/.test(context.tracking_hash);
    delete context.tracking_hash;
    return { ...r, context, has_tracking, has_plan: plans.has(r.id) };
  });
  return json(200, { reports, limit: LIST_LIMIT });
}

/** Visit counts, added up in the database. See supabase/analytics.sql. */
async function stats(days: string, { url, key }: Secrets, fetchImpl: typeof fetch): Promise<Response> {
  if (!['7', '30', '90'].includes(days)) return json(400, { error: 'Bad request.' });
  const res = await requestStorage(`${url}/rest/v1/rpc/visit_stats?p_days=${days}`, { headers: supabaseHeaders(key) }, fetchImpl);
  if (res.status === 404) return json(503, { error: 'Analytics is not set up yet. Run supabase/analytics.sql in Supabase.' });
  const body: unknown = res.ok ? await res.json().catch(() => null) : null;
  return body && typeof body === 'object' ? json(200, body) : json(502, { error: 'Could not load the analytics.' });
}

async function planCode(id: string, { url, key }: Secrets, fetchImpl: typeof fetch): Promise<Response> {
  if (!UUID.test(id)) return json(400, { error: 'Bad request.' });
  const res = await requestStorage(`${url}/rest/v1/feedback?id=eq.${id}&select=plan_code`, { headers: supabaseHeaders(key) }, fetchImpl);
  if (!res.ok) return json(502, { error: 'Could not load the plan.' });
  const [row] = await storageRows(res);
  return row?.plan_code ? json(200, { plan: row.plan_code }) : json(404, { error: 'No plan attached.' });
}

async function screenshot(path: string, { url, key }: Secrets, fetchImpl: typeof fetch): Promise<Response> {
  if (!SHOT.test(path)) return json(400, { error: 'Bad request.' });
  const res = await requestStorage(`${url}/storage/v1/object/authenticated/${BUCKET}/${path}`, { headers: supabaseHeaders(key) }, fetchImpl);
  if (!res.ok) return json(404, { error: 'Screenshot not found.' });
  return new Response(res.body, {
    headers: { 'content-type': path.endsWith('.png') ? 'image/png' : 'image/jpeg', 'cache-control': 'private, max-age=3600' },
  });
}
