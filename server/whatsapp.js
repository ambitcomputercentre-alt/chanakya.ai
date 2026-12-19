import crypto from 'node:crypto';
import { db, getSetting } from './db.js';
import { runChanakyaAI } from './ai-agent.js';
import { findUserByPhone, getStudentProfile } from './accounts.js';
import { formatPhone } from './validate.js';

const MAX_MESSAGE_CHARS = 2000;
const IS_PRODUCTION = () => process.env.NODE_ENV === 'production';

function logWhatsAppEvent(ownerId, direction, phone, message, status, payload) {
  db.prepare(`
    INSERT INTO whatsapp_logs (owner_id, direction, phone, message, status, payload_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(ownerId ?? null, direction, phone, message, status, JSON.stringify(payload || {}));
}

// ---- Who is allowed to call the webhooks? ----
// Anyone on the internet can POST to these URLs, and the sender's phone number decides
// whose account gets changed. So we check that the request really comes from Meta/Twilio.

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function metaRequestAllowed(req) {
  const secret = getSetting('WHATSAPP_APP_SECRET', '');
  if (!secret) return !IS_PRODUCTION(); // local testing only
  const header = String(req.headers?.['x-hub-signature-256'] || '');
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(req.rawBody || '').digest('hex')}`;
  return safeEqual(header, expected);
}

export function twilioRequestAllowed(req) {
  const token = getSetting('TWILIO_WEBHOOK_TOKEN', '');
  if (!token) return !IS_PRODUCTION();
  return safeEqual(req.query?.token || '', token);
}

// ---- Sending ----

async function sendMetaWhatsAppReply(ownerId, toPhone, text) {
  const accessToken = getSetting('WHATSAPP_ACCESS_TOKEN', '');
  const phoneNumberId = getSetting('WHATSAPP_PHONE_NUMBER_ID', '');

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: toPhone,
    type: 'text',
    text: { preview_url: false, body: text },
  };

  if (!accessToken || !phoneNumberId) {
    logWhatsAppEvent(ownerId, 'outbound', toPhone, text, 'simulated_local', payload);
    return { sentViaApi: false, status: 'simulated_local' };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    const status = res.ok ? 'sent_via_meta_api' : `meta_error_${res.status}`;
    // Never store the access token; only the message request and Meta's answer.
    logWhatsAppEvent(ownerId, 'outbound', toPhone, text, status, { request: payload, response: data });
    return { sentViaApi: res.ok, status };
  } catch (err) {
    logWhatsAppEvent(ownerId, 'outbound', toPhone, text, 'network_error', { error: err.message });
    return { sentViaApi: false, status: 'network_error' };
  }
}

// ---- Shared logic: phone number -> account -> AI ----

const recentByPhone = new Map();
function tooManyMessages(phone) {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const hits = (recentByPhone.get(phone) || []).filter((t) => now - t < windowMs);
  hits.push(now);
  recentByPhone.set(phone, hits);
  if (recentByPhone.size > 5000) {
    for (const [k, v] of recentByPhone) if (!v.some((t) => now - t < windowMs)) recentByPhone.delete(k);
  }
  return hits.length > 40;
}

async function answerMessage(fromPhone, rawText) {
  const text = String(rawText || '').trim().slice(0, MAX_MESSAGE_CHARS);
  const user = findUserByPhone(fromPhone);

  if (!user) {
    return {
      ownerId: null,
      reply: "This WhatsApp number isn't linked to a Chanakya account yet. Sign up on the Chanakya website with this number, then message me again.",
      actionsTaken: [],
      providerUsed: 'none',
    };
  }
  if (tooManyMessages(fromPhone)) {
    return {
      ownerId: user.id,
      reply: "You're sending messages very fast. Please wait a few minutes and try again.",
      actionsTaken: [],
      providerUsed: 'none',
    };
  }
  if (user.role !== 'student') {
    return {
      ownerId: user.id,
      reply: 'Hi! Attendance and marks by WhatsApp for staff are coming in an upcoming Chanakya update. For now, please use the website.',
      actionsTaken: [],
      providerUsed: 'none',
    };
  }
  const profile = getStudentProfile(user.id);
  if (!profile?.whatsapp_linked) {
    return {
      ownerId: user.id,
      reply: 'WhatsApp is turned off for your account. Turn it on in your Chanakya profile settings.',
      actionsTaken: [],
      providerUsed: 'none',
    };
  }

  const ai = await runChanakyaAI({ userId: user.id, message: text, channel: 'whatsapp', senderPhone: user.phone });
  return { ownerId: user.id, ...ai };
}

// ---- Webhook handlers ----

export function verifyMetaWebhook(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = getSetting('WHATSAPP_VERIFY_TOKEN', '');

  if (expectedToken && mode === 'subscribe' && typeof token === 'string' && safeEqual(token, expectedToken)) {
    return res.status(200).send(challenge);
  }
  return res.status(403).json({ error: 'Webhook verification failed' });
}

export async function handleMetaWebhook(req, res) {
  try {
    if (!metaRequestAllowed(req)) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }
    const body = req.body || {};
    const msg = body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    if (!msg) return res.status(200).json({ status: 'ignored_non_message_event' });

    const fromPhone = String(msg.from || '');
    const text = msg.text?.body || msg.button?.text || msg.interactive?.button_reply?.title || '';
    if (!fromPhone || !text.trim()) return res.status(200).json({ status: 'ignored_empty_text' });

    const result = await answerMessage(fromPhone, text);
    logWhatsAppEvent(result.ownerId, 'inbound', fromPhone, text.slice(0, MAX_MESSAGE_CHARS), 'received', body);
    const delivery = await sendMetaWhatsAppReply(result.ownerId, fromPhone, result.reply);

    return res.status(200).json({ status: 'processed', providerUsed: result.providerUsed, delivery });
  } catch (err) {
    console.error('[whatsapp] meta webhook error:', err);
    return res.status(500).json({ error: 'Something went wrong handling that message.' });
  }
}

export async function handleTwilioWebhook(req, res) {
  try {
    if (!twilioRequestAllowed(req)) {
      return res.status(401).json({ error: 'Invalid webhook token' });
    }
    const fromPhone = String(req.body?.From || '').replace(/^whatsapp:/, '');
    const text = String(req.body?.Body || '');

    res.set('Content-Type', 'text/xml');
    if (!fromPhone || !text.trim()) return res.status(200).send('<Response></Response>');

    const result = await answerMessage(fromPhone, text);
    logWhatsAppEvent(result.ownerId, 'inbound', fromPhone, text.slice(0, MAX_MESSAGE_CHARS), 'received_twilio', {});
    logWhatsAppEvent(result.ownerId, 'outbound', fromPhone, result.reply, 'twiml_replied', {
      actionsTaken: result.actionsTaken,
    });

    const escaped = result.reply.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return res.status(200).send(`<Response><Message>${escaped}</Message></Response>`);
  } catch (err) {
    console.error('[whatsapp] twilio webhook error:', err);
    return res.status(500).json({ error: 'Something went wrong handling that message.' });
  }
}

// The in-app phone simulator. It always acts as the logged-in student (never a phone
// number from the request), so one user cannot pretend to be another.
export async function handleWhatsAppSimulate(req, res) {
  try {
    const message = String(req.body?.message ?? '').trim().slice(0, MAX_MESSAGE_CHARS);
    if (!message) return res.status(400).json({ error: 'Message is required' });

    const senderPhone = req.user.phone;
    const payload = {
      object: 'whatsapp_business_account',
      simulated: true,
      from: formatPhone(senderPhone),
    };
    logWhatsAppEvent(req.user.id, 'inbound', senderPhone, message, 'simulated_inbound', payload);

    const ai = await runChanakyaAI({ userId: req.user.id, message, channel: 'whatsapp', senderPhone });
    const delivery = await sendMetaWhatsAppReply(req.user.id, senderPhone, ai.reply);

    return res.json({
      ok: true,
      reply: ai.reply,
      actionsTaken: ai.actionsTaken,
      providerUsed: ai.providerUsed,
      delivery,
    });
  } catch (err) {
    console.error('[whatsapp] simulate error:', err);
    return res.status(500).json({ error: 'Something went wrong handling that message.' });
  }
}
