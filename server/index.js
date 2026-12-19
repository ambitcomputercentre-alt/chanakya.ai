import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { db, getPublicSettings } from './db.js';
import { computeAttendanceStats, getTodayDayName } from './tools.js';
import { runChanakyaAI } from './ai-agent.js';
import { getStudentProfile, updateStudentProfile } from './accounts.js';
import { requireAuth, requireRole, rateLimit } from './auth.js';
import { createAuthRouter, safely } from './auth-routes.js';
import { seedSampleData } from './sample-data.js';
import { handleGuide } from './guide.js';
import {
  HttpError,
  cleanText,
  cleanColor,
  isIsoDate,
  isClockTime,
  oneOf,
  ASSIGNMENT_TYPES,
  PRIORITIES,
  STATUSES,
  EVENT_CATEGORIES,
  RSVP_STATUSES,
  WEEKDAYS,
  SESSION_TYPES,
} from './validate.js';
import {
  verifyMetaWebhook,
  handleMetaWebhook,
  handleTwilioWebhook,
  handleWhatsAppSimulate,
} from './whatsapp.js';

export const app = express();
const PORT = Number(process.env.PORT || 3001);

if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : process.env.TRUST_PROXY);

// The website and the API are served from the same address, so browsers need no CORS.
// To allow another origin (for example a desktop app), list it in CORS_ORIGINS.
const corsOrigins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: corsOrigins.length ? corsOrigins : false }));

app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  });
  next();
});

// Keep the raw bytes of each request body: WhatsApp (Meta) signs them, and we verify that signature.
app.use(express.json({
  limit: '2mb',
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  },
}));
app.use(express.urlencoded({ extended: true }));

app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// ---------- Public routes ----------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'chanakya', time: new Date().toISOString() });
});

app.use(createAuthRouter(express)); // sign up, log in, log out, /me, college search, staff overview

// Public "Talk to Chanakya" guide on the home page: no login, so it is tightly rate limited.
const guideLimit = rateLimit({
  windowMs: 60 * 1000, max: 8, keyFn: (req) => `guide:${req.ip || 'unknown'}`,
  message: 'You are asking very quickly. Please wait a minute and try again.',
});
app.post('/api/guide', guideLimit, handleGuide);

// WhatsApp webhooks are called by Meta/Twilio, not by a logged-in browser.
// They check their own signature or token (see whatsapp.js).
app.get('/api/whatsapp/webhook', verifyMetaWebhook);
app.post('/api/whatsapp/webhook', handleMetaWebhook);
app.post('/api/whatsapp/twilio', handleTwilioWebhook);

// ---------- Everything below is for logged-in students ----------

app.use('/api', requireAuth, requireRole('student'));

const owner = (req) => req.user.id;

function ownsCourse(courseId, userId) {
  return Boolean(db.prepare('SELECT 1 AS x FROM courses WHERE id = ? AND owner_id = ?').get(courseId, userId));
}

function checkedCourseId(raw, userId) {
  if (raw === undefined || raw === null || raw === '') return null;
  const id = Number(raw);
  if (!Number.isInteger(id) || !ownsCourse(id, userId)) throw new HttpError(400, 'That course does not exist in your account.', 'course_id');
  return id;
}

function requireDate(value, field = 'due_date') {
  if (!isIsoDate(value)) throw new HttpError(400, 'Enter the date as YYYY-MM-DD.', field);
  return String(value);
}

app.get('/api/workspace', safely(async (req, res) => {
  const uid = owner(req);
  const profile = getStudentProfile(uid);
  const targetPct = profile?.attendance_target ?? 75;

  const courses = db.prepare('SELECT * FROM courses WHERE owner_id = ? ORDER BY code ASC').all(uid).map((c) => ({
    ...c,
    ...computeAttendanceStats(c.attended_classes, c.total_classes, targetPct),
  }));

  const assignments = db.prepare(`
    SELECT a.*, c.code as course_code, c.name as course_name, c.color as course_color
    FROM assignments a
    LEFT JOIN courses c ON a.course_id = c.id
    WHERE a.owner_id = ?
    ORDER BY a.due_date ASC, a.id DESC
  `).all(uid);

  const timetable = db.prepare(`
    SELECT t.*, c.code as course_code, c.name as course_name, c.color as course_color
    FROM timetable t
    JOIN courses c ON t.course_id = c.id
    WHERE t.owner_id = ?
    ORDER BY t.start_time ASC
  `).all(uid);

  const events = db.prepare('SELECT * FROM events WHERE owner_id = ? ORDER BY event_date ASC, event_time ASC').all(uid);

  const notes = db.prepare(`
    SELECT n.*, c.code as course_code, c.name as course_name, c.color as course_color
    FROM notes n
    LEFT JOIN courses c ON n.course_id = c.id
    WHERE n.owner_id = ?
    ORDER BY n.updated_at DESC, n.id DESC
  `).all(uid);

  const chat = (channel) => db.prepare(`
    SELECT * FROM chat_messages WHERE owner_id = ? AND channel = ? ORDER BY id ASC LIMIT 80
  `).all(uid, channel).map((m) => ({ ...m, actions_taken: JSON.parse(m.actions_taken || '[]') }));

  const whatsappLogs = db.prepare(`
    SELECT * FROM whatsapp_logs WHERE owner_id = ? ORDER BY id DESC LIMIT 30
  `).all(uid);

  res.json({
    profile,
    todayDay: getTodayDayName(0),
    courses,
    assignments,
    timetable,
    events,
    notes,
    webMessages: chat('web'),
    whatsappMessages: chat('whatsapp'),
    whatsappLogs,
    settings: getPublicSettings(),
  });
}));

// --- Profile ---
app.put('/api/profile', safely(async (req, res) => {
  const profile = updateStudentProfile(owner(req), req.body || {});
  res.json({ ok: true, profile });
}));

// --- Courses & Attendance ---
app.post('/api/courses', safely(async (req, res) => {
  const b = req.body || {};
  const code = cleanText(b.code, 20).toUpperCase();
  const name = cleanText(b.name, 120);
  if (!code || !name) throw new HttpError(400, 'Course code and name are required.');

  const attended = Math.max(0, Math.floor(Number(b.attended_classes || 0)));
  const total = Math.max(0, Math.floor(Number(b.total_classes || 0)));
  if (!Number.isFinite(attended) || !Number.isFinite(total) || attended > total) {
    throw new HttpError(400, 'Attended classes cannot be more than total classes.');
  }
  const credits = Math.min(10, Math.max(1, Math.floor(Number(b.credits || 3)) || 3));
  let grade = null;
  if (b.grade_points !== undefined && b.grade_points !== '' && b.grade_points !== null) {
    grade = Number(b.grade_points);
    if (!Number.isFinite(grade) || grade < 0 || grade > 10) throw new HttpError(400, 'Grade points must be between 0 and 10.');
  }

  const info = db.prepare(`
    INSERT INTO courses (owner_id, code, name, professor, credits, color, attended_classes, total_classes, grade_points, syllabus_summary)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    owner(req), code, name, cleanText(b.professor, 80) || 'TBA', credits, cleanColor(b.color),
    attended, total, grade, cleanText(b.syllabus_summary, 500)
  );
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
}));

app.post('/api/courses/:id/attendance', safely(async (req, res) => {
  const id = Number(req.params.id);
  const course = db.prepare('SELECT * FROM courses WHERE id = ? AND owner_id = ?').get(id, owner(req));
  if (!course) throw new HttpError(404, 'Course not found.');

  const newAttended = course.attended_classes + (req.body?.attended ? 1 : 0);
  const newTotal = course.total_classes + 1;
  db.prepare('UPDATE courses SET attended_classes = ?, total_classes = ? WHERE id = ? AND owner_id = ?')
    .run(newAttended, newTotal, id, owner(req));
  res.json({ ok: true, attended_classes: newAttended, total_classes: newTotal });
}));

app.delete('/api/courses/:id', safely(async (req, res) => {
  db.prepare('DELETE FROM courses WHERE id = ? AND owner_id = ?').run(Number(req.params.id), owner(req));
  res.json({ ok: true });
}));

// --- Assignments & Exams ---
app.post('/api/assignments', safely(async (req, res) => {
  const b = req.body || {};
  const title = cleanText(b.title, 200);
  if (!title) throw new HttpError(400, 'A title is required.', 'title');
  const dueDate = requireDate(b.due_date);
  const courseId = checkedCourseId(b.course_id, owner(req));

  const info = db.prepare(`
    INSERT INTO assignments (owner_id, course_id, title, type, due_date, priority, status, notes, created_via)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'web')
  `).run(
    owner(req), courseId, title,
    oneOf(b.type, ASSIGNMENT_TYPES, 'assignment'), dueDate,
    oneOf(b.priority, PRIORITIES, 'medium'), oneOf(b.status, STATUSES, 'pending'),
    cleanText(b.notes, 1000)
  );
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
}));

app.patch('/api/assignments/:id', safely(async (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM assignments WHERE id = ? AND owner_id = ?').get(id, owner(req));
  if (!existing) throw new HttpError(404, 'Assignment not found.');
  const b = req.body || {};
  db.prepare(`
    UPDATE assignments SET status = ?, priority = ?, title = ?, due_date = ?, notes = ? WHERE id = ? AND owner_id = ?
  `).run(
    oneOf(b.status, STATUSES, existing.status),
    oneOf(b.priority, PRIORITIES, existing.priority),
    b.title !== undefined ? cleanText(b.title, 200) || existing.title : existing.title,
    b.due_date !== undefined ? requireDate(b.due_date) : existing.due_date,
    b.notes !== undefined ? cleanText(b.notes, 1000) : existing.notes,
    id, owner(req)
  );
  res.json({ ok: true });
}));

app.delete('/api/assignments/:id', safely(async (req, res) => {
  db.prepare('DELETE FROM assignments WHERE id = ? AND owner_id = ?').run(Number(req.params.id), owner(req));
  res.json({ ok: true });
}));

// --- Timetable ---
app.post('/api/timetable', safely(async (req, res) => {
  const b = req.body || {};
  const courseId = checkedCourseId(b.course_id, owner(req));
  if (!courseId) throw new HttpError(400, 'Choose a course for this class.', 'course_id');
  if (!WEEKDAYS.includes(b.day_of_week)) throw new HttpError(400, 'Choose a weekday.', 'day_of_week');
  if (!isClockTime(b.start_time) || !isClockTime(b.end_time)) {
    throw new HttpError(400, 'Enter start and end times like 09:30.', 'start_time');
  }
  const info = db.prepare(`
    INSERT INTO timetable (owner_id, course_id, day_of_week, start_time, end_time, room, session_type)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    owner(req), courseId, b.day_of_week, b.start_time, b.end_time,
    cleanText(b.room, 40) || 'TBA', oneOf(b.session_type, SESSION_TYPES, 'Lecture')
  );
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
}));

app.delete('/api/timetable/:id', safely(async (req, res) => {
  db.prepare('DELETE FROM timetable WHERE id = ? AND owner_id = ?').run(Number(req.params.id), owner(req));
  res.json({ ok: true });
}));

// --- Events ---
app.post('/api/events', safely(async (req, res) => {
  const b = req.body || {};
  const title = cleanText(b.title, 200);
  if (!title) throw new HttpError(400, 'A title is required.', 'title');
  const eventDate = requireDate(b.event_date, 'event_date');
  const time = isClockTime(b.event_time) ? b.event_time : '17:00';

  const info = db.prepare(`
    INSERT INTO events (owner_id, title, category, event_date, event_time, location, rsvp_status, description, created_via)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'web')
  `).run(
    owner(req), title, oneOf(b.category, EVENT_CATEGORIES, 'club'), eventDate, time,
    cleanText(b.location, 120) || 'Campus', oneOf(b.rsvp_status, RSVP_STATUSES, 'going'), cleanText(b.description, 1000)
  );
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
}));

app.patch('/api/events/:id', safely(async (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM events WHERE id = ? AND owner_id = ?').get(id, owner(req));
  if (!existing) throw new HttpError(404, 'Event not found.');
  db.prepare('UPDATE events SET rsvp_status = ? WHERE id = ? AND owner_id = ?')
    .run(oneOf(req.body?.rsvp_status, RSVP_STATUSES, existing.rsvp_status), id, owner(req));
  res.json({ ok: true });
}));

app.delete('/api/events/:id', safely(async (req, res) => {
  db.prepare('DELETE FROM events WHERE id = ? AND owner_id = ?').run(Number(req.params.id), owner(req));
  res.json({ ok: true });
}));

// --- Notes ---
app.post('/api/notes', safely(async (req, res) => {
  const b = req.body || {};
  const title = cleanText(b.title, 200);
  const content = String(b.content ?? '').trim().slice(0, 20000);
  if (!title || !content) throw new HttpError(400, 'A title and some content are required.');
  const courseId = checkedCourseId(b.course_id, owner(req));
  const summary = content.length > 140 ? `${content.slice(0, 137)}...` : content;

  const info = db.prepare(`
    INSERT INTO notes (owner_id, course_id, title, content, tags, ai_summary, created_via)
    VALUES (?, ?, ?, ?, ?, ?, 'web')
  `).run(owner(req), courseId, title, content, cleanText(b.tags, 200), summary);
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
}));

app.delete('/api/notes/:id', safely(async (req, res) => {
  db.prepare('DELETE FROM notes WHERE id = ? AND owner_id = ?').run(Number(req.params.id), owner(req));
  res.json({ ok: true });
}));

// --- Chanakya assistant (each call can cost money, so it is rate limited per student) ---
const aiLimit = rateLimit({
  windowMs: 60 * 1000, max: 20, keyFn: (req) => `ai:${req.user.id}`,
  message: 'You are asking very quickly. Wait a minute and try again.',
});

app.post('/api/ai/chat', aiLimit, safely(async (req, res) => {
  const message = String(req.body?.message ?? '').trim().slice(0, 2000);
  if (!message) throw new HttpError(400, 'message is required');
  const result = await runChanakyaAI({ userId: owner(req), message, channel: 'web' });
  res.json({ ok: true, ...result });
}));

// --- WhatsApp phone simulator (acts as the logged-in student) ---
app.post('/api/whatsapp/simulate', aiLimit, handleWhatsAppSimulate);

// --- Example data for an empty account ---
app.post('/api/sample-data', safely(async (req, res) => {
  const { seeded } = seedSampleData(owner(req));
  if (!seeded) throw new HttpError(409, 'Sample data can only be added to an empty account.');
  res.json({ ok: true });
}));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// Serve production Vite build if available
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Last resort: malformed JSON, oversized bodies and similar problems get a JSON answer, not an HTML page.
app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const status = Number(err.status || err.statusCode) || 500;
  if (status >= 500) console.error('[api] unhandled error:', err);
  const message = status === 413 ? 'That request is too large.' : status < 500 ? 'That request could not be understood.' : 'Something went wrong on our side. Please try again.';
  return res.status(status).json({ error: message });
});

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  app.listen(PORT, () => {
    console.log(`Chanakya server running on http://localhost:${PORT}`);
  });
}
