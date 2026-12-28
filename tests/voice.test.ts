import { describe, expect, it } from 'vitest';
import { selectBestVoice } from '../src/hooks/useSpeechSynthesis.js';

function fakeVoice(name: string, lang: string, localService = true): SpeechSynthesisVoice {
  return {
    name,
    lang,
    localService,
    default: false,
    voiceURI: name,
  } as SpeechSynthesisVoice;
}

describe('selectBestVoice', () => {
  it('picks Microsoft Hazel Desktop over Microsoft David Desktop on Windows', () => {
    const voices = [
      fakeVoice('Microsoft David Desktop - English (United States)', 'en-US', true),
      fakeVoice('Microsoft Hazel Desktop - English (Great Britain)', 'en-GB', true),
      fakeVoice('Microsoft Zira Desktop - English (United States)', 'en-US', true),
    ];
    const chosen = selectBestVoice(voices);
    expect(chosen?.name).toContain('Hazel');
  });

  it('never picks male Natural voices like Microsoft Andrew or Ryan over female voices', () => {
    const voices = [
      fakeVoice('Microsoft Andrew Online (Natural) - English (United States)', 'en-US', false),
      fakeVoice('Microsoft Ryan Online (Natural) - English (United Kingdom)', 'en-GB', false),
      fakeVoice('Microsoft Libby Online (Natural) - English (United Kingdom)', 'en-GB', false),
    ];
    const chosen = selectBestVoice(voices);
    expect(chosen?.name).toContain('Libby');
  });

  it('picks Google UK English Female when available in Chrome', () => {
    const voices = [
      fakeVoice('Microsoft David - English (United States)', 'en-US', true),
      fakeVoice('Google UK English Male', 'en-GB', false),
      fakeVoice('Google UK English Female', 'en-GB', false),
    ];
    const chosen = selectBestVoice(voices);
    expect(chosen?.name).toBe('Google UK English Female');
  });
});
