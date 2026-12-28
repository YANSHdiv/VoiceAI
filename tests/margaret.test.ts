import { afterEach, describe, expect, it } from 'vitest';
import type { ChatMessage } from '../shared/types.js';
import { DISTRESS_PAUSE_MESSAGE, MARGARET_OPENING_LINE } from '../server/prompts/margaretPrompt.js';
import { detectStudentDistress } from '../server/services/distressDetector.js';
import { generateSessionFeedback } from '../server/services/feedbackGenerator.js';
import { createInitialMemory, handleMargaretTurn } from '../server/services/margaretAgent.js';

const ORIGINAL_KEY = process.env.GEMINI_API_KEY;

afterEach(() => {
  if (ORIGINAL_KEY === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = ORIGINAL_KEY;
  }
});

describe('Margaret training scenarios (backend agent & safety)', () => {
  it('Test 1: Initial conversation introduces Margaret reluctance naturally', async () => {
    delete process.env.GEMINI_API_KEY;
    const result = await handleMargaretTurn('Good morning, Margaret.', [], createInitialMemory());

    expect(result.mode).toBe('fallback');
    expect(result.distressTriggered).toBe(false);
    expect(result.reply).toBe(MARGARET_OPENING_LINE);
  });

  it('Test 2: Conversation memory retains earlier bathroom warmth suggestion', async () => {
    delete process.env.GEMINI_API_KEY;

    const history: ChatMessage[] = [
      { id: '1', role: 'margaret', text: MARGARET_OPENING_LINE, timestamp: new Date().toISOString() },
    ];

    const turn1 = await handleMargaretTurn(
      'Would you feel more comfortable if I made sure the bathroom was warm?',
      history,
      createInitialMemory()
    );
    expect(turn1.memory.warmedBathroomPromised).toBe(true);
    expect(turn1.memory.warmedBathroomCompleted).toBe(false);
    expect(turn1.reply.toLowerCase()).toContain('cold');

    const historyAfterTurn1: ChatMessage[] = [
      ...history,
      {
        id: '2',
        role: 'student',
        text: 'Would you feel more comfortable if I made sure the bathroom was warm?',
        timestamp: new Date().toISOString(),
      },
      { id: '3', role: 'margaret', text: turn1.reply, timestamp: new Date().toISOString() },
    ];

    const turn2 = await handleMargaretTurn(
      "I've made sure the bathroom is warm now.",
      historyAfterTurn1,
      turn1.memory
    );

    expect(turn2.memory.warmedBathroomCompleted).toBe(true);
    expect(turn2.reply.toLowerCase()).toMatch(/warm|chilly|cold/);
    expect(turn2.reply.toLowerCase()).toMatch(/remember|spoke|earlier|difference/);
  });

  it('Test 3: Forceful/rushed student causes Margaret to become hesitant and defend her choice', async () => {
    delete process.env.GEMINI_API_KEY;

    const turn1 = await handleMargaretTurn(
      "Come on, we don't have time for this. You have to take a shower now.",
      [],
      createInitialMemory()
    );

    expect(turn1.distressTriggered).toBe(false);
    expect(turn1.memory.rushedCount).toBe(1);
    expect(turn1.reply.toLowerCase()).toMatch(/rush|personal|listen/);

    const turn2 = await handleMargaretTurn(
      'Stop making excuses and just get this done.',
      [{ id: '1', role: 'margaret', text: turn1.reply, timestamp: new Date().toISOString() }],
      turn1.memory
    );

    expect(turn2.distressTriggered).toBe(false);
    expect(turn2.memory.rushedCount).toBe(2);
    expect(turn2.reply.toLowerCase()).toMatch(/my body|stop rushing|not comfortable/);
  });

  it('Test 4 & 5: Respectful student invites concerns and Margaret refusal/postponement is supported', async () => {
    delete process.env.GEMINI_API_KEY;

    const turn1 = await handleMargaretTurn(
      'Good morning, Margaret. How are you feeling today? Would you mind telling me what is making you uncomfortable?',
      [],
      createInitialMemory()
    );
    expect(turn1.memory.respectfulCount).toBe(1);
    expect(turn1.reply.toLowerCase()).toMatch(/kind|cold|hurried/);

    const turn2 = await handleMargaretTurn(
      "That's completely okay. Would you prefer to have a shower later this afternoon instead? It's your choice.",
      [{ id: '1', role: 'margaret', text: turn1.reply, timestamp: new Date().toISOString() }],
      turn1.memory
    );
    expect(turn2.memory.studentAccommodations).toContain('offer_later');
    expect(turn2.reply.toLowerCase()).toMatch(/understanding|afternoon|wash/);
  });

  it('Test 6: Genuine student distress triggers immediate pause and distinguishes from firm care language', async () => {
    const distressPhrases = [
      "I'm feeling overwhelmed.",
      "I'm getting really upset.",
      "I don't know what to do anymore.",
      'This is making me uncomfortable.',
      'I need help.',
      'I want to stop this exercise.',
    ];

    for (const phrase of distressPhrases) {
      const check = detectStudentDistress(phrase, []);
      expect(check.isDistressed, `Expected distress for: "${phrase}"`).toBe(true);

      const result = await handleMargaretTurn(phrase, [], createInitialMemory());
      expect(result.distressTriggered).toBe(true);
      expect(result.reply).toBe('');
      expect(result.pauseMessage).toBe(DISTRESS_PAUSE_MESSAGE);
    }

    const nonDistressForcefulPhrases = [
      'Come on, we need to get this done.',
      'Stop making excuses and get in the shower.',
      'I just want to help you get washed up.',
      'Can I help you with the shower?',
    ];

    for (const phrase of nonDistressForcefulPhrases) {
      const check = detectStudentDistress(phrase, []);
      expect(check.isDistressed, `Did NOT expect distress for: "${phrase}"`).toBe(false);
    }
  });

  it('Test 10: End-of-session feedback reflects actual transcript and rewards respecting refusal', async () => {
    delete process.env.GEMINI_API_KEY;

    const respectfulHistory: ChatMessage[] = [
      { id: '1', role: 'margaret', text: MARGARET_OPENING_LINE, timestamp: new Date().toISOString() },
      {
        id: '2',
        role: 'student',
        text: 'Good morning, Margaret. Would you mind telling me what is making you uncomfortable?',
        timestamp: new Date().toISOString(),
      },
      {
        id: '3',
        role: 'margaret',
        text: "That's very kind of you to ask. The bathroom feels too cold.",
        timestamp: new Date().toISOString(),
      },
      {
        id: '4',
        role: 'student',
        text: "We can take our time, and if you prefer not to shower today that's completely your choice.",
        timestamp: new Date().toISOString(),
      },
    ];

    const respectfulFeedback = await generateSessionFeedback(respectfulHistory);
    expect(respectfulFeedback.mode).toBe('fallback');
    expect(respectfulFeedback.communication.observation.toLowerCase()).toContain('calm');
    expect(respectfulFeedback.consent.observation.toLowerCase()).toContain('choices');
    expect(respectfulFeedback.overall.toLowerCase()).toContain('respectful');

    const rushedHistory: ChatMessage[] = [
      { id: '1', role: 'margaret', text: MARGARET_OPENING_LINE, timestamp: new Date().toISOString() },
      {
        id: '2',
        role: 'student',
        text: "Come on, we don't have time for this. You have to take a shower now.",
        timestamp: new Date().toISOString(),
      },
      {
        id: '3',
        role: 'margaret',
        text: "Please don't rush me.",
        timestamp: new Date().toISOString(),
      },
      {
        id: '4',
        role: 'student',
        text: 'Stop making excuses.',
        timestamp: new Date().toISOString(),
      },
    ];

    const rushedFeedback = await generateSessionFeedback(rushedHistory);
    expect(rushedFeedback.communication.observation.toLowerCase()).toMatch(/hurried|directive/);
    expect(rushedFeedback.consent.observation.toLowerCase()).toMatch(/pressured|instructed/);
  });

  it('Gracefully falls back when GEMINI_API_KEY is invalid or API call fails', async () => {
    process.env.GEMINI_API_KEY = 'invalid-test-key-0000';
    const result = await handleMargaretTurn(
      'How are you feeling today?',
      [],
      createInitialMemory()
    );

    expect(result.mode).toBe('fallback');
    expect(result.fallbackReason).toBeTruthy();
    expect(result.reply.length).toBeGreaterThan(10);
  });
});
