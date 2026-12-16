import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDb = path.join(os.tmpdir(), `studymate-test-${Date.now()}.db`);
process.env.DB_PATH = tmpDb;
process.env.AUTH_DISABLED = '1';

const { db } = await import('../db.js');
const { executeTool, computeAttendanceStats } = await import('../tools.js');
const { runStudyMateAI } = await import('../ai-agent.js');
const { app } = await import('../index.js');

test.after(() => {
  try {
    db.close();
  } catch {}
  for (const suffix of ['', '-wal', '-shm']) {
    if (fs.existsSync(tmpDb + suffix)) {
      fs.rmSync(tmpDb, { recursive: true, force: true });
    }
  }
});

test('attendance advisor math calculates safe skips and needed classes', () => {
  const safe = computeAttendanceStats(20, 22, 75);
  assert.equal(safe.status, 'safe');
  assert.ok(safe.canSkip >= 4);

  const low = computeAttendanceStats(14, 20, 75);
  assert.equal(low.status, 'low');
  assert.equal(low.classesNeeded, 4);
});

test('WhatsApp AI chat can mark attendance, add assignment, and save note into DB', async () => {
  const beforeCourse = await db.prepare("SELECT * FROM courses WHERE code = 'CS301'").get();

  const attRes = await runStudyMateAI({
    message: 'Attended OS lecture today',
    channel: 'whatsapp',
    senderPhone: '919876543210',
  });
  assert.ok(attRes.actionsTaken.some((a) => a.includes('CS301')));

  const afterCourse = await db.prepare("SELECT * FROM courses WHERE code = 'CS301'").get();
  assert.equal(afterCourse.attended_classes, beforeCourse.attended_classes + 1);
  assert.equal(afterCourse.total_classes, beforeCourse.total_classes + 1);

  const assignRes = await runStudyMateAI({
    message: 'Add DBMS quiz tomorrow high priority',
    channel: 'whatsapp',
    senderPhone: '919876543210',
  });
  assert.ok(assignRes.actionsTaken.some((a) => a.toLowerCase().includes('added')));
  const createdAssign = await db
    .prepare("SELECT * FROM assignments WHERE created_via = 'whatsapp' AND lower(title) LIKE '%dbms%' ORDER BY id DESC LIMIT 1")
    .get();
  assert.ok(createdAssign);
  assert.equal(createdAssign.priority, 'high');

  const noteRes = await runStudyMateAI({
    message: 'Save note for CN: TCP uses 3-way handshake SYN, SYN-ACK, ACK',
    channel: 'whatsapp',
    senderPhone: '919876543210',
  });
  assert.ok(noteRes.actionsTaken.some((a) => a.toLowerCase().includes('note')));
  const createdNote = await db
    .prepare("SELECT * FROM notes WHERE created_via = 'whatsapp' AND content LIKE '%3-way handshake%'")
    .get();
  assert.ok(createdNote);
});

test('Meta & Twilio WhatsApp webhooks and HTTP workspace endpoints work end-to-end', async () => {
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Meta Webhook verification
    const verifyRes = await fetch(
      `${baseUrl}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=studymate_verify_token&hub.challenge=CHALLENGE_OK`
    );
    assert.equal(verifyRes.status, 200);
    assert.equal(await verifyRes.text(), 'CHALLENGE_OK');

    // 2. Meta Webhook incoming message creates an event
    const metaPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    from: '919876543210',
                    text: { body: 'Add AI Robotics Hackathon on Friday at Main Auditorium' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const hookRes = await fetch(`${baseUrl}/api/whatsapp/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metaPayload),
    });
    assert.equal(hookRes.status, 200);
    const hookJson = await hookRes.json();
    assert.equal(hookJson.status, 'processed');
    assert.ok(hookJson.actionsTaken.length >= 1);

    // 3. Twilio webhook returns TwiML XML
    const twilioRes = await fetch(`${baseUrl}/api/whatsapp/twilio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ From: 'whatsapp:+919876543210', Body: 'What is my GPA?' }),
    });
    assert.equal(twilioRes.status, 200);
    const xml = await twilioRes.text();
    assert.ok(xml.includes('<Response><Message>'));
    assert.ok(xml.includes('GPA'));

    // 4. Workspace API reflects updates
    const wsRes = await fetch(`${baseUrl}/api/workspace`);
    assert.equal(wsRes.status, 200);
    const ws = await wsRes.json();
    assert.ok(ws.courses.length >= 5);
    assert.ok(ws.whatsappLogs.length >= 2);
  } finally {
    server.close();
  }
});

test('Direct tool execution: study plan and GPA', async () => {
  const plan = await executeTool('generate_study_plan', { hours_available: 4 }, { channel: 'web' });
  assert.equal(plan.ok, true);
  assert.ok(plan.data.blocks.length >= 1);

  const gpa = await executeTool('calculate_gpa', {}, { channel: 'web' });
  assert.equal(gpa.ok, true);
  assert.ok(gpa.data.gpa > 0);
});
