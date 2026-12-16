import 'express-async-errors';
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { db, seedInitialData, getAllSettingsMasked, setSetting, localISODate } from './db.js';
import { computeAttendanceStats, getTodayDayName, getMaterialAlerts, getAttendanceToday, getMarksForStudent } from './tools.js';
import { staffRouter } from './staff.js';
import { authRouter, requireLogin } from './auth.js';
import { lockDownTables } from './pg.js';
import { runExamMaterialReminders, startReminderScheduler } from './reminders.js';
import { runStudyMateAI } from './ai-agent.js';
import {
  verifyMetaWebhook,
  handleMetaWebhook,
  handleTwilioWebhook,
  handleWhatsAppSimulate,
} from './whatsapp.js';

export const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

await lockDownTables();
app.use('/api', requireLogin);
app.use('/api/auth', authRouter);

// --- Health & Workspace Snapshot ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'studymate.ai', time: new Date().toISOString() });
});

app.get('/api/workspace', async (req, res) => {
  const profile = await db.prepare('SELECT * FROM student_profile WHERE id = 1').get();
  // Show the logged-in person's own details instead of the demo profile
  if (req.user) {
    const d = JSON.parse(req.user.details || '{}');
    Object.assign(profile, {
      name: req.user.name, college: req.user.college, major: d.department || profile.major,
      semester: d.semester ? `Sem ${d.semester}` : (d.semesters?.length ? `Sem ${d.semesters.join(', ')}` : profile.semester),
      whatsapp_number: req.user.phone || profile.whatsapp_number,
    });
  }
  const targetPct = profile?.attendance_target ?? 75;

  const courses = (await db.prepare('SELECT * FROM courses ORDER BY code ASC').all()).map((c) => ({
    ...c,
    ...computeAttendanceStats(c.attended_classes, c.total_classes, targetPct),
  }));

  const assignments = await db.prepare(`
    SELECT a.*, c.code as course_code, c.name as course_name, c.color as course_color
    FROM assignments a
    LEFT JOIN courses c ON a.course_id = c.id
    ORDER BY a.due_date ASC, a.id DESC
  `).all();

  const timetable = await db.prepare(`
    SELECT t.*, c.code as course_code, c.name as course_name, c.color as course_color
    FROM timetable t
    JOIN courses c ON t.course_id = c.id
    ORDER BY t.start_time ASC
  `).all();

  const events = await db.prepare('SELECT * FROM events ORDER BY event_date ASC, event_time ASC').all();

  const notes = await db.prepare(`
    SELECT n.*, c.code as course_code, c.name as course_name, c.color as course_color
    FROM notes n
    LEFT JOIN courses c ON n.course_id = c.id
    ORDER BY n.updated_at DESC, n.id DESC
  `).all();

  const webMessages = (await db.prepare(`
    SELECT * FROM chat_messages WHERE channel = 'web' ORDER BY id ASC LIMIT 80
  `).all()).map((m) => ({ ...m, actions_taken: JSON.parse(m.actions_taken || '[]') }));

  const whatsappMessages = (await db.prepare(`
    SELECT * FROM chat_messages WHERE channel = 'whatsapp' ORDER BY id ASC LIMIT 80
  `).all()).map((m) => ({ ...m, actions_taken: JSON.parse(m.actions_taken || '[]') }));

  const whatsappLogs = await db.prepare(`
    SELECT * FROM whatsapp_logs ORDER BY id DESC LIMIT 30
  `).all();

  res.json({
    profile,
    todayDay: getTodayDayName(0),
    courses,
    assignments,
    timetable,
    events,
    notes,
    webMessages,
    whatsappMessages,
    whatsappLogs,
    attendanceToday: await getAttendanceToday(),
    marks: await getMarksForStudent(1),
    materialAlerts: await getMaterialAlerts(7),
    settings: await getAllSettingsMasked(),
  });
});

// --- Staff portal (PIN protected) & proactive reminders ---
app.use('/api/staff', staffRouter);
app.post('/api/reminders/run', async (_req, res) => {
  try {
    res.json({ ok: true, sent: await runExamMaterialReminders(7) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Profile ---
app.put('/api/profile', async (req, res) => {
  const { name, college, major, semester, whatsapp_number, whatsapp_linked, attendance_target, ai_persona } = req.body || {};
  const existing = await db.prepare('SELECT * FROM student_profile WHERE id = 1').get();
  await db.prepare(`
    UPDATE student_profile
    SET name = ?, college = ?, major = ?, semester = ?, whatsapp_number = ?, whatsapp_linked = ?, attendance_target = ?, ai_persona = ?
    WHERE id = 1
  `).run(
    name ?? existing.name,
    college ?? existing.college,
    major ?? existing.major,
    semester ?? existing.semester,
    whatsapp_number ?? existing.whatsapp_number,
    whatsapp_linked !== undefined ? (whatsapp_linked ? 1 : 0) : existing.whatsapp_linked,
    Number(attendance_target ?? existing.attendance_target),
    ai_persona ?? existing.ai_persona
  );
  res.json({ ok: true, profile: await db.prepare('SELECT * FROM student_profile WHERE id = 1').get() });
});

// --- Courses & Attendance ---
app.post('/api/courses', async (req, res) => {
  const { code, name, professor, credits, color, attended_classes, total_classes, grade_points, syllabus_summary } = req.body || {};
  if (!code || !name) return res.status(400).json({ error: 'code and name are required' });
  const info = await db.prepare(`
    INSERT INTO courses (code, name, professor, credits, color, attended_classes, total_classes, grade_points, syllabus_summary)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    String(code).toUpperCase(),
    name,
    professor || 'TBA',
    Number(credits || 3),
    color || '#4f46e5',
    Number(attended_classes || 0),
    Number(total_classes || 0),
    grade_points !== undefined && grade_points !== '' ? Number(grade_points) : null,
    syllabus_summary || ''
  );
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

app.post('/api/courses/:id/attendance', async (req, res) => {
  const id = Number(req.params.id);
  const { attended } = req.body || {};
  const course = await db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
  if (!course) return res.status(404).json({ error: 'Course not found' });

  const newAttended = course.attended_classes + (attended ? 1 : 0);
  const newTotal = course.total_classes + 1;
  await db.prepare('UPDATE courses SET attended_classes = ?, total_classes = ? WHERE id = ?').run(newAttended, newTotal, id);
  await db.prepare('INSERT INTO attendance_log (course_id, log_date, attended, source) VALUES (?, ?, ?, ?)')
    .run(id, localISODate(), attended ? 1 : 0, 'web');
  res.json({ ok: true, attended_classes: newAttended, total_classes: newTotal });
});

app.delete('/api/courses/:id', async (req, res) => {
  await db.prepare('DELETE FROM courses WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// --- Assignments & Exams ---
app.post('/api/assignments', async (req, res) => {
  const { course_id, title, type, due_date, priority, status, notes } = req.body || {};
  if (!title || !due_date) return res.status(400).json({ error: 'title and due_date are required' });
  const info = await db.prepare(`
    INSERT INTO assignments (course_id, title, type, due_date, priority, status, notes, created_via)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'web')
  `).run(course_id || null, title, type || 'assignment', due_date, priority || 'medium', status || 'pending', notes || '');
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

app.patch('/api/assignments/:id', async (req, res) => {
  const id = Number(req.params.id);
  const existing = await db.prepare('SELECT * FROM assignments WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Assignment not found' });
  const { status, priority, title, due_date, notes } = req.body || {};
  await db.prepare(`
    UPDATE assignments SET status = ?, priority = ?, title = ?, due_date = ?, notes = ? WHERE id = ?
  `).run(
    status ?? existing.status,
    priority ?? existing.priority,
    title ?? existing.title,
    due_date ?? existing.due_date,
    notes ?? existing.notes,
    id
  );
  res.json({ ok: true });
});

app.delete('/api/assignments/:id', async (req, res) => {
  await db.prepare('DELETE FROM assignments WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// --- Timetable ---
app.post('/api/timetable', async (req, res) => {
  const { course_id, day_of_week, start_time, end_time, room, session_type } = req.body || {};
  if (!course_id || !day_of_week || !start_time || !end_time) {
    return res.status(400).json({ error: 'course_id, day_of_week, start_time, end_time are required' });
  }
  const info = await db.prepare(`
    INSERT INTO timetable (course_id, day_of_week, start_time, end_time, room, session_type)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(Number(course_id), day_of_week, start_time, end_time, room || 'TBA', session_type || 'Lecture');
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

app.delete('/api/timetable/:id', async (req, res) => {
  await db.prepare('DELETE FROM timetable WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// --- Events ---
app.post('/api/events', async (req, res) => {
  const { title, category, event_date, event_time, location, rsvp_status, description } = req.body || {};
  if (!title || !event_date) return res.status(400).json({ error: 'title and event_date are required' });
  const info = await db.prepare(`
    INSERT INTO events (title, category, event_date, event_time, location, rsvp_status, description, created_via)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'web')
  `).run(title, category || 'club', event_date, event_time || '17:00', location || 'Campus', rsvp_status || 'going', description || '');
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

app.patch('/api/events/:id', async (req, res) => {
  const id = Number(req.params.id);
  const existing = await db.prepare('SELECT * FROM events WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Event not found' });
  await db.prepare('UPDATE events SET rsvp_status = ? WHERE id = ?').run(req.body?.rsvp_status ?? existing.rsvp_status, id);
  res.json({ ok: true });
});

app.delete('/api/events/:id', async (req, res) => {
  await db.prepare('DELETE FROM events WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// --- Notes ---
app.post('/api/notes', async (req, res) => {
  const { course_id, title, content, tags, module } = req.body || {};
  if (!title || !content) return res.status(400).json({ error: 'title and content are required' });
  const summary = content.length > 140 ? `${content.slice(0, 137)}...` : content;
  const info = await db.prepare(`
    INSERT INTO notes (course_id, title, content, tags, ai_summary, created_via, module)
    VALUES (?, ?, ?, ?, ?, 'web', ?)
  `).run(course_id || null, title, content, tags || '', summary, Number(module) > 0 ? Number(module) : null);
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

app.delete('/api/notes/:id', async (req, res) => {
  await db.prepare('DELETE FROM notes WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// --- Unified StudyMate AI Endpoint ---
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { message, channel = 'web' } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: 'message is required' });
    }
    const result = await runStudyMateAI({ message: String(message).trim(), channel });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- WhatsApp Webhooks & Simulator ---
app.get('/api/whatsapp/webhook', verifyMetaWebhook);
app.post('/api/whatsapp/webhook', handleMetaWebhook);
app.post('/api/whatsapp/twilio', handleTwilioWebhook);
app.post('/api/whatsapp/simulate', handleWhatsAppSimulate);

// --- Settings & Demo Reset ---
app.put('/api/settings', async (req, res) => {
  const allowed = [
    'AI_PROVIDER',
    'GEMINI_API_KEY',
    'OPENAI_API_KEY',
    'OPENAI_BASE_URL',
    'AI_MODEL',
    'WHATSAPP_VERIFY_TOKEN',
    'WHATSAPP_ACCESS_TOKEN',
    'WHATSAPP_PHONE_NUMBER_ID',
    'WHATSAPP_BUSINESS_NUMBER',
  ];
  const body = req.body || {};
  for (const key of allowed) {
    if (body[key] !== undefined && body[key] !== '') {
      await setSetting(key, body[key]);
    }
  }
  res.json({ ok: true, settings: await getAllSettingsMasked() });
});

app.post('/api/reset-demo', async (_req, res) => {
  await seedInitialData(true);
  res.json({ ok: true });
});

// Serve production Vite build if available
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  app.listen(PORT, () => {
    console.log(`StudyMate.ai API & WhatsApp Webhook server running on http://localhost:${PORT}`);
    startReminderScheduler();
  });
}
