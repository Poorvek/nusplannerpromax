import { describe, expect, it, vi } from 'vitest';
import { handleSync, SYNC_DATA_MAX } from './sync';
import { syncTestStorage } from './testing/sync-storage';

const SITE = 'https://planner.test';
const env = { SUPABASE_URL: 'https://storage.test', SUPABASE_SECRET_KEY: 'sb_secret_local_test' };
const id = 'a'.repeat(64);
const yes = () => true;
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${SITE}/api/sync`, { method: 'POST', headers: { origin: SITE, ...headers }, body: JSON.stringify(body) });

function setup() {
  const store = syncTestStorage();
  const send = async (body: unknown) => {
    const res = await handleSync(post(body), env, store.fetcher, yes);
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  return { ...store, send };
}

describe('handleSync', () => {
  it('creates, reads, saves and deletes', async () => {
    const { send, rows } = setup();
    expect(await send({ action: 'read', id })).toEqual({ status: 404, body: { missing: true } });
    expect(await send({ action: 'create', id, data: 'AAAA' })).toEqual({ status: 201, body: { revision: 1 } });
    // Only a hash of the id is kept, so the stored rows cannot be used to read or change anything.
    expect([...rows.keys()]).not.toContain(id);
    expect(await send({ action: 'read', id, revision: 0 })).toEqual({ status: 200, body: { revision: 1, data: 'AAAA' } });
    expect(await send({ action: 'read', id, revision: 1 })).toEqual({ status: 200, body: { unchanged: true } });
    expect(await send({ action: 'save', id, revision: 1, data: 'BBBB' })).toEqual({ status: 200, body: { revision: 2 } });
    expect(await send({ action: 'delete', id })).toEqual({ status: 200, body: { deleted: true } });
    expect(rows.size).toBe(0);
  });

  it('refuses a save made from an old version, and one after deletion', async () => {
    const { send, rows } = setup();
    await send({ action: 'create', id, data: 'AAAA' });
    await send({ action: 'save', id, revision: 1, data: 'BBBB' });
    expect((await send({ action: 'save', id, revision: 1, data: 'CCCC' })).status).toBe(409);
    expect([...rows.values()][0]!.data).toBe('BBBB');
    await send({ action: 'delete', id });
    expect((await send({ action: 'save', id, revision: 2, data: 'CCCC' })).status).toBe(409);
    expect(rows.size).toBe(0);
  });

  it('clears out data not saved for a year when a new code is made, and works if that fails', async () => {
    const { send, rows, fetcher } = setup();
    await send({ action: 'create', id, data: 'AAAA' });
    await send({ action: 'create', id: 'b'.repeat(64), data: 'BBBB' });
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    const [first, second] = [...rows.values()];
    first!.updated_at = ago(366);
    second!.updated_at = ago(364);
    await send({ action: 'create', id: 'c'.repeat(64), data: 'CCCC' });
    expect([...rows.values()].map((r) => r.data)).toEqual(['BBBB', 'CCCC']);

    const failing: typeof fetch = async (input, init) => {
      if (init?.method === 'DELETE') throw new Error('down');
      return fetcher(input, init);
    };
    expect((await handleSync(post({ action: 'create', id: 'd'.repeat(64), data: 'DDDD' }), env, failing, yes)).status).toBe(201);
  });

  it('refuses bad ids, bad data, other sites, floods and too much data', async () => {
    const f = vi.fn();
    const status = async (req: Request, limit = yes) => (await handleSync(req, env, f, limit)).status;
    expect(await status(post({ action: 'read', id: 'x&select=*' }))).toBe(400);
    expect(await status(post({ action: 'create', id, data: '<script>' }))).toBe(400);
    expect(await status(post({ action: 'save', id, data: 'AAAA', revision: '1&x' }))).toBe(400);
    expect(await status(post({ action: 'create', id, data: 'A'.repeat(SYNC_DATA_MAX + 1) }))).toBe(413);
    expect(await status(post({ action: 'read', id }, { origin: 'https://evil.example' }))).toBe(403);
    expect(await status(post({ action: 'read', id }), () => false)).toBe(429);
    expect(await status(post({ action: 'drop', id }))).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });

  it('limits new codes, and keeps storage details out of errors', async () => {
    expect((await handleSync(post({ action: 'create', id, data: 'AAAA' }), env, async () => Response.json(61), yes)).status).toBe(429);
    const res = await handleSync(post({ action: 'read', id }), env, vi.fn().mockRejectedValue(new Error('secret-host')), yes);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('secret-host');
    expect((await handleSync(post({ action: 'read', id }), {}, vi.fn(), yes)).status).toBe(503);
  });
});
