import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { ChanakyaMark } from './Art.jsx';

const mono = { fontFamily: 'var(--font-mono)' };
const SpeechRecognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

function pickVoice() {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  return voices.find((v) => v.lang === 'en-IN') || voices.find((v) => v.lang?.startsWith('en')) || null;
}

// An AI guide that answers questions about Chanakya out loud.
// Voice in: the browser's speech recognition. Voice out: the browser's speech synthesis.
export default function TalkToChanakya() {
  const [state, setState] = useState('idle'); // idle | listening | thinking | speaking
  const [line, setLine] = useState('');
  const [typed, setTyped] = useState('');
  const recRef = useRef(null);
  const stateRef = useRef('idle');
  stateRef.current = state;

  const stopAll = useCallback(() => {
    try { recRef.current?.abort(); } catch { /* not running */ }
    window.speechSynthesis?.cancel();
    setState('idle');
  }, []);

  const speak = useCallback((text) => {
    if (!window.speechSynthesis) { setState('idle'); return; }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const voice = pickVoice();
    if (voice) u.voice = voice;
    u.lang = voice?.lang || 'en-IN';
    u.onend = () => setState('idle');
    u.onerror = () => setState('idle');
    setState('speaking');
    window.speechSynthesis.speak(u);
  }, []);

  const ask = useCallback(async (question) => {
    const q = question.trim();
    if (!q) { setState('idle'); return; }
    setLine(`You: ${q}`);
    setState('thinking');
    try {
      const res = await api.guide(q);
      setLine(res.answer);
      speak(res.answer);
    } catch (err) {
      setLine(err.message);
      setState('idle');
    }
  }, [speak]);

  const listen = useCallback(() => {
    if (!SpeechRecognition) {
      setLine('Voice input is not supported in this browser. Type your question below.');
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => ask(e.results[0][0].transcript);
    rec.onerror = () => {
      setState('idle');
      setLine('I could not hear you. Check the microphone permission, or type your question below.');
    };
    rec.onend = () => { if (stateRef.current === 'listening') setState('idle'); };
    recRef.current = rec;
    setLine('Listening...');
    setState('listening');
    try { rec.start(); } catch { setState('idle'); }
  }, [ask]);

  const toggle = useCallback(() => {
    if (stateRef.current === 'idle') listen(); else stopAll();
  }, [listen, stopAll]);

  useEffect(() => {
    function onKey(e) {
      const tag = e.target?.tagName;
      if (e.code !== 'Space' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return;
      e.preventDefault();
      toggle();
    }
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); window.speechSynthesis?.cancel(); };
  }, [toggle]);

  useEffect(() => { window.speechSynthesis?.getVoices?.(); }, []);

  const label = { idle: 'Tap to talk', listening: 'Listening... tap to stop', thinking: 'Thinking...', speaking: 'Speaking... tap to stop' }[state];

  return (
    <div className="flex max-w-sm items-end gap-4 text-right">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold uppercase tracking-widest text-white" style={mono}>Talk to Chanakya</p>
        <p className="mt-1 text-[11px] leading-relaxed text-white/60" style={mono}>
          An AI guide, not a person. Ask it about the app out loud.
        </p>
        <p className="mt-1 text-[10px] uppercase tracking-widest text-white/40" style={mono}>[ Space ] or tap the orb</p>
        {line && <p aria-live="polite" className="mt-3 text-sm leading-snug text-indigo-100" style={mono}>{line}</p>}
        <form onSubmit={(e) => { e.preventDefault(); const q = typed; setTyped(''); ask(q); }} className="mt-3 flex gap-2">
          <input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={300} placeholder="or type a question"
            aria-label="Type a question for Chanakya"
            className="min-w-0 flex-1 rounded border border-white/20 bg-black/40 px-2 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-saffron-500 focus:outline-none" style={mono} />
          <button disabled={state === 'thinking' || !typed.trim()} className="rounded bg-white px-3 py-1.5 text-xs font-semibold uppercase text-black disabled:opacity-40" style={mono}>Ask</button>
        </form>
      </div>
      <button type="button" onClick={toggle} aria-label={`Talk to Chanakya. ${label}`} data-state={state}
        className="orb relative h-24 w-24 shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron-400">
        <span className="orb-ring" /><span className="orb-ring r2" />
        <span className="orb-core absolute inset-0 flex items-center justify-center rounded-full border border-white/20 bg-[radial-gradient(circle_at_35%_30%,#3a44a8,#11153A_60%,#05060F)] shadow-[0_0_40px_rgba(111,125,224,0.45)]">
          <ChanakyaMark size={46} />
        </span>
      </button>
    </div>
  );
}
