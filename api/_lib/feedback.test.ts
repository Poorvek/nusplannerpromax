import { describe, expect, it, vi } from 'vitest';
import { checkFeedback, handleFeedback, rateLimiter } from './feedback';

const PNG = `data:image/png;base64,${Buffer.from('fake-png').toString('base64')}`;
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test' };

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://nusplannerpromax.vercel.app/api/feedback', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://nusplannerpromax.vercel.app', ...headers },
    body: JSON.stringify(body),
  });
}

describe('checkFeedback', () => {
  it('keeps known fields and drops the rest', () => {
    const r = checkFeedback({ type: 'bug', message: '  Broken  ', context: { page: '/plan', secret: 'x' }, extra: 1 });
    expect(r).toEqual({ ok: true, value: { type: 'bug', message: 'Broken', email: null, context: { page: '/plan' }, plan: null, image: null } });
  });

  it('refuses a bad type, an empty message and a bad email', () => {
    expect(checkFeedback({ type: 'rant', message: 'x' }).ok).toBe(false);
    expect(checkFeedback({ type: 'idea', message: '   ' }).ok).toBe(false);
    expect(checkFeedback({ type: 'idea', message: 'x', email: 'not-an-email' }).ok).toBe(false);
  });

  it('refuses anything that fills the hidden honeypot field', () => {
    expect(checkFeedback({ type: 'idea', message: 'x', website: 'spam.example' }).ok).toBe(false);
  });

  it('accepts PNG or JPEG screenshots only', () => {
    const ok = checkFeedback({ type: 'bug', message: 'x', screenshot: PNG });
    expect(ok.ok && ok.value.image?.ext).toBe('png');
    expect(checkFeedback({ type: 'bug', message: 'x', screenshot: 'data:image/svg+xml;base64,PHN2Zz4=' }).ok).toBe(false);
  });

  it('accepts a share-link plan and refuses anything else', () => {
    expect(checkFeedback({ type: 'data', message: 'x', plan: 'abc_DEF-123' }).ok).toBe(true);
    expect(checkFeedback({ type: 'data', message: 'x', plan: '<script>' }).ok).toBe(false);
  });
});

describe('handleFeedback', () => {
  it('handles a lost storage connection without retrying a write or leaking secrets', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('failed with private-api-key', { cause: { code: 'ENOTFOUND' } }));
    const res = await handleFeedback(post({ type: 'bug', message: 'Test report' }), env, fetchImpl, () => true);
    expect(res.status).toBe(502);
    const body = await res.text();
    expect(JSON.parse(body)).toEqual({ error: 'Could not reach feedback storage (ENOTFOUND). Please try again.' });
    expect(body).not.toContain('x.supabase.co');
    // One try at the shared count, one at the write.
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('stores the screenshot, then the row, with the secret key on the server only', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 201 }));
    const res = await handleFeedback(post({ type: 'bug', message: 'Broken', screenshot: PNG }), env, fetchImpl, () => true);
    expect(res.status).toBe(201);
    const calls = (fetchImpl.mock.calls as unknown as [string, RequestInit][]).filter(([url]) => !url.includes('/rpc/'));
    expect(calls[0]![0]).toMatch(/^https:\/\/x\.supabase\.co\/storage\/v1\/object\/feedback-screenshots\/[0-9a-f-]+\.png$/);
    expect(calls[1]![0]).toBe('https://x.supabase.co/rest/v1/feedback');
    const row = JSON.parse(calls[1]![1].body as string);
    expect(row).toMatchObject({ type: 'bug', message: 'Broken', screenshot_path: expect.stringMatching(/\.png$/) });
    expect(calls[1]![1].headers).toMatchObject({ apikey: 'sb_secret_test' });
  });

  it('refuses posts from other sites', async () => {
    const res = await handleFeedback(post({ type: 'bug', message: 'x' }, { origin: 'https://evil.example' }), env, vi.fn(), () => true);
    expect(res.status).toBe(403);
  });

  it('says so when Supabase is not set up', async () => {
    const res = await handleFeedback(post({ type: 'bug', message: 'x' }), {}, vi.fn(), () => true);
    expect(res.status).toBe(503);
  });

  it('reports a failed save', async () => {
    const res = await handleFeedback(
      post({ type: 'bug', message: 'x' }),
      env,
      vi.fn(async () => new Response(null, { status: 500 })),
      () => true,
    );
    expect(res.status).toBe(502);
  });
});

describe('rateLimiter', () => {
  it('allows a few per window, then refuses until it passes', () => {
    const allow = rateLimiter(2, 1000);
    expect([allow('a', 0), allow('a', 10), allow('a', 20)]).toEqual([true, true, false]);
    expect(allow('b', 20)).toBe(true);
    expect(allow('a', 1500)).toBe(true);
  });
});
