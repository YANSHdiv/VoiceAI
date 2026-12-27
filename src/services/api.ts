import type {
  ChatMessage,
  ChatResponse,
  ConversationMemory,
  ResponseMode,
  SessionFeedback,
} from '../../shared/types';

export interface HealthResponse {
  ok: boolean;
  mode: ResponseMode;
  geminiConfigured: boolean;
  openingLine: string;
  distressPauseMessage: string;
  initialMemory: ConversationMemory;
}

export async function fetchSessionHealth(): Promise<HealthResponse> {
  const response = await fetch('/api/health');
  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return response.json() as Promise<HealthResponse>;
}

export async function sendStudentTurn(
  message: string,
  history: ChatMessage[],
  memory: ConversationMemory
): Promise<ChatResponse> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history, memory }),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || `Request failed with status ${response.status}`);
  }

  return response.json() as Promise<ChatResponse>;
}

export async function requestSessionFeedback(
  history: ChatMessage[],
  memory: ConversationMemory
): Promise<SessionFeedback> {
  const response = await fetch('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ history, memory }),
  });

  if (!response.ok) {
    throw new Error(`Feedback request failed with status ${response.status}`);
  }

  return response.json() as Promise<SessionFeedback>;
}
