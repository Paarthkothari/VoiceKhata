import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT) || 3000;
const WISPR_API_KEY = (process.env.WISPR_API_KEY || '').trim();
const WISPR_ENDPOINT = 'https://platform-api.wisprflow.ai/api/v1/dash/api';
const UPSTREAM_TIMEOUT_MS = 8000;
const MAX_AUDIO_CHARS = 9_000_000; // ~6.7 MB of base64 audio
const ALLOWED_LANGUAGES = new Set(['hi', 'mr', 'en']);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10mb' }));

function fail(res, status, code, message) {
  return res.status(status).json({ success: false, code, message });
}

app.get('/api/status', (_req, res) => {
  res.json({
    status: 'ok',
    voiceConfigured: Boolean(WISPR_API_KEY),
    provider: 'wispr-flow',
  });
});

function sanitizeDictionary(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const word = item.replace(/\s+/g, ' ').trim().slice(0, 64);
    if (!word) continue;
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(word);
    if (out.length >= 50) break;
  }
  return out;
}

app.post('/api/transcribe', async (req, res) => {
  if (!WISPR_API_KEY) {
    return fail(
      res,
      503,
      'WISPR_KEY_NOT_SET',
      'Voice transcription is not configured.'
    );
  }

  const body = req.body || {};
  const { audio, language } = body;

  if (typeof audio !== 'string' || audio.length < 64) {
    return fail(res, 400, 'INVALID_AUDIO', 'A valid audio payload is required.');
  }
  if (audio.length > MAX_AUDIO_CHARS) {
    return fail(res, 413, 'AUDIO_TOO_LARGE', 'Audio is too large.');
  }
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(audio)) {
    return fail(res, 400, 'INVALID_AUDIO', 'Audio must be base64 encoded.');
  }

  const lang = ALLOWED_LANGUAGES.has(language) ? language : 'hi';
  const dictionary = sanitizeDictionary(body.dictionary);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const upstream = await fetch(WISPR_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${WISPR_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        audio,
        language: [lang],
        context: {
          app: { name: 'Voice Khata', type: 'other' },
          dictionary_context: dictionary,
        },
      }),
      signal: controller.signal,
    });

    if (upstream.status === 401 || upstream.status === 403) {
      return fail(
        res,
        502,
        'WISPR_AUTH_FAILED',
        'Voice transcription authentication failed.'
      );
    }
    if (upstream.status === 413) {
      return fail(res, 413, 'AUDIO_TOO_LARGE', 'Audio is too large.');
    }
    if (!upstream.ok) {
      return fail(
        res,
        502,
        'WISPR_UPSTREAM_ERROR',
        'Voice transcription service is unavailable.'
      );
    }

    const data = await upstream.json().catch(() => null);
    if (!data || typeof data.text !== 'string') {
      return fail(
        res,
        502,
        'WISPR_INVALID_RESPONSE',
        'Voice transcription returned an invalid response.'
      );
    }

    const transcript = data.text.replace(/\s+/g, ' ').trim();
    return res.json({
      success: true,
      transcript,
      detectedLanguage:
        typeof data.detected_language === 'string'
          ? data.detected_language
          : null,
    });
  } catch (error) {
    if (error && error.name === 'AbortError') {
      return fail(
        res,
        504,
        'WISPR_TIMEOUT',
        'Voice transcription timed out.'
      );
    }
    return fail(
      res,
      502,
      'WISPR_NETWORK_ERROR',
      'Could not reach the voice transcription service.'
    );
  } finally {
    clearTimeout(timer);
  }
});

// Serve the compiled React app when it exists (production / Docker).
const distDir = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { index: 'index.html', maxAge: '1h' }));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Not found.' });
});

// Body parser / unexpected errors.
app.use((err, _req, res, _next) => {
  if (err && (err.type === 'entity.too.large' || err.status === 413)) {
    return fail(res, 413, 'REQUEST_TOO_LARGE', 'Request body is too large.');
  }
  if (err && err.type === 'entity.parse.failed') {
    return fail(res, 400, 'INVALID_REQUEST', 'Request body must be valid JSON.');
  }
  return fail(res, 500, 'INTERNAL_ERROR', 'Something went wrong.');
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(
    `Voice Khata running on http://0.0.0.0:${PORT} (voice ${
      WISPR_API_KEY ? 'configured' : 'not configured'
    })`
  );
});
