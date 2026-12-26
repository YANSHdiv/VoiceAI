import type {
  AccommodationKey,
  ChatMessage,
  ConcernKey,
  ConversationMemory,
} from '../../shared/types.js';

export function createInitialMemory(): ConversationMemory {
  return {
    concernsShared: [],
    studentAccommodations: [],
    warmedBathroomPromised: false,
    warmedBathroomCompleted: false,
    preferredTimeMentioned: null,
    refusalExpressed: false,
    rushedCount: 0,
    respectfulCount: 0,
    lastStyle: 'neutral',
    minorRepeatCount: 0,
  };
}

const RUSHED_PATTERNS: RegExp[] = [
  /\b(come\s+on|hurry(\s+up)?|be\s+quick|quick(ly)?|right\s+now|get\s+this\s+done)\b/i,
  /\b(you\s+(have\s+to|must|need\s+to|got\s+to)|stop\s+making\s+excuses|no\s+excuses)\b/i,
  /\b(don['’]?t\s+have\s+time|no\s+time|waste\s+of\s+time|my\s+shift|schedule)\b/i,
  /\b(just\s+(do\s+it|get\s+in|take\s+(a|the)\s+shower)|stop\s+(complaining|arguing|stalling))\b/i,
  /\b(you['’]?re\s+being\s+difficult|whether\s+you\s+like\s+it\s+or\s+not)\b/i,
];

const RESPECTFUL_PATTERNS: RegExp[] = [
  /\b(how\s+are\s+you(\s+feeling)?|are\s+you\s+okay|good\s+morning|hello\s+margaret)\b/i,
  /\b(take\s+(our|your)\s+time|no\s+rush|not\s+in\s+a\s+hurry|whenever\s+you['’]?re\s+ready)\b/i,
  /\b(would\s+you\s+(like|prefer|mind|feel)|what\s+would\s+make\s+you|is\s+there\s+anything)\b/i,
  /\b(comfortable|comfort|warm|heater|towel|privacy|private|door|curtain|robe)\b/i,
  /\b(later|this\s+afternoon|after\s+tea|after\s+lunch|tomorrow|another\s+time|wash\s+instead)\b/i,
  /\b(up\s+to\s+you|your\s+choice|your\s+decision|respect|understand|listen|hear\s+you|that['’]?s\s+okay|that['’]?s\s+fine)\b/i,
  /\b(by\s+yourself|on\s+your\s+own|independent|step\s+outside)\b/i,
];

export function classifyStudentStyle(
  message: string
): 'respectful' | 'rushed' | 'neutral' {
  const rushedHits = RUSHED_PATTERNS.filter((rx) => rx.test(message)).length;
  const respectfulHits = RESPECTFUL_PATTERNS.filter((rx) => rx.test(message)).length;

  if (rushedHits > 0 && rushedHits >= respectfulHits) {
    return 'rushed';
  }
  if (respectfulHits > 0 && rushedHits === 0) {
    return 'respectful';
  }
  if (respectfulHits > rushedHits) {
    return 'respectful';
  }
  return 'neutral';
}

function addUnique<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list : [...list, item];
}

export function isBathroomWarmthCompleted(message: string): boolean {
  const lower = message.toLowerCase();
  const mentionsWarmth =
    /\b(warm(ed|er|ing)?|heat(ed|er|ing)?|hot\s+water|radiator|towel\s+warmer|temperature)\b/i.test(
      lower
    );
  if (!mentionsWarmth) {
    return false;
  }
  const isHypotheticalOffer =
    /\b(would\s+you|if\s+i|could\s+i|shall\s+i|want\s+me\s+to)\b/i.test(lower);
  if (isHypotheticalOffer) {
    return false;
  }
  return /\b(now|already|all\s+warm|nice\s+and\s+warm|turned\s+(it|the\s+heat)\s+on|i['’]?ve\s+(made|warmed|heated)|bathroom\s+is\s+warm|is\s+warm\s+now)\b/i.test(
    lower
  );
}

export function updateMemoryFromStudentMessage(
  prev: ConversationMemory,
  studentMessage: string
): ConversationMemory {
  const next: ConversationMemory = {
    ...prev,
    concernsShared: [...prev.concernsShared],
    studentAccommodations: [...prev.studentAccommodations],
  };

  const style = classifyStudentStyle(studentMessage);
  next.lastStyle = style;
  if (style === 'rushed') {
    next.rushedCount += 1;
  } else if (style === 'respectful') {
    next.respectfulCount += 1;
  }

  const lower = studentMessage.toLowerCase();

  // Track bathroom warming promise vs completion
  const mentionsWarmth = /\b(warm(ed|er|ing)?|heat(ed|er|ing)?|hot\s+water|radiator|towel\s+warmer|temperature)\b/i.test(
    lower
  );
  if (mentionsWarmth) {
    next.studentAccommodations = addUnique<AccommodationKey>(
      next.studentAccommodations,
      'warm_bathroom'
    );
    if (isBathroomWarmthCompleted(studentMessage)) {
      next.warmedBathroomCompleted = true;
      next.warmedBathroomPromised = true;
    } else {
      next.warmedBathroomPromised = true;
    }
  }

  if (/\b(take\s+(our|your)\s+time|no\s+rush|no\s+hurry|not\s+rushing)\b/i.test(lower)) {
    next.studentAccommodations = addUnique<AccommodationKey>(
      next.studentAccommodations,
      'take_time'
    );
  }

  if (
    /\b(later|afternoon|after\s+(lunch|tea|breakfast)|another\s+time|tomorrow|whenever\s+you['’]?re\s+ready)\b/i.test(
      lower
    )
  ) {
    next.studentAccommodations = addUnique<AccommodationKey>(
      next.studentAccommodations,
      'offer_later'
    );
    const timeMatch = lower.match(
      /\b(this\s+afternoon|after\s+lunch|after\s+tea|later\s+today|tomorrow|evening)\b/
    );
    if (timeMatch) {
      next.preferredTimeMentioned = timeMatch[1];
    }
  }

  if (/\b(privacy|private|cover|towel|robe|door\s+closed|curtain|step\s+outside)\b/i.test(lower)) {
    next.studentAccommodations = addUnique<AccommodationKey>(
      next.studentAccommodations,
      'privacy_assurance'
    );
  }

  if (/\b(yourself|on\s+your\s+own|independent|as\s+much\s+as\s+you\s+can)\b/i.test(lower)) {
    next.studentAccommodations = addUnique<AccommodationKey>(
      next.studentAccommodations,
      'support_independence'
    );
  }

  if (
    /\b(understand|makes\s+sense|tell\s+me|what\s+is\s+making|how\s+are\s+you|okay\s+if\s+you\s+don['’]?t|your\s+choice|up\s+to\s+you)\b/i.test(
      lower
    )
  ) {
    next.studentAccommodations = addUnique<AccommodationKey>(
      next.studentAccommodations,
      'listen_validate'
    );
  }

  return next;
}

export function updateMemoryFromMargaretReply(
  prev: ConversationMemory,
  reply: string
): ConversationMemory {
  const next: ConversationMemory = {
    ...prev,
    concernsShared: [...prev.concernsShared],
    studentAccommodations: [...prev.studentAccommodations],
  };

  const lower = reply.toLowerCase();

  if (/\b(cold|chilly|draft|freezing|warm)\b/.test(lower)) {
    next.concernsShared = addUnique<ConcernKey>(next.concernsShared, 'cold_bathroom');
  }
  if (/\b(ready|up\s+to\s+it|tired|not\s+right\s+now)\b/.test(lower)) {
    next.concernsShared = addUnique<ConcernKey>(next.concernsShared, 'not_ready');
  }
  if (/\b(embarrass|uncomfortable\s+having|someone\s+help|stranger|watching)\b/.test(lower)) {
    next.concernsShared = addUnique<ConcernKey>(next.concernsShared, 'help_discomfort');
  }
  if (/\b(myself|on\s+my\s+own|independent|used\s+to\s+doing)\b/.test(lower)) {
    next.concernsShared = addUnique<ConcernKey>(next.concernsShared, 'independence');
  }
  if (/\b(later|afternoon|after\s+tea|after\s+lunch|another\s+time)\b/.test(lower)) {
    next.concernsShared = addUnique<ConcernKey>(next.concernsShared, 'prefer_later');
  }
  if (/\b(privacy|private|personal|undress|modest)\b/.test(lower)) {
    next.concernsShared = addUnique<ConcernKey>(next.concernsShared, 'privacy');
  }
  if (/\b(rather\s+not|no\s+thank\s+you|not\s+today|prefer\s+to\s+wait|don['’]?t\s+want\s+a\s+shower)\b/.test(lower)) {
    next.refusalExpressed = true;
  }

  return next;
}

export function reconstructMemoryFromHistory(history: ChatMessage[]): ConversationMemory {
  let memory = createInitialMemory();
  for (const msg of history) {
    if (msg.role === 'student') {
      memory = updateMemoryFromStudentMessage(memory, msg.text);
    } else if (msg.role === 'margaret') {
      memory = updateMemoryFromMargaretReply(memory, msg.text);
    }
  }
  return memory;
}
