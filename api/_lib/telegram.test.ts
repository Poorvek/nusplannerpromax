import { describe, expect, it, vi } from 'vitest';
import { handleFeedback } from './feedback';

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test', TELEGRAM_BOT_TOKEN: '1:abc', TELEGRAM_CHAT_ID: '-100' };
const send = (fetchImpl: ReturnType<typeof vi.fn>, page: string, e: Record<string, string> = env) =>
  handleFeedback(
    new Request('https://nusplannerpromax.vercel.app/api/feedback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'bug', message: 'my secret text', email: 'a@b.sg', context: { page } }),
    }),
    e,
    fetchImpl as unknown as typeof fetch,
    () => true,
  );
const alerts = (f: ReturnType<typeof vi.fn>) => (f.mock.calls as [string, RequestInit][]).filter(([url]) => url.includes('telegram'));

describe('Telegram alert', () => {
  it('names the kind and page and links to the inbox, without the message or email', async () => {
    const f = vi.fn(async () => new Response(null, { status: 201 }));
    expect((await send(f, '/plan')).status).toBe(201);
    const [url, init] = alerts(f)[0]!;
    expect(url).toBe('https://api.telegram.org/bot1:abc/sendMessage');
    expect(JSON.parse(init.body as string)).toMatchObject({ chat_id: '-100', text: 'New bug report on /plan\nhttps://nusplannerpromax.vercel.app/inbox' });
    expect(init.body).not.toMatch(/secret|a@b/);
  });

  it('leaves out a page that is not a plain path', async () => {
    const f = vi.fn(async () => new Response(null, { status: 201 }));
    await send(f, 'https://evil.example');
    expect(alerts(f)[0]![1].body).not.toContain('evil');
  });

  it('still accepts the report when Telegram fails, and never logs the token', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = vi.fn(async (url: string) => {
      if (url.includes('telegram')) throw new TypeError('failed https://api.telegram.org/bot1:abc');
      return new Response(null, { status: 201 });
    });
    expect((await send(f, '/plan')).status).toBe(201);
    expect(JSON.stringify(log.mock.calls)).not.toContain('1:abc');
    log.mockRestore();
  });

  it('sends nothing until it is set up, or when the report was not saved', async () => {
    const ok = vi.fn(async () => new Response(null, { status: 201 }));
    await send(ok, '/plan', { SUPABASE_URL: env.SUPABASE_URL, SUPABASE_SECRET_KEY: env.SUPABASE_SECRET_KEY });
    expect(alerts(ok)).toHaveLength(0);
    const bad = vi.fn(async () => new Response(null, { status: 500 }));
    expect((await send(bad, '/plan')).status).toBe(502);
    expect(alerts(bad)).toHaveLength(0);
  });
});
