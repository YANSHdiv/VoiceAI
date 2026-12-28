import {
  DISTRESS_PAUSE_MESSAGE,
  MARGARET_OPENING_LINE,
} from '../server/prompts/margaretPrompt.js';
import {
  createInitialMemory,
  hasGeminiKeyConfigured,
} from '../server/services/margaretAgent.js';

export async function GET(): Promise<Response> {
  const geminiConfigured = hasGeminiKeyConfigured();
  return Response.json({
    ok: true,
    mode: geminiConfigured ? 'gemini' : 'fallback',
    geminiConfigured,
    openingLine: MARGARET_OPENING_LINE,
    distressPauseMessage: DISTRESS_PAUSE_MESSAGE,
    initialMemory: createInitialMemory(),
  });
}
