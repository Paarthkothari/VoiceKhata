# Voice Khata

A voice-first credit ledger (khata) for Indian kirana shopkeepers. Speak naturally in Hindi, Hinglish, Marathi, or English — or type the same command — and Voice Khata records udhaar, repayments, reminders, and daily totals after an explicit confirmation.

Built for a hackathon: one Docker container, no database, no login, no API key required to try it.

## Try it in one command

```bash
docker compose up --build
```

Open <http://localhost:3000>.

No `.env` file is needed. Without a Wispr Flow key the mic is disabled, but **sample commands, typed commands, and manual entry all work end to end** through the same parser → dialog → ledger pipeline.

To stop:

```bash
docker compose down
```

## Why it is safe to demo without voice

The app never depends on speech recognition for correctness. Voice is only an input method:

| Input | How it works |
| --- | --- |
| Voice | Browser records 16 kHz WAV → server → Wispr Flow → transcript |
| Typed command | Same text parser as voice |
| Sample command | Pre-written text submitted through the same pipeline |
| Manual entry | Form that produces the same structured command |

Every financial change still requires confirmation, and every amount is validated by the ledger.

## Example commands

| Say or type | Result |
| --- | --- |
| `Ramesh ne 450 ka udhaar liya.` | Asks to confirm a ₹450 credit |
| `Sunita ne 200 diye.` | Asks to confirm a ₹200 repayment |
| `Ramesh ka kitna baaki hai?` | Reads the balance (no confirmation needed) |
| `Aaj ka hisaab.` | Daily summary in Asia/Kolkata time |
| `Ramesh ko reminder bhejo.` | Prepares a WhatsApp reminder |
| `Last transaction undo karo.` | Reverses the latest active transaction after confirmation |
| `Naya customer Anil add karo.` | Adds a customer after confirmation |

Supported amounts include digits, Devanagari digits, Hindi/English number words, and Indian units such as `sau`, `hazaar`, `lakh`, and `crore`. Ambiguous amounts and customers are clarified rather than guessed.

Seed customers: Ramesh (₹1,200), Sunita (₹300), Anil (₹0).

## Voice setup (optional)

1. Get an API key from Wispr Flow.
2. Create `.env` from `.env.example`:

   ```bash
   cp .env.example .env
   ```

3. Set the key:

   ```env
   WISPR_API_KEY=your_key_here
   ```

4. Rebuild/restart:

   ```bash
   docker compose up --build
   ```

`GET /api/status` reports `voiceConfigured: true` when the key is present. The key stays on the server and is never sent to the browser.

## Local development

Requires Node 20+.

```bash
npm install
npm --prefix client install
npm --prefix server install

npm run dev:server   # API on :3000
npm run dev:client   # Vite on :5173, proxies /api
```

Build and run the production server locally:

```bash
npm run build
npm start
```

## Tests

```bash
npm test
```

**66 unit tests pass** across three suites:

- `tests/parser.test.js` — multilingual numbers, intents, customer matching, ambiguity, confirmations.
- `tests/ledger.test.js` — balances, paise validation, overpayment rejection, undo, IST summaries, persistence and corruption handling.
- `tests/dialog.test.js` — confirmation gating, double-execution protection, clarifications, large-amount double confirmation, reminders, manual entry, timeouts.

A headless browser E2E run also passed every flow against both the local server and the Docker container: seed state, cancel, credit, reload persistence, repayment, balance query, daily summary, typed command, undo, manual entry, new customer, and no horizontal overflow at 390 px.

## Architecture

```
Browser (React + Vite + Tailwind)
  ├─ audio recorder → WAV → POST /api/transcribe
  ├─ typed / sample / manual input
  ├─ pure dialog state machine  (services/dialog.js)
  ├─ pure parser               (services/parser.js)
  ├─ pure ledger               (services/ledger.js)
  ├─ localStorage persistence
  └─ browser speech synthesis for replies

Node/Express (server/index.js)
  ├─ GET  /api/status
  ├─ POST /api/transcribe  → Wispr Flow
  └─ serves client/dist + SPA fallback
```

The ledger and dialog layers are framework-free and unit-testable. React only renders state and orchestrates audio.

### Data and money rules

- All amounts are stored as **integer paise** (`₹1 = 100`).
- Transactions are immutable records; undo marks a transaction `REVERSED` instead of deleting it.
- A repayment cannot exceed the customer's outstanding balance.
- Daily summaries use the `Asia/Kolkata` calendar day.
- Mutations require confirmation; amounts above ₹5,000 require two confirmations.
- Pending commands expire after two minutes.
- Corrupted localStorage is backed up before the ledger is reset.
- Fuzzy customer matching is deliberately conservative to avoid mixing up similar names.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/status` | Health and whether voice is configured |
| `POST` | `/api/transcribe` | Base64 audio + language → transcript |

`POST /api/transcribe` returns `503 WISPR_KEY_NOT_SET` when no key is configured, and never crashes the app.

## Project structure

```
client/            React app
  src/components/  UI cards, mic, history, manual entry
  src/services/    parser, dialog, ledger, audio, transcription, speech
  src/hooks/       recorder and session orchestration
  src/data/        translations, seed data
server/            Express API and static serving
tests/             Vitest suites
Dockerfile         Multi-stage build, non-root runtime
docker-compose.yml Single service on port 3000
```

## Known limitations

- **Live Wispr Flow transcription was not verified** because no API key was available during development. The adapter, error handling, and keyless fallback are implemented and tested; the external service call itself is the untested boundary.
- Data lives in the browser's `localStorage`, so it is per-browser and per-device. There is no sync or multi-user support by design.
- Reminders open WhatsApp via a `wa.me` link; delivery is not tracked.
- Speech synthesis quality depends on the browser/OS voices.

## Out of scope (intentional)

Authentication, multi-tenancy, inventory, invoices, payment gateways, analytics, external databases, LLM intent parsing, Redis/Kafka, landing pages, and additional speech providers.
