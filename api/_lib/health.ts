import { json, supabaseHeaders, type Env } from './feedback.js';
import { requestStorage } from './storage.js';

/** Whether feedback storage answers. Says nothing else, and is kept for a minute so opening it often costs nothing. */
export async function handleHealth(env: Env, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY;
  const storage =
    Boolean(url && key) &&
    (await requestStorage(`${url}/rest/v1/feedback?select=id&limit=1`, { headers: supabaseHeaders(key!) }, fetchImpl).then(
      (res) => res.ok,
      () => false,
    ));
  // Always 200: a reply means the site works. The CDN would not keep an error.
  const res = json(200, { storage });
  res.headers.set('cache-control', 'public, s-maxage=60');
  return res;
}
