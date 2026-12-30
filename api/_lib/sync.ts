import { createHash } from 'node:crypto';
import { json, rateLimiter, supabaseHeaders, type Env } from './feedback.js';
import { countShared } from './rate-limit.js';
import { requestStorage, storageRows } from './storage.js';

/**
 * Storage for "Sync devices". Devices encrypt before sending, so the server only ever holds data it cannot read.
 * The id is derived from the student's code and works like a password: it is sent in the body, and only its hash is stored.
 * See supabase/sync.sql for the table.
 */
export const SYNC_DATA_MAX = 400_000;
const ID = /^[0-9a-f]{64}$/;
const DATA = /^[A-Za-z0-9+/]+={0,2}$/;
/** New codes per address each hour, across all server instances. Generous: a whole campus can share one. */
const CREATES_HOURLY = 60;
/** Data not saved for this long is deleted. Devices keep their plans. */
const KEEP_MS = 365 * 86_400_000;
const allow = rateLimiter(600, 60_000);

const FAILED = 'Could not reach sync. Please try again.';

export async function handleSync(request: Request, env: Env, fetchImpl: typeof fetch = fetch, limit = allow): Promise<Response> {
  let res: Response;
  try {
    res = await respond(request, env, fetchImpl, limit);
  } catch {
    res = json(502, { error: FAILED });
  }
  res.headers.set('cache-control', 'no-store');
  return res;
}

async function respond(request: Request, env: Env, fetchImpl: typeof fetch, limit: (key: string) => boolean): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Use POST.' });
  const origin = request.headers.get('origin');
  if (origin && (origin === 'null' || new URL(origin).host !== new URL(request.url).host)) return json(403, { error: 'Not allowed.' });
  if (Number(request.headers.get('content-length') ?? 0) > SYNC_DATA_MAX + 1000) return json(413, { error: 'Too much to sync.' });
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!limit(ip)) return json(429, { error: 'Too many tries. Please wait a minute.' });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (typeof body?.id !== 'string' || !ID.test(body.id)) return json(400, { error: 'Bad request.' });
  const { action, data, revision } = body;
  if (action === 'create' || action === 'save') {
    if (typeof data !== 'string' || !DATA.test(data)) return json(400, { error: 'Bad request.' });
    if (data.length > SYNC_DATA_MAX) return json(413, { error: 'Too much to sync.' });
  }

  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY;
  if (!url || !key) return json(503, { error: 'Sync is not available right now.' });
  const id = createHash('sha256').update(body.id).digest('hex');
  const table = `${url}/rest/v1/synced_plans`;
  const headers = { ...supabaseHeaders(key), 'content-type': 'application/json' };

  if (action === 'read') {
    const res = await requestStorage(`${table}?id=eq.${id}&select=revision,data`, { headers }, fetchImpl);
    if (!res.ok) return json(502, { error: FAILED });
    const [row] = await storageRows(res);
    // Said outright, so a device never takes some other 404 to mean its data was deleted.
    if (!row) return json(404, { missing: true });
    return json(200, row.revision === revision ? { unchanged: true } : { revision: row.revision, data: row.data });
  }

  if (action === 'create') {
    const count = await countShared({ url, key }, { route: 'sync-create', address: ip, seconds: 3600 }, fetchImpl);
    if (count !== null && count > CREATES_HOURLY) return json(429, { error: 'Too many new codes. Please try again later.' });
    const res = await requestStorage(table, { method: 'POST', headers, body: JSON.stringify({ id, data }) }, fetchImpl);
    if (!res.ok) return json(502, { error: FAILED });
    // Each new code also clears out abandoned ones. If that fails, the next new code tries again.
    const old = encodeURIComponent(new Date(Date.now() - KEEP_MS).toISOString());
    await requestStorage(`${table}?updated_at=lt.${old}`, { method: 'DELETE', headers }, fetchImpl).catch(() => undefined);
    return json(201, { revision: 1 });
  }

  if (action === 'save') {
    if (!Number.isInteger(revision) || (revision as number) < 1) return json(400, { error: 'Bad request.' });
    const next = (revision as number) + 1;
    // Matches only the version this device last saw, so a save can never silently replace another device's.
    const res = await requestStorage(
      `${table}?id=eq.${id}&revision=eq.${revision as number}&select=revision`,
      { method: 'PATCH', headers: { ...headers, prefer: 'return=representation' }, body: JSON.stringify({ data, revision: next, updated_at: new Date().toISOString() }) },
      fetchImpl,
    );
    if (!res.ok) return json(502, { error: FAILED });
    return (await storageRows(res)).length ? json(200, { revision: next }) : json(409, { conflict: true });
  }

  if (action === 'delete') {
    const res = await requestStorage(`${table}?id=eq.${id}`, { method: 'DELETE', headers }, fetchImpl);
    return res.ok ? json(200, { deleted: true }) : json(502, { error: FAILED });
  }
  return json(400, { error: 'Bad request.' });
}
