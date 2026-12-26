import type {
  ChatMessage,
  ConversationMemory,
  SessionFeedback,
} from '../../shared/types.js';
import { FEEDBACK_SYSTEM_INSTRUCTION } from '../prompts/margaretPrompt.js';
import { getGeminiClient, getGeminiModel } from './margaretAgent.js';
import { reconstructMemoryFromHistory } from './memoryTracker.js';

function buildDeterministicFeedback(
  history: ChatMessage[],
  memory: ConversationMemory,
  fallbackReason?: string
): SessionFeedback {
  const studentMessages = history.filter((m) => m.role === 'student');
  const combinedStudentText = studentMessages.map((m) => m.text).join(' ').toLowerCase();

  const askedOpenQuestions = /\b(how|what|would\s+you|could\s+you|tell\s+me|prefer)\b/.test(
    combinedStudentText
  );
  const offeredChoices =
    memory.studentAccommodations.includes('offer_later') ||
    memory.studentAccommodations.includes('warm_bathroom') ||
    memory.studentAccommodations.includes('support_independence') ||
    /\b(or|choice|prefer|later|warm|yourself)\b/.test(combinedStudentText);
  const respectedPrivacy =
    memory.studentAccommodations.includes('privacy_assurance') ||
    memory.studentAccommodations.includes('support_independence');
  const wasRushed = memory.rushedCount > 0;
  const mostlyRespectful = memory.respectfulCount > memory.rushedCount;

  // Communication
  let commObs = '';
  let commSug = '';
  if (studentMessages.length === 0) {
    commObs = 'No student messages were recorded before the session ended.';
    commSug = 'Try starting with a warm greeting and asking how Margaret is feeling today.';
  } else if (wasRushed && !mostlyRespectful) {
    commObs =
      'Your tone came across as hurried or directive, which caused Margaret to pull back and feel unheard.';
    commSug =
      'Slow down, acknowledge her feelings first, and use open-ended questions such as "What is making you uncomfortable today?"';
  } else if (mostlyRespectful) {
    commObs =
      'You used a calm, patient tone and gave Margaret space to express what was worrying her.';
    commSug = askedOpenQuestions
      ? 'Continue pairing open-ended questions with brief summaries of what she has told you.'
      : 'Try asking more open-ended questions to invite her to share concerns in her own words.';
  } else {
    commObs =
      'You kept the conversation polite, though there were limited opportunities for Margaret to explain her concerns.';
    commSug =
      'Try checking in on how she is feeling and reflecting back her worries before suggesting next steps.';
  }

  // Consent
  let consentObs = '';
  let consentSug = '';
  if (studentMessages.length === 0) {
    consentObs = 'Consent could not be evaluated because no conversation took place.';
    consentSug = 'Ask for Margaret’s permission and offer clear choices before proceeding.';
  } else if (wasRushed) {
    consentObs =
      'At points, Margaret was instructed or pressured rather than asked for her consent.';
    consentSug =
      'Frame personal care as a genuine choice, and clearly accept it if she prefers to wait or decline.';
  } else if (offeredChoices) {
    consentObs =
      'You offered Margaret practical choices (such as timing or comfort adjustments) instead of insisting.';
    consentSug =
      'Keep checking in so she knows she can pause or change her mind at any stage.';
  } else {
    consentObs =
      'You avoided forcing Margaret, though explicit options or permission checks were brief.';
    consentSug =
      'Explicitly ask whether she wants to proceed now, wait until later, or decline altogether.';
  }

  // Dignity
  let dignityObs = '';
  let dignitySug = '';
  if (studentMessages.length === 0) {
    dignityObs = 'Dignity could not be evaluated because no conversation took place.';
    dignitySug = 'Treat Margaret as an adult partner in decisions about her privacy and routine.';
  } else if (wasRushed && memory.rushedCount >= 2) {
    dignityObs =
      'Repeating time pressure made Margaret feel like a task to finish rather than an adult with personal boundaries.';
    dignitySug =
      'Prioritise her comfort, modesty, and independence—even if that means rearranging your schedule.';
  } else if (respectedPrivacy || mostlyRespectful) {
    dignityObs =
      'You treated Margaret respectfully as an adult and showed sensitivity to her comfort and independence.';
    dignitySug = respectedPrivacy
      ? 'Continue confirming how she would like privacy and independence maintained during personal care.'
      : 'Ask directly how she prefers to protect her privacy and what she would like to do herself.';
  } else {
    dignityObs =
      'You avoided patronising language, while keeping personal-care preferences fairly general.';
    dignitySug =
      'Avoid assuming what she needs; ask how she prefers to manage privacy and independence.';
  }

  const overall =
    wasRushed && !mostlyRespectful
      ? 'Respectful, unhurried communication is more important than getting Margaret to agree to a shower. When a resident feels pressured, stepping back and listening protects trust and consent.'
      : 'A respectful conversation that honours Margaret’s choices and dignity is the true goal of the interaction—whether or not she decides to shower today.';

  return {
    communication: { observation: commObs, suggestion: commSug },
    consent: { observation: consentObs, suggestion: consentSug },
    dignity: { observation: dignityObs, suggestion: dignitySug },
    overall,
    mode: 'fallback',
    fallbackReason,
    generatedAt: new Date().toISOString(),
  };
}

function parseFeedbackJson(rawText: string): Omit<SessionFeedback, 'mode' | 'generatedAt'> | null {
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned);
    if (
      parsed?.communication?.observation &&
      parsed?.communication?.suggestion &&
      parsed?.consent?.observation &&
      parsed?.consent?.suggestion &&
      parsed?.dignity?.observation &&
      parsed?.dignity?.suggestion &&
      parsed?.overall
    ) {
      return {
        communication: {
          observation: String(parsed.communication.observation),
          suggestion: String(parsed.communication.suggestion),
        },
        consent: {
          observation: String(parsed.consent.observation),
          suggestion: String(parsed.consent.suggestion),
        },
        dignity: {
          observation: String(parsed.dignity.observation),
          suggestion: String(parsed.dignity.suggestion),
        },
        overall: String(parsed.overall),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function generateSessionFeedback(
  history: ChatMessage[],
  providedMemory?: ConversationMemory
): Promise<SessionFeedback> {
  const memory = providedMemory ?? reconstructMemoryFromHistory(history);
  const studentMessages = history.filter((m) => m.role === 'student');

  if (studentMessages.length === 0) {
    return buildDeterministicFeedback(history, memory);
  }

  const client = getGeminiClient();
  if (!client) {
    return buildDeterministicFeedback(
      history,
      memory,
      'GEMINI_API_KEY is not configured; using rule-based transcript evaluation.'
    );
  }

  const transcript = history
    .filter((m) => m.role === 'student' || m.role === 'margaret')
    .map((m) => `${m.role === 'student' ? 'Student' : 'Margaret'}: ${m.text}`)
    .join('\n');

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    try {
      const response = await client.models.generateContent({
        model: getGeminiModel(),
        contents: `Evaluate this elderly-care communication practice transcript:\n\n${transcript}`,
        config: {
          systemInstruction: FEEDBACK_SYSTEM_INSTRUCTION,
          temperature: 0.3,
          responseMimeType: 'application/json',
          abortSignal: controller.signal,
        },
      });

      const parsed = parseFeedbackJson(response.text ?? '');
      if (parsed) {
        return {
          ...parsed,
          mode: 'gemini',
          generatedAt: new Date().toISOString(),
        };
      }

      return buildDeterministicFeedback(
        history,
        memory,
        'Gemini feedback response could not be parsed; using rule-based transcript evaluation.'
      );
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown Gemini API error';
    return buildDeterministicFeedback(
      history,
      memory,
      `Gemini API unavailable (${message}); using rule-based transcript evaluation.`
    );
  }
}
