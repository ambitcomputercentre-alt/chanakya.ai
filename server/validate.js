// Pure helpers for cleaning and validating user input. No database access here,
// so everything in this file is easy to unit test.

export class HttpError extends Error {
  constructor(status, message, field = null) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

export function cleanText(value, max = 120) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

export function isValidEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

// Phones are stored as digits only, with country code (no "+").
// A bare 10-digit number is treated as an Indian mobile number (prefix 91).
export function normalizePhone(value) {
  let digits = String(value ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length === 10) digits = `91${digits}`;
  return digits;
}

export function isValidPhone(digits) {
  return /^\d{11,15}$/.test(digits);
}

export function formatPhone(digits) {
  if (!digits) return '';
  if (digits.startsWith('91') && digits.length === 12) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return `+${digits}`;
}

// "K.L.E. Institute " and "kle institute" map to the same key.
export function collegeKey(name) {
  return cleanText(name, 120).toLowerCase().replace(/[.,'’]/g, '').replace(/\s+/g, ' ');
}

const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
  'qwerty123', 'iloveyou', 'abc12345', 'chanakya', 'chanakya123', 'studymate', 'admin123',
]);

export function passwordProblem(password, email = '') {
  const pw = String(password ?? '');
  if (pw.length < 8) return 'Password must be at least 8 characters.';
  if (pw.length > 128) return 'Password must be 128 characters or fewer.';
  if (COMMON_PASSWORDS.has(pw.toLowerCase())) return 'That password is too common. Pick something harder to guess.';
  if (email && pw.toLowerCase() === email.toLowerCase()) return 'Password must not be the same as your email.';
  if (/^(.)\1+$/.test(pw)) return 'Password must not be a single repeated character.';
  return null;
}

export function parseSemester(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
}

export function cleanDivision(value) {
  return cleanText(value, 10).toUpperCase();
}

export function cleanRollNo(value) {
  return cleanText(value, 30).toUpperCase();
}

// ---- Planner input checks (courses, assignments, timetable, events, notes) ----

export function isIsoDate(value) {
  const s = String(value ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function isClockTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value ?? ''));
}

export function oneOf(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

export function cleanColor(value, fallback = '#4f46e5') {
  return /^#[0-9a-fA-F]{6}$/.test(String(value ?? '')) ? String(value) : fallback;
}

export const ASSIGNMENT_TYPES = ['assignment', 'exam', 'project', 'lab'];
export const PRIORITIES = ['high', 'medium', 'low'];
export const STATUSES = ['pending', 'in_progress', 'completed'];
export const EVENT_CATEGORIES = ['club', 'hackathon', 'workshop', 'exam', 'personal'];
export const RSVP_STATUSES = ['going', 'interested', 'not_going'];
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const SESSION_TYPES = ['Lecture', 'Lab', 'Tutorial'];
