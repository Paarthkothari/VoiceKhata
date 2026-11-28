import { blobToWav16k, bytesToBase64 } from './audio.js';

export class TranscriptionError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'TranscriptionError';
    this.code = code;
  }
}

const CLIENT_TIMEOUT_MS = 20000;

export async function transcribeAudio(blob, { language = 'hi', dictionary = [] } = {}) {
  let wav;
  try {
    wav = await blobToWav16k(blob);
  } catch (error) {
    throw new TranscriptionError(
      error.code || 'AUDIO_CONVERSION_FAILED',
      error.message || 'Could not prepare the recording.'
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  let response;
  try {
    response = await fetch('/api/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio: bytesToBase64(wav),
        language,
        dictionary,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new TranscriptionError(
        'TRANSCRIBE_TIMEOUT',
        'Voice transcription timed out.'
      );
    }
    throw new TranscriptionError(
      'NETWORK_ERROR',
      'Could not reach the transcription service.'
    );
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => null);

  if (!response.ok || !data?.success) {
    throw new TranscriptionError(
      data?.code || 'TRANSCRIBE_FAILED',
      data?.message || 'Voice transcription failed.'
    );
  }

  return {
    transcript: typeof data.transcript === 'string' ? data.transcript : '',
    detectedLanguage: data.detectedLanguage || null,
  };
}
