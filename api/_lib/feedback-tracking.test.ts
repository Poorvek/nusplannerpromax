import { describe, expect, it, vi } from 'vitest';
import { handleFeedback } from './feedback';
import { handleFeedbackTracking } from './feedback-tracking';
import { handleInbox } from './inbox';
import { trackingHash } from './tracking-token';
import { feedbackTestStorage } from './testing/feedback-storage';

const SITE = 'https://planner.test';
const env = { SUPABASE_URL: 'https://storage.test', SUPABASE_SECRET_KEY: 'sb_secret_local_test', FEEDBACK_INBOX_PASSWORD: 'local-test-password' };
const yes = () => true;
const post = (path: string, body: unknown, cookie = '') =>
  new Request(`${SITE}${path}`, { method: 'POST', headers: { origin: SITE, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
async function setup() {
  const db = feedbackTestStorage();
  const sent = await handleFeedback(
    post('/api/feedback', {
      type: 'bug',
      message: 'Private student message',
      context: { degree: 'secret-degree', tracking_hash: 'forged', resolution_note: 'forged' },
      plan: 'private_plan',
    }),
    env,
    db.fetcher,
    yes,
  );
  const receipt = (await sent.json()) as { trackingToken: string };
  const signIn = await handleInbox(post('/api/inbox', { action: 'sign-in', password: env.FEEDBACK_INBOX_PASSWORD }), env, db.fetcher, yes);
  const cookie = signIn.headers.get('set-cookie')!.split(';')[0]!;
  return { ...db, token: receipt.trackingToken, cookie, id: [...db.rows.keys()][0]! };
}

describe('private feedback tracking', () => {
  it('issues different private tokens without email and stores only their hashes', async () => {
    const db = feedbackTestStorage();
    const tokens = [];
    for (let i = 0; i < 2; i++) {
      const sent = await handleFeedback(post('/api/feedback', { type: 'bug', message: 'Anonymous' }), env, db.fetcher, yes);
      expect(sent.status).toBe(201);
      expect(sent.headers.get('cache-control')).toBe('no-store');
      const { trackingToken } = (await sent.json()) as { trackingToken: string };
      tokens.push(trackingToken);
      expect(trackingToken).toMatch(/^[a-f0-9]{64}$/);
      expect(JSON.stringify([...db.rows.values()])).not.toContain(trackingToken);
      expect([...db.rows.values()].at(-1)?.context.tracking_hash).toBe(trackingHash(trackingToken));
    }
    expect(new Set(tokens).size).toBe(2);
  });

  it('supports status and note changes, reopening, and clearing the note while keeping attachments private', async () => {
    const db = await setup();
    const read = () => handleFeedbackTracking(post('/api/feedback-status', { token: db.token }), env, db.fetcher, yes);
    expect(await (await read()).json()).toMatchObject({ status: 'new', resolutionNote: '' });
    const update = await handleInbox(
      post('/api/inbox', { action: 'resolution', id: db.id, note: 'Fixed in the latest release.', revision: null }, db.cookie),
      env,
      db.fetcher,
      yes,
    );
    expect(update.status).toBe(200);
    const saved = (await update.json()) as { revision: string };
    expect(db.rows.get(db.id)?.context.degree).toBe('secret-degree');
    expect(db.rows.get(db.id)?.context.tracking_hash).toBe(trackingHash(db.token));
    await handleInbox(post('/api/inbox', { action: 'status', id: db.id, status: 'done' }, db.cookie), env, db.fetcher, yes);
    const response = await read();
    expect(response.headers.get('cache-control')).toBe('no-store');
    const result = await response.json();
    expect(result).toEqual({ status: 'done', submittedAt: expect.any(String), resolutionNote: 'Fixed in the latest release.' });
    expect(JSON.stringify(result)).not.toMatch(/private_plan|secret-degree|Private student|tracking_hash|email|screenshot/);
    await handleInbox(post('/api/inbox', { action: 'status', id: db.id, status: 'seen' }, db.cookie), env, db.fetcher, yes);
    await handleInbox(post('/api/inbox', { action: 'resolution', id: db.id, note: '', revision: saved.revision }, db.cookie), env, db.fetcher, yes);
    expect(await (await read()).json()).toMatchObject({ status: 'seen', resolutionNote: '' });
    const list = await handleInbox(new Request(`${SITE}/api/inbox`, { headers: { cookie: db.cookie } }), env, db.fetcher, yes);
    expect(await list.text()).not.toContain(trackingHash(db.token));
  });

  it('refuses note edits without admin authentication and protects against stale saves', async () => {
    const db = await setup();
    const edit = (note: string, revision: string | null, cookie = db.cookie) =>
      handleInbox(post('/api/inbox', { action: 'resolution', id: db.id, note, revision }, cookie), env, db.fetcher, yes);
    expect((await edit('Unauthorized', null, '')).status).toBe(401);
    expect((await edit('First admin', null)).status).toBe(200);
    expect((await edit('Stale second admin', null)).status).toBe(409);
    expect(db.rows.get(db.id)?.context.resolution_note).toBe('First admin');
    expect((await edit('x'.repeat(2001), null)).status).toBe(400);
  });

  it('rejects one of two concurrent note saves instead of silently overwriting it', async () => {
    const db = await setup();
    const save = (note: string) => handleInbox(post('/api/inbox', { action: 'resolution', id: db.id, note, revision: null }, db.cookie), env, db.fetcher, yes);
    const results = await Promise.all([save('First'), save('Second')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(['First', 'Second']).toContain(db.rows.get(db.id)?.context.resolution_note);
    expect(db.rows.get(db.id)?.context.tracking_hash).toBe(trackingHash(db.token));
  });

  it('keeps Telegram notifications working without including tracking credentials', async () => {
    const db = feedbackTestStorage();
    const messages: string[] = [];
    const fetcher: typeof fetch = async (input, init) => {
      if (String(input).startsWith('https://api.telegram.org/')) {
        messages.push(String(init?.body));
        return Response.json({ ok: true });
      }
      return db.fetcher(input, init);
    };
    const res = await handleFeedback(
      post('/api/feedback', { type: 'bug', message: 'Telegram regression test' }),
      { ...env, TELEGRAM_BOT_TOKEN: '1:fixture', TELEGRAM_CHAT_ID: '42' },
      fetcher,
      yes,
    );
    expect(res.status).toBe(201);
    const { trackingToken } = (await res.json()) as { trackingToken: string };
    expect(trackingToken).toMatch(/^[a-f0-9]{64}$/);
    expect(messages.some((m) => m.includes('Telegram regression test'))).toBe(true);
    expect(messages.join('')).not.toContain(trackingToken);
    expect(messages.join('')).not.toContain(trackingHash(trackingToken));
  });

  it('honours the shared rate limit before reading feedback rows', async () => {
    const calls: string[] = [];
    const fetcher: typeof fetch = async (input) => {
      calls.push(String(input));
      return Response.json(61);
    };
    const res = await handleFeedbackTracking(post('/api/feedback-status', { token: 'c'.repeat(64) }), env, fetcher, yes);
    expect(res.status).toBe(429);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('/rpc/count_rate_limit');
  });

  it('rejects missing, guessed, altered and report-ID tokens without returning other reports', async () => {
    const db = await setup();
    for (const token of ['', 'a'.repeat(64), db.id, db.token.slice(0, -1), `${db.token}0`, 'x&select=*']) {
      const res = await handleFeedbackTracking(post('/api/feedback-status', { token }), env, db.fetcher, yes);
      expect(res.status).toBe(404);
      expect(await res.text()).not.toContain('Private student');
    }
    const request = post('/api/feedback-status', { token: db.token });
    expect((await handleFeedbackTracking(request, env, db.fetcher, () => false)).status).toBe(429);
    const foreign = new Request(`${SITE}/api/feedback-status`, { method: 'POST', headers: { origin: 'https://elsewhere.test' }, body: JSON.stringify({ token: db.token }) });
    expect((await handleFeedbackTracking(foreign, env, db.fetcher, yes)).status).toBe(403);
    expect((await handleFeedbackTracking(new Request(`${SITE}/api/feedback-status`), env, db.fetcher, yes)).status).toBe(405);
  });

  it('does not trust unexpected columns or leak storage errors', async () => {
    const token = 'b'.repeat(64);
    const request = () => post('/api/feedback-status', { token });
    const fetcher = vi.fn(async () =>
      Response.json([{ status: 'done', created_at: '2026-12-25', resolution_note: 'Done', email: 'private@example.test', context: { tracking_hash: 'secret' } }]),
    );
    expect(await (await handleFeedbackTracking(request(), env, fetcher, yes)).json()).toEqual({ status: 'done', submittedAt: '2026-12-25', resolutionNote: 'Done' });
    expect(fetcher.mock.calls[0]).toBeDefined();
    const broken = vi.fn().mockRejectedValue(new Error('secret-key-and-private-host'));
    const res = await handleFeedbackTracking(request(), env, broken, yes);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('secret-key');
    expect((await handleFeedbackTracking(request(), {}, fetcher, yes)).status).toBe(503);
  });
});
