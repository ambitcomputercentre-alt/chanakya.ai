import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDb = path.join(os.tmpdir(), `studymate-features-${Date.now()}.db`);
process.env.DB_PATH = tmpDb;

process.env.AUTH_DISABLED = '1';
const { db } = await import('../db.js');
const { runStudyMateAI } = await import('../ai-agent.js');
const { runExamMaterialReminders } = await import('../reminders.js');
const { app } = await import('../index.js');

test.after(() => {
  try { db.close(); } catch {}
  for (const suffix of ['', '-wal', '-shm']) if (fs.existsSync(tmpDb + suffix)) fs.rmSync(tmpDb, { recursive: true, force: true });
});

const wa = (message) => runStudyMateAI({ message, channel: 'whatsapp', senderPhone: '919876543210' });

async function withServer(fn) {
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { server.close(); }
}
const staffHeaders = { 'Content-Type': 'application/json', 'x-staff-pin': 'staff123' };

test('1. "attended DSA class" over WhatsApp is logged and shows on the dashboard', async () => {
  const before = await db.prepare("SELECT * FROM courses WHERE code = 'CS303'").get();
  const r = await wa('I attended DSA class today');
  assert.ok(r.reply.includes('CS303'));
  const after = await db.prepare("SELECT * FROM courses WHERE code = 'CS303'").get();
  assert.equal(after.attended_classes, before.attended_classes + 1);

  await withServer(async (base) => {
    const ws = await (await fetch(`${base}/api/workspace`)).json();
    assert.ok(ws.attendanceToday.some((a) => a.course_code === 'CS303' && a.attended === 1));
  });

  // texting it again must not double count
  const again = await wa('attended DSA today');
  assert.ok(/already logged/i.test(again.reply));
  const final = await db.prepare("SELECT * FROM courses WHERE code = 'CS303'").get();
  assert.equal(final.attended_classes, after.attended_classes);
});

test('2. Exam this week + no notes => software asks for the study material', async () => {
  const r = await wa('Am I ready for the exam? any missing study material?');
  assert.ok(r.reply.includes('CS304'));
  assert.ok(/no study material/i.test(r.reply));

  const sent = await runExamMaterialReminders(7);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].course, 'CS304');
  assert.equal((await runExamMaterialReminders(7)).length, 0, 'reminder must be sent only once per day');
  const pushed = await db.prepare("SELECT content FROM chat_messages WHERE role='assistant' AND content LIKE '%don''t have any study material%'").get();
  assert.ok(pushed);
});

test('3. Question bank: refuses without material, then builds from modules 1-5', async () => {
  const none = await wa('Make a question bank for DSA modules 1 to 5');
  assert.ok(/don't have study material/i.test(none.reply));

  const material = [
    'DSA Module 1: Arrays and Linked Lists. Array: contiguous memory with O(1) index access. Linked List: nodes joined by pointers, insertion is O(1) at head.',
    'Module 2: Stacks and Queues. Stack: LIFO structure used in recursion and expression evaluation. Queue: FIFO structure used in BFS and scheduling.',
    'Module 3: Trees. Binary Search Tree: left subtree smaller, right subtree larger; search is O(log n) when balanced. AVL Tree: self-balancing BST using rotations.',
    'Module 4: Graphs. BFS: level order traversal using a queue. Dijkstra Algorithm: shortest path with non-negative weights using a min heap.',
    'Module 5: Dynamic Programming. Memoization: caching overlapping subproblems. Knapsack Problem: pick items to maximise value under a weight limit.',
  ].join('\n');
  const saved = await wa(material);
  assert.ok(/module\(s\) \*1, 2, 3, 4, 5\*/.test(saved.reply), saved.reply);
  assert.equal((await db.prepare("SELECT COUNT(*) n FROM notes WHERE module IS NOT NULL").get()).n, 5);

  const bank = await wa('Analyze all modules 1-5 of DSA and give me a question bank');
  assert.ok(bank.reply.includes('Question Bank'));
  for (let m = 1; m <= 5; m++) assert.ok(bank.reply.includes(`Module ${m}`), `missing module ${m}`);
  assert.ok(/Define /.test(bank.reply) && /10 marks/.test(bank.reply));

  const subset = await wa('question bank for DSA modules 2-3');
  assert.ok(subset.reply.includes('Module 3') && !subset.reply.includes('Module 5'));
});

test('4. Staff portal: PIN gate, timetable upload, marks entry shows on student dashboard', async () => {
  await withServer(async (base) => {
    const denied = await fetch(`${base}/api/staff/overview`);
    assert.equal(denied.status, 401);
    assert.equal((await fetch(`${base}/api/staff/overview`, { headers: { 'x-staff-pin': 'nope' } })).status, 401);

    // timetable upload (replace)
    const csv = 'course_code,day,start_time,end_time,room,session_type\nCS303,Monday,9:00 AM,10:00 AM,LH-1,Lecture\nCS301,Tue,14:00,15:30,Lab-2,Lab\nZZ999,Mon,10:00,11:00,X,Lecture\nCS302,Funday,10:00,11:00,X,Lecture';
    const up = await (await fetch(`${base}/api/staff/timetable/upload`, { method: 'POST', headers: staffHeaders, body: JSON.stringify({ csv, replace: true }) })).json();
    assert.equal(up.imported, 2);
    assert.equal(up.errors.length, 2);
    assert.equal((await db.prepare('SELECT COUNT(*) n FROM timetable').get()).n, 2);

    // marks entry: out of 10, Aarav gets 9
    const a = await (await fetch(`${base}/api/staff/assignments`, { method: 'POST', headers: staffHeaders, body: JSON.stringify({ course_id: 3, title: 'DSA Assignment 1', due_date: '2026-12-30', max_marks: 10 }) })).json();
    const bad = await fetch(`${base}/api/staff/marks`, { method: 'POST', headers: staffHeaders, body: JSON.stringify({ assignment_id: a.id, entries: [{ student_id: 1, marks_obtained: 11 }] }) });
    assert.equal(bad.status, 400);
    assert.equal((await db.prepare('SELECT COUNT(*) n FROM marks WHERE assignment_id = ?').get(a.id)).n, 0);

    const ok = await (await fetch(`${base}/api/staff/marks`, { method: 'POST', headers: staffHeaders, body: JSON.stringify({ assignment_id: a.id, entries: [{ student_id: 1, marks_obtained: 9, feedback: 'Great' }, { student_id: 2, marks_obtained: 7 }, { student_id: 3, marks_obtained: '' }] }) })).json();
    assert.equal(ok.saved, 2);
    assert.equal(ok.notifiedStudent, true);

    const ws = await (await fetch(`${base}/api/workspace`)).json();
    const mine = ws.marks.find((m) => m.title === 'DSA Assignment 1');
    assert.equal(mine.marks_obtained, 9);
    assert.equal(mine.max_marks, 10);
    assert.ok(!ws.marks.some((m) => m.student_id !== 1), 'student must only see their own marks');
  });

  const reply = await wa('what are my marks in DSA?');
  assert.ok(reply.reply.includes('9/10'));
});
