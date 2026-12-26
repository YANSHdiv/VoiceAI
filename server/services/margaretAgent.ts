import { GoogleGenAI } from '@google/genai';
import type { ChatMessage, ChatResponse, ConversationMemory } from '../../shared/types.js';
import {
  buildMemoryContextPrompt,
  DISTRESS_PAUSE_MESSAGE,
  MARGARET_SYSTEM_INSTRUCTION,
} from '../prompts/margaretPrompt.js';
import { detectStudentDistress } from './distressDetector.js';
import { generateFallbackReply } from './fallbackAgent.js';
import {
  createInitialMemory,
  reconstructMemoryFromHistory,
  updateMemoryFromMargaretReply,
  updateMemoryFromStudentMessage,
} from './memoryTracker.js';

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

export function hasGeminiKeyConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function buildGeminiContents(history: ChatMessage[], latestStudentMessage: string) {
  const relevantHistory = history
    .filter((m) => m.role === 'student' || m.role === 'margaret')
    .map((m) => ({
      role: m.role === 'student' ? ('user' as const) : ('model' as const),
      parts: [{ text: m.text }],
    }));

  // Ensure the latest student message is at the end (avoid duplicating if caller already appended it)
  const last = relevantHistory[relevantHistory.length - 1];
  if (!last || last.role !== 'user' || last.parts[0].text !== latestStudentMessage) {
    relevantHistory.push({
      role: 'user' as const,
      parts: [{ text: latestStudentMessage }],
    });
  }

  return relevantHistory;
}

export async function handleMargaretTurn(
  rawMessage: string,
  history: ChatMessage[] = [],
  providedMemory?: ConversationMemory
): Promise<ChatResponse> {
  const message = rawMessage.trim();
  const baseMemory = providedMemory ?? reconstructMemoryFromHistory(history);

  // 1. Priority safety check: Genuine student distress detection
  const distressCheck = detectStudentDistress(message, history);
  if (distressCheck.isDistressed) {
    return {
      reply: '',
      mode: hasGeminiKeyConfigured() ? 'gemini' : 'fallback',
      distressTriggered: true,
      pauseMessage: DISTRESS_PAUSE_MESSAGE,
      memory: baseMemory,
    };
  }

  // 2. Update conversation memory with the student's message
  const updatedStudentMemory = updateMemoryFromStudentMessage(baseMemory, message);

  // 3. Call Gemini on the server side if configured
  const client = getGeminiClient();
  if (!client) {
    const fallback = generateFallbackReply(message, history, updatedStudentMemory);
    const finalMemory = updateMemoryFromMargaretReply(fallback.updatedMemory, fallback.reply);
    return {
      reply: fallback.reply,
      mode: 'fallback',
      fallbackReason:
        'GEMINI_API_KEY is not configured. Running in local rule-based demo mode.',
      distressTriggered: false,
      memory: finalMemory,
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    try {
      const systemInstruction = `${MARGARET_SYSTEM_INSTRUCTION}\n\n${buildMemoryContextPrompt(
        updatedStudentMemory
      )}`;

      const response = await client.models.generateContent({
        model: getGeminiModel(),
        contents: buildGeminiContents(history, message),
        config: {
          systemInstruction,
          temperature: 0.7,
          maxOutputTokens: 220,
          abortSignal: controller.signal,
        },
      });

      const replyText = response.text?.trim();
      if (!replyText) {
        throw new Error('Empty response from Gemini API');
      }

      const finalMemory = updateMemoryFromMargaretReply(updatedStudentMemory, replyText);
      return {
        reply: replyText,
        mode: 'gemini',
        distressTriggered: false,
        memory: finalMemory,
      };
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    const errorMessage =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'Gemini API request timed out'
          : err.message
        : 'Gemini API request failed';

    const fallback = generateFallbackReply(message, history, updatedStudentMemory);
    const finalMemory = updateMemoryFromMargaretReply(fallback.updatedMemory, fallback.reply);
    return {
      reply: fallback.reply,
      mode: 'fallback',
      fallbackReason: `Live Gemini response unavailable (${errorMessage}). Using rule-based demo fallback.`,
      distressTriggered: false,
      memory: finalMemory,
    };
  }
}

export { createInitialMemory };
