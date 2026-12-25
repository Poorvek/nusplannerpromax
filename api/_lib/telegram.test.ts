import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { handleFeedback } from './feedback';
import { alertNotSaved, handleSummary, handleTelegram } from './telegram';

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test', TELEGRAM_BOT_TOKEN: '1:abc', TELEGRAM_CHAT_ID: '42' };
const PNG = `data:image/png;base64,${Buffer.from('fake-png').toString('base64')}`;
const ID = '11111111-2222-3333-4444-555555555555';
const row = {
  id: ID,
  created_at: '2026-12-25T09:07:00Z',
  type: 'bug',
  message: 'Broken <b>',
  email: null,
  context: { page: '/plan' },
  screenshot_path: `${ID}.png`,
  status: 'new',
};

type Fetch = ReturnType<typeof vi.fn>;
const sent = (f: Fetch, method: string) => (f.mock.calls as [string, RequestInit][]).filter(([url]) => url.endsWith(`/${method}`)).map(([, init]) => init.body);
const parsed = (f: Fetch, method: string) => sent(f, method).map((b) => JSON.parse(b as string));

const report = (f: Fetch, body: object = {}, e: Record<string, string> = env) =>
  handleFeedback(
    new Request('https://nusplannerpromax.vercel.app/api/feedback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: 'bug',
        message: 'It <i>broke</i> & burned',
        context: { page: '/plan', degree: 'soc-bais', intake: 'AY2025/26', browser: 'Safari on iOS' },
        ...body,
      }),
    }),
    e,
    f as unknown as typeof fetch,
    () => true,
  );

const secret = createHmac('sha256', env.SUPABASE_SECRET_KEY).update(`telegram\n${env.TELEGRAM_BOT_TOKEN}`).digest('hex');
const update = (f: Fetch, body: object, token = secret) =>
  handleTelegram(
    new Request('https://nusplannerpromax.vercel.app/api/telegram', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': token }, body: JSON.stringify(body) }),
    env,
    f as unknown as typeof fetch,
  );
const say = (text: string, id = 42) => ({ message: { chat: { id }, text } });
const tap = (data: string, id = 42) => ({ callback_query: { id: 'q', data, message: { message_id: 9, chat: { id } } } });

describe('alert for a new report', () => {
  it('shows the message, page, degree and device, with the text escaped', async () => {
    const f = vi.fn(async () => new Response(null, { status: 201 }));
    expect((await report(f)).status).toBe(201);
    const [m] = parsed(f, 'sendMessage');
    expect(m).toMatchObject({ chat_id: '42', parse_mode: 'HTML' });
    expect(m.text).toContain('It &lt;i&gt;broke&lt;/i&gt; &amp; burned');
    expect(m.text).toContain('Page: <b>Plan</b>');
    expect(m.text).toContain('Business Artificial Intelligence Systems');
    expect(m.text).toContain('Safari on iOS');
    expect(sent(f, 'sendPhoto')).toHaveLength(0);
  });

  it('sends the screenshot as a picture', async () => {
    const f = vi.fn(async () => new Response(null, { status: 201 }));
    await report(f, { screenshot: PNG });
    const [form] = sent(f, 'sendPhoto') as FormData[];
    expect(await (form!.get('photo') as File).text()).toBe('fake-png');
  });

  it('sends a screenshot Telegram refuses as a picture as a file instead', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = vi.fn(async (url: string) => new Response(null, { status: url.endsWith('/sendPhoto') ? 400 : 201 }));
    await report(f, { screenshot: PNG });
    expect(sent(f, 'sendDocument')).toHaveLength(1);
    log.mockRestore();
  });

  it('stays inside the length Telegram takes', async () => {
    const f = vi.fn(async () => new Response(null, { status: 201 }));
    await report(f, { message: 'a'.repeat(4000) });
    expect(parsed(f, 'sendMessage')[0].text.length).toBeLessThan(4096);
  });

  it('still accepts the report when Telegram fails, and never logs the token', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = vi.fn(async (url: string) => {
      if (url.includes('telegram')) throw new TypeError('failed https://api.telegram.org/bot1:abc');
      return new Response(null, { status: 201 });
    });
    expect((await report(f, { screenshot: PNG })).status).toBe(201);
    expect(JSON.stringify(log.mock.calls)).not.toContain('1:abc');
    log.mockRestore();
  });

  it('sends nothing until it is set up, and only a warning when the report was not saved', async () => {
    const ok = vi.fn(async () => new Response(null, { status: 201 }));
    await report(ok, {}, { SUPABASE_URL: env.SUPABASE_URL, SUPABASE_SECRET_KEY: env.SUPABASE_SECRET_KEY });
    expect(sent(ok, 'sendMessage')).toHaveLength(0);
    const bad = vi.fn(async () => new Response(null, { status: 500 }));
    expect((await report(bad)).status).toBe(502);
    expect(parsed(bad, 'sendMessage')).toEqual([{ chat_id: '42', text: expect.stringContaining('could not be saved') }]);
  });
});

describe('commands and buttons', () => {
  const stored = (over = {}) =>
    vi.fn(async (url: string, _init?: RequestInit) => (url.includes('/rest/v1/feedback') ? Response.json([{ ...row, ...over }]) : new Response('png', { status: 200 })));

  it('refuses requests without the secret, and ignores other chats', async () => {
    const f = stored();
    expect((await update(f, say('/reports'), 'wrong')).status).toBe(401);
    expect((await update(f, say('/reports', 7))).status).toBe(200);
    expect((await update(f, tap(`s:done:${ID}`, 7))).status).toBe(200);
    expect(f).not.toHaveBeenCalled();
  });

  it('lists open reports as buttons', async () => {
    const f = stored();
    await update(f, say('/reports'));
    expect(parsed(f, 'sendMessage')[0].reply_markup.inline_keyboard[0][0]).toEqual({ text: '🐞 Broken <b>', callback_data: `o:${ID}` });
  });

  it('marks a report done and updates its card', async () => {
    const f = stored({ status: 'done' });
    await update(f, tap(`s:done:${ID}`));
    const patch = (f.mock.calls as [string, RequestInit][]).find(([, i]) => i?.method === 'PATCH')!;
    expect(patch[0]).toContain(`id=eq.${ID}`);
    expect(patch[1].body).toBe('{"status":"done"}');
    expect(parsed(f, 'editMessageText')[0]).toMatchObject({ message_id: 9, text: expect.stringContaining('✅ Done') });
    expect(parsed(f, 'answerCallbackQuery')[0].text).toBe('Marked done.');
  });

  it('opens a report with its screenshot', async () => {
    const f = stored();
    await update(f, tap(`o:${ID}`));
    expect(parsed(f, 'sendMessage')).toHaveLength(1);
    expect(sent(f, 'sendPhoto')).toHaveLength(1);
  });

  it('changes nothing for a button it does not know', async () => {
    const f = stored();
    for (const data of ['s:done:1 or 1=1', `s:deleted:${ID}`, 'd:9999', '']) await update(f, tap(data));
    expect((f.mock.calls as [string, RequestInit][]).every(([url]) => url.endsWith('/answerCallbackQuery'))).toBe(true);
  });

  it('shows visitor numbers and switches period in place', async () => {
    const n = { visits: 30, visitors: 20, new: 10, plans: 5 };
    const body = {
      now: n,
      before: { ...n, visitors: 10 },
      active: { day: 1, week: 2, month: 3 },
      sources: { linkedin: 4 },
      devices: { phone: 9 },
      faculties: { soc: 3 },
      pages: { '/plan': 5 },
    };
    const f = vi.fn(async (_url: string) => Response.json(body));
    await update(f, say('/stats@some_bot'));
    expect(parsed(f, 'sendMessage')[0].text).toContain('Visitors: <b>20</b> (+100%)');
    await update(f, tap('d:30'));
    expect(parsed(f, 'editMessageText')[0].text).toContain('Last 30 days');
  });
});

describe('weekly summary', () => {
  const n = { visits: 30, visitors: 20, new: 10, plans: 5 };
  const week = { now: n, before: n, active: { day: 1, week: 2, month: 3 }, sources: {}, devices: {}, faculties: {}, pages: {} };
  const server = (count: number | null) =>
    vi.fn(async (url: string) => {
      if (url.includes('count_rate_limit')) return count === null ? new Response(null, { status: 404 }) : Response.json(count);
      return Response.json(url.includes('visit_stats') ? week : url.includes('/feedback') ? [row] : {});
    });
  const run = (f: Fetch, at: string) => handleSummary(env, f as unknown as typeof fetch, new Date(at));

  it('sends the numbers and the open reports on Monday morning', async () => {
    const f = server(1);
    await run(f, '2026-12-28T09:20:00+08:00');
    expect(parsed(f, 'sendMessage').map((m) => m.text)).toEqual([expect.stringContaining('Visitors: <b>20</b>'), expect.stringContaining('Open reports')]);
  });

  it('sends any time when asked with /summary', async () => {
    const f = server(2);
    await update(f, say('/summary'));
    expect(parsed(f, 'sendMessage').map((m) => m.text)).toEqual([expect.stringContaining('Your week'), expect.stringContaining('Open reports')]);
  });

  it('sends once, and nothing at any other time or when it cannot tell', async () => {
    const again = server(2);
    await run(again, '2026-12-28T09:20:00+08:00');
    const unknown = server(null);
    await run(unknown, '2026-12-28T09:20:00+08:00');
    const later = server(1);
    for (const at of ['2026-12-28T10:00:00+08:00', '2026-12-28T08:59:00+08:00', '2026-12-29T09:20:00+08:00']) await run(later, at);
    expect([again, unknown, later].flatMap((f) => sent(f, 'sendMessage'))).toEqual([]);
    expect(later).not.toHaveBeenCalled();
  });
});

it('warns that a report was lost, but not for every one', async () => {
  const f = vi.fn(async () => new Response(null, { status: 200 }));
  const at = Date.now() + 86_400_000;
  for (const t of [at, at + 60_000, at + 31 * 60_000]) await alertNotSaved(env, f as unknown as typeof fetch, t);
  expect(parsed(f, 'sendMessage')).toHaveLength(2);
});
