import { db, getSetting } from './db.js';
import { runStudyMateAI } from './ai-agent.js';

export async function logWhatsAppEvent(direction, phone, message, status, payload) {
  await db.prepare(`
    INSERT INTO whatsapp_logs (direction, phone, message, status, payload_json)
    VALUES (?, ?, ?, ?, ?)
  `).run(direction, phone, message, status, JSON.stringify(payload || {}));
}

export async function sendMetaWhatsAppReply(toPhone, text) {
  const accessToken = await getSetting('WHATSAPP_ACCESS_TOKEN', '');
  const phoneNumberId = await getSetting('WHATSAPP_PHONE_NUMBER_ID', '');

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: toPhone,
    type: 'text',
    text: { preview_url: false, body: text },
  };

  if (!accessToken || !phoneNumberId) {
    await logWhatsAppEvent('outbound', toPhone, text, 'simulated_local', payload);
    return { sentViaApi: false, status: 'simulated_local', payload };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    const status = res.ok ? 'sent_via_meta_api' : `meta_error_${res.status}`;
    await logWhatsAppEvent('outbound', toPhone, text, status, { request: payload, response: data });
    return { sentViaApi: res.ok, status, data };
  } catch (err) {
    await logWhatsAppEvent('outbound', toPhone, text, 'network_error', { error: err.message });
    return { sentViaApi: false, status: 'network_error', error: err.message };
  }
}

export async function verifyMetaWebhook(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = await getSetting('WHATSAPP_VERIFY_TOKEN', 'studymate_verify_token');

  if (mode === 'subscribe' && token === expectedToken) {
    return res.status(200).send(challenge);
  }
  return res.status(403).json({ error: 'Webhook verification failed' });
}

export async function handleMetaWebhook(req, res) {
  try {
    const body = req.body || {};
    const entry = body.entry?.[0];
    const change = entry?.changes?.[0]?.value;
    const msg = change?.messages?.[0];

    if (!msg) {
      return res.status(200).json({ status: 'ignored_non_message_event' });
    }

    const fromPhone = msg.from || 'unknown';
    const text = msg.text?.body || msg.button?.text || msg.interactive?.button_reply?.title || '';

    if (!text.trim()) {
      return res.status(200).json({ status: 'ignored_empty_text' });
    }

    await logWhatsAppEvent('inbound', fromPhone, text, 'received', body);

    const aiResult = await runStudyMateAI({
      message: text,
      channel: 'whatsapp',
      senderPhone: fromPhone,
    });

    const delivery = await sendMetaWhatsAppReply(fromPhone, aiResult.reply);

    return res.status(200).json({
      status: 'processed',
      from: fromPhone,
      reply: aiResult.reply,
      actionsTaken: aiResult.actionsTaken,
      providerUsed: aiResult.providerUsed,
      delivery,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function handleTwilioWebhook(req, res) {
  try {
    const fromPhone = req.body?.From || 'whatsapp:+0000000000';
    const text = req.body?.Body || '';

    if (!text.trim()) {
      res.set('Content-Type', 'text/xml');
      return res.status(200).send('<Response></Response>');
    }

    await logWhatsAppEvent('inbound', fromPhone, text, 'received_twilio', req.body);

    const aiResult = await runStudyMateAI({
      message: text,
      channel: 'whatsapp',
      senderPhone: fromPhone,
    });

    await logWhatsAppEvent('outbound', fromPhone, aiResult.reply, 'twiml_replied', {
      actionsTaken: aiResult.actionsTaken,
    });

    const escaped = aiResult.reply
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    res.set('Content-Type', 'text/xml');
    return res.status(200).send(`<Response><Message>${escaped}</Message></Response>`);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function handleWhatsAppSimulate(req, res) {
  const { message, phone } = req.body || {};
  if (!message || !String(message).trim()) {
    return res.status(400).json({ error: 'Message is required' });
  }

  const profile = await db.prepare('SELECT whatsapp_number FROM student_profile WHERE id = 1').get();
  const senderPhone = (phone || profile?.whatsapp_number || '+91 98765 43210').replace(/[^\d+]/g, '') || '919876543210';

  const simulatedWebhookPayload = {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'SIMULATED_WABA_ID',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: {
                display_phone_number: await getSetting('WHATSAPP_BUSINESS_NUMBER', '+1 555 019 2026'),
                phone_number_id: await getSetting('WHATSAPP_PHONE_NUMBER_ID', 'SIMULATED_PHONE_ID'),
              },
              messages: [
                {
                  from: senderPhone,
                  id: `wamid.sim.${Date.now()}`,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  text: { body: String(message).trim() },
                  type: 'text',
                },
              ],
            },
          },
        ],
      },
    ],
  };

  await logWhatsAppEvent('inbound', senderPhone, String(message).trim(), 'simulated_inbound', simulatedWebhookPayload);

  const aiResult = await runStudyMateAI({
    message: String(message).trim(),
    channel: 'whatsapp',
    senderPhone,
  });

  const delivery = await sendMetaWhatsAppReply(senderPhone, aiResult.reply);

  return res.json({
    ok: true,
    reply: aiResult.reply,
    actionsTaken: aiResult.actionsTaken,
    providerUsed: aiResult.providerUsed,
    delivery,
  });
}
