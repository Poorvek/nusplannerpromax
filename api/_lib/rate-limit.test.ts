import { describe, expect, it, vi } from 'vitest';
import { handleFeedback, rateLimiter } from './feedback';
import { handleInbox } from './inbox';

const SITE = 'https://nusplannerpromax.vercel.app';
const IP = '203.0.113.7';
const PNG = `data:image/png;base64,${Buffer.from('fake-png').toString('base64')}`;
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test', FEEDBACK_INBOX_PASSWORD: 'test-only-password' };

/** Supabase as far as these handlers see it: the counting function, storage and the feedback table. */
function fakeStore() {
  const hits = new Map<string, number>();
  const sent: string[] = [];
  const rows: { screenshot_path: string | null }[] = [];
  const uploads: string[] = [];
  const fetchImpl = vi.fn(async (url: string, init: RequestInit = {}) => {
    sent.push(`${url} ${JSON.stringify(init.headers)} ${typeof init.body === 'string' ? init.body : ''}`);
    if (url.endsWith('/rest/v1/rpc/count_rate_limit')) {
      const { p_key, p_add } = JSON.parse(init.body as string) as { p_key: string; p_add: number };
      const n = Math.max((hits.get(p_key) ?? 0) + p_add, 0);
      hits.set(p_key, n);
      return Response.json(n);
    }
    if (url.includes('/storage/')) uploads.push(url);
    else rows.push(JSON.parse(init.body as string));
    return new Response(null, { status: 201 });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, hits, sent, rows, uploads };
}

const post = (path: string, body: unknown, ip = IP) =>
  new Request(`${SITE}${path}`, { method: 'POST', headers: { origin: SITE, 'x-forwarded-for': ip }, body: JSON.stringify(body) });

/** One server instance, with its own memory. */
function instance(fetchImpl: typeof fetch) {
  const memory = rateLimiter(1000);
  return {
    feedback: async (ip = IP, extra: object = {}) => (await handleFeedback(post('/api/feedback', { type: 'bug', message: 'x', ...extra }, ip), env, fetchImpl, memory)).status,
    signIn: async (password: string, ip = IP) => (await handleInbox(post('/api/inbox', { action: 'sign-in', password }, ip), env, fetchImpl, memory)).status,
  };
}

describe('limits shared between instances', () => {
  it('stops one address after 30 messages an hour, wherever they land', async () => {
    const store = fakeStore();
    const [a, b] = [instance(store.fetchImpl), instance(store.fetchImpl)];
    for (let i = 0; i < 30; i++) expect(await (i % 2 ? a : b).feedback()).toBe(201);
    expect(await a.feedback()).toBe(429);
    expect(await b.feedback()).toBe(429);
    expect(await b.feedback('198.51.100.1')).toBe(201);
    expect(store.rows).toHaveLength(31);
  });

  it('saves the message without its screenshot past 200 screenshots a day', async () => {
    const store = fakeStore();
    const a = instance(store.fetchImpl);
    for (let i = 0; i < 201; i++) expect(await a.feedback(`10.0.0.${i}`, { screenshot: PNG })).toBe(201);
    expect(store.uploads).toHaveLength(200);
    expect(store.rows).toHaveLength(201);
    expect(store.rows[200]!.screenshot_path).toBeNull();
  });

  it('counts only failed sign-ins', async () => {
    const store = fakeStore();
    const [a, b] = [instance(store.fetchImpl), instance(store.fetchImpl)];
    for (let i = 0; i < 25; i++) expect(await a.signIn(env.FEEDBACK_INBOX_PASSWORD)).toBe(200);
    for (let i = 0; i < 10; i++) expect(await (i % 2 ? a : b).signIn('wrong')).toBe(401);
    expect(await a.signIn('wrong')).toBe(429);
    expect(await b.signIn(env.FEEDBACK_INBOX_PASSWORD)).toBe(429);
    expect(await b.signIn(env.FEEDBACK_INBOX_PASSWORD, '198.51.100.1')).toBe(200);
  });

  it('never sends the address itself', async () => {
    const store = fakeStore();
    const a = instance(store.fetchImpl);
    await a.feedback(IP, { screenshot: PNG });
    await a.signIn('wrong');
    expect(store.hits.size).toBe(3);
    expect(store.sent.join('\n')).not.toContain(IP);
  });

  it.each([
    ['the SQL has not been run', async () => Response.json({ code: 'PGRST202' }, { status: 404 })],
    ['Supabase cannot be reached', async () => Promise.reject(new TypeError('fetch failed'))],
    ['the answer makes no sense', async () => Response.json({ error: 'no' })],
  ])('keeps working when %s', async (_, counter) => {
    const store = fakeStore();
    const fetchImpl = ((url: string, init?: RequestInit) => (url.includes('/rpc/') ? counter() : store.fetchImpl(url, init))) as unknown as typeof fetch;
    const a = instance(fetchImpl);
    expect(await a.feedback(IP, { screenshot: PNG })).toBe(201);
    expect(store.uploads).toHaveLength(1);
    expect(await a.signIn(env.FEEDBACK_INBOX_PASSWORD)).toBe(200);
    expect(await a.signIn('wrong')).toBe(401);
  });
});
