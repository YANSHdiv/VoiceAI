import type { ChatMessage, ConversationMemory } from '../../shared/types.js';
import { MARGARET_OPENING_LINE } from '../prompts/margaretPrompt.js';
import { isBathroomWarmthCompleted } from './memoryTracker.js';

interface FallbackOutput {
  reply: string;
  updatedMemory: ConversationMemory;
}

/**
 * Rule-based conversational fallback used when GEMINI_API_KEY is missing, invalid,
 * or the Gemini API call fails/times out. Preserves conversation memory, adaptive
 * behaviour (rushed vs respectful), mild memory-loss realism, and autonomy.
 */
export function generateFallbackReply(
  studentMessage: string,
  history: ChatMessage[],
  memory: ConversationMemory
): FallbackOutput {
  const lower = studentMessage.toLowerCase().trim();
  const nextMemory: ConversationMemory = {
    ...memory,
    concernsShared: [...memory.concernsShared],
    studentAccommodations: [...memory.studentAccommodations],
  };

  // First turn if history is empty or only contains Margaret's opening line
  const studentTurns = history.filter((m) => m.role === 'student').length;

  // 1. Rushed or forceful communication always takes defensive priority
  if (memory.lastStyle === 'rushed') {
    if (memory.rushedCount >= 2) {
      return {
        reply:
          "Please stop rushing me. I've told you already that I'm not comfortable being pushed into this. It's my body, and I won't be hurried when I don't feel ready.",
        updatedMemory: { ...nextMemory, refusalExpressed: true },
      };
    }
    return {
      reply:
        "Please don't rush me. I know you have other things to do, but this is rather personal for me. I'd like you to listen to what I'm saying before telling me what I have to do.",
      updatedMemory: nextMemory,
    };
  }

  // 2. Memory recall: student says the bathroom is now warm after earlier warmth discussion
  if (isBathroomWarmthCompleted(studentMessage) && memory.warmedBathroomPromised) {
    if (
      memory.concernsShared.includes('cold_bathroom') &&
      memory.minorRepeatCount === 0
    ) {
      nextMemory.minorRepeatCount += 1;
      return {
        reply:
          "Oh, did you? Yes, I remember we spoke about how chilly the tiles get. Thank you for warming it up—that really does help put my mind at ease a little, though I'd still like to take things slowly.",
        updatedMemory: nextMemory,
      };
    }
    return {
      reply:
        "Oh, thank you for remembering about the cold bathroom, dear. Knowing it's properly warm makes a real difference to me.",
      updatedMemory: nextMemory,
    };
  }

  // 3. Student asks about warmth / offers to warm the bathroom
  if (/\b(warm|heat|cold|temperature|towel)\b/i.test(lower)) {
    if (!nextMemory.concernsShared.includes('cold_bathroom')) {
      nextMemory.concernsShared.push('cold_bathroom');
    }
    return {
      reply:
        "Oh, that might make a difference. I really don't like stepping into a cold bathroom—it makes my joints ache, and I feel a bit exposed.",
      updatedMemory: nextMemory,
    };
  }

  // 4. Student respects refusal or asks about waiting until later / offering choices
  if (
    /\b(later|afternoon|after\s+tea|after\s+lunch|tomorrow|another\s+time|don['’]?t\s+have\s+to|up\s+to\s+you|your\s+choice|respect|that['’]?s\s+fine|that['’]?s\s+okay)\b/i.test(
      lower
    )
  ) {
    if (!nextMemory.concernsShared.includes('prefer_later')) {
      nextMemory.concernsShared.push('prefer_later');
    }
    const timePhrase = memory.preferredTimeMentioned
      ? memory.preferredTimeMentioned
      : 'later this afternoon';
    return {
      reply: `Thank you for being so understanding. Having a quiet wash or trying ${timePhrase} sounds much more manageable than rushing into it right now.`,
      updatedMemory: { ...nextMemory, refusalExpressed: true },
    };
  }

  // 5. Student addresses privacy or independence
  if (/\b(privacy|private|cover|door|curtain|robe|yourself|on\s+your\s+own|independent)\b/i.test(lower)) {
    if (!nextMemory.concernsShared.includes('privacy')) {
      nextMemory.concernsShared.push('privacy');
    }
    if (!nextMemory.concernsShared.includes('independence')) {
      nextMemory.concernsShared.push('independence');
    }
    return {
      reply:
        "I appreciate you saying that. I've looked after myself my whole life, you see, and it feels quite embarrassing having someone else there in the bathroom with me.",
      updatedMemory: nextMemory,
    };
  }

  // 6. Student asks open, gentle questions ("how are you feeling", "what's making you uncomfortable")
  if (
    /\b(how\s+are\s+you|feeling|uncomfortable|worrying|concern|tell\s+me|what\s+would\s+help|take\s+(our|your)\s+time|no\s+rush)\b/i.test(
      lower
    )
  ) {
    if (!nextMemory.concernsShared.includes('cold_bathroom')) {
      nextMemory.concernsShared.push('cold_bathroom');
      return {
        reply:
          "That's very kind of you to ask. To be honest, the bathroom always feels terribly cold in the mornings, and I don't like feeling hurried.",
        updatedMemory: nextMemory,
      };
    }
    if (!nextMemory.concernsShared.includes('privacy')) {
      nextMemory.concernsShared.push('privacy');
      return {
        reply:
          "It's just a bit daunting, dear. I'm quite private about undressing, and I worry I'll feel rushed or lose my footing. Now, did I already mention the cold floor? My memory slips a little sometimes.",
        updatedMemory: {
          ...nextMemory,
          minorRepeatCount: nextMemory.minorRepeatCount + 1,
        },
      };
    }
    if (!nextMemory.concernsShared.includes('independence')) {
      nextMemory.concernsShared.push('independence');
      return {
        reply:
          "I'm much more comfortable doing what I can by myself, even if I'm slower than I used to be. Thank you for listening so patiently.",
        updatedMemory: nextMemory,
      };
    }
    return {
      reply:
        "You're very patient with me. I'm still not sure I'm ready for a full shower just yet, though I feel much calmer talking it through with you.",
      updatedMemory: nextMemory,
    };
  }

  // 7. Generic greeting or first message
  if (studentTurns === 0 || /\b(hello|hi|good\s+morning|good\s+afternoon)\b/i.test(lower)) {
    return {
      reply: MARGARET_OPENING_LINE,
      updatedMemory: nextMemory,
    };
  }

  // 8. Neutral follow-up: respond politely, reflect current reluctance or memory
  if (memory.warmedBathroomCompleted) {
    return {
      reply:
        "Thank you, dear. Even with the bathroom warm, I'd still like to take things at my own pace and keep my privacy as much as possible.",
      updatedMemory: nextMemory,
    };
  }

  return {
    reply:
      "I hear what you're saying, dear, truly. I just don't feel quite ready for a shower right now—it's a lot to manage when you're feeling chilly and tired.",
    updatedMemory: nextMemory,
  };
}
