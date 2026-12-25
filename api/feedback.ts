import { waitUntil } from '@vercel/functions';
import { handleFeedback } from './_lib/feedback.js';

// POST /api/feedback, from the feedback sheet in the app.
export async function POST(request: Request): Promise<Response> {
  return handleFeedback(request, process.env, undefined, undefined, waitUntil);
}
