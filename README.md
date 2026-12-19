# chanakya.ai

College hub for students and teachers: attendance, deadlines, notes and marks in one place, with an AI assistant on the website and on WhatsApp.
Website address: **thechanakya.co.in** (the site shows the name **chanakya.ai**).

## What works today
- Public home page, sign up and log in (student or staff accounts, passwords stored hashed).
- Student sign-up: college, course, semester, division, roll number, optional parent contact with consent.
- Staff sign-up: college and the classes they teach (course, semester, division, subject).
- Student dashboard: courses and attendance, assignments and exams, timetable and events, notes, AI chat, WhatsApp simulator.
- Every student sees only their own data. Every new account gets a 30-day free AI trial period (stored; not enforced yet).
- WhatsApp: a message from a registered student's number is answered by the same AI and updates the same dashboard.

## Coming next
Excel student upload, marks entry, teacher attendance by WhatsApp with parent messages, exam-without-notes warning, question bank from uploaded material, desktop app.

## Run it
Requires **Node.js 22.5 or newer**.

```bash
npm install
cp .env.example .env     # optional: add AI / WhatsApp keys
npm run dev              # API on :3001, website on http://localhost:5173
```

Production-style (one port):

```bash
npm run build
npm start                # http://localhost:3001
```

Data is stored in `data/chanakya.db` (SQLite). API keys live only in `.env`, never in the database or the website.

## Tests
```bash
npm test
```
