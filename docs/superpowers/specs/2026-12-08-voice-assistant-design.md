# Masar Real-Time Voice Assistant — Design Spec

**Date:** 2026-12-08  
**Status:** Draft for Review  
**Model:** `gemini-3.8-live` (Gemini Live API via `@google/genai`)

---

## 1. Purpose & Goals

Add a real-time, bidirectional voice assistant to **Masar** so users can converse naturally in Arabic (including Egyptian Arabic) and English, get greeted with a daily briefing upon opening the app, study/discuss their notes and courses, and control their local-first workspace (Tasks, Notes, Playlists/Videos) completely hands-free.

### Agreed Requirements
- **Real-time Voice Engine:** Gemini Live API (`gemini-3.8-live`) over WebSockets with low-latency audio streaming, barge-in interruption, and live input/output transcriptions.
- **Full Workspace Control:** Read, create, update, complete, and delete Tasks, Notes, and Playlists/Videos directly in Masar's local Dexie IndexedDB (`src/lib/db.ts`), plus navigate between workspace tabs.
- **Delete Safety Gate:** Non-destructive actions execute immediately; destructive actions (`delete_task`, `delete_note`, `delete_playlist`) require explicit spoken user confirmation before execution, enforced both in system instructions and in tool execution code (`confirmed: true`).
- **Primary Landing Experience:** A dedicated `assistant` tab placed first in the Sidebar (`Sidebar.tsx`) and Desktop Rail (`AppShell.tsx`), set as the default initial tab in `WorkspaceClient.tsx`.
- **Auto-Greeting on Entry:** On entering the site, the assistant attempts to connect and greet the user by voice with a brief summary of their day (pending/overdue tasks and active playlist). If browser autoplay or microphone permission policy blocks automatic startup before a user gesture, the UI displays an immediate one-tap greeting/start trigger that starts the session and greeting on the first click.
- **Bilingual & RTL-Ready:** Supports both Arabic (`dir="rtl"`) and English (`dir="ltr"`), matching Masar's `i18n.ts` and visual design tokens (`#141518`, `#DDF867`, `#F4F5F7`, `masar-card`).

---

## 2. Architecture Overview

We use **direct browser-to-Gemini Live WebSockets authenticated via server-minted Ephemeral Tokens**. This minimizes voice latency (no proxy hop), works cleanly on serverless Next.js deployments (e.g., Vercel), and never exposes the server's `GEMINI_API_KEY` to the client.

```mermaid
flowchart LR
    UI["VoiceAssistantWorkspace\n(React UI + Orb + Transcript)"]
    Session["liveSession.ts\n(@google/genai Live WebSocket)"]
    Audio["audioEngine.ts\n(AudioWorklet PCM 16kHz / 24kHz)"]
    Tools["masarTools.ts\n(Zod-validated Tool Executor)"]
    DB[("Dexie IndexedDB\n(tasks, notes, playlists, videos)")]
    TokenAPI["POST /api/ai/live-token\n(Next.js Route Handler)"]
    Gemini["Gemini Live API\n(gemini-3.8-live)"]

    UI --> Session
    Session --> TokenAPI
    TokenAPI -->|ai.authTokens.create| Gemini
    TokenAPI -->|ephemeral token| Session
    Audio <-->|PCM 16kHz / 24kHz| Session
    Session <-->|WebSocket Audio + Tools| Gemini
    Session -->|NON_BLOCKING toolCall| Tools
    Tools <--> DB
    Tools -->|toolResponse| Session
```

---

## 3. Component & Module Design

### 3.1 Ephemeral Token Endpoint (`src/app/api/ai/live-token/route.ts`)
- **Method:** `POST`
- **Auth Resolution:** Mirrors `src/app/api/ai/route.ts` — checks `X-Gemini-Key` header (BYOK from Settings) first, then falls back to `process.env.GEMINI_API_KEY`. Returns `400` with a clear error message if neither is configured.
- **Behavior:**
  - Creates a `GoogleGenAI` client with `{ apiKey, httpOptions: { apiVersion: 'v1alpha' } }` (required for ephemeral tokens).
  - Calls `ai.authTokens.create({ config: { uses: 1, expireTime, newSessionExpireTime } })` with a short lifetime (e.g., `newSessionExpireTime`: +2 min, `expireTime`: +30 min).
  - Returns `{ token: authToken.name, model: 'gemini-3.8-live', expiresAt }` with status `200`.
  - Never echoes or logs the underlying API key.
  - Returns `502` on upstream Gemini errors without leaking internal secrets.

### 3.2 Audio Engine (`src/lib/voice/audioEngine.ts` + `public/worklets/pcm-processor.js`)
- **Capture (Mic → PCM 16kHz):**
  - Requests microphone access via `navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })`.
  - Loads `/worklets/pcm-processor.js` into an `AudioContext`.
  - Downsamples browser audio to 16kHz Int16 mono PCM, encodes chunks to base64, and invokes `onAudioChunk(base64Pcm16)` + `onInputLevel(rms)` (0..1) for visual feedback.
  - Supports `setMuted(boolean)`: when muted, stops sending audio frames and signals `audioStreamEnd: true` (Hybrid VAD) so Gemini finalizes the user's turn cleanly.
- **Playback (PCM 24kHz → Speaker):**
  - Decodes base64 Int16 PCM @ 24kHz into `Float32Array` `AudioBuffer`s and schedules them seamlessly on a dedicated playback `AudioContext` using a monotonic `nextStartTime` cursor (gapless streaming).
  - Exposes `clearPlaybackQueue()` called immediately on `serverContent.interrupted === true` to support instant barge-in interruption.
  - Computes output RMS level (`onOutputLevel`) so the Voice Orb animates in sync with the assistant's voice.
- **Pure Helpers (`src/lib/voice/pcmUtils.ts`):**
  - Pure, unit-testable functions for `float32ToInt16Pcm`, `int16PcmToFloat32`, `downsampleBuffer`, `bytesToBase64`, and `base64ToBytes`.

### 3.3 Masar Tool Declarations & Executor (`src/lib/voice/masarTools.ts`)
All tools are declared with `behavior: 'NON_BLOCKING'` for `gemini-3.8-live` and validated with Zod before touching `db` (`src/lib/db.ts`).

| Tool Name | Purpose | Destructive? |
|---|---|---|
| `get_workspace_summary` | Returns counts of tasks (todo/in_progress/done/overdue), recent notes, and playlists with completion stats. | No |
| `list_tasks` | Lists tasks with optional `status`, `priority`, or `search` filter. | No |
| `create_task` | Creates a new `TaskItem` (`title`, optional `description`, `priority`, `dueDate`, `playlistId`). | No |
| `update_task` | Updates an existing task by `id` (or title match) for `title`, `description`, `status`, `priority`, `dueDate`. | No |
| `complete_task` | Marks a task `status: 'done'`. | No |
| `delete_task` | Deletes a task by `id`. Requires `confirmed: true`. | **Yes** |
| `list_notes` | Lists notes (id, title, tags, snippet) with optional `search` query. | No |
| `get_note` | Reads full Markdown content of a specific note by `id`. | No |
| `create_note` | Creates a new `Note` (`title`, `content` in Markdown, optional `tags`, `playlistId`). | No |
| `update_note` | Replaces or appends (`mode: 'replace' | 'append'`) content on an existing note. | No |
| `delete_note` | Deletes a note by `id`. Requires `confirmed: true`. | **Yes** |
| `list_playlists` | Lists all playlists with video completion progress (`done/total`). | No |
| `get_playlist_videos` | Lists videos inside a playlist (`id`, `title`, `position`, `completed`). | No |
| `toggle_video_completed` | Marks a video completed or incomplete (`videoId`, `completed`). | No |
| `delete_playlist` | Deletes a playlist and its videos in a Dexie transaction. Requires `confirmed: true`. | **Yes** |
| `navigate_to_tab` | Navigates the Masar UI to `'assistant' | 'home' | 'playlists' | 'notes' | 'tasks' | 'settings'`. | No |

**Delete Confirmation Enforcement:**
- Each delete tool schema includes `confirmed: boolean`.
- If `confirmed !== true`, the executor refuses to delete and returns `{ ok: false, requiresConfirmation: true, message: 'Deletion blocked: ask the user to explicitly confirm before calling again with confirmed=true.' }`.
- Every executed tool emits an `ActionEvent` (summary, entity type, optional entity/tab target) so the UI can display interactive confirmation chips.

### 3.4 Live Session Manager (`src/lib/voice/liveSession.ts`)
- Manages the full lifecycle: `idle` → `connecting` → `listening` | `speaking` | `thinking` → `error` | `closed`.
- Fetches an ephemeral token from `/api/ai/live-token` (passing `X-Gemini-Key` if configured in `useSettingsStore`).
- Connects via `new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: 'v1alpha' } }).live.connect({ model: 'gemini-3.8-live', config, callbacks })`:
  - `responseModalities: [Modality.AUDIO]`
  - `inputAudioTranscription: {}` and `outputAudioTranscription: {}`
  - `contextWindowCompression: { slidingWindow: {} }` (prevents 15-minute cutoff)
  - `systemInstruction` tailored to Masar (bilingual Arabic/Egyptian Arabic & English, concise natural spoken responses, always confirm before destructive deletions, proactive study/productivity helper).
  - `tools: [{ functionDeclarations: MASAR_TOOL_DECLARATIONS }]`
- **Auto-Greeting Trigger:** Immediately after `onopen`, reads a lightweight workspace snapshot from Dexie (counts of `todo` / `in_progress` tasks, today's due tasks, most recently updated playlist) and sends an initial `sendRealtimeInput({ text })` instruction asking the assistant to warmly greet the user in their current app language (`ar` or `en`) and briefly mention what's on their plate today.
- **Server Message Processing:** Processes **all** parts of every `serverContent` event (audio `inlineData`, `inputTranscription`, `outputTranscription`, `interrupted`, `turnComplete`) plus `toolCall` (executes tools via `masarTools.ts` and replies via `session.sendToolResponse(...)`).
- **Text Input Support:** Exposes `sendText(text: string)` via `session.sendRealtimeInput({ text })` so users can also type during a live voice session.
- **Cleanup:** Properly closes WebSocket, stops microphone tracks, and closes `AudioContext`s on end/unmount.

### 3.5 UI & Navigation Integration
- **Navigation Updates:**
  - `src/components/layout/Sidebar.tsx`: Extend `NavTab` with `'assistant'` as the first item in `WORKSPACE_ITEMS` (using `Mic` or `AudioWaveform` icon from `lucide-react`).
  - `src/components/layout/AppShell.tsx`: Add `'assistant'` as the first item in `RAIL_ITEMS` and update default `initialTab` to `'assistant'`.
  - `src/components/WorkspaceClient.tsx`: Set `useState<NavTab>('assistant')` as the default landing tab and render `<VoiceAssistantWorkspace onNavigate={setActiveTab} ... />` when `activeTab === 'assistant'`.
  - `src/lib/i18n.ts`: Add complete Arabic and English translations for `nav.assistant`, `header.breadcrumbs.assistant`, and `voice.*` strings.
- **Voice Assistant Workspace (`src/components/voice/VoiceAssistantWorkspace.tsx`):**
  - **Hero Stage (Center):** Interactive animated Voice Orb (`VoiceOrb.tsx`) reacting smoothly to mic/assistant audio levels, displaying current status badge (Connecting / Listening / Speaking / Executing tool / Tap to start greeting).
  - **Auto-Greeting & Autoplay Fallback:** On initial mount, attempts to start the session automatically if an API key is available or server-configured. If the browser throws `NotAllowedError` / `AudioContext.state === 'suspended'` due to autoplay or mic gesture requirements, switches cleanly to a `needs_gesture` state with a prominent, inviting one-tap button/orb (*"اضغط للترحيب وبدء المحادثة"* / *"Tap to start greeting & talk"*).
  - **Primary Controls:** Start/End Call button, Mute/Unmute Mic button, and optional Quick Prompt Chips (e.g., *"رتّب يومي"* / *"إيه اللي ورايا النهارده؟"* / *"امتحني في آخر ملاحظة"*).
  - **Live Transcript & Action Feed:** Clean scrollable conversation log showing user & assistant transcripts plus compact Action Chips whenever the assistant creates/updates/completes/deletes an item (with a one-click jump to that tab).
  - **Optional Text Input Bar:** Lets users type a message or paste a question mid-call.
  - **Accessibility & Mobile-First:** Full keyboard support, `aria-live="polite"` for status announcements, 44px+ touch targets on mobile, `prefers-reduced-motion` support on Orb animations, and CSS logical properties for RTL/LTR.

---

## 4. Error Handling & Edge Cases

| Scenario | Behavior |
|---|---|
| Missing Gemini API Key | Token endpoint returns `400`; UI displays clear bilingual guidance with a direct button to open `settings`. |
| Browser blocks autoplay / mic before gesture | Gracefully enters `needs_gesture` state (no scary red error); one tap on the Orb or Start button resumes `AudioContext`, requests mic, and triggers the greeting immediately. |
| Microphone permission denied | Shows clear recovery message explaining how to enable mic permission, while still allowing text-to-voice interaction if desired. |
| Network drop / WebSocket close / GoAway | Updates status to disconnected with a one-click "Reconnect" button; safely releases audio resources without memory leaks. |
| Tool execution error (e.g., task ID not found) | Returns structured `{ ok: false, error }` in `sendToolResponse` so the assistant naturally informs the user by voice instead of crashing. |
| User interrupts assistant mid-sentence | `serverContent.interrupted` immediately clears the playback queue so the assistant stops speaking within milliseconds. |

---

## 5. Testing Strategy (Vitest)

1. **`tests/live-token-route.test.ts`:**
   - Rejects requests when neither `X-Gemini-Key` nor `GEMINI_API_KEY` is present (`400`).
   - Uses `X-Gemini-Key` over server key when both exist.
   - Mints ephemeral token via `ai.authTokens.create`, returns `{ token, model, expiresAt }`, and never exposes the raw API key in the response.
   - Returns `502` gracefully if Gemini API throws.
2. **`tests/masar-tools.test.ts`:**
   - Tests task CRUD (`create_task`, `list_tasks`, `update_task`, `complete_task`, `delete_task`), note CRUD (`create_note`, `update_note` replace & append, `delete_note`), playlist progress (`list_playlists`, `get_playlist_videos`, `toggle_video_completed`, `delete_playlist`), and `get_workspace_summary`.
   - Verifies that `delete_task`, `delete_note`, and `delete_playlist` refuse deletion when `confirmed` is `false` or omitted, and succeed when `confirmed: true`.
3. **`tests/pcm-utils.test.ts`:**
   - Tests Float32 ↔ Int16 PCM conversion accuracy and clamping, downsampling (e.g., 48kHz → 16kHz), and base64 round-tripping.
4. **Verification:** Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` before completion.
