import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DB_PATH_ENV = process.env.DB_PATH;
const IN_MEMORY = DB_PATH_ENV === ':memory:';
const DB_PATH = DB_PATH_ENV || path.join(path.resolve(process.cwd(), 'data'), 'chanakya.db');

function tableExists(database, name) {
  return Boolean(
    database.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?").get(name)
  );
}

function openDatabase() {
  if (!IN_MEMORY) fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  let database = new DatabaseSync(DB_PATH);

  // The first version of Chanakya was a single-student demo (table "student_profile",
  // no accounts). Keep that file as a backup and start a fresh multi-user database.
  if (!IN_MEMORY && tableExists(database, 'student_profile') && !tableExists(database, 'users')) {
    database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    database.close();
    const backup = `${DB_PATH.replace(/\.db$/, '')}.v1-backup-${Date.now()}.db`;
    fs.renameSync(DB_PATH, backup);
    fs.rmSync(`${DB_PATH}-wal`, { force: true });
    fs.rmSync(`${DB_PATH}-shm`, { force: true });
    console.warn(`[chanakya] Old single-student database saved as ${backup}. Starting a fresh database.`);
    database = new DatabaseSync(DB_PATH);
  }
  return database;
}

export const db = openDatabase();

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS colleges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL CHECK (role IN ('student', 'staff')),
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    college_id INTEGER NOT NULL REFERENCES colleges(id),
    trial_ends_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_login_at TEXT DEFAULT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    programme TEXT NOT NULL,
    semester INTEGER NOT NULL,
    division TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (college_id, programme, semester, division)
  );

  -- One row per student in a class. user_id is NULL until the student has an account
  -- (staff will be able to upload a roster before students sign up).
  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
    class_id INTEGER NOT NULL REFERENCES classes(id),
    roll_no TEXT NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT DEFAULT NULL,
    phone TEXT DEFAULT NULL,
    branch TEXT NOT NULL DEFAULT '',
    parent_name TEXT NOT NULL DEFAULT '',
    parent_phone TEXT NOT NULL DEFAULT '',
    parent_consent INTEGER NOT NULL DEFAULT 0,
    attendance_target INTEGER NOT NULL DEFAULT 75,
    ai_persona TEXT NOT NULL DEFAULT 'friendly',
    whatsapp_linked INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (class_id, roll_no)
  );

  CREATE TABLE IF NOT EXISTS staff_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    designation TEXT NOT NULL DEFAULT '',
    department TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS staff_teaching (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    staff_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    subject TEXT NOT NULL DEFAULT '',
    UNIQUE (staff_user_id, class_id, subject)
  );

  -- Personal planner data. Every row belongs to one student account (owner_id).
  CREATE TABLE IF NOT EXISTS courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
    day_of_week TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    room TEXT NOT NULL DEFAULT 'TBA',
    session_type TEXT NOT NULL DEFAULT 'Lecture'
  );

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel TEXT NOT NULL DEFAULT 'web',
    sender_phone TEXT DEFAULT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    actions_taken TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- owner_id is NULL when a message arrives from a phone number nobody has registered.
  CREATE TABLE IF NOT EXISTS whatsapp_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    direction TEXT NOT NULL,
    phone TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'delivered',
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_courses_owner ON courses(owner_id);
  CREATE INDEX IF NOT EXISTS idx_assignments_owner ON assignments(owner_id);
  CREATE INDEX IF NOT EXISTS idx_timetable_owner ON timetable(owner_id);
  CREATE INDEX IF NOT EXISTS idx_events_owner ON events(owner_id);
  CREATE INDEX IF NOT EXISTS idx_notes_owner ON notes(owner_id);
  CREATE INDEX IF NOT EXISTS idx_chat_owner ON chat_messages(owner_id, channel);
  CREATE INDEX IF NOT EXISTS idx_wa_owner ON whatsapp_logs(owner_id);
  CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);

  PRAGMA user_version = 2;
`);

// Run several statements as one all-or-nothing unit. `fn` must be synchronous.
export function withTransaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // already rolled back
    }
    throw err;
  }
}

// Server-level configuration comes only from environment variables (.env).
// API keys are never stored in the database or editable from the website,
// because many users now share this server.
export function getSetting(key, fallback = '') {
  return process.env[key] || fallback;
}

// Settings that are safe to show in the browser. Secrets are reported only as
// "configured: true/false", never with any part of their value.
export function getPublicSettings() {
  const business = getSetting('WHATSAPP_BUSINESS_NUMBER', '');
  return {
    WHATSAPP_BUSINESS_NUMBER: { configured: Boolean(business), preview: business },
    WHATSAPP_PHONE_NUMBER_ID: { configured: Boolean(getSetting('WHATSAPP_PHONE_NUMBER_ID')), preview: '' },
    WHATSAPP_ACCESS_TOKEN: { configured: Boolean(getSetting('WHATSAPP_ACCESS_TOKEN')), preview: '' },
    AI_PROVIDER: { configured: true, preview: getSetting('AI_PROVIDER', 'auto') },
  };
}
