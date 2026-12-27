import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Info } from 'lucide-react';
import type {
  ChatMessage,
  ConversationMemory,
  PauseReason,
  ResponseMode,
  SessionFeedback,
  SessionStatus,
} from '../shared/types';
import { ConversationLog } from './components/ConversationLog';
import { DistressBanner } from './components/DistressBanner';
import { FeedbackPanel } from './components/FeedbackPanel';
import { Header } from './components/Header';
import { ResidentCard } from './components/ResidentCard';
import { useSpeechRecognition } from './hooks/useSpeechRecognition';
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis';
import {
  fetchSessionHealth,
  requestSessionFeedback,
  sendStudentTurn,
} from './services/api';

const DEFAULT_OPENING_LINE =
  "Oh, good morning, dear. Thank you for popping in, though if you've come about that shower, I really don't think I'm up to it just now.";

const DEFAULT_DISTRESS_MESSAGE =
  "Let's pause the exercise here. You do not need to continue if you are feeling uncomfortable or overwhelmed. Please speak with your trainer or supervisor for support.";

function createEmptyMemory(): ConversationMemory {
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

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createOpeningMessage(text: string): ChatMessage {
  return {
    id: createId(),
    role: 'margaret',
    text,
    timestamp: new Date().toISOString(),
  };
}

export function App() {
  const [openingLine, setOpeningLine] = useState(DEFAULT_OPENING_LINE);
  const [distressMessage, setDistressMessage] = useState(DEFAULT_DISTRESS_MESSAGE);
  const [mode, setMode] = useState<ResponseMode>('fallback');
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createOpeningMessage(DEFAULT_OPENING_LINE),
  ]);
  const [memory, setMemory] = useState<ConversationMemory>(createEmptyMemory);
  const [draftText, setDraftText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isGeneratingFeedback, setIsGeneratingFeedback] = useState(false);
  const [pauseReason, setPauseReason] = useState<PauseReason>(null);
  const [feedback, setFeedback] = useState<SessionFeedback | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const speechRec = useSpeechRecognition();
  const speechSynth = useSpeechSynthesis();
  const draftPrefixRef = useRef('');

  useEffect(() => {
    let active = true;
    fetchSessionHealth()
      .then((health) => {
        if (!active) {
          return;
        }
        setMode(health.mode);
        setOpeningLine(health.openingLine);
        setDistressMessage(health.distressPauseMessage);
        if (!health.geminiConfigured) {
          setFallbackNotice(
            'Gemini API key is not configured on the server. Running in local rule-based demo fallback mode.'
          );
        } else {
          setFallbackNotice(null);
        }
        setMessages((prev) => {
          if (prev.length === 1 && prev[0].role === 'margaret') {
            return [{ ...prev[0], text: health.openingLine }];
          }
          return prev;
        });
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setApiError(
          'Unable to reach the training server. Please confirm the backend is running and try again.'
        );
      });

    return () => {
      active = false;
    };
  }, []);

  const derivedStatus: SessionStatus = useMemo(() => {
    if (pauseReason !== null) {
      return 'paused';
    }
    if (feedback !== null) {
      return 'completed';
    }
    if (isThinking) {
      return 'thinking';
    }
    if (speechRec.isListening) {
      return 'listening';
    }
    if (speechSynth.isSpeaking) {
      return 'speaking';
    }
    return 'ready';
  }, [
    feedback,
    isThinking,
    pauseReason,
    speechRec.isListening,
    speechSynth.isSpeaking,
  ]);

  const hasStudentMessages = useMemo(
    () => messages.some((m) => m.role === 'student'),
    [messages]
  );

  const lastMargaretMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'margaret') {
        return messages[i];
      }
    }
    return null;
  }, [messages]);

  const handleToggleListening = useCallback(() => {
    if (speechRec.isListening) {
      speechRec.stopListening();
      return;
    }
    // Stop Margaret speaking before listening so the mic doesn't capture TTS audio
    speechSynth.cancel();
    setApiError(null);
    draftPrefixRef.current = draftText.trim();

    speechRec.startListening((recognized) => {
      const prefix = draftPrefixRef.current;
      const combined = prefix ? `${prefix} ${recognized}` : recognized;
      setDraftText(combined);
    });
  }, [draftText, speechRec, speechSynth]);

  const handleSend = useCallback(async () => {
    const trimmed = draftText.trim();
    if (!trimmed || isThinking || pauseReason !== null || feedback !== null) {
      return;
    }

    // Discard any pending recognition events so sent text never repopulates the input
    speechRec.stopListening({ discardPending: true });
    draftPrefixRef.current = '';
    speechSynth.cancel();
    setApiError(null);

    const studentMsg: ChatMessage = {
      id: createId(),
      role: 'student',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, studentMsg];
    setMessages(nextHistory);
    setDraftText('');
    setIsThinking(true);

    try {
      const result = await sendStudentTurn(trimmed, nextHistory, memory);

      setMode(result.mode);
      setMemory(result.memory);

      if (result.mode === 'fallback' && result.fallbackReason) {
        setFallbackNotice(result.fallbackReason);
      } else if (result.mode === 'gemini') {
        setFallbackNotice(null);
      }

      if (result.distressTriggered) {
        speechSynth.cancel();
        speechRec.stopListening();
        setPauseReason('distress_detected');
        if (result.pauseMessage) {
          setDistressMessage(result.pauseMessage);
        }
        return;
      }

      const margaretMsg: ChatMessage = {
        id: createId(),
        role: 'margaret',
        text: result.reply,
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, margaretMsg]);
      speechSynth.speak(result.reply);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to receive a response from Margaret.';
      setApiError(`${msg} Please try sending your message again.`);
    } finally {
      setIsThinking(false);
    }
  }, [
    draftText,
    feedback,
    isThinking,
    memory,
    messages,
    pauseReason,
    speechRec,
    speechSynth,
  ]);

  const handleTriggerHelp = useCallback(() => {
    speechRec.stopListening();
    speechSynth.cancel();
    setPauseReason('manual_help');
  }, [speechRec, speechSynth]);

  const handleResumeSession = useCallback(() => {
    setPauseReason(null);
    setApiError(null);
  }, []);

  const handleEndSession = useCallback(async () => {
    if (!hasStudentMessages || isGeneratingFeedback) {
      return;
    }

    speechRec.stopListening();
    speechSynth.cancel();
    setApiError(null);
    setIsGeneratingFeedback(true);

    try {
      const result = await requestSessionFeedback(messages, memory);
      setFeedback(result);
      setMode(result.mode);
      if (result.mode === 'fallback' && result.fallbackReason) {
        setFallbackNotice(result.fallbackReason);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to generate session feedback.';
      setApiError(msg);
    } finally {
      setIsGeneratingFeedback(false);
    }
  }, [
    hasStudentMessages,
    isGeneratingFeedback,
    memory,
    messages,
    speechRec,
    speechSynth,
  ]);

  const handleRestartSession = useCallback(() => {
    speechRec.stopListening({ discardPending: true });
    speechRec.clearError();
    draftPrefixRef.current = '';
    speechSynth.cancel();
    setMessages([createOpeningMessage(openingLine)]);
    setMemory(createEmptyMemory());
    setDraftText('');
    setPauseReason(null);
    setFeedback(null);
    setApiError(null);
    setIsThinking(false);
    setIsGeneratingFeedback(false);
    speechSynth.speak(openingLine);
  }, [openingLine, speechRec, speechSynth]);

  const handleReplayLast = useCallback(() => {
    if (lastMargaretMessage) {
      speechSynth.speak(lastMargaretMessage.text);
    }
  }, [lastMargaretMessage, speechSynth]);

  return (
    <div className="app-shell">
      <Header status={derivedStatus} mode={mode} />

      <main className="main-layout">
        <ResidentCard
          status={derivedStatus}
          hasStudentMessages={hasStudentMessages}
          isGeneratingFeedback={isGeneratingFeedback}
          onTriggerHelp={handleTriggerHelp}
          onEndSession={handleEndSession}
          onRestartSession={handleRestartSession}
        />

        <div className="workspace-column">
          {fallbackNotice && (
            <div className="notice-banner notice-banner--warning" role="status">
              <Info size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                <strong>Demo Fallback Mode:</strong> {fallbackNotice}
              </span>
            </div>
          )}

          {apiError && (
            <div className="notice-banner notice-banner--error" role="alert">
              <AlertCircle
                size={18}
                aria-hidden="true"
                style={{ flexShrink: 0, marginTop: 2 }}
              />
              <span>{apiError}</span>
            </div>
          )}

          {speechSynth.error && (
            <div className="notice-banner notice-banner--warning" role="status">
              <Info size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{speechSynth.error}</span>
            </div>
          )}

          {pauseReason !== null && (
            <DistressBanner
              message={distressMessage}
              reason={pauseReason}
              onResume={handleResumeSession}
              onRestart={handleRestartSession}
            />
          )}

          <ConversationLog
            messages={messages}
            draftText={draftText}
            onDraftChange={setDraftText}
            onSend={handleSend}
            status={derivedStatus}
            isListening={speechRec.isListening}
            isMicSupported={speechRec.isSupported}
            micError={speechRec.error}
            isSpeechSupported={speechSynth.isSupported}
            isMuted={speechSynth.isMuted}
            canReplayLast={Boolean(lastMargaretMessage)}
            onToggleListening={handleToggleListening}
            onToggleMute={speechSynth.toggleMute}
            onReplayLast={handleReplayLast}
          />

          {feedback && (
            <FeedbackPanel feedback={feedback} onRestart={handleRestartSession} />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
