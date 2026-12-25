export type MessageRole = 'student' | 'margaret' | 'system';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
  timestamp: string;
}

export type SessionStatus =
  | 'ready'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'paused'
  | 'completed';

export type PauseReason = 'distress_detected' | 'manual_help' | null;

export type ResponseMode = 'gemini' | 'fallback';

export type ConcernKey =
  | 'cold_bathroom'
  | 'not_ready'
  | 'help_discomfort'
  | 'independence'
  | 'prefer_later'
  | 'privacy';

export type AccommodationKey =
  | 'warm_bathroom'
  | 'take_time'
  | 'offer_later'
  | 'privacy_assurance'
  | 'support_independence'
  | 'listen_validate';

export interface ConversationMemory {
  concernsShared: ConcernKey[];
  studentAccommodations: AccommodationKey[];
  warmedBathroomPromised: boolean;
  warmedBathroomCompleted: boolean;
  preferredTimeMentioned: string | null;
  refusalExpressed: boolean;
  rushedCount: number;
  respectfulCount: number;
  lastStyle: 'respectful' | 'rushed' | 'neutral';
  minorRepeatCount: number;
}

export interface ChatRequest {
  message: string;
  history: ChatMessage[];
  memory?: ConversationMemory;
}

export interface ChatResponse {
  reply: string;
  mode: ResponseMode;
  fallbackReason?: string;
  distressTriggered: boolean;
  pauseMessage?: string;
  memory: ConversationMemory;
}

export interface FeedbackSection {
  observation: string;
  suggestion: string;
}

export interface SessionFeedback {
  communication: FeedbackSection;
  consent: FeedbackSection;
  dignity: FeedbackSection;
  overall: string;
  mode: ResponseMode;
  fallbackReason?: string;
  generatedAt: string;
}

export interface FeedbackRequest {
  history: ChatMessage[];
  memory?: ConversationMemory;
}
