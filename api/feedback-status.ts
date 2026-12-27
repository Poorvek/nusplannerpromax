import { handleFeedbackTracking } from './_lib/feedback-tracking.js';

export async function POST(request: Request): Promise<Response> {
  return handleFeedbackTracking(request, process.env);
}
