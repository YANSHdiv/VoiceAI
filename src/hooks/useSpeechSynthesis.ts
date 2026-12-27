import { useCallback, useEffect, useRef, useState } from 'react';

const MALE_VOICE_KEYWORDS = [
  'david',
  'mark',
  'george',
  'ryan',
  'thomas',
  'brian',
  'andrew',
  'christopher',
  'eric',
  'guy',
  'roger',
  'steffan',
  'daniel',
  'oliver',
  'arthur',
  'liam',
  'rishi',
  'james',
  'william',
  'male',
];

const FEMALE_VOICE_KEYWORDS = [
  'libby',
  'sonia',
  'hazel',
  'susan',
  'google uk english female',
  'serena',
  'kate',
  'martha',
  'samantha',
  'jenny',
  'aria',
  'ava',
  'emma',
  'zira',
  'karen',
  'moira',
  'fiona',
  'clara',
  'female',
];

function isLikelyMaleVoice(voice: SpeechSynthesisVoice): boolean {
  const name = voice.name.toLowerCase();
  if (name.includes('female')) {
    return false;
  }
  return MALE_VOICE_KEYWORDS.some((keyword) =>
    new RegExp(`\\b${keyword}\\b`, 'i').test(name)
  );
}

export function selectBestVoice(
  voices: SpeechSynthesisVoice[],
  localOnly = false
): SpeechSynthesisVoice | null {
  if (!voices.length) {
    return null;
  }

  const candidateVoices = localOnly ? voices.filter((v) => v.localService) : voices;
  const englishVoices = candidateVoices.filter((v) =>
    v.lang.toLowerCase().startsWith('en')
  );
  const pool = englishVoices.length > 0 ? englishVoices : candidateVoices;
  const femaleOrNeutralPool = pool.filter((v) => !isLikelyMaleVoice(v));
  const preferredPool = femaleOrNeutralPool.length > 0 ? femaleOrNeutralPool : pool;

  // Prefer natural-sounding female voices (and UK/mature English voices for Margaret)
  for (const keyword of FEMALE_VOICE_KEYWORDS) {
    const match = preferredPool.find((v) => v.name.toLowerCase().includes(keyword));
    if (match) {
      return match;
    }
  }

  const gbFemale = preferredPool.find((v) => v.lang.toLowerCase() === 'en-gb');
  return gbFemale ?? preferredPool[0] ?? null;
}

export interface UseSpeechSynthesisResult {
  isSupported: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  error: string | null;
  voiceName: string | null;
  toggleMute: () => void;
  speak: (text: string) => void;
  cancel: () => void;
}

export function useSpeechSynthesis(): UseSpeechSynthesisResult {
  const [isSupported] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedVoice, setSelectedVoice] = useState<SpeechSynthesisVoice | null>(null);

  const isMutedRef = useRef(isMuted);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speakTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);
  const speakRequestIdRef = useRef(0);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    if (!isSupported) {
      return;
    }

    const loadVoices = () => {
      try {
        const available = window.speechSynthesis.getVoices();
        if (available.length > 0) {
          setSelectedVoice(selectBestVoice(available));
        }
      } catch {
        // Ignore voice enumeration errors on restricted environments
      }
    };

    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);

    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [isSupported]);

  const clearTimers = useCallback(() => {
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    speakRequestIdRef.current += 1;
    clearTimers();
    activeUtteranceRef.current = null;

    if (!isSupported) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speech cancellation errors
    }
    setIsSpeaking(false);
  }, [clearTimers, isSupported]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) {
        speakRequestIdRef.current += 1;
        clearTimers();
        activeUtteranceRef.current = null;
        if (isSupported) {
          try {
            window.speechSynthesis.cancel();
          } catch {
            // Ignore
          }
        }
        setIsSpeaking(false);
      }
      return next;
    });
  }, [clearTimers, isSupported]);

  const speak = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || isMutedRef.current) {
        return;
      }

      if (!isSupported) {
        setError(
          'Voice playback (Speech Synthesis) is not supported in this browser. Margaret’s responses remain visible in the transcript.'
        );
        return;
      }

      setError(null);
      clearTimers();
      const requestId = ++speakRequestIdRef.current;

      const startUtterance = (
        voiceToUse: SpeechSynthesisVoice | null,
        allowFallbackRetry: boolean
      ) => {
        if (requestId !== speakRequestIdRef.current || isMutedRef.current) {
          return;
        }

        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }

          const utterance = new SpeechSynthesisUtterance(clean);
          activeUtteranceRef.current = utterance;

          if (voiceToUse) {
            utterance.voice = voiceToUse;
            utterance.lang = voiceToUse.lang;
          } else {
            utterance.lang = 'en-GB';
          }
          utterance.rate = 0.88;
          utterance.pitch = 0.96;

          let started = false;

          utterance.onstart = () => {
            started = true;
            if (watchdogTimerRef.current !== null) {
              window.clearTimeout(watchdogTimerRef.current);
              watchdogTimerRef.current = null;
            }
            if (requestId === speakRequestIdRef.current) {
              setIsSpeaking(true);
            }
          };

          utterance.onend = () => {
            if (watchdogTimerRef.current !== null) {
              window.clearTimeout(watchdogTimerRef.current);
              watchdogTimerRef.current = null;
            }
            if (activeUtteranceRef.current === utterance) {
              activeUtteranceRef.current = null;
            }
            if (requestId === speakRequestIdRef.current) {
              setIsSpeaking(false);
            }
          };

          utterance.onerror = (ev) => {
            if (watchdogTimerRef.current !== null) {
              window.clearTimeout(watchdogTimerRef.current);
              watchdogTimerRef.current = null;
            }
            if (activeUtteranceRef.current === utterance) {
              activeUtteranceRef.current = null;
            }
            if (requestId !== speakRequestIdRef.current) {
              return;
            }
            setIsSpeaking(false);

            if (ev.error === 'interrupted' || ev.error === 'canceled') {
              return;
            }

            if (ev.error === 'not-allowed') {
              setError(
                'Browser autoplay blocked voice playback. Click "Replay Last" to hear Margaret.'
              );
              return;
            }

            if (
              allowFallbackRetry &&
              (ev.error === 'synthesis-failed' ||
                ev.error === 'network' ||
                ev.error === 'audio-busy')
            ) {
              try {
                const voices = window.speechSynthesis.getVoices();
                const localVoice = selectBestVoice(voices, true);
                const fallbackVoice =
                  localVoice && localVoice.name !== voiceToUse?.name ? localVoice : null;
                window.speechSynthesis.cancel();
                speakTimerRef.current = window.setTimeout(() => {
                  startUtterance(fallbackVoice, false);
                }, 60);
                return;
              } catch {
                // Fall through
              }
            }

            setError(
              `Speech playback encountered a browser error (${ev.error}). You can still read Margaret’s response in the transcript.`
            );
          };

          window.speechSynthesis.speak(utterance);

          // Watchdog: detect browsers/webviews where speak() silently stalls without firing onstart
          watchdogTimerRef.current = window.setTimeout(() => {
            watchdogTimerRef.current = null;
            if (
              started ||
              requestId !== speakRequestIdRef.current ||
              isMutedRef.current
            ) {
              return;
            }

            try {
              window.speechSynthesis.cancel();
            } catch {
              // Ignore
            }

            if (allowFallbackRetry && voiceToUse !== null) {
              speakTimerRef.current = window.setTimeout(() => {
                startUtterance(null, false);
              }, 60);
              return;
            }

            activeUtteranceRef.current = null;
            setIsSpeaking(false);
            setError(
              'Voice playback could not start in this browser environment (embedded browsers often restrict Speech Synthesis). Open http://localhost:3001 in Google Chrome or Microsoft Edge for full voice playback; the text transcript remains active.'
            );
          }, 1500);
        } catch {
          activeUtteranceRef.current = null;
          setIsSpeaking(false);
          setError('Unable to play spoken audio in this browser.');
        }
      };

      try {
        const currentVoices = window.speechSynthesis.getVoices();
        const resolvedVoice =
          selectedVoice ?? (currentVoices.length > 0 ? selectBestVoice(currentVoices) : null);

        const wasBusy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
        window.speechSynthesis.cancel();

        if (wasBusy) {
          speakTimerRef.current = window.setTimeout(() => {
            startUtterance(resolvedVoice, true);
          }, 60);
        } else {
          startUtterance(resolvedVoice, true);
        }
      } catch {
        setIsSpeaking(false);
        setError('Unable to play spoken audio in this browser.');
      }
    },
    [clearTimers, isSupported, selectedVoice]
  );

  useEffect(() => {
    return () => {
      speakRequestIdRef.current += 1;
      clearTimers();
      activeUtteranceRef.current = null;
      if (isSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, [clearTimers, isSupported]);

  return {
    isSupported,
    isSpeaking,
    isMuted,
    error,
    voiceName: selectedVoice?.name ?? null,
    toggleMute,
    speak,
    cancel,
  };
}
