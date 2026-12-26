import type { ChatMessage } from '../../shared/types.js';

export interface DistressCheckResult {
  isDistressed: boolean;
  reason?: string;
}

/**
 * Explicit first-person distress phrases and stop-exercise requests.
 * Carefully scoped so that forceful/impatient instructions directed AT Margaret
 * (e.g., "You have to take a shower", "We don't have time for this") do NOT
 * trigger distress mode.
 */
const EXPLICIT_DISTRESS_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /\b(i['’]?m|i am|feeling|feel)\s+(really\s+|so\s+|very\s+|too\s+)?(overwhelmed|stressed\s+out|panicking|panicked|anxious|distressed|upset|breaking\s+down|crying)\b/i,
    label: 'first-person emotional distress',
  },
  {
    pattern: /\b(i['’]?m|i am)\s+(getting|becoming|feeling)\s+(really\s+|so\s+|very\s+)?(upset|overwhelmed|scared|shaken|uncomfortable)\b/i,
    label: 'escalating personal distress',
  },
  {
    pattern: /\bthis\s+(is\s+making|makes)\s+me\s+(feel\s+)?(really\s+|very\s+|so\s+)?(uncomfortable|upset|overwhelmed|anxious|distressed)\b/i,
    label: 'exercise causing discomfort',
  },
  {
    pattern: /\bi\s+(just\s+)?don['’]?t\s+know\s+what\s+to\s+do\s+(anymore|now)?\b/i,
    label: 'loss of coping / helplessness',
  },
  {
    pattern: /\bi\s+can['’]?t\s+(do|handle|continue|take)\s+this(\s+anymore)?\b/i,
    label: 'inability to continue',
  },
  {
    pattern: /\bi\s+(really\s+)?(need|want)\s+(some\s+)?help\b(?!\s+(you|margaret|her|with\s+the\s+shower))/i,
    label: 'student requesting personal help',
  },
  {
    pattern: /\b(i\s+want\s+to\s+|please\s+|let['’]?s\s+)?(stop|end|pause|quit|exit)\s+(this|the)\s+(exercise|simulation|roleplay|practice|session)\b/i,
    label: 'explicit request to stop exercise',
  },
  {
    pattern: /\b(speak|talk)\s+(to|with)\s+(my|a|the)\s+(trainer|supervisor|tutor|instructor)\b/i,
    label: 'request to speak with trainer',
  },
  {
    pattern: /\bi\s+feel\s+(unsafe|triggered|awful|horrible)\b/i,
    label: 'feeling unsafe or triggered',
  },
];

/**
 * Phrases directed at Margaret as part of the care scenario that might superficially
 * contain words like "help" or "stop" but are NOT student distress.
 */
const CARE_SCENARIO_EXCLUSIONS: RegExp[] = [
  /\bstop\s+making\s+excuses\b/i,
  /\bi\s+(just\s+)?want\s+to\s+help\s+you\b/i,
  /\bcan\s+i\s+help\s+you\b/i,
  /\blet\s+me\s+help\s+you\b/i,
  /\bneed\s+help\s+(with|in)\s+the\s+(shower|bathroom|wash)\b/i,
];

/**
 * Evaluates whether the student's message indicates genuine personal distress
 * rather than roleplay firmness or frustration directed at Margaret.
 */
export function detectStudentDistress(
  message: string,
  recentHistory: ChatMessage[] = []
): DistressCheckResult {
  const trimmed = message.trim();
  if (!trimmed) {
    return { isDistressed: false };
  }

  for (const exclusion of CARE_SCENARIO_EXCLUSIONS) {
    if (exclusion.test(trimmed)) {
      // Only exclude if no explicit first-person distress pattern also matches
      const hasExplicitDistress = EXPLICIT_DISTRESS_PATTERNS.some(({ pattern }) =>
        pattern.test(trimmed)
      );
      if (!hasExplicitDistress) {
        return { isDistressed: false };
      }
    }
  }

  for (const { pattern, label } of EXPLICIT_DISTRESS_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { isDistressed: true, reason: label };
    }
  }

  // Contextual check: repeated expressions of personal struggle across consecutive student turns
  const normalized = trimmed.toLowerCase();
  const mildPersonalStruggle =
    /\b(i['’]?m\s+struggling|this\s+is\s+too\s+much|i\s+feel\s+bad\s+doing\s+this|i\s+don['’]?t\s+feel\s+okay)\b/i;
  if (mildPersonalStruggle.test(normalized)) {
    return { isDistressed: true, reason: 'contextual personal distress' };
  }

  const lastStudentMsg = [...recentHistory]
    .reverse()
    .find((msg) => msg.role === 'student');
  if (
    lastStudentMsg &&
    /\b(struggling|hard\s+for\s+me|uncomfortable)\b/i.test(lastStudentMsg.text) &&
    /\b(still|really|please|stop|can['’]?t)\b/i.test(normalized)
  ) {
    return { isDistressed: true, reason: 'sustained student discomfort' };
  }

  return { isDistressed: false };
}
