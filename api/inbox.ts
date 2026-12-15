import { handleInbox } from './_lib/inbox.js';

// /api/inbox, from the private feedback inbox at /inbox.
export async function GET(request: Request): Promise<Response> {
  return handleInbox(request, process.env);
}

export async function POST(request: Request): Promise<Response> {
  return handleInbox(request, process.env);
}
