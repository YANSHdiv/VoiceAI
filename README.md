# Margaret – Voice-Based Elderly Care Communication Training Prototype

A web-based communication training prototype where care students practise talking with **Margaret**, a fictional 82-year-old resident with mild memory loss who is reluctant to take a shower.

> **Scope Notice:** This is an educational communication-training prototype—not a clinical tool, diagnostic aid, or general elderly-care chatbot.

---

## Project Overview

Students engage in a real-time voice or text conversation with Margaret to practise:
- **Communication:** Speaking calmly, listening actively, and acknowledging concerns.
- **Consent:** Asking permission, offering choices, and respecting Margaret's right to refuse or postpone personal care.
- **Dignity:** Protecting privacy, autonomy, and treating Margaret as an adult with personal preferences.

---

## Voice-Agent Pipeline

```text
Microphone → Speech Recognition → Conversation Context → Gemini AI Agent → Margaret's Response → Speech Synthesis
```

1. **Microphone:** Captures the student's spoken audio via the browser microphone (`Start Microphone` / `Stop Microphone`).
2. **Speech Recognition:** Converts speech to editable text in the browser using the Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) so the student can verify or edit their phrasing before sending.
3. **Conversation Context:** Combines the full session transcript with structured session memory (Margaret's shared concerns, student accommodations such as warming the bathroom, and tone history).
4. **Gemini AI Agent (or Demo Fallback):** Runs on the Node.js/Express backend (`POST /api/chat`), prioritising student distress detection before calling Google's Gemini API (`@google/genai`) with Margaret's character instructions.
5. **Margaret's Response:** Rendered in the chronological conversation transcript with clear speaker separation.
6. **Speech Synthesis:** Spoken aloud via the browser's `SpeechSynthesis` API at a calm, measured pace (`rate: 0.92`), cancelling any prior utterance to prevent overlapping audio.

---

## Technologies Used

- **Frontend:** React 19, TypeScript, Vite, Lucide icons, Web Speech API (`SpeechRecognition` & `SpeechSynthesis`)
- **Backend:** Node.js, Express, TypeScript (`tsx`)
- **AI SDK:** `@google/genai` (server-side Gemini API integration)
- **Testing:** Vitest

---

## Installation & Execution

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and add your Google Gemini API key:

```bash
cp .env.example .env
```

Environment variables:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Optional (recommended) | *(unset)* | Server-side API key from [Google AI Studio](https://aistudio.google.com/). Never expose this in frontend code or commit `.env`. |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model ID used for Margaret's replies and session feedback. |
| `PORT` | No | `3001` | Port for the Express backend server. |

### 3. Run in development mode

Starts both the Express backend (`http://localhost:3001`) and the Vite frontend (`http://localhost:5173`, proxying `/api` to the backend):

```bash
npm run dev
```

### 4. Build and run in production mode

```bash
npm run build
npm start
```

### 5. Run automated tests

```bash
npm test
```

---

## How Core Features Work

### Microphone & Voice Output
- **Voice Input (`src/hooks/useSpeechRecognition.ts`):** Uses `SpeechRecognition` / `webkitSpeechRecognition` with interim results populated directly into the editable response box, alongside a live `Listening…` indicator. Permission errors (`not-allowed`, `audio-capture`, `no-speech`, `network`) and unsupported browsers display a clear notice while keeping the text input and `Send` button fully functional.
- **Voice Output (`src/hooks/useSpeechSynthesis.ts`):** Automatically speaks Margaret's responses using an available natural English voice at a calm pace (`rate: 0.92`, `pitch: 1.0`). Calling `window.speechSynthesis.cancel()` before speaking prevents overlapping audio. Includes `Mute / Unmute` and `Replay Last` controls.

### Conversation Memory
- Maintained temporarily in browser session state (`messages` and `ConversationMemory`) and sent to `POST /api/chat` on each turn.
- Tracks Margaret's revealed concerns (`cold_bathroom`, `privacy`, `independence`, etc.), student accommodations (`warm_bathroom` promised vs completed, `offer_later`, `privacy_assurance`), and interaction style counts.
- For example, if the student offers to warm the bathroom early in the session and later confirms *"I've made sure the bathroom is warm now"*, Margaret recalls the earlier discussion and responds accordingly.
- Clicking **Restart Session** clears all temporary memory and starts fresh; no audio recordings or personal data are persisted.

### Distress Detection & Trainer Support
- `server/services/distressDetector.ts` runs **before** character generation on every turn.
- Recognises explicit first-person distress phrases (e.g., *"I'm feeling overwhelmed"*, *"I'm getting really upset"*, *"I don't know what to do anymore"*, *"I want to stop this exercise"*) as well as contextual expressions of personal struggle.
- Distinguishes genuine student distress from forceful roleplay phrases directed at Margaret (e.g., *"Stop making excuses"* or *"Come on, we need to get this done"*).
- When triggered—or when the student clicks **Help / Speak to Trainer**—the app immediately stops speech output, pauses the roleplay, preserves the transcript, and displays the trainer-support notice without judgement or penalty.

### End-of-Session Feedback
- Clicking **End Session** sends the transcript to `POST /api/feedback` (`server/services/feedbackGenerator.ts`).
- Produces structured feedback across **Communication**, **Consent**, and **Dignity**, plus an **Overall takeaway**, explicitly rewarding respectful acceptance of refusal rather than persuading Margaret to shower.

---

## Known Limitations & Fallback Behaviour

- **Missing or Failing Gemini API Key:** When `GEMINI_API_KEY` is unset, invalid, or times out, the backend automatically switches to `server/services/fallbackAgent.ts` (and deterministic transcript evaluation for feedback). The UI displays a clear **Demo Fallback Mode** badge and notice banner so users always know when rule-based fallback responses are being used.
- **Browser Speech API Support:** `SpeechRecognition` is supported primarily in Chromium-based browsers (Chrome, Edge) and Safari, and requires HTTPS or `localhost` microphone permission. Firefox and headless browsers typically lack `SpeechRecognition`; text input remains available as a full fallback.
- **Voice Selection:** Available `SpeechSynthesis` voices vary by operating system and browser.

---

## Out-of-Scope Features (Not Implemented in This Prototype)

To keep this prototype focused and lightweight, the following capabilities are intentionally outside its scope:
- Retrieval-Augmented Generation (RAG) or external clinical knowledge bases
- Persistent databases, user accounts, or audio recording storage
- 2D/3D avatar video generation or lip-sync rendering
- WebRTC media streaming or external third-party speech/STT/TTS providers
