import { json, rateLimiter, supabaseHeaders, type Env } from './feedback.js';
import { requestStorage } from './storage.js';

/**
 * Anonymous visit counts. Each browser gets a random id in a cookie; no name, IP address, course or grade is stored.
 * See supabase/analytics.sql for the table and the two functions.
 */
const COOKIE = 'visitor';
const COOKIE_SECONDS = 400 * 24 * 60 * 60;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const BOT = /bot|crawl|spider|preview|headless|lighthouse|facebookexternalhit/i;
const PAGES = ['/', '/plan', '/requirements', '/exchange', '/explore', '/timeline', '/compare', '/settings', '/share'];
const FACULTIES = ['chs', 'soc', 'cde', 'biz', 'dentistry', 'law', 'medicine', 'nursing', 'music', 'scale', 'other'];

const SOURCES: [RegExp, string][] = [
  [/linkedin|lnkd\.in/, 'LinkedIn'],
  [/telegram|^t\.me$/, 'Telegram'],
  [/whatsapp|^wa\.me$/, 'WhatsApp'],
  [/instagram/, 'Instagram'],
  [/reddit/, 'Reddit'],
  [/(^|\.)google(\.|$)/, 'Google'],
];

/** A referring site or a ?from= tag, as a short name. */
export function sourceName(raw: unknown): string {
  const name =
    typeof raw === 'string'
      ? raw
          .trim()
          .toLowerCase()
          .replace(/^www\./, '')
      : '';
  if (!/^[a-z0-9][a-z0-9._-]{0,59}$/.test(name)) return 'Direct or unknown';
  return SOURCES.find(([match]) => match.test(name))?.[1] ?? name;
}

// Generous: a whole campus can share one address.
const allow = rateLimiter(2000);
const done = () => new Response(null, { status: 204 });

export async function handleVisit(request: Request, env: Env, fetchImpl: typeof fetch = fetch, limit = allow): Promise<Response> {
  const origin = request.headers.get('origin');
  // "null" is what sandboxed pages send; it is no address.
  if (origin && (origin === 'null' || new URL(origin).host !== new URL(request.url).host)) return json(403, { error: 'Not allowed.' });
  if (Number(request.headers.get('content-length') ?? 0) > 2000) return json(413, { error: 'Too large.' });
  const agent = request.headers.get('user-agent') ?? '';
  if (BOT.test(agent)) return done();
  if (!limit(request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown')) return json(429, { error: 'Too many visits.' });

  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY;
  if (!url || !key) return done();

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (typeof body?.visit !== 'string' || !UUID.test(body.visit)) return json(400, { error: 'Bad request.' });
  const step = body.setupStep;

  const known = request.headers.get('cookie')?.match(/(?:^|;\s*)visitor=([0-9a-f-]{36})(?:;|$)/)?.[1];
  const visitor = known && UUID.test(known) ? known : crypto.randomUUID();
  try {
    const res = await requestStorage(
      `${url}/rest/v1/rpc/record_visit`,
      {
        method: 'POST',
        headers: { ...supabaseHeaders(key), 'content-type': 'application/json' },
        body: JSON.stringify({
          p_id: body.visit,
          p_visitor: visitor,
          p_source: sourceName(body.source),
          p_device: /mobi|android|iphone|ipod/i.test(agent) ? 'phone' : 'computer',
          p_page: PAGES.includes(body.page as string) ? body.page : null,
          p_setup_step: Number.isInteger(step) && (step as number) >= 1 && (step as number) <= 6 ? step : null,
          p_has_plan: body.hasPlan === true,
          p_faculty: FACULTIES.includes(body.faculty as string) ? body.faculty : null,
        }),
      },
      fetchImpl,
    );
    if (!res.ok) return json(502, { error: 'Could not count this visit.' });
  } catch {
    return json(502, { error: 'Could not count this visit.' });
  }
  const res = done();
  // Set by the server, because Safari clears ids saved by scripts after a week away.
  res.headers.set('set-cookie', `${COOKIE}=${visitor}; Path=/api/visit; HttpOnly; Secure; SameSite=Strict; Max-Age=${COOKIE_SECONDS}`);
  return res;
}
