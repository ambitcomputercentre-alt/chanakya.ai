import React, { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, CheckCircle2, Bot, User } from 'lucide-react';
import { api } from '../api';
import MarkdownLite from './MarkdownLite';

const STARTER_PROMPTS = [
  'What classes do I have today?',
  'Check my attendance status across all subjects',
  'Attended Operating Systems lecture today',
  'Add CN Lab Report due Friday high priority',
  'Save note for DSA: Dijkstra finds shortest paths using a min-heap',
  'Make me a 4-hour study plan for today',
  'What is my current GPA?',
];

export default function AIChatView({ workspace, onRefresh }) {
  const { webMessages } = workspace;
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [webMessages.length]);

  async function sendMessage(text) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setInput('');
    setSending(true);
    try {
      await api.sendAIChat(trimmed, 'web');
      await onRefresh();
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-[calc(100vh-11rem)] min-h-[540px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xs">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">StudyMate AI Command Center</h2>
            <p className="text-xs text-slate-500">
              One unified AI connected to your courses, attendance, deadlines, notes, timetable &amp; events
            </p>
          </div>
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-2 overflow-x-auto border-b border-slate-100 bg-white px-4 py-2.5">
        {STARTER_PROMPTS.map((p) => (
          <button
            key={p}
            onClick={() => sendMessage(p)}
            disabled={sending}
            className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Message List */}
      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        {webMessages.map((m) => {
          const isUser = m.role === 'user';
          return (
            <div key={m.id} className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                  isUser ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-indigo-600'
                }`}
              >
                {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>
              <div
                className={`max-w-[78%] rounded-2xl px-4 py-3 ${
                  isUser
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-100 bg-slate-50 text-slate-800'
                }`}
              >
                <MarkdownLite text={m.content} />
                {!isUser && m.actions_taken?.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2">
                    {m.actions_taken.map((act, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {act}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {sending && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Sparkles className="h-3.5 w-3.5 animate-spin text-indigo-600" />
            StudyMate AI is checking your workspace &amp; updating records...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/70 p-3.5"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask StudyMate AI to add assignments, mark attendance, check timetable, save notes..."
          className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-indigo-500"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          Send
        </button>
      </form>
    </div>
  );
}
