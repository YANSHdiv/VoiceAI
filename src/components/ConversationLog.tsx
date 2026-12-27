import { useEffect, useRef } from 'react';
import {
  AlertCircle,
  Mic,
  MicOff,
  RotateCw,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChatMessage, SessionStatus } from '../../shared/types';

interface ConversationLogProps {
  messages: ChatMessage[];
  draftText: string;
  onDraftChange: (value: string) => void;
  onSend: () => void;
  status: SessionStatus;
  isListening: boolean;
  isMicSupported: boolean;
  micError: string | null;
  isSpeechSupported: boolean;
  isMuted: boolean;
  canReplayLast: boolean;
  onToggleListening: () => void;
  onToggleMute: () => void;
  onReplayLast: () => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ConversationLog({
  messages,
  draftText,
  onDraftChange,
  onSend,
  status,
  isListening,
  isMicSupported,
  micError,
  isSpeechSupported,
  isMuted,
  canReplayLast,
  onToggleListening,
  onToggleMute,
  onReplayLast,
}: ConversationLogProps) {
  const endOfMessagesRef = useRef<HTMLDivElement | null>(null);
  const isLocked = status === 'paused' || status === 'completed';
  const isThinking = status === 'thinking';

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isThinking]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!isLocked && !isThinking && draftText.trim()) {
        onSend();
      }
    }
  };

  return (
    <section className="card conversation-card" aria-label="Conversation with Margaret">
      <div className="conversation-toolbar">
        <h2 className="conversation-toolbar__title">Conversation</h2>

        <div className="conversation-toolbar__controls">
          <button
            type="button"
            className="btn btn--sm"
            onClick={onReplayLast}
            disabled={!canReplayLast || !isSpeechSupported || isMuted}
            aria-label="Replay Margaret's last response"
          >
            <RotateCw size={14} aria-hidden="true" />
            Replay Last
          </button>

          <button
            type="button"
            className="btn btn--sm"
            onClick={onToggleMute}
            aria-pressed={isMuted}
            aria-label={isMuted ? 'Unmute Margaret voice output' : 'Mute Margaret voice output'}
          >
            {isMuted ? (
              <>
                <VolumeX size={14} aria-hidden="true" />
                Unmute
              </>
            ) : (
              <>
                <Volume2 size={14} aria-hidden="true" />
                Mute
              </>
            )}
          </button>
        </div>
      </div>

      <div
        className="messages-list"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
      >
        {messages.map((msg) => {
          const isMargaret = msg.role === 'margaret';
          return (
            <article
              key={msg.id}
              className={`message-row ${
                isMargaret ? 'message-row--margaret' : 'message-row--student'
              }`}
              aria-label={`${isMargaret ? 'Margaret' : 'You'} at ${formatTime(
                msg.timestamp
              )}`}
            >
              <div className="message-meta">
                <span className="message-speaker">
                  {isMargaret ? 'Margaret' : 'You (Student)'}
                </span>
                <time dateTime={msg.timestamp}>{formatTime(msg.timestamp)}</time>
              </div>
              <div className="message-bubble">{msg.text}</div>
            </article>
          );
        })}

        {isThinking && (
          <div className="thinking-bubble" aria-live="polite">
            Margaret is thinking&hellip;
          </div>
        )}

        <div ref={endOfMessagesRef} />
      </div>

      <div className="composer-area">
        {isListening && (
          <div className="listening-indicator" role="status" aria-live="polite">
            <span className="pulse-dot" aria-hidden="true" />
            Listening&hellip; Speak clearly, then review or edit your text before sending.
          </div>
        )}

        {micError && (
          <div className="notice-banner notice-banner--warning" role="alert">
            <AlertCircle
              size={17}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: 2 }}
            />
            <span>{micError}</span>
          </div>
        )}

        <label htmlFor="student-message-input" className="composer-label">
          Your response (speak with the microphone or type below, and edit before sending)
        </label>

        <div className="composer-input-row">
          <textarea
            id="student-message-input"
            className="composer-textarea"
            value={draftText}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isPausedOrCompletedPlaceholder(status)
            }
            disabled={isLocked || isThinking}
            rows={2}
          />
        </div>

        <div className="composer-actions">
          <div className="composer-voice-group">
            <button
              type="button"
              className={`btn ${isListening ? 'btn--mic-active' : ''}`}
              onClick={onToggleListening}
              disabled={!isMicSupported || isLocked || isThinking}
              aria-pressed={isListening}
            >
              {isListening ? (
                <>
                  <MicOff size={16} aria-hidden="true" />
                  Stop Microphone
                </>
              ) : (
                <>
                  <Mic size={16} aria-hidden="true" />
                  Start Microphone
                </>
              )}
            </button>

            {!isMicSupported && (
              <span className="helper-hint">
                Voice input unavailable in this browser; text input is active.
              </span>
            )}
          </div>

          <button
            type="button"
            className="btn btn--primary"
            onClick={onSend}
            disabled={isLocked || isThinking || !draftText.trim()}
          >
            <Send size={16} aria-hidden="true" />
            Send
          </button>
        </div>
      </div>
    </section>
  );
}

function isPausedOrCompletedPlaceholder(status: SessionStatus): string {
  if (status === 'paused') {
    return 'Session is paused for trainer support. Resume or start a new session above.';
  }
  if (status === 'completed') {
    return 'Session completed. Review your feedback below or restart to practise again.';
  }
  return 'Type or dictate your response to Margaret...';
}
