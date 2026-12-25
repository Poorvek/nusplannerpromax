/**
 * Checks from outside that the site and its feedback storage work, and tells the owners on Telegram when that changes.
 * Run by .github/workflows/site-check.yml. Exits with 1 while something is down, which is how the next run knows.
 */
const SITE = 'https://nusplannerpromax.vercel.app';
const TRIES = 3;

export async function findProblem(fetchImpl: typeof fetch = fetch, waitMs = 20_000): Promise<string | null> {
  let problem: string | null = null;
  // A single failed request is usually a blip.
  for (let i = 0; i < TRIES; i++) {
    if (i) await new Promise((r) => setTimeout(r, waitMs));
    problem = await look(fetchImpl);
    if (!problem) return null;
  }
  return problem;
}

async function look(fetchImpl: typeof fetch): Promise<string | null> {
  const get = (path: string) => fetchImpl(SITE + path, { signal: AbortSignal.timeout(15_000) });
  try {
    const home = await get('/');
    if (!home.ok) return `The site is down (error ${home.status}).`;
    const health = await get('/api/health');
    const body = (health.ok ? await health.json().catch(() => null) : null) as { storage?: boolean } | null;
    if (!body) return 'The site is up, but its server functions are failing.';
    return body.storage ? null : 'Feedback storage is down. Check that the Supabase project is not paused.';
  } catch {
    return 'The site is not answering.';
  }
}

/** What to say, if anything: only when it goes down or comes back, or when someone started the check by hand. */
export function message(problem: string | null, wasDown: boolean, byHand = false): string | null {
  if (problem) return wasDown && !byHand ? null : `🔴 ${problem}`;
  if (wasDown) return '🟢 Everything is working again.';
  return byHand ? '🟢 Everything is working. Outage warnings will arrive here.' : null;
}

if (import.meta.main) {
  const problem = await findProblem();
  const text = message(problem, process.env.PREVIOUS === 'failure', process.env.GITHUB_EVENT_NAME === 'workflow_dispatch');
  console.log(problem ?? 'Everything is working.');
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
  if (text && token && chat) {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (!res?.ok) console.log('The Telegram message could not be sent.');
  }
  process.exitCode = problem ? 1 : 0;
}
