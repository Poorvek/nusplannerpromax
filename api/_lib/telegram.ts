/**
 * The owners' Telegram bot: a card for each new report, with buttons to act on it, and commands for reports and visits.
 * It answers one chat only, and does nothing until TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set in Vercel.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { BUCKET, json, supabaseHeaders, type Env } from './feedback.js';
import { countShared } from './rate-limit.js';
import { requestStorage, storageRows } from './storage.js';

const SITE = 'https://nusplannerpromax.vercel.app';
const COLUMNS = 'id,created_at,type,message,email,context,screenshot_path,status';
const COMMANDS = [
  { command: 'reports', description: 'Reports still open' },
  { command: 'stats', description: 'Visitors and plans made' },
  { command: 'summary', description: 'The Monday summary, now' },
  { command: 'help', description: 'What this bot does' },
];
const KIND: Record<string, [icon: string, name: string]> = { bug: ['🐞', 'Bug'], idea: ['💡', 'Idea'], data: ['📚', 'Data is wrong'], other: ['💬', 'Message'] };
const STATUS: Record<string, string> = { new: '🆕 New', seen: '👀 Seen', done: '✅ Done' };
const PAGES: Record<string, string> = {
  '/': 'Home',
  '/plan': 'Plan',
  '/requirements': 'Degree',
  '/exchange': 'Exchange',
  '/explore': 'Explore',
  '/settings': 'Settings',
  '/compare': 'Compare plans',
  '/timeline': 'Timeline',
};
/** Telegram takes 4096 characters a message. This leaves room for the rest of the card. */
const MAX_MESSAGE = 3000;
const LISTED = 8;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export interface Report {
  id: string;
  created_at: string;
  type: string;
  message: string;
  email: string | null;
  context: Record<string, string | undefined>;
  screenshot_path: string | null;
  status: string;
}
type Button = { text: string; callback_data: string } | { text: string; url: string };
type Content = { text: string; buttons: Button[][] };
type Bot = { token: string; chat: string; url: string; key: string };

function botFrom(env: Env): Bot | null {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  const chat = env.TELEGRAM_CHAT_ID?.trim();
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY;
  return token && chat && url && key ? { token, chat, url, key } : null;
}

/** Proves a request to /api/telegram comes from Telegram. Worked out from the keys, so there is nothing more to set up. */
const webhookSecret = (bot: Bot) => createHmac('sha256', bot.key).update(`telegram\n${bot.token}`).digest('hex');
const digest = (s: string) => createHash('sha256').update(s).digest();

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function call(bot: Bot, method: string, body: object, fetchImpl: typeof fetch): Promise<boolean> {
  try {
    const form = body instanceof FormData;
    const res = await fetchImpl(`https://api.telegram.org/bot${bot.token}/${method}`, {
      method: 'POST',
      headers: form ? {} : { 'content-type': 'application/json' },
      body: form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(form ? 10_000 : 3000),
    });
    // Never the address: it holds the bot's token.
    if (!res.ok) console.error(`Telegram ${method} failed (${res.status})`);
    return res.ok;
  } catch {
    console.error(`Telegram ${method} failed`);
    return false;
  }
}

const content = ({ text, buttons }: Content) => ({ text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: buttons } });

/** The degree's name for the id a report carries. The id itself if the list cannot be read. */
async function degreeName(id: string | undefined): Promise<string> {
  if (!id || id === 'none') return '';
  if (id === 'custom') return 'Custom degree';
  try {
    const { default: catalogue } = await import('../../config/catalogue.json', { with: { type: 'json' } });
    const degrees = catalogue.faculties.flatMap((f) => f.degrees as { id: string; name: string }[]);
    return degrees.find((d) => d.id === id)?.name ?? id;
  } catch {
    return id;
  }
}

async function card(r: Report): Promise<Content> {
  const [icon, kind] = KIND[r.type] ?? KIND.other!;
  const c = r.context;
  const time = new Date(r.created_at).toLocaleString('en-SG', { timeZone: 'Asia/Singapore', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const page = c.page ? (PAGES[c.page] ?? c.page) : '';
  const facts = [
    ['Page', page],
    ['Degree', await degreeName(c.degree)],
    ['Intake', c.intake],
    ['Device', [c.browser, c.screen].filter(Boolean).join(', ')],
    ['Version', c.version?.slice(0, 7)],
    ['Reply to', r.email],
  ].filter(([, value]) => value);
  const message = r.message.length > MAX_MESSAGE ? `${r.message.slice(0, MAX_MESSAGE)}… (rest in the inbox)` : r.message;
  const move = (status: string, text: string): Button => ({ text, callback_data: `s:${status}:${r.id}` });
  return {
    text: [
      `${icon} <b>${kind}</b> · ${time}`,
      `<blockquote expandable>${escape(message)}</blockquote>`,
      ...facts.map(([label, value]) => `${label}: <b>${escape(value!)}</b>`),
      '',
      STATUS[r.status] ?? r.status,
    ].join('\n'),
    buttons: [
      r.status === 'done' ? [move('seen', '↩️ Undo done')] : [...(r.status === 'new' ? [move('seen', '👀 Seen')] : []), move('done', '✅ Mark done')],
      [{ text: '📥 Inbox', url: `${SITE}/inbox` }],
    ],
  };
}

/** Sent as a picture. Telegram refuses some, such as very long ones, and those go as a file. */
async function sendScreenshot(bot: Bot, file: Blob, name: string, fetchImpl: typeof fetch): Promise<void> {
  const send = (method: string, field: string) => {
    const form = new FormData();
    form.set('chat_id', bot.chat);
    form.set(field, file, name);
    return call(bot, method, form, fetchImpl);
  };
  if (!(await send('sendPhoto', 'photo'))) await send('sendDocument', 'document');
}

/** Sends the card for a report that was just saved, then its screenshot. Failures are ignored: the report is safe already. */
export async function alertTelegram(report: Report, screenshot: Blob | null, env: Env, fetchImpl: typeof fetch): Promise<void> {
  const bot = botFrom(env);
  if (!bot) return;
  await Promise.all([
    call(bot, 'sendMessage', { chat_id: bot.chat, ...content(await card(report)) }, fetchImpl),
    // Repeating these is harmless, and it means the buttons work without a setup step.
    call(bot, 'setWebhook', { url: `${SITE}/api/telegram`, secret_token: webhookSecret(bot), allowed_updates: ['message', 'callback_query'] }, fetchImpl),
    call(bot, 'setMyCommands', { commands: COMMANDS }, fetchImpl),
  ]);
  if (screenshot && report.screenshot_path) await sendScreenshot(bot, screenshot, report.screenshot_path, fetchImpl);
}

const db = (bot: Bot, path: string, init: RequestInit, fetchImpl: typeof fetch) =>
  requestStorage(`${bot.url}/rest/v1/${path}`, { ...init, headers: { ...supabaseHeaders(bot.key), ...init.headers } }, fetchImpl);

async function reports(bot: Bot, query: string, fetchImpl: typeof fetch): Promise<Report[]> {
  const res = await db(bot, `feedback?select=${COLUMNS}&${query}`, {}, fetchImpl);
  if (!res.ok) throw new Error('Could not load the reports.');
  return (await storageRows(res)) as unknown as Report[];
}

async function openReports(bot: Bot, fetchImpl: typeof fetch): Promise<Content> {
  const rows = await reports(bot, `status=neq.done&order=created_at.desc&limit=${LISTED + 1}`, fetchImpl);
  if (!rows.length) return { text: '🎉 No open reports.', buttons: [] };
  const shown = rows.slice(0, LISTED);
  return {
    text: `<b>Open reports</b>\n${rows.length > LISTED ? `The latest ${LISTED}. The rest are in the inbox.` : 'Tap one to open it.'}`,
    buttons: [
      ...shown.map((r) => [{ text: `${(KIND[r.type] ?? KIND.other!)[0]} ${r.message.replace(/\s+/g, ' ').slice(0, 48)}`, callback_data: `o:${r.id}` }]),
      [{ text: '📥 Inbox', url: `${SITE}/inbox` }],
    ],
  };
}

type Counts = Record<string, number>;
interface Stats {
  now: { visits: number; visitors: number; new: number; plans: number };
  before: { visits: number; visitors: number; new: number; plans: number };
  active: { day: number; week: number; month: number };
  sources: Counts;
  devices: Counts;
  faculties: Counts;
  pages: Counts;
}

async function stats(bot: Bot, days: number, fetchImpl: typeof fetch): Promise<Content> {
  const res = await db(bot, `rpc/visit_stats?p_days=${days}`, {}, fetchImpl);
  if (!res.ok) throw new Error('Could not load the visitor numbers.');
  const s = (await res.json()) as Stats;
  const line = (label: string, key: keyof Stats['now']) => {
    const change = s.before[key] ? Math.round(((s.now[key] - s.before[key]) / s.before[key]) * 100) : null;
    return `${label}: <b>${s.now[key]}</b>${change === null ? '' : ` (${change > 0 ? '+' : ''}${change}%)`}`;
  };
  const top = (label: string, counts: Counts, name = (k: string) => k) => {
    const best = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    return best.length ? [`${label}: ${best.map(([k, n]) => `${escape(name(k))} ${n}`).join(', ')}`] : [];
  };
  return {
    text: [
      `📊 <b>Last ${days} days</b>`,
      line('Visitors', 'visitors'),
      line('New visitors', 'new'),
      line('Visits', 'visits'),
      line('Plans made', 'plans'),
      '',
      `Active with a plan: <b>${s.active.day}</b> today, <b>${s.active.week}</b> this week, <b>${s.active.month}</b> this month`,
      '',
      ...top('Faculties', s.faculties, (k) => (k === 'other' ? 'Other' : k.toUpperCase())),
      ...top('Pages', s.pages, (k) => PAGES[k] ?? k),
      ...top('Came from', s.sources),
      ...top('Devices', s.devices),
    ].join('\n'),
    buttons: [[7, 30, 90].map((d) => ({ text: d === days ? `• ${d} days` : `${d} days`, callback_data: `d:${d}` }))],
  };
}

const HELP: Content = {
  text: ['You get a card here for each new report.', '', '/reports: reports still open', '/stats: visitors and plans made', '/summary: the Monday summary, now'].join('\n'),
  buttons: [],
};

async function storedScreenshot(bot: Bot, path: string, fetchImpl: typeof fetch): Promise<Blob | null> {
  const res = await requestStorage(`${bot.url}/storage/v1/object/authenticated/${BUCKET}/${path}`, { headers: supabaseHeaders(bot.key) }, fetchImpl);
  return res.ok ? res.blob() : null;
}

/** Monday 9 to 10am in Singapore, when vercel.json calls /api/summary. */
const summaryHour = (now: Date) => now.getUTCDay() === 1 && now.getUTCHours() === 1;

/**
 * /api/summary: the week's visitors and open reports, once a week.
 * Anyone can open the address, so it only sends in its own hour, and only the first time. Nothing it knows goes in the reply.
 */
export async function handleSummary(env: Env, fetchImpl: typeof fetch = fetch, now = new Date()): Promise<Response> {
  const bot = botFrom(env);
  if (!bot || !summaryHour(now)) return json(200, { ok: true });
  // Without a shared count there is no telling whether it was sent already, so storage is down or not set up.
  if ((await countShared(bot, { route: 'summary', seconds: 7200 }, fetchImpl)) !== 1) return json(200, { ok: true });
  await sendSummary(bot, fetchImpl);
  return json(200, { ok: true });
}

async function sendSummary(bot: Bot, fetchImpl: typeof fetch): Promise<void> {
  try {
    const [week, open] = await Promise.all([stats(bot, 7, fetchImpl), openReports(bot, fetchImpl)]);
    await call(bot, 'sendMessage', { chat_id: bot.chat, ...content({ ...week, text: `<b>Your week on PlannerProMax</b>\n\n${week.text}` }) }, fetchImpl);
    await call(bot, 'sendMessage', { chat_id: bot.chat, ...content(open) }, fetchImpl);
  } catch {
    await call(bot, 'sendMessage', { chat_id: bot.chat, text: 'The weekly summary could not be loaded. Try /stats.' }, fetchImpl);
  }
}

/** Tells the owners that a student's report was lost, at most once every 30 minutes for each server instance. */
let lastFailure = 0;
export async function alertNotSaved(env: Env, fetchImpl: typeof fetch, now = Date.now()): Promise<void> {
  const bot = botFrom(env);
  if (!bot || now - lastFailure < 30 * 60_000) return;
  lastFailure = now;
  await call(
    bot,
    'sendMessage',
    { chat_id: bot.chat, text: '⚠️ A report could not be saved.\nFeedback storage may be down. Check that the Supabase project is not paused.' },
    fetchImpl,
  );
}

interface Update {
  message?: { chat?: { id?: number }; text?: string };
  callback_query?: { id: string; data?: string; message?: { message_id: number; chat?: { id?: number } } };
}

/** /api/telegram: commands and button taps, passed on by Telegram. */
export async function handleTelegram(request: Request, env: Env, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const bot = botFrom(env);
  if (!bot) return json(503, { error: 'Not set up.' });
  const given = request.headers.get('x-telegram-bot-api-secret-token') ?? '';
  if (request.method !== 'POST' || !timingSafeEqual(digest(given), digest(webhookSecret(bot)))) return json(401, { error: 'Not allowed.' });

  const update = (await request.json().catch(() => null)) as Update | null;
  const tap = update?.callback_query;
  const chat = (tap?.message ?? update?.message)?.chat?.id;
  // Always answered with 200: Telegram sends anything else again. Other people's chats get no reply.
  const ok = () => json(200, { ok: true });
  if (chat === undefined || String(chat) !== bot.chat) return ok();

  const send = (c: Content) => call(bot, 'sendMessage', { chat_id: bot.chat, ...content(c) }, fetchImpl);
  if (!tap) {
    const command = /^\/([a-z]+)(@\w+)?(\s|$)/.exec(update?.message?.text ?? '')?.[1];
    if (!command) return ok();
    if (command === 'summary') {
      await sendSummary(bot, fetchImpl);
      return ok();
    }
    try {
      await send(command === 'reports' ? await openReports(bot, fetchImpl) : command === 'stats' ? await stats(bot, 7, fetchImpl) : HELP);
    } catch {
      await send({ text: 'Could not load that. Try again in a minute.', buttons: [] });
    }
    return ok();
  }

  const edit = (c: Content) => call(bot, 'editMessageText', { chat_id: bot.chat, message_id: tap.message!.message_id, ...content(c) }, fetchImpl);
  let note = '';
  try {
    const [action, ...rest] = (tap.data ?? '').split(':');
    const id = rest.at(-1)!;
    const value = rest[0];
    if (action !== 'd' && !UUID.test(id)) throw new Error('Unknown button.');
    if (action === 'd' && ['7', '30', '90'].includes(id)) await edit(await stats(bot, Number(id), fetchImpl));
    else if (action === 'o') {
      const [report] = await reports(bot, `id=eq.${id}`, fetchImpl);
      if (report) {
        await send(await card(report));
        const file = report.screenshot_path && (await storedScreenshot(bot, report.screenshot_path, fetchImpl));
        if (file) await sendScreenshot(bot, file, report.screenshot_path!, fetchImpl);
      } else note = 'That report is gone.';
    } else if (action === 's' && (value === 'seen' || value === 'done')) {
      const res = await db(
        bot,
        `feedback?id=eq.${id}&select=${COLUMNS}`,
        { method: 'PATCH', headers: { 'content-type': 'application/json', prefer: 'return=representation' }, body: JSON.stringify({ status: value }) },
        fetchImpl,
      );
      const [report] = res.ok ? ((await storageRows(res)) as unknown as Report[]) : [];
      if (report) {
        await edit(await card(report));
        note = value === 'done' ? 'Marked done.' : 'Marked seen.';
      } else note = 'Could not save that.';
    }
  } catch {
    note = 'Something went wrong. Try again.';
  }
  // Stops the button's spinner.
  await call(bot, 'answerCallbackQuery', { callback_query_id: tap.id, text: note }, fetchImpl);
  return ok();
}
