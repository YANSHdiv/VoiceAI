import type { FeedbackRequest } from '../shared/types.js';
import { generateSessionFeedback } from '../server/services/feedbackGenerator.js';

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => undefined)) as
      | Partial<FeedbackRequest>
      | undefined;
    const history = Array.isArray(body?.history) ? body.history : [];

    const feedback = await generateSessionFeedback(history, body?.memory);
    return Response.json(feedback);
  } catch (err) {
    console.error('Error in /api/feedback:', err);
    return Response.json(
      { error: 'Unable to generate session feedback.' },
      { status: 500 }
    );
  }
}
