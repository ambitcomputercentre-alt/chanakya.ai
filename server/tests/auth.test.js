import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

process.env.DB_PATH = path.join(os.tmpdir(), `studymate-auth-${Date.now()}.db`);
delete process.env.AUTH_DISABLED;
const { app } = await import('../index.js');

test('signup/login, role details and access rules', async () => {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (url, body, headers = {}) =>
    fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    assert.equal((await fetch(`${base}/api/workspace`)).status, 401);

    // staff must give college, subjects and semesters
    assert.equal((await post('/api/auth/signup', { role: 'staff', name: 'Dr N', email: 'n@c.edu', password: 'secret1', college: 'ABC College' })).status, 400);
    const staff = await (await post('/api/auth/signup', {
      role: 'staff', name: 'Dr N', email: 'n@c.edu', password: 'secret1', college: 'ABC College',
      employee_id: 'E1', department: 'CSE', subjects: 'DSA, DBMS', semesters: ['3', '5'],
    })).json();
    assert.equal(staff.user.details.subjects.length, 2);

    const stu = await (await post('/api/auth/signup', {
      role: 'student', name: 'Asha', email: 'a@c.edu', password: 'secret1', college: 'ABC College',
      roll_no: 'R1', department: 'CSE', semester: '3',
    })).json();
    assert.equal((await post('/api/auth/signup', { role: 'student', name: 'x', email: 'a@c.edu', password: 'secret1', college: 'C', roll_no: 'R2', department: 'CSE', semester: '3' })).status, 409);
    assert.equal((await post('/api/auth/login', { email: 'a@c.edu', password: 'wrong' })).status, 401);
    assert.equal((await post('/api/auth/login', { email: 'a@c.edu', password: 'secret1', role: 'staff' })).status, 403);

    const sh = { Authorization: `Bearer ${stu.token}` };
    const ws = await (await fetch(`${base}/api/workspace`, { headers: sh })).json();
    assert.equal(ws.profile.name, 'Asha');
    assert.equal(ws.profile.college, 'ABC College');
    // students cannot use staff endpoints; staff can
    assert.equal((await fetch(`${base}/api/staff/overview`, { headers: sh })).status, 401);
    assert.equal((await fetch(`${base}/api/staff/overview`, { headers: { Authorization: `Bearer ${staff.token}` } })).status, 200);
  } finally {
    server.close();
  }
});
