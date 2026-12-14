import crypto from 'node:crypto';
import express from 'express';
import { db, getSetting } from './db.js';
import { FULL_DAY_MAP } from './tools.js';
import { getUserFromReq } from './auth.js';
import { notifyMarksPosted } from './reminders.js';

export const staffRouter = express.Router();

// --- Simple role gate: staff must send the staff PIN. Students never see these endpoints in the UI. ---
async function requireStaff(req, res, next) {
  if ((await getUserFromReq(req))?.role === 'staff') return next();
  const expected = Buffer.from(String(await getSetting('STAFF_PIN', 'staff123')));
  const given = Buffer.from(String(req.get('x-staff-pin') || ''));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return res.status(401).json({ error: 'Staff PIN required' });
  }
  next();
}

staffRouter.post('/login', requireStaff, (_req, res) => res.json({ ok: true }));
staffRouter.use(requireStaff);

// ---------- CSV helpers ----------
function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const src = String(text).replace(/\r\n?/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',' || ch === '\t') { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell.length || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ''));
}

function normTime(raw) {
  const m = String(raw || '').trim().toLowerCase().match(/^(\d{1,2})(?::|\.)?(\d{2})?\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

const TYPE_MAP = { lecture: 'Lecture', lab: 'Lab', tutorial: 'Tutorial', practical: 'Lab' };

// ---------- Overview for the staff dashboard ----------
staffRouter.get('/overview', async (_req, res) => {
  const students = await db.prepare('SELECT * FROM students ORDER BY roll_no ASC').all();
  const courses = await db.prepare('SELECT id, code, name FROM courses ORDER BY code ASC').all();
  const assignments = await db.prepare(`
    SELECT a.id, a.title, a.type, a.due_date, a.max_marks, a.course_id, c.code AS course_code,
           (SELECT COUNT(*) FROM marks m WHERE m.assignment_id = a.id) AS graded_count
    FROM assignments a LEFT JOIN courses c ON a.course_id = c.id
    ORDER BY a.due_date DESC, a.id DESC
  `).all();
  const marks = await db.prepare('SELECT * FROM marks').all();
  const timetable = await db.prepare(`
    SELECT t.*, c.code AS course_code, c.name AS course_name FROM timetable t JOIN courses c ON t.course_id = c.id
    ORDER BY t.day_of_week, t.start_time
  `).all();
  res.json({ students, courses, assignments, marks, timetable });
});

// ---------- Timetable upload (CSV / pasted table) ----------
// Columns: course_code, day, start_time, end_time, room, session_type  (course_name optional 7th col creates new courses)
staffRouter.post('/timetable/upload', async (req, res) => {
  const { csv, replace } = req.body || {};
  if (!csv || !String(csv).trim()) return res.status(400).json({ error: 'csv text is required' });

  let rows = parseCSV(csv);
  // First row is a header unless its 2nd cell is a real weekday
  if (rows.length && !FULL_DAY_MAP[String(rows[0][1] || '').toLowerCase()]) rows = rows.slice(1);

  const findCourse = db.prepare('SELECT id FROM courses WHERE upper(code) = upper(?)');
  const insertSlot = db.prepare(`
    INSERT INTO timetable (course_id, day_of_week, start_time, end_time, room, session_type)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const errors = [];
  const valid = [];
  rows.forEach((r, i) => {
    const line = i + 1;
    const [code, dayRaw, startRaw, endRaw, room, typeRaw, courseName] = r;
    const day = FULL_DAY_MAP[String(dayRaw || '').toLowerCase()];
    const start = normTime(startRaw);
    const end = normTime(endRaw);
    if (!code) return errors.push({ line, error: 'Missing course code' });
    if (!day) return errors.push({ line, error: `Unknown day "${dayRaw}"` });
    if (!start || !end) return errors.push({ line, error: `Bad time "${startRaw}"–"${endRaw}" (use HH:MM)` });
    if (end <= start) return errors.push({ line, error: 'End time must be after start time' });
    valid.push({ code: code.toUpperCase(), day, start, end, room: room || 'TBA', type: TYPE_MAP[String(typeRaw || 'lecture').toLowerCase()] || 'Lecture', courseName });
  });

  if (!valid.length) return res.status(400).json({ error: 'No valid rows found', errors });

  await db.exec('BEGIN');
  try {
    if (replace) await db.exec('DELETE FROM timetable');
    let created = 0;
    for (const v of valid) {
      let course = await findCourse.get(v.code);
      if (!course) {
        if (!v.courseName) { errors.push({ line: null, error: `Unknown course ${v.code} (add a 7th column with its name to create it)` }); continue; }
        const info = await db.prepare("INSERT INTO courses (code, name, color) VALUES (?, ?, '#8b5cf6')").run(v.code, v.courseName);
        course = { id: Number(info.lastInsertRowid) };
      }
      await insertSlot.run(course.id, v.day, v.start, v.end, v.room, v.type);
      created++;
    }
    await db.exec('COMMIT');
    res.json({ ok: true, imported: created, skipped: errors.length, errors, replaced: Boolean(replace) });
  } catch (err) {
    await db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

staffRouter.delete('/timetable/:id', async (req, res) => {
  await db.prepare('DELETE FROM timetable WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------- Staff posts an assignment/exam for the class ----------
staffRouter.post('/assignments', async (req, res) => {
  const { course_id, title, type, due_date, max_marks, notes } = req.body || {};
  if (!title || !due_date) return res.status(400).json({ error: 'title and due_date are required' });
  const max = Number(max_marks ?? 10);
  if (!(max > 0)) return res.status(400).json({ error: 'max_marks must be greater than 0' });
  const info = await db.prepare(`
    INSERT INTO assignments (course_id, title, type, due_date, priority, status, notes, created_via, max_marks)
    VALUES (?, ?, ?, ?, 'medium', 'pending', ?, 'staff', ?)
  `).run(course_id || null, title, type || 'assignment', due_date, notes || '', max);
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

// ---------- Marks upload ----------
staffRouter.post('/marks', async (req, res) => {
  const { assignment_id, max_marks, entries } = req.body || {};
  const assignment = await db.prepare(`
    SELECT a.*, c.code AS course_code FROM assignments a LEFT JOIN courses c ON a.course_id = c.id WHERE a.id = ?
  `).get(Number(assignment_id));
  if (!assignment) return res.status(404).json({ error: 'Assignment not found' });
  if (!Array.isArray(entries) || !entries.length) return res.status(400).json({ error: 'entries are required' });

  const max = Number(max_marks ?? assignment.max_marks ?? 10);
  if (!(max > 0)) return res.status(400).json({ error: 'max_marks must be greater than 0' });

  const toSave = [];
  const errors = [];
  for (const e of entries) {
    if (e.marks_obtained === '' || e.marks_obtained === null || e.marks_obtained === undefined) continue; // not graded yet
    const value = Number(e.marks_obtained);
    const student = await db.prepare('SELECT * FROM students WHERE id = ?').get(Number(e.student_id));
    if (!student) { errors.push({ student_id: e.student_id, error: 'Student not found' }); continue; }
    if (!Number.isFinite(value) || value < 0 || value > max) {
      errors.push({ student_id: student.id, name: student.name, error: `Marks must be between 0 and ${max}` });
      continue;
    }
    toSave.push({ student, value, feedback: String(e.feedback || '').slice(0, 500) });
  }
  if (errors.length) return res.status(400).json({ error: 'Some marks are invalid — nothing was saved', errors });

  await db.exec('BEGIN');
  try {
    await db.prepare('UPDATE assignments SET max_marks = ? WHERE id = ?').run(max, assignment.id);
    const upsert = db.prepare(`
      INSERT INTO marks (assignment_id, student_id, marks_obtained, max_marks, feedback, graded_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(assignment_id, student_id) DO UPDATE SET
        marks_obtained = excluded.marks_obtained, max_marks = excluded.max_marks,
        feedback = excluded.feedback, graded_at = excluded.graded_at
    `);
    for (const t of toSave) await upsert.run(assignment.id, t.student.id, t.value, max, t.feedback);
    await db.exec('COMMIT');
  } catch (err) {
    await db.exec('ROLLBACK');
    return res.status(500).json({ error: err.message });
  }

  // Student id 1 owns the dashboard: ping them on WhatsApp so they see it immediately
  const mine = toSave.find((t) => t.student.id === 1);
  if (mine) {
    await notifyMarksPosted({ title: assignment.title, courseCode: assignment.course_code, obtained: mine.value, max, feedback: mine.feedback });
  }
  res.json({ ok: true, saved: toSave.length, notifiedStudent: Boolean(mine) });
});

staffRouter.get('/marks/:assignmentId', async (req, res) => {
  res.json({ marks: await db.prepare('SELECT * FROM marks WHERE assignment_id = ?').all(Number(req.params.assignmentId)) });
});

