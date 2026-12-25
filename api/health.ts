import { handleHealth } from './_lib/health.js';

// GET /api/health, for the outage check in .github/workflows/site-check.yml.
export async function GET(): Promise<Response> {
  return handleHealth(process.env);
}
