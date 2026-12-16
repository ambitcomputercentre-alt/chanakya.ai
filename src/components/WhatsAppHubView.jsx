import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  CheckCheck,
  Sparkles,
  ExternalLink,
  Copy,
  Check,
  Terminal,
  BadgeCheck,
  Smartphone,
} from 'lucide-react';
import { api } from '../api';
import MarkdownLite from './MarkdownLite';

const WA_SUGGESTIONS = [
  'Attended DBMS class today',
  'Add OS quiz tomorrow high priority',
  'Save note for CN: TCP uses 3-way handshake SYN, SYN-ACK, ACK',
  'Add Robotics Club Meetup on Friday at Seminar Hall',
  'What classes do I have today?',
  'Show my attendance status',
];

export default function WhatsAppHubView({ workspace, onRefresh, onOpenSettings }) {
  const { profile, whatsappMessages, whatsappLogs, settings } = workspace;
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [whatsappMessages.length]);

  async function sendWhatsAppMessage(text) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setInput('');
    setSending(true);
    try {
      await api.simulateWhatsApp(trimmed, profile?.whatsapp_number);
      await onRefresh();
    } finally {
      setSending(false);
    }
  }

  function copyText(label, value) {
    navigator.clipboard?.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(''), 1800);
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001';
  const metaWebhookUrl = `${origin}/api/whatsapp/webhook`;
  const twilioWebhookUrl = `${origin}/api/whatsapp/twilio`;
  const botNumberRaw = (settings?.WHATSAPP_BUSINESS_NUMBER?.preview || '+15550192026').replace(/[^\d]/g, '');
  const waDeepLink = `https://wa.me/${botNumberRaw}?text=${encodeURIComponent('Hi StudyMate AI, show my classes today!')}`;
  const isMetaLive = settings?.WHATSAPP_ACCESS_TOKEN?.configured && settings?.WHATSAPP_PHONE_NUMBER_ID?.configured;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left: Realistic WhatsApp Phone Simulator */}
      <div className="xl:col-span-6">
        <div className="mx-auto flex h-[660px] max-w-md flex-col overflow-hidden rounded-[2rem] border-[6px] border-slate-900 bg-white shadow-2xl">
          {/* WhatsApp Top Bar */}
          <div className="flex items-center justify-between bg-[#075e54] px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 via-teal-400 to-indigo-500 text-white shadow-inner">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-1">
                  <span className="text-sm font-bold">StudyMate AI</span>
                  <BadgeCheck className="h-4 w-4 text-sky-300" />
                </div>
                <p className="text-[11px] text-emerald-100">
                  {sending ? 'typing...' : 'Official College AI • Synced Live'}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold">
              WhatsApp AI
            </span>
          </div>

          {/* Quick Action Strip inside Simulator */}
          <div className="flex gap-1.5 overflow-x-auto border-b border-slate-200 bg-[#f0f2f5] px-3 py-2">
            {WA_SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => sendWhatsAppMessage(s)}
                disabled={sending}
                className="shrink-0 rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-900 transition hover:bg-emerald-50"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Chat Canvas */}
          <div className="whatsapp-wallpaper flex-1 space-y-2.5 overflow-y-auto px-3.5 py-4">
            <div className="mx-auto w-fit rounded-lg bg-[#fff5c4] px-3 py-1 text-center text-[10px] font-medium text-slate-700 shadow-2xs">
              Messages here hit the same StudyMate AI engine &amp; update your college dashboard in real time.
            </div>

            {whatsappMessages.map((m) => {
              const isUser = m.role === 'user';
              return (
                <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-xl px-3 py-2 shadow-2xs ${
                      isUser ? 'rounded-tr-none bg-[#d9fdd3] text-slate-900' : 'rounded-tl-none bg-white text-slate-900'
                    }`}
                  >
                    <MarkdownLite text={m.content} />
                    {!isUser && m.actions_taken?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-100 pt-1.5">
                        {m.actions_taken.map((act, idx) => (
                          <span
                            key={idx}
                            className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800"
                          >
                            ✓ {act}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-400">
                      <span>{new Date(m.created_at + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      {isUser && <CheckCheck className="h-3.5 w-3.5 text-sky-500" />}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {/* WhatsApp Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendWhatsAppMessage(input);
            }}
            className="flex items-center gap-2 bg-[#f0f2f5] px-3 py-2.5"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Message @StudyMate AI..."
              className="flex-1 rounded-full bg-white px-4 py-2 text-sm text-slate-900 outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#00a884] text-white shadow-xs transition hover:bg-[#008f6f] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>

      {/* Right: Integration Config & Live Webhook Inspector */}
      <div className="space-y-5 xl:col-span-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <Smartphone className="h-5 w-5 text-emerald-600" />
                Live WhatsApp Integration (Meta Cloud API &amp; Twilio)
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Linked Student Number: <strong className="text-slate-800">{profile?.whatsapp_number}</strong>
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                isMetaLive
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {isMetaLive ? 'Meta Cloud API Live' : 'Local Simulator Mode'}
            </span>
          </div>

          <div className="mt-4 space-y-3">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Meta Cloud API Webhook URL (GET verify + POST messages)</span>
                <button
                  onClick={() => copyText('meta', metaWebhookUrl)}
                  className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
                >
                  {copied === 'meta' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'meta' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <code className="mt-1 block break-all text-xs text-slate-600">{metaWebhookUrl}</code>
            </div>

            <div className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Twilio WhatsApp Sandbox Webhook URL (POST TwiML)</span>
                <button
                  onClick={() => copyText('twilio', twilioWebhookUrl)}
                  className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
                >
                  {copied === 'twilio' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'twilio' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <code className="mt-1 block break-all text-xs text-slate-600">{twilioWebhookUrl}</code>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                onClick={onOpenSettings}
                className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                Configure API Keys &amp; WhatsApp Tokens
              </button>
              <a
                href={waDeepLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
              >
                Open wa.me Chat Link <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>

        {/* Live Webhook Log Inspector */}
        <div className="rounded-2xl border border-slate-200 bg-slate-950 p-5 text-slate-100 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Terminal className="h-4 w-4 text-emerald-400" />
              Live WhatsApp Webhook Activity Logs
            </h3>
            <span className="text-[11px] text-slate-400">{whatsappLogs.length} event(s)</span>
          </div>
          <div className="max-h-[310px] space-y-2 overflow-y-auto pr-1 font-mono text-xs">
            {whatsappLogs.length === 0 ? (
              <p className="text-slate-400">
                Send a message in the WhatsApp simulator on the left to inspect real Meta-format inbound &amp; outbound payloads.
              </p>
            ) : (
              whatsappLogs.map((log) => (
                <div key={log.id} className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        log.direction === 'inbound'
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {log.direction}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {log.phone} • {log.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-slate-200">{log.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
