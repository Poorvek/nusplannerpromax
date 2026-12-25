import { createHmac } from 'node:crypto';
import { supabaseHeaders } from './feedback.js';

/**
 * Counts shared by every server instance, kept in Supabase. See supabase/rate-limits.sql.
 * Returns the new count, or null when it cannot be had (SQL not run, Supabase unreachable).
 * The caller then relies on its in-memory limit alone, so this can never lock anyone out by itself.
 * Only a keyed hash of the address leaves the server.
 */
export async function countShared(
  { url, key }: { url: string; key: string },
  { route, address = '', seconds, add = 1 }: { route: string; address?: string; seconds: number; add?: 1 | -1 },
  fetchImpl: typeof fetch,
): Promise<number | null> {
  try {
    const res = await fetchImpl(`${url}/rest/v1/rpc/count_rate_limit`, {
      method: 'POST',
      headers: { ...supabaseHeaders(key), 'content-type': 'application/json' },
      body: JSON.stringify({ p_key: `${route}:${createHmac('sha256', key).update(address).digest('hex')}`, p_seconds: seconds, p_add: add }),
      signal: AbortSignal.timeout(2000),
    });
    const count: unknown = res.ok ? await res.json() : null;
    return typeof count === 'number' ? count : null;
  } catch {
    return null;
  }
}
