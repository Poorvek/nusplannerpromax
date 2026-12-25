import { handleSummary } from './_lib/telegram.js';

// GET /api/summary, called by Vercel every Monday morning. See "crons" in vercel.json.
export async function GET(): Promise<Response> {
  return handleSummary(process.env);
}
