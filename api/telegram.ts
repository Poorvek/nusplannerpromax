import { handleTelegram } from './_lib/telegram.js';

// POST /api/telegram, from the owners' Telegram bot.
export async function POST(request: Request): Promise<Response> {
  return handleTelegram(request, process.env);
}
