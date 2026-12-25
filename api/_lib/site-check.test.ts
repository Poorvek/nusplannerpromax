import { describe, expect, it, vi } from 'vitest';
import { findProblem, message } from '../../scripts/check-site';
import { handleHealth } from './health';

const site = (home: number, health: () => Response) =>
  vi.fn(async (url: string) => (url.endsWith('/api/health') ? health() : new Response('', { status: home }))) as unknown as typeof fetch;

describe('outage check', () => {
  it('tells apart a working site, a broken site and storage that is down', async () => {
    expect(
      await findProblem(
        site(200, () => Response.json({ storage: true })),
        0,
      ),
    ).toBeNull();
    expect(
      await findProblem(
        site(500, () => Response.json({ storage: true })),
        0,
      ),
    ).toContain('site is down');
    expect(
      await findProblem(
        site(200, () => Response.json({ storage: false })),
        0,
      ),
    ).toContain('storage is down');
    expect(
      await findProblem(
        site(200, () => new Response('<html>')),
        0,
      ),
    ).toContain('server functions');
    expect(await findProblem(vi.fn().mockRejectedValue(new TypeError('x')), 0)).toContain('not answering');
  });

  it('ignores a single failed request', async () => {
    let first = true;
    const f = vi.fn(async (url: string) =>
      first ? ((first = false), new Response('', { status: 503 })) : url.endsWith('health') ? Response.json({ storage: true }) : new Response(''),
    );
    expect(await findProblem(f as unknown as typeof fetch, 0)).toBeNull();
  });

  it('speaks only when something changes', () => {
    expect(message('Down.', false)).toBe('🔴 Down.');
    expect(message('Down.', true)).toBeNull();
    expect(message(null, true)).toContain('working again');
    expect(message(null, false)).toBeNull();
  });

  it('always answers a check started by hand', () => {
    expect(message(null, false, true)).toContain('Everything is working');
    expect(message('Down.', true, true)).toBe('🔴 Down.');
  });

  it('reports storage without giving anything else away', async () => {
    const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test' };
    const up = await handleHealth(env, vi.fn(async () => Response.json([{ id: 'private' }])) as unknown as typeof fetch);
    expect(await up.json()).toEqual({ storage: true });
    const down = await handleHealth(env, vi.fn().mockRejectedValue(new TypeError('x')));
    expect(await down.json()).toEqual({ storage: false });
  });
});
