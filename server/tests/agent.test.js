import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.DB_PATH = ':memory:';
for (const key of ['GEMINI_API_KEY', 'OPENAI_API_KEY', 'WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_APP_SECRET', 'TWILIO_WEBHOOK_TOKEN']) {
  delete process.env[key];
}
process.env.AI_PROVIDER = 'local';
process.env.WHATSAPP_VERIFY_TOKEN = 'test-verify-token';

const { db } = await import('../db.js');
const { createAccount } = await import('../accounts.js');
const { seedSampleData } = await import('../sample-data.js');
const { executeTool, computeAttendanceStats } = await import('../tools.js');
const { runChanakyaAI } = await import('../ai-agent.js');
const wa = await import('../whatsapp.js');

const base = (n, extra = {}) => ({
  role: 'student',
  email: `student${n}@example.com`,
  password: 'Str0ng-pass!',
  full_name: `Student ${n}`,
  phone: `9${n}000 00000`.replace(/(\d{5}) (\d{5})/, '$1 $2'),
  college_name: 'Test College',
  consent: true,
  student: { programme: 'BCA', semester: 3, division: 'A', roll_no: String(n) },
  ...extra,
});

const a = (await createAccount(base(1))).userId; // gets sample data
const b = (await createAccount(base(2))).userId; // stays empty
seedSampleData(a);
const phoneA = db.prepare('SELECT phone FROM users WHERE id = ?').get(a).phone;
const phoneB = db.prepare('SELECT phone FROM users WHERE id = ?').get(b).phone;

function mockRes() {
  return {
    code: 200, body: null, headers: {},
    status(c) { this.code = c; return this; },
    json(x) { this.body = x; return this; },
    send(x) { this.body = x; return this; },
    set(k, v) { if (typeof k === 'object') Object.assign(this.headers, k); else this.headers[k] = v; return this; },
  };
}

const metaBody = (from, text) => ({
  entry: [{ changes: [{ value: { messages: [{ from, text: { body: text } }] } }] }],
});

test('attendance advisor math calculates safe skips and needed classes', () => {
  const safe = computeAttendanceStats(20, 22, 75);
  assert.equal(safe.status, 'safe');
  assert.ok(safe.canSkip >= 4);
  const low = computeAttendanceStats(14, 20, 75);
  assert.equal(low.status, 'low');
  assert.equal(low.classesNeeded, 4);
});

test('sample data only fills an empty account', () => {
  assert.equal(seedSampleData(a).seeded, false); // already filled above
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM courses WHERE owner_id = ?').get(a).n, 5);
});

test('AI chat can mark attendance, add an assignment and save a note for the signed-in student', async () => {
  const before = db.prepare("SELECT * FROM courses WHERE owner_id = ? AND code = 'CS301'").get(a);

  const att = await runChanakyaAI({ userId: a, message: 'Attended OS lecture today', channel: 'whatsapp', senderPhone: phoneA });
  assert.ok(att.actionsTaken.some((x) => x.includes('CS301')));
  const after = db.prepare("SELECT * FROM courses WHERE owner_id = ? AND code = 'CS301'").get(a);
  assert.equal(after.attended_classes, before.attended_classes + 1);
  assert.equal(after.total_classes, before.total_classes + 1);

  const assign = await runChanakyaAI({ userId: a, message: 'Add DBMS quiz tomorrow high priority', channel: 'whatsapp', senderPhone: phoneA });
  assert.ok(assign.actionsTaken.some((x) => x.toLowerCase().includes('added')));
  const row = db.prepare("SELECT * FROM assignments WHERE owner_id = ? AND created_via = 'whatsapp' AND lower(title) LIKE '%dbms%' ORDER BY id DESC LIMIT 1").get(a);
  assert.ok(row);
  assert.equal(row.priority, 'high');

  const note = await runChanakyaAI({ userId: a, message: 'Save note for CN: TCP uses 3-way handshake SYN, SYN-ACK, ACK', channel: 'whatsapp', senderPhone: phoneA });
  assert.ok(note.actionsTaken.some((x) => x.toLowerCase().includes('note')));
  assert.ok(db.prepare("SELECT 1 AS x FROM notes WHERE owner_id = ? AND content LIKE '%3-way handshake%'").get(a));
});

test('one student can never see or change another student\'s data through the AI tools', async () => {
  const aCourse = db.prepare("SELECT * FROM courses WHERE owner_id = ? AND code = 'CS303'").get(a);
  const aAssignment = db.prepare('SELECT * FROM assignments WHERE owner_id = ? ORDER BY id LIMIT 1').get(a);

  assert.equal(executeTool('list_courses', {}, { userId: b, channel: 'web' }).data.courses.length, 0);
  assert.equal(executeTool('list_assignments', {}, { userId: b, channel: 'web' }).data.length, 0);
  assert.equal(executeTool('list_notes', {}, { userId: b, channel: 'web' }).data.length, 0);
  assert.equal(executeTool('list_events', {}, { userId: b, channel: 'web' }).data.length, 0);

  // B tries to mark A's course by name, and to complete A's assignment by its numeric id
  const mark = executeTool('mark_attendance', { course_query: 'DSA', attended: true }, { userId: b, channel: 'web' });
  assert.equal(mark.ok, false);
  const done = executeTool('update_assignment_status', { query: String(aAssignment.id), status: 'completed' }, { userId: b, channel: 'web' });
  assert.equal(done.ok, false);

  const chat = await runChanakyaAI({ userId: b, message: 'Attended DSA today', channel: 'web' });
  assert.equal(chat.actionsTaken.length, 0);

  const stillA = db.prepare('SELECT * FROM courses WHERE id = ?').get(aCourse.id);
  assert.equal(stillA.attended_classes, aCourse.attended_classes);
  assert.equal(db.prepare('SELECT status FROM assignments WHERE id = ?').get(aAssignment.id).status, aAssignment.status);

  // B's chat history is separate from A's
  const aMsgs = db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE owner_id = ? AND channel = ?');
  assert.ok(aMsgs.get(a, 'whatsapp').n > aMsgs.get(b, 'whatsapp').n);

  // No signed-in user means no data
  assert.equal(executeTool('list_courses', {}, { channel: 'web' }).ok, false);
  await assert.rejects(runChanakyaAI({ message: 'hi', channel: 'web' }));
});

test('direct tools: study plan and GPA use the student\'s own courses', () => {
  const plan = executeTool('generate_study_plan', { hours_available: 4 }, { userId: a, channel: 'web' });
  assert.equal(plan.ok, true);
  assert.ok(plan.data.blocks.length >= 1);
  const gpa = executeTool('calculate_gpa', {}, { userId: a, channel: 'web' });
  assert.ok(gpa.data.gpa > 0);
  assert.equal(executeTool('calculate_gpa', {}, { userId: b, channel: 'web' }).data.gpa, 0);
});

test('Meta webhook verification needs the verify token', () => {
  const ok = mockRes();
  wa.verifyMetaWebhook({ query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'test-verify-token', 'hub.challenge': 'CHALLENGE_OK' } }, ok);
  assert.equal(ok.code, 200);
  assert.equal(ok.body, 'CHALLENGE_OK');

  const bad = mockRes();
  wa.verifyMetaWebhook({ query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'guess', 'hub.challenge': 'X' } }, bad);
  assert.equal(bad.code, 403);
});

test('Meta webhook maps the sender phone to the right account, and ignores strangers', async () => {
  const known = mockRes();
  await wa.handleMetaWebhook(
    { headers: {}, rawBody: Buffer.from(''), body: metaBody(phoneA, 'Add AI Robotics Hackathon on Friday at Main Auditorium') },
    known
  );
  assert.equal(known.code, 200);
  assert.equal(known.body.status, 'processed');
  assert.ok(db.prepare("SELECT 1 AS x FROM events WHERE owner_id = ? AND title LIKE '%Robotics%'").get(a));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE owner_id = ? AND title LIKE '%Robotics%'").get(b).n, 0);

  const stranger = mockRes();
  await wa.handleMetaWebhook({ headers: {}, rawBody: Buffer.from(''), body: metaBody('919999999999', 'Add a hackathon tomorrow') }, stranger);
  assert.equal(stranger.code, 200);
  const log = db.prepare("SELECT * FROM whatsapp_logs WHERE phone = '919999999999' AND direction = 'outbound'").get();
  assert.equal(log.owner_id, null);
  assert.ok(log.message.includes("isn't linked"));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE title LIKE '%hackathon tomorrow%'").get().n, 0);
});

test('Meta webhook checks the signature when an app secret is set, and refuses unsigned calls in production', async () => {
  const body = metaBody(phoneA, 'What is my GPA?');
  const raw = Buffer.from(JSON.stringify(body));

  process.env.WHATSAPP_APP_SECRET = 'app-secret';
  try {
    const unsigned = mockRes();
    await wa.handleMetaWebhook({ headers: {}, rawBody: raw, body }, unsigned);
    assert.equal(unsigned.code, 401);

    const forged = mockRes();
    await wa.handleMetaWebhook({ headers: { 'x-hub-signature-256': 'sha256=deadbeef' }, rawBody: raw, body }, forged);
    assert.equal(forged.code, 401);

    const sig = `sha256=${crypto.createHmac('sha256', 'app-secret').update(raw).digest('hex')}`;
    const signed = mockRes();
    await wa.handleMetaWebhook({ headers: { 'x-hub-signature-256': sig }, rawBody: raw, body }, signed);
    assert.equal(signed.code, 200);
  } finally {
    delete process.env.WHATSAPP_APP_SECRET;
  }

  process.env.NODE_ENV = 'production';
  try {
    const prod = mockRes();
    await wa.handleMetaWebhook({ headers: {}, rawBody: raw, body }, prod);
    assert.equal(prod.code, 401);
  } finally {
    delete process.env.NODE_ENV;
  }
});

test('Twilio webhook returns TwiML and honours its token', async () => {
  const res = mockRes();
  await wa.handleTwilioWebhook({ query: {}, body: { From: `whatsapp:+${phoneA}`, Body: 'What is my GPA?' } }, res);
  assert.equal(res.code, 200);
  assert.ok(res.body.includes('<Response><Message>'));
  assert.ok(res.body.includes('GPA'));

  process.env.TWILIO_WEBHOOK_TOKEN = 'tw-token';
  try {
    const denied = mockRes();
    await wa.handleTwilioWebhook({ query: {}, body: { From: `whatsapp:+${phoneA}`, Body: 'hi' } }, denied);
    assert.equal(denied.code, 401);
    const allowed = mockRes();
    await wa.handleTwilioWebhook({ query: { token: 'tw-token' }, body: { From: `whatsapp:+${phoneA}`, Body: 'What is my GPA?' } }, allowed);
    assert.equal(allowed.code, 200);
  } finally {
    delete process.env.TWILIO_WEBHOOK_TOKEN;
  }
});

test('the in-app phone simulator always acts as the logged-in student, ignoring any phone in the request', async () => {
  const res = mockRes();
  await wa.handleWhatsAppSimulate(
    { user: { id: b, phone: phoneB }, body: { message: 'Add a lab tomorrow', phone: phoneA } },
    res
  );
  assert.equal(res.code, 200);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM whatsapp_logs WHERE owner_id = ? AND direction = 'inbound' AND status = 'simulated_inbound'").get(b).n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM whatsapp_logs WHERE owner_id = ? AND status = 'simulated_inbound' AND message LIKE '%lab tomorrow%'").get(a).n, 0);

  const empty = mockRes();
  await wa.handleWhatsAppSimulate({ user: { id: b, phone: phoneB }, body: { message: '   ' } }, empty);
  assert.equal(empty.code, 400);
});
