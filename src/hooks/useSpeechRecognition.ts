import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: ((this: SpeechRecognitionInstance, ev: Event) => unknown) | null;
  onresult: ((this: SpeechRecognitionInstance, ev: SpeechRecognitionEventLike) => unknown) | null;
  onerror: ((this: SpeechRecognitionInstance, ev: SpeechRecognitionErrorEventLike) => unknown) | null;
  onend: ((this: SpeechRecognitionInstance, ev: Event) => unknown) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

function mapSpeechErrorMessage(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was denied or blocked by the browser. Allow microphone permission in Chrome/Edge on http://localhost:3001 or type your message below.';
    case 'audio-capture':
      return 'No working microphone was detected. Check your Windows/browser microphone input device or type your message below.';
    case 'no-speech':
      return 'No speech was detected before the microphone timed out. Speak closer to the microphone or type your message below.';
    case 'network':
      return 'Speech recognition could not reach the browser speech service (this happens in embedded IDE browsers or offline environments). Open http://localhost:3001 in Google Chrome or Microsoft Edge for voice input, or type your message below.';
    case 'aborted':
      return '';
    default:
      return `Microphone input stopped (${errorCode}). You can continue by typing below.`;
  }
}

export interface StopListeningOptions {
  discardPending?: boolean;
}

export interface UseSpeechRecognitionResult {
  isSupported: boolean;
  isListening: boolean;
  error: string | null;
  clearError: () => void;
  startListening: (onTranscript: (text: string, isFinal: boolean) => void) => void;
  stopListening: (options?: StopListeningOptions) => void;
}

export function useSpeechRecognition(): UseSpeechRecognitionResult {
  const [isSupported] = useState<boolean>(() => getSpeechRecognitionConstructor() !== null);
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const sessionIdRef = useRef(0);
  const manualStopRef = useRef(false);
  const receivedResultRef = useRef(false);
  const hadErrorRef = useRef(false);

  const stopListening = useCallback((options?: StopListeningOptions) => {
    manualStopRef.current = true;
    const discardPending = options?.discardPending ?? false;
    const instance = recognitionRef.current;

    if (discardPending) {
      sessionIdRef.current += 1;
      recognitionRef.current = null;
    }

    if (instance) {
      if (discardPending) {
        instance.onstart = null;
        instance.onresult = null;
        instance.onerror = null;
        instance.onend = null;
      }
      try {
        if (discardPending) {
          instance.abort();
        } else {
          instance.stop();
        }
      } catch {
        // Ignore if already stopped
      }
    }
    setIsListening(false);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const startListening = useCallback(
    (onTranscript: (text: string, isFinal: boolean) => void) => {
      const RecognitionCtor = getSpeechRecognitionConstructor();
      if (!RecognitionCtor) {
        setError(
          'Speech recognition is not supported in this browser. Please type your response below.'
        );
        return;
      }

      if (recognitionRef.current) {
        manualStopRef.current = true;
        const old = recognitionRef.current;
        old.onstart = null;
        old.onresult = null;
        old.onerror = null;
        old.onend = null;
        try {
          old.abort();
        } catch {
          // Ignore cleanup errors
        }
        recognitionRef.current = null;
      }

      const activeSessionId = ++sessionIdRef.current;
      manualStopRef.current = false;
      receivedResultRef.current = false;
      hadErrorRef.current = false;
      setError(null);

      const recognition = new RecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang =
        typeof navigator !== 'undefined' && navigator.language?.startsWith('en')
          ? navigator.language
          : 'en-GB';

      recognition.onstart = () => {
        if (sessionIdRef.current !== activeSessionId) {
          return;
        }
        setIsListening(true);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        if (sessionIdRef.current !== activeSessionId) {
          return;
        }

        const parts: string[] = [];
        let hasFinal = false;

        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const segment = result[0]?.transcript?.trim();
          if (segment) {
            parts.push(segment);
          }
          if (result.isFinal) {
            hasFinal = true;
          }
        }

        const cleaned = parts.join(' ').replace(/\s+/g, ' ').trim();
        if (cleaned) {
          receivedResultRef.current = true;
          onTranscript(cleaned, hasFinal);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (sessionIdRef.current !== activeSessionId) {
          return;
        }
        const message = mapSpeechErrorMessage(event.error);
        if (message) {
          hadErrorRef.current = true;
          setError(message);
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        if (sessionIdRef.current !== activeSessionId) {
          return;
        }
        setIsListening(false);
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        if (
          !manualStopRef.current &&
          !receivedResultRef.current &&
          !hadErrorRef.current
        ) {
          setError(
            'Microphone turned off before capturing speech. Please check microphone permissions or open http://localhost:3001 in Google Chrome or Microsoft Edge (or type below).'
          );
        }
      };

      recognitionRef.current = recognition;

      try {
        recognition.start();
      } catch {
        setError(
          'Could not start microphone listening. Please check browser permissions or type below.'
        );
        setIsListening(false);
        recognitionRef.current = null;
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      manualStopRef.current = true;
      if (recognitionRef.current) {
        const old = recognitionRef.current;
        old.onstart = null;
        old.onresult = null;
        old.onerror = null;
        old.onend = null;
        try {
          old.abort();
        } catch {
          // Ignore unmount cleanup errors
        }
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    error,
    clearError,
    startListening,
    stopListening,
  };
}
