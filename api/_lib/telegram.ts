import type { Env, Feedback } from './feedback.js';

const KIND: Record<Feedback['type'], string> = { bug: 'bug report', idea: 'idea', data: 'data problem', other: 'message' };

/**
 * Tells the owners on Telegram that a report came in. Does nothing until the bot is set up in Vercel.
 * Sends its kind, the page and a link to the private inbox, never what the student wrote.
 * The report is already saved by now, so a failure here is ignored.
 */
export async function alertTelegram(f: Feedback, inbox: string, env: Env, fetchImpl: typeof fetch): Promise<void> {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  const chat = env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chat) return;
  // Only a plain path of ours: this field comes from the browser, and Telegram would make a link of an address in it.
  const page = f.context.page && /^\/[a-z/-]*$/.test(f.context.page) ? ` on ${f.context.page}` : '';
  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: `New ${KIND[f.type]}${page}\n${inbox}`, link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(3000),
    });
    // The status only: the address holds the bot's token.
    if (!res.ok) console.error(`Telegram alert failed (${res.status})`);
  } catch {
    console.error('Telegram alert failed');
  }
}
