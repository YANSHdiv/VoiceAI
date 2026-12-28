import type { ChatRequest } from '../shared/types.js';
import { handleMargaretTurn } from '../server/services/margaretAgent.js';

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => undefined)) as
      | Partial<ChatRequest>
      | undefined;
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (!message) {
      return Response.json({ error: 'Message cannot be empty.' }, { status: 400 });
    }

    const history = Array.isArray(body?.history) ? body.history : [];
    const result = await handleMargaretTurn(message, history, body?.memory);
    return Response.json(result);
  } catch (err) {
    console.error('Error in /api/chat:', err);
    return Response.json(
      { error: 'Unable to process conversation turn.' },
      { status: 500 }
    );
  }
}
