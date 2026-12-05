# The World is Your Oyster

A responsive, Monet-inspired watercolor field journal for adults 18+, inspired by the **Odyssey Plans** exercise from Stanford’s *Designing Your Life*.

Answer five questions, explore three five-year versions of your life imagined with **Google Gemini**, paint each one into an eight-second watercolor film with **Google Veo**, reflect and rate each future, compare them side by side, and save one small experiment to try this week.

---

## Features

- **Enchanted dusk watercolor UI** — Fraunces headings, Nunito body (`>= 18px`), Monet water-lily palette on cream paper (`#FBF6EC`), torn watercolor paper cards, pigment-pool buttons, pond-shaped video frames, and five luminous lily-pad progress indicators.
- **No accounts, no database** — Answers, stories, ratings, video jobs, settings, and weekly first steps stay in browser `localStorage`, and generated video files are cached locally in `IndexedDB`.
- **Google Gemini + Veo server relay** — Keeps API credentials strictly server-side using the official `@google/genai` SDK for structured JSON text generation and asynchronous Veo video jobs, and streams generated video bytes safely to the browser.
- **Resilient & accessible** — Independent parallel video jobs with duplicate-tap protection, local per-card retry (`"The pond got a little cloudy. Try again."`), full refresh recovery (including resuming in-progress video polling), generous tap targets, visible keyboard focus, OS `prefers-reduced-motion` support with an in-app override, and user-initiated playback (no autoplaying audio).
- **Clearly labeled Sample Preview Mode** — If no `GEMINI_API_KEY` is configured locally, the app automatically runs in clearly labeled sample mode using personalized sample stories and three bundled 8-second 16:9 impressionist watercolor MP4 films with gentle ambient audio so the entire flow can be verified without live credentials.

---

## Environment Variables & Model Configuration

Copy `.env.example` to `.env` in the project root:

```bash
cp .env.example .env
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | For live Gemini + Veo | *(empty — activates Sample Preview Mode)* | Server-side Google Gen AI API key. Never exposed to the browser. |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model used for structured JSON Odyssey Plans generation. |
| `VEO_MODEL` | No | `veo-3.1-fast-generate-preview` | Veo model used for 16:9, 8-second ambient-audio watercolor films. Override with any supported Veo model enabled on your Google project (e.g., `veo-3.1-generate-preview` or `veo-3.0-fast-generate-001`). |
| `PORT` | No | `3001` | Local Express API / production server port. |
| `SAMPLE_MODE` | No | `false` | Set to `true` to force clearly labeled sample content even when `GEMINI_API_KEY` is present. |

---

## Local Run Instructions

### Prerequisites

- **Node.js 20+** and **npm 10+**

### 1. Install dependencies

```bash
npm install
```

### 2. Development mode (hot-reloading client + server)

```bash
npm run dev
```

- Frontend (Vite): `http://localhost:5173` (proxies `/api/*` to the Express server)
- Backend (Express + `@google/genai`): `http://localhost:3001`

### 3. Production build & run

```bash
npm run build
npm start
```

Open `http://localhost:3001` in your browser.

---

## Running Tests

### Unit & integration tests (Vitest)

```bash
npm test
```

Covers schema validation (6-word titles, 2-sentence second-person stories, ordered IDs), Express endpoints & SSRF guards, `localStorage` + `IndexedDB` persistence, unrated vs deliberate zero ratings, duplicate-job guards, reduced motion, and UI flows.

### Full end-to-end browser verification (laptop + phone layouts)

```bash
npm run build
npm run test:e2e
```

Runs automated checks in Chrome across both laptop (`1280×800`) and phone (`390×844`) layouts covering back navigation, refresh recovery (including mid-paint polling), reduced motion, independent video retries, unrated vs `0` ratings, side-by-side comparison, and revisiting a saved first step.
# world-is-your-oyster
# world-is-your-oyster
