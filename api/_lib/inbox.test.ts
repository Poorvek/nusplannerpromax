import { describe, expect, it, vi } from 'vitest';
import { handleInbox } from './inbox';

const SITE = 'https://nusplannerpromax.vercel.app';
const ID = '11111111-2222-4333-8444-555555555555';
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test', FEEDBACK_INBOX_PASSWORD: 'test-only-password' };
const yes = () => true;

const get = (query = '', cookie = '') => new Request(`${SITE}/api/inbox${query}`, { headers: cookie ? { cookie } : {} });
const post = (body: unknown, cookie = '', origin = SITE) =>
  new Request(`${SITE}/api/inbox`, { method: 'POST', headers: { origin, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

async function signIn(e = env, now = Date.now()) {
  const res = await handleInbox(post({ action: 'sign-in', password: e.FEEDBACK_INBOX_PASSWORD }), e, vi.fn(), yes, now);
  return res.headers.get('set-cookie')!.split(';')[0]!;
}

describe('signing in', () => {
  it('refuses everything without a session, and never calls Supabase', async () => {
    const fetchImpl = vi.fn();
    for (const req of [get(), get(`?plan=${ID}`), get(`?shot=${ID}.jpg`), post({ action: 'status', id: ID, status: 'done' }), get('', 'feedback_inbox=9999999999999.abc')]) {
      expect((await handleInbox(req, env, fetchImpl, yes)).status).toBe(401);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refuses a wrong password and too many tries', async () => {
    expect((await handleInbox(post({ action: 'sign-in', password: 'nope' }), env, vi.fn(), yes)).status).toBe(401);
    expect((await handleInbox(post({ action: 'sign-in', password: env.FEEDBACK_INBOX_PASSWORD }), env, vi.fn(), () => false)).status).toBe(429);
  });

  it('gives a cookie scripts cannot read', async () => {
    const res = await handleInbox(post({ action: 'sign-in', password: env.FEEDBACK_INBOX_PASSWORD }), env, vi.fn(), yes);
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toMatch(/HttpOnly; Secure; SameSite=Strict/);
  });

  it('ends after 30 days, or when the password changes', async () => {
    const cookie = await signIn(env, 0);
    const day = 24 * 60 * 60 * 1000;
    const ok = vi.fn(async () => Response.json([]));
    expect((await handleInbox(get('', cookie), env, ok, yes, 29 * day)).status).toBe(200);
    expect((await handleInbox(get('', cookie), env, ok, yes, 31 * day)).status).toBe(401);
    expect((await handleInbox(get('', cookie), { ...env, FEEDBACK_INBOX_PASSWORD: 'changed' }, ok, yes, day)).status).toBe(401);
  });

  it('stays shut until a password is set', async () => {
    expect((await handleInbox(post({ action: 'sign-in', password: '' }), { ...env, FEEDBACK_INBOX_PASSWORD: '' }, vi.fn(), yes)).status).toBe(503);
  });

  it('refuses posts from other sites', async () => {
    expect((await handleInbox(post({ action: 'status', id: ID, status: 'done' }, await signIn(), 'https://evil.example'), env, vi.fn(), yes)).status).toBe(403);
  });
});

describe('reports', () => {
  it('normalises copied storage settings without invalidating the existing inbox session', async () => {
    const copied = { ...env, SUPABASE_URL: `${env.SUPABASE_URL}/ \n`, SUPABASE_SECRET_KEY: `${env.SUPABASE_SECRET_KEY}\n` };
    const cookie = await signIn(copied);
    const fetchImpl = vi.fn(async () => Response.json([]));
    expect((await handleInbox(get('', cookie), copied, fetchImpl, yes)).status).toBe(200);
    const calls = fetchImpl.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0]![0]).toMatch(/^https:\/\/x\.supabase\.co\/rest\/v1\/feedback\?/);
    expect(calls[0]![1].headers).toEqual({ apikey: 'sb_secret_test' });
  });

  it('recovers a transient storage read failure', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockImplementation(async () => Response.json([]));
    const res = await handleInbox(get('', await signIn()), env, fetchImpl, yes);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ reports: [], limit: 500 });
  });

  it('returns a readable storage failure instead of throwing, without leaking secrets', async () => {
    const error = new TypeError('failed with private-api-key', { cause: { code: 'ENOTFOUND' } });
    const res = await handleInbox(get('', await signIn()), env, vi.fn().mockRejectedValue(error), yes);
    expect(res.status).toBe(502);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.text();
    expect(body).toContain('Could not reach feedback storage (ENOTFOUND)');
    expect(body).toContain('Storage host: x.supabase.co');
    expect(body).not.toContain('private-api-key');
  });

  it.each([null, { error: 'unexpected response' }])('handles a non-array storage response: %j', async (body) => {
    const res = await handleInbox(
      get('', await signIn()),
      env,
      vi.fn(async () => Response.json(body)),
      yes,
    );
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Feedback storage returned an unreadable response. Please try again.' });
  });

  it('lists reports and says which have a plan, without the plan itself', async () => {
    const fetchImpl = vi.fn(async (url: string) => Response.json(url.includes('not.is.null') ? [{ id: 'a' }] : [{ id: 'a' }, { id: 'b' }]));
    const res = await handleInbox(get('', await signIn()), env, fetchImpl as unknown as typeof fetch, yes);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(((await res.json()) as { reports: unknown }).reports).toEqual([
      { id: 'a', context: {}, has_tracking: false, has_plan: true },
      { id: 'b', context: {}, has_tracking: false, has_plan: false },
    ]);
  });

  it('saves a status, and refuses a bad id or status', async () => {
    const cookie = await signIn();
    const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }));
    expect((await handleInbox(post({ action: 'status', id: ID, status: 'done' }, cookie), env, fetchImpl, yes)).status).toBe(200);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://x.supabase.co/rest/v1/feedback?id=eq.${ID}`);
    expect(init).toMatchObject({ method: 'PATCH', body: '{"status":"done"}' });
    expect((await handleInbox(post({ action: 'status', id: `${ID}&or=1`, status: 'done' }, cookie), env, fetchImpl, yes)).status).toBe(400);
    expect((await handleInbox(post({ action: 'status', id: ID, status: 'gone' }, cookie), env, fetchImpl, yes)).status).toBe(400);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('serves a screenshot only by its own file name', async () => {
    const cookie = await signIn();
    const fetchImpl = vi.fn(async () => new Response('img'));
    const res = await handleInbox(get(`?shot=${ID}.jpg`, cookie), env, fetchImpl, yes);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect((await handleInbox(get('?shot=../other/secret.png', cookie), env, fetchImpl, yes)).status).toBe(400);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe('analytics', () => {
  it('needs a session and a known period', async () => {
    const fetchImpl = vi.fn(async () => Response.json({ days: 30 }));
    expect((await handleInbox(get('?stats=30'), env, fetchImpl, yes)).status).toBe(401);
    expect((await handleInbox(get('?stats=9999', await signIn()), env, fetchImpl, yes)).status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
    const res = await handleInbox(get('?stats=30', await signIn()), env, fetchImpl, yes);
    expect(await res.json()).toEqual({ days: 30 });
    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe('https://x.supabase.co/rest/v1/rpc/visit_stats?p_days=30');
  });

  it('says what to do before the database is set up', async () => {
    const res = await handleInbox(
      get('?stats=30', await signIn()),
      env,
      vi.fn(async () => Response.json({}, { status: 404 })),
      yes,
    );
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toContain('supabase/analytics.sql');
  });
});
