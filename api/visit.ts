import { handleVisit } from './_lib/visit.js';

// POST /api/visit, from the app as pages open. Counts anonymous visits.
export async function POST(request: Request): Promise<Response> {
  return handleVisit(request, process.env);
}
