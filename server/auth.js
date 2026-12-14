import crypto from 'node:crypto';
import express from 'express';
import { db } from './db.js';

await db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL CHECK (role IN ('student','staff')),
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    college TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

const hashPw = (pw, salt = crypto.randomBytes(16).toString('hex')) =>
  `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
function checkPw(pw, stored) {
  const [salt, hash] = stored.split(':');
  const a = Buffer.from(hash, 'hex');
  const b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const publicUser = (u) => ({ id: u.id, role: u.role, email: u.email, name: u.name, phone: u.phone, college: u.college, details: JSON.parse(u.details || '{}') });

export async function getUserFromReq(req) {
  const token = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  return await db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').get(token) || null;
}

// Gate for every /api route except health, auth and WhatsApp webhooks
export async function requireLogin(req, res, next) {
  if (process.env.AUTH_DISABLED === '1') return next();
  if (req.path === '/health' || req.path.startsWith('/auth/') || req.path.startsWith('/whatsapp/')) return next();
  const user = await getUserFromReq(req);
  if (!user) {
    if (req.path.startsWith('/staff/')) return next(); // staff router also accepts the legacy PIN
    return res.status(401).json({ error: 'Please log in' });
  }
  req.user = user;
  next();
}

const clean = (v, max = 120) => String(v ?? '').trim().slice(0, max);
const REQUIRED = {
  student: ['college', 'roll_no', 'department', 'semester'],
  staff: ['college', 'employee_id', 'department', 'subjects', 'semesters'],
};

export const authRouter = express.Router();

authRouter.post('/signup', async (req, res) => {
  const b = req.body || {};
  const role = b.role === 'staff' ? 'staff' : 'student';
  const email = clean(b.email).toLowerCase();
  const name = clean(b.name);
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter your name and a valid email.' });
  if (String(b.password || '').length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });

  const details = {};
  if (role === 'student') {
    Object.assign(details, { roll_no: clean(b.roll_no, 40), department: clean(b.department), semester: clean(b.semester, 20), year: clean(b.year, 20) });
  } else {
    const subjects = (Array.isArray(b.subjects) ? b.subjects : String(b.subjects || '').split(',')).map((s) => clean(s, 80)).filter(Boolean);
    const semesters = (Array.isArray(b.semesters) ? b.semesters : []).map((s) => clean(s, 10)).filter(Boolean);
    Object.assign(details, { employee_id: clean(b.employee_id, 40), department: clean(b.department), designation: clean(b.designation), subjects, semesters });
  }
  const college = clean(b.college);
  const missing = REQUIRED[role].filter((k) => k === 'college' ? !college : !(Array.isArray(details[k]) ? details[k].length : details[k]));
  if (missing.length) return res.status(400).json({ error: `Please fill in: ${missing.join(', ').replace(/_/g, ' ')}.` });

  if (await db.prepare('SELECT id FROM users WHERE email = ?').get(email)) return res.status(409).json({ error: 'An account with this email already exists.' });
  const info = await db.prepare('INSERT INTO users (role, email, password_hash, name, phone, college, details) VALUES (?,?,?,?,?,?,?)')
    .run(role, email, hashPw(String(b.password)), name, clean(b.phone, 30), college, JSON.stringify(details));
  const token = crypto.randomBytes(32).toString('hex');
  await db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, Number(info.lastInsertRowid));
  res.status(201).json({ token, user: publicUser(await db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid))) });
});

authRouter.post('/login', async (req, res) => {
  const { email, password, role } = req.body || {};
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').get(clean(email).toLowerCase());
  if (!user || !checkPw(String(password || ''), user.password_hash)) return res.status(401).json({ error: 'Incorrect email or password.' });
  if (role && role !== user.role) return res.status(403).json({ error: `This account is a ${user.role} account. Switch to the ${user.role} tab.` });
  const token = crypto.randomBytes(32).toString('hex');
  await db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, user.id);
  res.json({ token, user: publicUser(user) });
});

authRouter.get('/me', async (req, res) => {
  const user = await getUserFromReq(req);
  if (!user) return res.status(401).json({ error: 'Not logged in' });
  res.json({ user: publicUser(user) });
});

authRouter.post('/logout', async (req, res) => {
  const token = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (token) await db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.json({ ok: true });
});
