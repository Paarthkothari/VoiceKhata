import { speechLocale } from '../data/translations.js';

export function isSpeechSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

export function cancelSpeech() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore synthesis failures; text is always shown in the UI.
  }
}

function pickVoice(locale) {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices?.() || [];
  if (!voices.length) return null;

  const exact = voices.find(
    (voice) => voice.lang?.toLowerCase() === locale.toLowerCase()
  );
  if (exact) return exact;

  const language = locale.split('-')[0];
  const sameLanguage = voices.filter((voice) =>
    voice.lang?.toLowerCase().startsWith(language)
  );
  const indian = sameLanguage.find((voice) =>
    voice.lang?.toLowerCase().endsWith('-in')
  );
  return indian || sameLanguage[0] || null;
}

export function primeVoices() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.getVoices();
  } catch {
    // Ignore.
  }
}

/**
 * Speak a response. Always resolves through onEnd, even when speech
 * synthesis is unavailable, so the UI can return to idle.
 */
export function speak(text, lang = 'hi', { onStart, onEnd } = {}) {
  if (!text) {
    onEnd?.();
    return false;
  }

  if (!isSpeechSupported()) {
    onEnd?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(text);
    const locale = speechLocale(lang);
    utterance.lang = locale;
    utterance.rate = 0.95;
    utterance.pitch = 1;
    utterance.volume = 1;

    const voice = pickVoice(locale);
    if (voice) utterance.voice = voice;

    let finished = false;
    let fallbackTimer = null;

    const finish = () => {
      if (finished) return;
      finished = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      onEnd?.();
    };

    utterance.onstart = () => onStart?.();
    utterance.onend = finish;
    utterance.onerror = finish;

    fallbackTimer = setTimeout(
      finish,
      Math.min(18000, 4000 + text.length * 120)
    );

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}
