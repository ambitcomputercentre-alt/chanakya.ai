import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'studymate.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS student_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL,
    college TEXT NOT NULL,
    major TEXT NOT NULL,
    semester TEXT NOT NULL,
    whatsapp_number TEXT NOT NULL,
    whatsapp_linked INTEGER NOT NULL DEFAULT 1,
    attendance_target INTEGER NOT NULL DEFAULT 75,
    ai_persona TEXT NOT NULL DEFAULT 'friendly'
  );

  CREATE TABLE IF NOT EXISTS courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    professor TEXT NOT NULL DEFAULT 'TBA',
    credits INTEGER NOT NULL DEFAULT 3,
    color TEXT NOT NULL DEFAULT '#4f46e5',
    attended_classes INTEGER NOT NULL DEFAULT 0,
    total_classes INTEGER NOT NULL DEFAULT 0,
    grade_points REAL DEFAULT NULL,
    syllabus_summary TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'assignment',
    due_date TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'medium',
    status TEXT NOT NULL DEFAULT 'pending',
    notes TEXT NOT NULL DEFAULT '',
    created_via TEXT NOT NULL DEFAULT 'web',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS timetable (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
    day_of_week TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    room TEXT NOT NULL DEFAULT 'TBA',
    session_type TEXT NOT NULL DEFAULT 'Lecture'
  );

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'club',
    event_date TEXT NOT NULL,
    event_time TEXT NOT NULL DEFAULT '17:00',
    location TEXT NOT NULL DEFAULT 'Campus',
    rsvp_status TEXT NOT NULL DEFAULT 'interested',
    description TEXT NOT NULL DEFAULT '',
    created_via TEXT NOT NULL DEFAULT 'web'
  );

  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '',
    ai_summary TEXT NOT NULL DEFAULT '',
    created_via TEXT NOT NULL DEFAULT 'web',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel TEXT NOT NULL DEFAULT 'web',
    sender_phone TEXT DEFAULT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    actions_taken TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS whatsapp_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    direction TEXT NOT NULL,
    phone TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'delivered',
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  -- Class roster used by the staff portal (student id 1 is the logged-in demo student)
  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    roll_no TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    whatsapp_number TEXT NOT NULL DEFAULT ''
  );

  -- One row per class the student reported attending / missing (powers "attended today" on the dashboard)
  CREATE TABLE IF NOT EXISTS attendance_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    log_date TEXT NOT NULL,
    attended INTEGER NOT NULL,
    source TEXT NOT NULL DEFAULT 'web',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Marks uploaded by staff, shown on the student's dashboard
  CREATE TABLE IF NOT EXISTS marks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    marks_obtained REAL NOT NULL,
    max_marks REAL NOT NULL,
    feedback TEXT NOT NULL DEFAULT '',
    graded_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (assignment_id, student_id)
  );

  -- Remembers which proactive reminders were already sent (one per key per day)
  CREATE TABLE IF NOT EXISTS reminders_sent (
    reminder_key TEXT PRIMARY KEY,
    sent_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

function addColumnIfMissing(table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}
// Safe migrations so existing studymate.db files keep working
addColumnIfMissing('assignments', 'max_marks', 'REAL NOT NULL DEFAULT 10');
addColumnIfMissing('notes', 'module', 'INTEGER DEFAULT NULL');

export function localISODate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatOffsetDate(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return localISODate(d);
}

export function ensureRoster() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM students').get().n;
  if (count > 0) return;
  // Class roster (student id 1 = Aarav, the demo student who owns the dashboard)
  const insertStudent = db.prepare('INSERT INTO students (roll_no, name, whatsapp_number) VALUES (?, ?, ?)');
  insertStudent.run('CS21B001', 'Aarav Sharma', '+91 98765 43210');
  insertStudent.run('CS21B002', 'Diya Menon', '+91 98111 00002');
  insertStudent.run('CS21B003', 'Rohan Iyer', '+91 98111 00003');
  insertStudent.run('CS21B004', 'Sneha Kulkarni', '+91 98111 00004');
  insertStudent.run('CS21B005', 'Karan Verma', '+91 98111 00005');
  insertStudent.run('CS21B006', 'Fatima Sheikh', '+91 98111 00006');
}

export function seedInitialData(force = false) {
  if (force) {
    db.exec(`
      DELETE FROM marks;
      DELETE FROM attendance_log;
      DELETE FROM reminders_sent;
      DELETE FROM students;
      DELETE FROM chat_messages;
      DELETE FROM whatsapp_logs;
      DELETE FROM notes;
      DELETE FROM events;
      DELETE FROM timetable;
      DELETE FROM assignments;
      DELETE FROM courses;
      DELETE FROM student_profile;
    `);
  }

  const profileExists = db.prepare('SELECT id FROM student_profile WHERE id = 1').get();
  if (profileExists) return;

  db.prepare(`
    INSERT INTO student_profile (id, name, college, major, semester, whatsapp_number, whatsapp_linked, attendance_target, ai_persona)
    VALUES (1, ?, ?, ?, ?, ?, 1, 75, 'friendly')
  `).run('Aarav Sharma', 'National Institute of Technology', 'B.Tech Computer Science', 'Semester 5', '+91 98765 43210');

  const insertCourse = db.prepare(`
    INSERT INTO courses (code, name, professor, credits, color, attended_classes, total_classes, grade_points, syllabus_summary)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const cs301 = insertCourse.run(
    'CS301', 'Operating Systems', 'Dr. Priya Nair', 4, '#4f46e5', 22, 26, 9.0,
    'Process scheduling, CPU synchronization, deadlocks, virtual memory, paging, and file systems.'
  ).lastInsertRowid;

  const cs302 = insertCourse.run(
    'CS302', 'Database Management Systems', 'Prof. R. Kulkarni', 4, '#0ea5e9', 18, 25, 8.5,
    'ER modeling, relational algebra, SQL optimization, B+ trees, ACID transactions, and concurrency control.'
  ).lastInsertRowid;

  const cs303 = insertCourse.run(
    'CS303', 'Data Structures & Algorithms', 'Dr. Meera Sen', 4, '#10b981', 25, 27, 9.5,
    'Graphs, Dijkstra & Bellman-Ford, dynamic programming, greedy algorithms, segment trees, and NP-completeness.'
  ).lastInsertRowid;

  const cs304 = insertCourse.run(
    'CS304', 'Computer Networks', 'Prof. Vikram Rao', 3, '#f59e0b', 14, 20, 8.0,
    'OSI & TCP/IP stack, subnetting, routing protocols (OSPF, BGP), congestion control, and HTTP/DNS.'
  ).lastInsertRowid;

  const ma301 = insertCourse.run(
    'MA301', 'Probability & Statistics', 'Dr. Ananya Roy', 3, '#ec4899', 19, 22, 8.8,
    'Random variables, Bayes theorem, distributions, hypothesis testing, and regression analysis.'
  ).lastInsertRowid;

  const insertAssign = db.prepare(`
    INSERT INTO assignments (course_id, title, type, due_date, priority, status, notes, created_via)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertAssign.run(cs301, 'CPU Scheduling Simulator (Round Robin & SJF)', 'assignment', formatOffsetDate(1), 'high', 'in_progress', 'Implement in C++ and plot turnaround vs burst time.', 'web');
  insertAssign.run(cs302, 'Normalization & B+ Tree Indexing Lab', 'lab', formatOffsetDate(2), 'high', 'pending', 'Submit ER diagram + SQL script on portal.', 'whatsapp');
  insertAssign.run(cs303, 'Dynamic Programming Problem Set #4', 'assignment', formatOffsetDate(4), 'medium', 'pending', 'Focus on knapsack variants and LCS.', 'web');
  insertAssign.run(cs304, 'Mid-Semester Exam: TCP/IP & Routing', 'exam', formatOffsetDate(6), 'high', 'pending', 'Chapters 1 to 4 + subnetting numericals.', 'web');
  const gradedId = insertAssign.run(ma301, 'Hypothesis Testing Case Study', 'project', formatOffsetDate(-1), 'low', 'completed', 'Submitted PDF with R plots.', 'web').lastInsertRowid;

  ensureRoster();

  // A graded item so the student dashboard shows a mark out of the box
  db.prepare('UPDATE assignments SET max_marks = 10 WHERE id = ?').run(gradedId);
  db.prepare('INSERT INTO marks (assignment_id, student_id, marks_obtained, max_marks, feedback) VALUES (?, 1, 9, 10, ?)')
    .run(gradedId, 'Clear hypotheses and good use of plots. Justify the chosen significance level next time.');

  const insertSlot = db.prepare(`
    INSERT INTO timetable (course_id, day_of_week, start_time, end_time, room, session_type)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const slots = [
    [cs301, 'Mon', '09:00', '10:00', 'LH-201', 'Lecture'],
    [cs302, 'Mon', '10:15', '11:15', 'LH-104', 'Lecture'],
    [cs303, 'Mon', '14:00', '16:00', 'CS-Lab 2', 'Lab'],
    [cs304, 'Tue', '09:30', '10:30', 'LH-302', 'Lecture'],
    [ma301, 'Tue', '11:00', '12:00', 'LH-108', 'Lecture'],
    [cs301, 'Wed', '09:00', '10:00', 'LH-201', 'Lecture'],
    [cs303, 'Wed', '10:15', '11:15', 'LH-205', 'Lecture'],
    [cs302, 'Wed', '14:00', '16:00', 'DB-Lab 1', 'Lab'],
    [cs304, 'Thu', '09:30', '10:30', 'LH-302', 'Lecture'],
    [cs301, 'Thu', '11:00', '12:00', 'LH-201', 'Tutorial'],
    [ma301, 'Fri', '09:00', '10:00', 'LH-108', 'Lecture'],
    [cs303, 'Fri', '10:15', '11:15', 'LH-205', 'Lecture'],
    [cs302, 'Fri', '11:30', '12:30', 'LH-104', 'Lecture'],
    [cs304, 'Sat', '10:00', '11:30', 'Net-Lab', 'Lab'],
  ];
  for (const s of slots) insertSlot.run(...s);

  const insertEvent = db.prepare(`
    INSERT INTO events (title, category, event_date, event_time, location, rsvp_status, description, created_via)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertEvent.run('BuildWithAI Campus Hackathon', 'hackathon', formatOffsetDate(5), '09:00', 'Innovation Center', 'going', '24-hour AI product hackathon. Team registration closes soon.', 'web');
  insertEvent.run('ACM Competitive Coding Meetup', 'club', formatOffsetDate(2), '17:30', 'Seminar Hall B', 'going', 'Graph algorithms & Codeforces round discussion.', 'whatsapp');
  insertEvent.run('Cloud & DevOps Hands-on Workshop', 'workshop', formatOffsetDate(8), '15:00', 'Auditorium 2', 'interested', 'Docker, Kubernetes, and CI/CD pipelines for student projects.', 'web');

  const insertNote = db.prepare(`
    INSERT INTO notes (course_id, title, content, tags, ai_summary, created_via)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertNote.run(
    cs301,
    'Deadlock Conditions & Banker\'s Algorithm',
    'Four Coffman conditions for deadlock: 1) Mutual Exclusion, 2) Hold and Wait, 3) No Preemption, 4) Circular Wait. Banker\'s Algorithm checks if a resource allocation leaves the system in a safe state using Need = Max - Allocation.',
    'os,deadlock,midsem',
    'Deadlocks require all 4 Coffman conditions simultaneously; Banker\'s Algorithm prevents unsafe allocation states.',
    'web'
  );

  insertNote.run(
    cs302,
    'ACID Properties Quick Revision',
    'Atomicity (all or nothing via undo/redo logs), Consistency (valid state transitions), Isolation (serializability via 2PL or MVCC), Durability (WAL persisted to non-volatile storage).',
    'dbms,transactions,sql',
    'ACID ensures reliable transactions through logging (A/D), concurrency control like 2PL/MVCC (I), and integrity constraints (C).',
    'whatsapp'
  );

  db.prepare(`
    INSERT INTO chat_messages (channel, sender_phone, role, content, actions_taken)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    'whatsapp',
    '+91 98765 43210',
    'assistant',
    'Hey Aarav! I\'m StudyMate AI, now live on your WhatsApp. Ask me anything about your classes, attendance, assignments, notes, or college events — I\'ll update your StudyMate dashboard automatically!',
    '[]'
  );

  db.prepare(`
    INSERT INTO chat_messages (channel, sender_phone, role, content, actions_taken)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    'web',
    null,
    'assistant',
    'Welcome to StudyMate.ai! I manage your courses, attendance, timetable, assignments, notes, and college events — both here and directly on WhatsApp. Try asking me to mark attendance, add an assignment, or plan your study week.',
    '[]'
  );
}

seedInitialData(false);
ensureRoster();

export function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key);
  if (row && row.value !== undefined && row.value !== '') return row.value;
  return process.env[key] || fallback;
}

export function setSetting(key, value) {
  db.prepare(`
    INSERT INTO app_settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, String(value ?? ''));
}

export function getAllSettingsMasked() {
  const keys = [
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
  const result = {};
  for (const k of keys) {
    const val = getSetting(k, '');
    const isSecret = k.includes('KEY') || k.includes('TOKEN');
    result[k] = {
      configured: Boolean(val),
      preview: !val ? '' : isSecret ? `${val.slice(0, 4)}••••${val.slice(-4)}` : val,
    };
  }
  return result;
}
