# Masar (مسار) — Local-First Learning & Productivity PWA

**Masar** is a local-first, bilingual (Arabic RTL / English LTR) learning and productivity workspace built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Dexie.js (IndexedDB)**, and **Zustand**.

All user data—YouTube playlists, video progress, Markdown notes, and tasks—lives locally in your browser's IndexedDB with zero external database or login required.

> Legacy v1 (FastAPI + Vanilla JS + PostgreSQL/Supabase) is preserved in Git under the annotated tag `v1-legacy-backup`.

---

## Key Features

- **YouTube Playlists & Video Tracker (`/api/youtube/import`)**
  - Import full YouTube playlists (up to 200 items with durations) via YouTube Data API v3, or single videos via YouTube oEmbed fallback.
  - Track completion per video with circular progress rings, search, and status filters.
- **Smart Markdown Notebook + Gemini AI (`/api/ai`)**
  - Write GitHub-flavored Markdown notes (`react-markdown` + `remark-gfm`) with split/editor/preview modes, tags, `.md` import/export, and playlist/video linking.
  - Built-in Gemini assistant (Summarize, Explain, Quick Quiz, Free Chat) supporting both a server key (`GEMINI_API_KEY`) and user-supplied BYOK (`X-Gemini-Key`).
- **To-Do Board**
  - Organize study tasks across `To Do`, `In Progress`, and `Done` columns with priorities, due dates, playlist links, search, and sorting.
- **Data Portability & PWA Support**
  - Zod-validated JSON backup export (`masar-backup-YYYY-MM-DD.json`) and restore (`Merge` or `Replace All`).
  - Installable PWA (`src/app/manifest.ts` + `public/sw.js`) with Light/Dark/System themes and instant AR (`RTL`) / EN (`LTR`) switching.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js (App Router) + TypeScript |
| Styling & Icons | Tailwind CSS v4 + `lucide-react` |
| Local Database | Dexie.js (IndexedDB) + `dexie-react-hooks` |
| Preferences | Zustand (`persist` to `localStorage`) |
| Validation | Zod |
| AI SDK | `@google/genai` |
| Testing & CI | Vitest + GitHub Actions |

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Optional Environment Variables

Copy `.env.example` to `.env.local` if you want server-side keys:

```env
# Optional: Enables full YouTube playlist import via YouTube Data API v3 (falls back to oEmbed for single videos)
YOUTUBE_API_KEY=

# Optional: Server-side Gemini API key (users can also supply their own key in local Settings / BYOK)
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
```

### 3. Run Locally

```bash
npm run dev
```

Open `http://localhost:3000`.

### 4. Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## Deploying to Vercel

1. Set **Framework Preset** to **Next.js** and keep the **Root Directory** at `./`.
2. Add optional `YOUTUBE_API_KEY`, `GEMINI_API_KEY`, and `GEMINI_MODEL` in Vercel Project Environment Variables.
3. Push `main` (and tags with `git push origin main --tags` if you want `v1-legacy-backup` on GitHub).
