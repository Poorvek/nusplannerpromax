import { handleSync } from './_lib/sync.js';

// POST /api/sync, from devices with sync turned on. Stores data only their code can open.
export async function POST(request: Request): Promise<Response> {
  return handleSync(request, process.env);
}
