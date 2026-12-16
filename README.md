# StudyMate.ai — Unified College Student Hub & WhatsApp AI

StudyMate.ai is a full-stack college productivity web application powered by **one central AI agent** that manages all of a student's academic activities — both inside the web app and directly through **WhatsApp** (similar to chatting with Meta AI inside WhatsApp).

## What It Includes

### College Activity Sections
1. **Dashboard** — Today's classes, urgent deadlines, attendance alerts, upcoming campus events, and live WhatsApp AI actions feed.
2. **Courses & Attendance** — Track subjects, credits, syllabus summaries, estimated GPA, `+ Attended` / `+ Missed` logs, and safe-skip / classes-needed calculations against your target percentage.
3. **Assignments, Labs & Exams** — Track status (`pending`, `in_progress`, `completed`), priority, due dates, and source badges (`via WhatsApp`, `via AI`, `web`).
4. **Timetable & Campus Events** — Weekly Mon–Sat class schedule plus college clubs, hackathons, and workshops with RSVP tracking.
5. **Notes & Revision Vault** — Searchable subject notes with automatic AI summary highlights and tags.
6. **StudyMate AI Command Center** — In-app chat & top quick-AI bar with real-time database action badges.
7. **WhatsApp AI Hub & Live Simulator** — Meta AI-style WhatsApp phone simulator synced directly to the live SQLite database, plus Meta Cloud API & Twilio webhook endpoints and live webhook payload logs.

### Staff Portal & Study-Prep Features
8. **Staff Portal** (PIN-protected, default PIN `staff123`, set `STAFF_PIN` in `.env`) — staff can **upload the timetable** (CSV file or paste), **post assignments**, and **enter marks per student** from the class roster. Published marks appear on that student's dashboard and are pushed to them on WhatsApp.
9. **Attended-today tracking** — messaging *"I attended DSA class today"* on WhatsApp updates attendance and shows a green **✓ Attended** badge on today's class in the dashboard (repeat messages aren't double counted).
10. **Exam study-material check** — if an exam is within 7 days and the subject has no notes, the dashboard shows a warning and StudyMate sends a WhatsApp reminder (once per exam per day) asking for the material. Ask *"Am I ready for the exam?"* any time.
11. **Question banks** — send notes per module (*"DSA Module 1: ..."*), then ask *"Analyze modules 1-5 of DSA and give me a question bank"*. With no API key a built-in generator builds 2/5/10-mark questions per module; with a Gemini/OpenAI key the LLM writes the bank from the same module material.

## Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Start both the API/WhatsApp server (port 3001) and Vite frontend (port 5173)
npm run dev
```

Or build and serve everything from the Node server on port `3001`:

```bash
npm run build
npm start
```

## Connecting Real AI & WhatsApp (Optional)

StudyMate.ai works out-of-the-box with zero API keys using its built-in SQLite database (`data/studymate.db`) and local tool-calling agent. To upgrade to cloud LLMs or live WhatsApp messaging, copy `.env.example` to `.env` (or use **Profile, AI & WhatsApp Setup** in the app):

- **Google Gemini / OpenAI**: Set `GEMINI_API_KEY` or `OPENAI_API_KEY` to enable multi-step LLM function calling across all sections.
- **Meta WhatsApp Cloud API**: Expose your server (e.g. via `ngrok` or deployment), set your webhook URL to `https://<your-domain>/api/whatsapp/webhook` with `WHATSAPP_VERIFY_TOKEN`, and configure `WHATSAPP_ACCESS_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`.
- **Twilio WhatsApp Sandbox**: Point the sandbox incoming webhook to `https://<your-domain>/api/whatsapp/twilio`.

## Tests

```bash
npm test
```
"# studymate.ai" 

## Database (Supabase)
Set `DATABASE_URL` in `.env` to your Supabase connection string (Dashboard > Connect > Session pooler).
Tables are created automatically on first start, with row level security enabled. Without `DATABASE_URL`
the app uses an embedded local Postgres in `data/pglite`.
