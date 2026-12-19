import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

process.env.DB_PATH = ':memory:';

const { db } = await import('../db.js');
const v = await import('../validate.js');
const accounts = await import('../accounts.js');
const auth = await import('../auth.js');

const serverDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const studentInput = (o = {}) => ({
  role: 'student',
  email: 'aarav@example.com',
  password: 'Str0ng-pass!',
  full_name: 'Aarav Sharma',
  phone: '98765 43210',
  college_name: 'KLE Technological University',
  consent: true,
  student: {
    programme: 'BCA',
    branch: 'Computer Applications',
    semester: 3,
    division: 'a',
    roll_no: '43',
    parent_name: 'Mr Sharma',
    parent_phone: '+91 91234 56789',
    parent_consent: true,
  },
  ...o,
});

const staffInput = (o = {}) => ({
  role: 'staff',
  email: 'teacher@example.com',
  password: 'Teach3r-pass!',
  full_name: 'Meera Rao',
  phone: '+91 99000 11122',
  college_name: 'kle technological university.',
  consent: true,
  staff: {
    designation: 'Assistant Professor',
    department: 'Computer Science',
    teaching: [
      { programme: 'BCA', semester: 3, division: 'a', subject: 'DSA' },
      { programme: 'Engineering (B.E / B.Tech)', semester: 5, division: 'B', subject: 'DBMS' },
    ],
  },
  ...o,
});

async function rejects(promise, status, field) {
  await assert.rejects(promise, (err) => {
    assert.ok(err instanceof v.HttpError, `expected HttpError, got ${err}`);
    assert.equal(err.status, status);
    if (field) assert.equal(err.field, field);
    return true;
  });
}

test('input helpers normalize phones, colleges and passwords', () => {
  assert.equal(v.normalizePhone('98765 43210'), '919876543210');
  assert.equal(v.normalizePhone('+91 98765-43210'), '919876543210');
  assert.equal(v.normalizePhone('09876543210'), '919876543210');
  assert.equal(v.normalizePhone('whatsapp:+14155550100'), '14155550100');
  assert.equal(v.isValidPhone('12345'), false);
  assert.equal(v.formatPhone('919876543210'), '+91 98765 43210');
  assert.equal(v.collegeKey('  K.L.E.  Institute, '), 'kle institute');
  assert.ok(v.passwordProblem('short'));
  assert.ok(v.passwordProblem('password123'));
  assert.ok(v.passwordProblem('aaaaaaaaaa'));
  assert.equal(v.passwordProblem('Str0ng-pass!', 'a@b.com'), null);
  assert.equal(v.isIsoDate('2026-02-30'), false);
  assert.equal(v.isIsoDate('2026-12-12'), true);
  assert.equal(v.isClockTime('24:00'), false);
  assert.equal(v.isClockTime('09:30'), true);
});

test('passwords are hashed with salt and verify correctly', async () => {
  const h1 = await auth.hashPassword('Str0ng-pass!');
  const h2 = await auth.hashPassword('Str0ng-pass!');
  assert.notEqual(h1, h2);
  assert.ok(!h1.includes('Str0ng-pass!'));
  assert.equal(await auth.verifyPassword('Str0ng-pass!', h1), true);
  assert.equal(await auth.verifyPassword('wrong', h1), false);
  assert.equal(await auth.verifyPassword('x', 'not-a-hash'), false);
});

test('student sign-up creates user, class, roster row, welcome chat and a 30-day trial', async () => {
  const { userId, role } = await accounts.createAccount(studentInput());
  assert.equal(role, 'student');

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  assert.equal(user.email, 'aarav@example.com');
  assert.equal(user.phone, '919876543210');
  assert.notEqual(user.password_hash, 'Str0ng-pass!');

  const profile = accounts.getStudentProfile(userId);
  assert.equal(profile.name, 'Aarav Sharma');
  assert.equal(profile.college, 'KLE Technological University');
  assert.equal(profile.semester, 'Semester 3');
  assert.equal(profile.division, 'A');
  assert.equal(profile.roll_no, '43');
  assert.equal(profile.whatsapp_number, '+91 98765 43210');
  assert.equal(profile.parent_phone, '+91 91234 56789');
  assert.equal(profile.parent_consent, true);
  assert.equal(profile.attendance_target, 75);

  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE owner_id = ?').get(userId).n, 2);

  const trial = accounts.trialInfo(user.trial_ends_at);
  assert.equal(trial.active, true);
  assert.ok(trial.daysLeft >= 29 && trial.daysLeft <= 30);
});

test('sign-up rejects bad input with clear field errors', async () => {
  await rejects(accounts.createAccount(studentInput({ role: 'admin' })), 400, 'role');
  await rejects(accounts.createAccount(studentInput({ email: 'nope' })), 400, 'email');
  await rejects(accounts.createAccount(studentInput({ email: 'x@example.com', password: 'short' })), 400, 'password');
  await rejects(accounts.createAccount(studentInput({ email: 'x@example.com', phone: '123' })), 400, 'phone');
  await rejects(accounts.createAccount(studentInput({ email: 'x@example.com', consent: false })), 400, 'consent');
  await rejects(accounts.createAccount(studentInput({ email: 'x@example.com', college_name: '' })), 400, 'college_name');

  const s = studentInput().student;
  await rejects(accounts.createAccount(studentInput({ email: 'x@example.com', student: { ...s, semester: 13 } })), 400, 'semester');
  await rejects(accounts.createAccount(studentInput({ email: 'x@example.com', student: { ...s, roll_no: '' } })), 400, 'roll_no');
  await rejects(accounts.createAccount(studentInput({ email: 'x@example.com', student: { ...s, parent_consent: false } })), 400, 'parent_consent');
  await rejects(accounts.createAccount(studentInput({ email: 'x@example.com', student: { ...s, parent_phone: '98765 43210' } })), 400, 'parent_phone');
  await rejects(accounts.createAccount(staffInput({ email: 'y@example.com', staff: { teaching: [] } })), 400, 'teaching');
});

test('duplicate email, phone and roll number are refused', async () => {
  await rejects(accounts.createAccount(studentInput({ email: 'AARAV@example.com', phone: '90000 00001' })), 409, 'email');
  await rejects(accounts.createAccount(studentInput({ email: 'other@example.com' })), 409, 'phone');
  await rejects(
    accounts.createAccount(studentInput({ email: 'other@example.com', phone: '90000 00002' })),
    409, 'roll_no'
  );
  // Nothing half-created by the failed attempts
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM users WHERE email = 'other@example.com'").get().n, 0);
});

test('staff sign-up creates classes and shares one college with students', async () => {
  const { userId } = await accounts.createAccount(staffInput());
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM colleges').get().n, 1);

  const overview = accounts.getStaffOverview(userId);
  assert.equal(overview.designation, 'Assistant Professor');
  assert.equal(overview.teaching.length, 2);
  const bca = overview.teaching.find((t) => t.programme === 'BCA');
  assert.equal(bca.semester, 3);
  assert.equal(bca.division, 'A');
  assert.equal(bca.subject, 'DSA');
  assert.equal(bca.student_count, 1); // Aarav from the first test
  assert.ok(bca.label.includes('Semester 3'));
});

test('login works, wrong credentials are refused, sessions can be ended', async () => {
  const ok = await accounts.loginWithPassword('  Aarav@Example.com ', 'Str0ng-pass!');
  assert.ok(ok.token.length > 30);
  const row = auth.getUserByToken(ok.token);
  assert.equal(row.email, 'aarav@example.com');
  assert.equal(row.role, 'student');

  // Only a hash of the token is stored
  const stored = db.prepare('SELECT token_hash FROM sessions WHERE user_id = ?').get(ok.userId);
  assert.notEqual(stored.token_hash, ok.token);

  await rejects(accounts.loginWithPassword('aarav@example.com', 'wrong-pass'), 401);
  await rejects(accounts.loginWithPassword('nobody@example.com', 'whatever1'), 401);
  await rejects(accounts.loginWithPassword('not-an-email', 'whatever1'), 401);

  auth.deleteSession(ok.token);
  assert.equal(auth.getUserByToken(ok.token), null);

  const second = await accounts.loginWithPassword('aarav@example.com', 'Str0ng-pass!');
  db.prepare("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z' WHERE user_id = ?").run(second.userId);
  assert.equal(auth.getUserByToken(second.token), null);
  assert.equal(auth.getUserByToken(''), null);
});

test('profile updates validate input and move the student to the right class', async () => {
  const id = db.prepare("SELECT id FROM users WHERE email = 'aarav@example.com'").get().id;
  const updated = accounts.updateStudentProfile(id, { semester: 4, division: 'b', attendance_target: 80, branch: 'Data Science' });
  assert.equal(updated.semester, 'Semester 4');
  assert.equal(updated.division, 'B');
  assert.equal(updated.attendance_target, 80);
  assert.equal(updated.major, 'BCA – Data Science');

  assert.throws(() => accounts.updateStudentProfile(id, { attendance_target: 20 }), (e) => e.status === 400);
  assert.throws(() => accounts.updateStudentProfile(id, { semester: 0 }), (e) => e.status === 400);
  assert.throws(() => accounts.updateStudentProfile(id, { whatsapp_number: '99000 11122' }), (e) => e.status === 409);

  const changed = accounts.updateStudentProfile(id, { whatsapp_number: '+91 98000 00000' });
  assert.equal(changed.whatsapp_number, '+91 98000 00000');
  assert.equal(accounts.findUserByPhone('098000 00000').id, id);
});

test('a roster row uploaded by staff can only be claimed with matching contact details', async () => {
  const collegeId = db.prepare('SELECT id FROM colleges LIMIT 1').get().id;
  const classId = accounts.findOrCreateClass(collegeId, 'BBA', 2, 'C');
  db.prepare(`
    INSERT INTO students (user_id, college_id, class_id, roll_no, full_name, email, phone)
    VALUES (NULL, ?, ?, '7', 'Roster Student', 'claim@example.com', '919111122223')
  `).run(collegeId, classId);

  const base = {
    college_name: 'KLE Technological University',
    student: { programme: 'BBA', semester: 2, division: 'C', roll_no: '7' },
  };
  await rejects(
    accounts.createAccount(studentInput({ ...base, email: 'thief@example.com', phone: '90000 99999', student: base.student })),
    409, 'roll_no'
  );
  const { userId } = await accounts.createAccount(
    studentInput({ ...base, email: 'claim@example.com', phone: '90000 88888', full_name: 'Real Student', student: base.student })
  );
  const row = db.prepare('SELECT * FROM students WHERE class_id = ? AND roll_no = ?').get(classId, '7');
  assert.equal(row.user_id, userId);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM students WHERE class_id = ?').get(classId).n, 1);
});

test('college search finds colleges by partial, case-insensitive name', () => {
  assert.deepEqual(accounts.searchColleges('kle tech'), ['KLE Technological University']);
  assert.deepEqual(accounts.searchColleges('zzz'), []);
  assert.ok(accounts.searchColleges('').length >= 1);
});

test('an old single-student database is backed up, not overwritten', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chanakya-legacy-'));
  const dbFile = path.join(dir, 'chanakya.db');
  const script = `
    import { DatabaseSync } from 'node:sqlite';
    const legacy = new DatabaseSync(process.env.DB_PATH);
    legacy.exec("CREATE TABLE student_profile (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO student_profile VALUES (1, 'Old Student');");
    legacy.close();
    const { db } = await import(${JSON.stringify(path.join(serverDir, 'db.js'))});
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((t) => t.name);
    console.log(JSON.stringify({ hasUsers: tables.includes('users'), hasLegacy: tables.includes('student_profile') }));
    db.close();
  `;
  const out = execFileSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', script], {
    env: { ...process.env, DB_PATH: dbFile },
    encoding: 'utf8',
  });
  const result = JSON.parse(out.trim().split('\n').pop());
  assert.equal(result.hasUsers, true);
  assert.equal(result.hasLegacy, false);

  const backups = fs.readdirSync(dir).filter((f) => f.includes('v1-backup'));
  assert.equal(backups.length, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});
