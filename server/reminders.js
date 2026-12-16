import { db, localISODate } from './db.js';
import { getMaterialAlerts } from './tools.js';
import { sendMetaWhatsAppReply } from './whatsapp.js';

async function pushToStudent(text, actions = []) {
  const profile = await db.prepare('SELECT * FROM student_profile WHERE id = 1').get();
  if (!profile?.whatsapp_linked) return null;
  const phone = String(profile.whatsapp_number || '').replace(/[^\d+]/g, '');
  await db.prepare(`
    INSERT INTO chat_messages (channel, sender_phone, role, content, actions_taken)
    VALUES ('whatsapp', ?, 'assistant', ?, ?)
  `).run(phone, text, JSON.stringify(actions));
  return sendMetaWhatsAppReply(phone, text);
}

/** Tell the student on WhatsApp when marks are uploaded. */
export async function notifyMarksPosted({ title, courseCode, obtained, max, feedback }) {
  const text = `📝 *New marks posted*\n*${title}*${courseCode ? ` (${courseCode})` : ''}: *${obtained}/${max}*${feedback ? `\n_${feedback}_` : ''}`;
  return await pushToStudent(text, [`Marks: ${title} ${obtained}/${max}`]);
}

/**
 * Proactive check: exams within `days` whose subject has no study material.
 * Sends at most one WhatsApp reminder per exam per day.
 */
export async function runExamMaterialReminders(days = 7) {
  const sent = [];
  for (const a of await getMaterialAlerts(days)) {
    const key = `exam-material:${a.id}:${localISODate()}`;
    if (await db.prepare('SELECT 1 FROM reminders_sent WHERE reminder_key = ?').get(key)) continue;

    const when = a.daysLeft === 0 ? 'today' : a.daysLeft === 1 ? 'tomorrow' : `in ${a.daysLeft} days`;
    const text =
      `⚠️ *${a.title}* is ${when} (${a.due_date}), but you don't have any study material saved for *${a.course_code} — ${a.course_name}*.\n\n` +
      `Please arrange your notes and send them here, one module at a time (e.g. _"${a.course_code} Module 1: ..."_). ` +
      `Once I have them, ask me for a *question bank* and I'll analyse every module for you.`;
    await pushToStudent(text, [`Reminder: no material for ${a.course_code}`]);
    await db.prepare('INSERT INTO reminders_sent (reminder_key) VALUES (?)').run(key);
    sent.push({ assignment_id: a.id, course: a.course_code, daysLeft: a.daysLeft });
  }
  return sent;
}

export function startReminderScheduler(everyMs = 3 * 60 * 60 * 1000) {
  const tick = () => runExamMaterialReminders().catch((err) => console.error('Reminder run failed:', err.message));
  setTimeout(tick, 5000);
  return setInterval(tick, everyMs);
}
