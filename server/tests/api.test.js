// End-to-end tests over real HTTP. These need the project's npm packages (express),
// so run them with `npm install` done first: `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:';
process.env.AI_PROVIDER = 'local';
for (const key of ['GEMINI_API_KEY', 'OPENAI_API_KEY']) delete process.env[key];

const { app } = await import('../index.js');
const { db } = await import('../db.js');

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => {
  server.close();
  try { db.close(); } catch { /* already closed */ }
});

async function call(method, url, { token, body } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

const student = (n) => ({
  role: 'student',
  email: `student${n}@example.com`,
  password: 'Str0ng-pass!',
  full_name: `Student ${n}`,
  phone: `9${n}000 00000`,
  college_name: 'Test College',
  consent: true,
  student: { programme: 'BCA', semester: 3, division: 'A', roll_no: String(n) },
});

const staff = {
  role: 'staff',
  email: 'teacher@example.com',
  password: 'Teach3r-pass!',
  full_name: 'Teacher One',
  phone: '99000 11122',
  college_name: 'Test College',
  consent: true,
  staff: { teaching: [{ programme: 'BCA', semester: 3, division: 'A', subject: 'DSA' }] },
};

let tokenA;
let tokenB;
let tokenStaff;

test('public routes work and private routes need a login', async () => {
  assert.equal((await call('GET', '/api/health')).status, 200);
  assert.equal((await call('GET', '/api/workspace')).status, 401);
  assert.equal((await call('GET', '/api/auth/me')).status, 401);
  assert.equal((await call('POST', '/api/ai/chat', { body: { message: 'hi' } })).status, 401);
  assert.equal((await call('GET', '/api/workspace', { token: 'made-up-token' })).status, 401);
});

test('sign up, log in, and read your own profile', async () => {
  const signup = await call('POST', '/api/auth/signup', { body: student(1) });
  assert.equal(signup.status, 201);
  assert.ok(signup.json.token);
  assert.equal(signup.json.user.role, 'student');
  assert.equal(signup.json.user.profile.semester, 'Semester 3');
  assert.equal(signup.json.user.trial.active, true);
  assert.equal(signup.json.user.password_hash, undefined);

  const dup = await call('POST', '/api/auth/signup', { body: student(1) });
  assert.equal(dup.status, 409);

  const bad = await call('POST', '/api/auth/login', { body: { email: 'student1@example.com', password: 'wrong-pass' } });
  assert.equal(bad.status, 401);

  const login = await call('POST', '/api/auth/login', { body: { email: 'student1@example.com', password: 'Str0ng-pass!' } });
  assert.equal(login.status, 200);
  tokenA = login.json.token;

  const me = await call('GET', '/api/auth/me', { token: tokenA });
  assert.equal(me.status, 200);
  assert.equal(me.json.user.email, 'student1@example.com');

  const invalid = await call('POST', '/api/auth/signup', { body: { ...student(9), password: 'short' } });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.json.field, 'password');
});

test('a new student starts with an empty workspace and can add sample data once', async () => {
  const empty = await call('GET', '/api/workspace', { token: tokenA });
  assert.equal(empty.status, 200);
  assert.equal(empty.json.courses.length, 0);
  assert.equal(empty.json.profile.name, 'Student 1');
  assert.equal(JSON.stringify(empty.json).includes('GEMINI'), false);

  assert.equal((await call('POST', '/api/sample-data', { token: tokenA })).status, 200);
  assert.equal((await call('POST', '/api/sample-data', { token: tokenA })).status, 409);
  const full = await call('GET', '/api/workspace', { token: tokenA });
  assert.equal(full.json.courses.length, 5);
});

test('students cannot read or change each other\'s data', async () => {
  const signupB = await call('POST', '/api/auth/signup', { body: student(2) });
  tokenB = signupB.json.token;

  const wsB = await call('GET', '/api/workspace', { token: tokenB });
  assert.equal(wsB.json.courses.length, 0);

  const wsA = await call('GET', '/api/workspace', { token: tokenA });
  const course = wsA.json.courses[0];
  const assignment = wsA.json.assignments[0];

  await call('DELETE', `/api/courses/${course.id}`, { token: tokenB });
  await call('DELETE', `/api/assignments/${assignment.id}`, { token: tokenB });
  assert.equal((await call('PATCH', `/api/assignments/${assignment.id}`, { token: tokenB, body: { status: 'completed' } })).status, 404);
  assert.equal((await call('POST', `/api/courses/${course.id}/attendance`, { token: tokenB, body: { attended: true } })).status, 404);

  const attach = await call('POST', '/api/assignments', {
    token: tokenB, body: { title: 'Sneaky', due_date: '2030-01-01', course_id: course.id },
  });
  assert.equal(attach.status, 400);

  const after = await call('GET', '/api/workspace', { token: tokenA });
  assert.equal(after.json.courses.length, 5);
  assert.equal(after.json.assignments.length, wsA.json.assignments.length);
  assert.equal(after.json.assignments.find((a) => a.id === assignment.id).status, assignment.status);
});

test('inputs are validated', async () => {
  const badDate = await call('POST', '/api/assignments', { token: tokenA, body: { title: 'X', due_date: 'tomorrow' } });
  assert.equal(badDate.status, 400);
  const noTitle = await call('POST', '/api/assignments', { token: tokenA, body: { due_date: '2030-01-01' } });
  assert.equal(noTitle.status, 400);
  const badTime = await call('POST', '/api/timetable', { token: tokenA, body: { course_id: 1, day_of_week: 'Mon', start_time: '25:00', end_time: '26:00' } });
  assert.equal(badTime.status, 400);
  const tooMany = await call('POST', '/api/courses', { token: tokenA, body: { code: 'X1', name: 'X', attended_classes: 9, total_classes: 3 } });
  assert.equal(tooMany.status, 400);
});

test('the AI chat works for the logged-in student only', async () => {
  const chat = await call('POST', '/api/ai/chat', { token: tokenA, body: { message: 'Attended OS lecture today' } });
  assert.equal(chat.status, 200);
  assert.ok(chat.json.actionsTaken.some((x) => x.includes('CS301')));

  const empty = await call('POST', '/api/ai/chat', { token: tokenA, body: { message: '   ' } });
  assert.equal(empty.status, 400);

  const sim = await call('POST', '/api/whatsapp/simulate', { token: tokenA, body: { message: 'What is my GPA?', phone: '919999999999' } });
  assert.equal(sim.status, 200);
  const ws = await call('GET', '/api/workspace', { token: tokenA });
  assert.ok(ws.json.whatsappLogs.length >= 1);
  assert.ok(ws.json.whatsappLogs.every((l) => l.phone !== '919999999999'));
});

test('staff accounts see the staff area, not student data', async () => {
  const signup = await call('POST', '/api/auth/signup', { body: staff });
  assert.equal(signup.status, 201);
  tokenStaff = signup.json.token;
  assert.equal(signup.json.user.role, 'staff');
  assert.equal(signup.json.user.staff.teaching.length, 1);

  assert.equal((await call('GET', '/api/workspace', { token: tokenStaff })).status, 403);
  assert.equal((await call('POST', '/api/ai/chat', { token: tokenStaff, body: { message: 'hi' } })).status, 403);

  const overview = await call('GET', '/api/staff/overview', { token: tokenStaff });
  assert.equal(overview.status, 200);
  assert.equal(overview.json.teaching[0].student_count, 2); // students 1 and 2 are in BCA sem 3 A

  assert.equal((await call('GET', '/api/staff/overview', { token: tokenA })).status, 403);
});

test('college search is public; the old settings and reset endpoints are gone', async () => {
  const res = await call('GET', '/api/colleges?q=test');
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.colleges, ['Test College']);
  assert.equal((await call('PUT', '/api/settings', { token: tokenA, body: { GEMINI_API_KEY: 'x' } })).status, 404);
  assert.equal((await call('POST', '/api/reset-demo', { token: tokenA })).status, 404);
});

test('logging out ends the session', async () => {
  assert.equal((await call('POST', '/api/auth/logout', { token: tokenB })).status, 200);
  assert.equal((await call('GET', '/api/workspace', { token: tokenB })).status, 401);
});
