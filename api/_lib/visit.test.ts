import { describe, expect, it, vi } from 'vitest';
import { handleVisit, sourceName } from './visit';

const SITE = 'https://nusplannerpromax.vercel.app';
const ID = '11111111-2222-4333-8444-555555555555';
const VISITOR = '99999999-2222-4333-8444-555555555555';
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test' };
const yes = () => true;
const saved = () => vi.fn(async () => new Response(null, { status: 204 }));
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${SITE}/api/visit`, { method: 'POST', headers: { origin: SITE, 'user-agent': 'Mozilla/5.0 (iPhone) Mobile Safari', ...headers }, body: JSON.stringify(body) });
const sent = (f: ReturnType<typeof saved>) => JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string) as Record<string, unknown>;

describe('handleVisit', () => {
  it('saves only the listed details and gives the browser a random id', async () => {
    const f = saved();
    const res = await handleVisit(
      post({ visit: ID, page: '/plan', hasPlan: true, faculty: 'soc', source: 't.me', degree: 'secret', name: 'secret' }, { 'x-forwarded-for': '1.2.3.4' }),
      env,
      f,
      yes,
    );
    expect(res.status).toBe(204);
    const body = sent(f);
    expect(body).toEqual({
      p_id: ID,
      p_visitor: expect.stringMatching(/^[0-9a-f-]{36}$/),
      p_source: 'Telegram',
      p_device: 'phone',
      p_page: '/plan',
      p_setup_step: null,
      p_has_plan: true,
      p_faculty: 'soc',
    });
    expect(res.headers.get('set-cookie')).toMatch(new RegExp(`^visitor=${body.p_visitor as string}; .*HttpOnly; Secure`));
  });

  it('keeps the id of a returning browser', async () => {
    const f = saved();
    await handleVisit(post({ visit: ID }, { cookie: `a=b; visitor=${VISITOR}` }), env, f, yes);
    expect(sent(f).p_visitor).toBe(VISITOR);
  });

  it('drops pages, steps and faculties it does not know', async () => {
    const f = saved();
    await handleVisit(post({ visit: ID, page: '/inbox', setupStep: 7, faculty: 'x' }), env, f, yes);
    expect(sent(f)).toMatchObject({ p_page: null, p_setup_step: null, p_faculty: null, p_has_plan: false });
  });

  it('ignores bots, other sites, bad ids and floods', async () => {
    const f = saved();
    expect((await handleVisit(post({ visit: ID }, { 'user-agent': 'Googlebot/2.1' }), env, f, yes)).status).toBe(204);
    expect((await handleVisit(post({ visit: ID }, { origin: 'https://evil.example' }), env, f, yes)).status).toBe(403);
    expect((await handleVisit(post({ visit: 'x' }), env, f, yes)).status).toBe(400);
    expect((await handleVisit(post({ visit: ID }), env, f, () => false)).status).toBe(429);
    expect(f).not.toHaveBeenCalled();
  });

  it('fails quietly when storage is down, without starting a new id', async () => {
    const res = await handleVisit(post({ visit: ID }), env, vi.fn().mockRejectedValue(new TypeError('failed')), yes);
    expect(res.status).toBe(502);
    expect(res.headers.get('set-cookie')).toBeNull();
  });
});

it('names sources', () => {
  expect(['linkedin', 'www.linkedin.com', 'com.linkedin.android', 'lnkd.in'].map(sourceName)).toEqual(Array(4).fill('LinkedIn'));
  expect(['t.me', 'www.google.com.sg', 'nusmods.com'].map(sourceName)).toEqual(['Telegram', 'Google', 'nusmods.com']);
  expect(['', undefined, '<script>', 'a b'].map(sourceName)).toEqual(Array(4).fill('Direct or unknown'));
});
