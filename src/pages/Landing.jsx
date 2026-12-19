import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ChanakyaMark } from './Art.jsx';
import Cosmos from './Cosmos.jsx';
import TalkToChanakya from './TalkToChanakya.jsx';

const mono = { fontFamily: 'var(--font-mono)' };
const display = { fontFamily: 'var(--font-display)' };

const STUDENT_FEATURES = [
  { name: 'Attendance that does the maths', text: 'Percentage per subject, classes you can still skip, and which subjects need attention.', live: true },
  { name: 'Deadlines, assignments, projects, exams', text: 'One list sorted by due date, with priority and status.', live: true },
  { name: 'Timetable, events and notes', text: 'Your weekly schedule, college events and a searchable notes vault.', live: true },
  { name: 'An assistant on the web and WhatsApp', text: 'Type “attended DSA today” or “add DBMS quiz on Friday” and your dashboard updates.', live: true },
  { name: 'Exam warning when material is missing', text: 'Exam within a week and no notes for the subject? Chanakya tells you to arrange them.', live: false },
  { name: 'Question bank from your own material', text: 'Upload notes, ask for modules 1 to 5, get a question bank back.', live: false },
];

const STAFF_FEATURES = [
  { name: 'Sign up with the classes you teach', text: 'Course, semester, division and subject, for as many classes as you need.', live: true },
  { name: 'Student list from Excel', text: 'Upload one sheet per class and edit students afterwards.', live: false },
  { name: 'Mark absent on WhatsApp', text: 'Send “roll 43 and 44, 3rd sem, DSA absent”. Chanakya confirms with you, then updates the register, the student and the parent.', live: false },
  { name: 'Assignment and project marks', text: 'Enter marks from your student list. Each student sees theirs on their own dashboard.', live: false },
];

const FLOW = [
  ['Teacher', 'Sends “roll 43 and 44, 3rd sem, DSA absent” on WhatsApp.'],
  ['Chanakya', 'Repeats what it understood and waits for a YES before saving.'],
  ['Student', 'Sees the absence on their dashboard straight away.'],
  ['Parent', 'Gets a WhatsApp message with the subject and date.'],
];

const FAQ = [
  ['Do I need WhatsApp to use Chanakya?', 'No. Everything works on the website. WhatsApp is an extra way to talk to the same assistant.'],
  ['What does the free month include?', 'Every new account gets 30 days of the AI assistant at no cost.'],
  ['Who can see my notes and chats?', 'They belong to your account only. Other students cannot see them.'],
  ['My college is not in the list.', 'Type its name when you sign up. Teachers and students who type the same name are grouped together.'],
];

const STATEMENT = 'Plan your semester like a strategist. Attendance, deadlines and marks in one place, run by an assistant that works where you already are.';

const NAV = [['01', 'Features', 'features'], ['02', 'How it works', 'how'], ['03', 'Questions', 'faq'], ['04', 'Get started', 'start']];

function scrollTo(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
}

function Typed({ text }) {
  const [n, setN] = useState(() => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? text.length : 0));
  useEffect(() => {
    if (n >= text.length) return undefined;
    const t = setTimeout(() => setN(n + 1), 28);
    return () => clearTimeout(t);
  }, [n, text]);
  return <span className={n < text.length ? 'caret' : ''}>{text.slice(0, n)}</span>;
}

// Quiet ambient hum made in the browser (no audio file). Off until the visitor turns it on.
function useAmbientSound() {
  const [on, setOn] = useState(false);
  const ref = useRef(null);
  function toggle() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!ref.current) {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.05;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.connect(master);
      master.connect(ctx.destination);
      [55, 82.41, 110.5].forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.4;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.05 + i * 0.03;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.25;
        lfo.connect(lfoGain);
        lfoGain.connect(g.gain);
        osc.connect(g);
        g.connect(filter);
        osc.start();
        lfo.start();
      });
      ref.current = ctx;
    }
    if (on) { ref.current.suspend(); setOn(false); } else { ref.current.resume(); setOn(true); }
  }
  useEffect(() => () => { ref.current?.close?.(); }, []);
  return [on, toggle];
}

function FeatureRows({ title, items }) {
  return (
    <div>
      <h3 className="mb-4 text-xs uppercase tracking-[0.25em] text-saffron-400" style={mono}>{title}</h3>
      <ul className="divide-y divide-white/10 border-y border-white/10">
        {items.map((f, i) => (
          <li key={f.name} className="grid grid-cols-[2.5rem_1fr] gap-3 py-5">
            <span className="text-xs text-white/40" style={mono}>{String(i + 1).padStart(2, '0')}</span>
            <div>
              <p className="font-semibold text-white">
                {f.name}
                {!f.live && <span className="ml-2 rounded-sm border border-saffron-500/50 px-1.5 py-0.5 align-middle text-[10px] uppercase tracking-widest text-saffron-400" style={mono}>Coming soon</span>}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-white/60">{f.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Landing({ signedIn }) {
  const [soundOn, toggleSound] = useAmbientSound();
  const primary = signedIn ? '#/app' : '#/signup';
  const primaryLabel = signedIn ? 'Open dashboard' : 'Sign up free';

  return (
    <div className="min-h-screen bg-[#05060F] text-white">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col justify-between border-r border-white/10 bg-[#07081c]/90 backdrop-blur lg:flex">
        <div>
          <div className="px-7 pt-8">
            <a href="#/" className="flex items-center gap-3">
              <ChanakyaMark size={36} />
              <span className="text-2xl font-extrabold tracking-tight" style={display}>Chanakya</span>
            </a>
            <p className="mt-5 text-sm leading-relaxed text-white/70">
              A college command centre for students and teachers: attendance, deadlines, notes and marks, with an assistant on the web and WhatsApp.
            </p>
          </div>
          <div className="mt-6 border-y border-white/10 px-7 py-5">
            <p className="text-[10px] uppercase tracking-[0.25em] text-white/40" style={mono}>Built for</p>
            <p className="mt-2 text-sm text-white/80">Students, and the teachers who guide them.</p>
          </div>
          <nav className="mt-4 px-4" aria-label="Sections">
            {NAV.map(([num, label, id]) => (
              <button key={id} onClick={() => scrollTo(id)}
                className="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs uppercase tracking-widest text-white/70 transition hover:bg-white/5 hover:text-white" style={mono}>
                <span className="text-saffron-400">{num}</span><span className="text-white/30">/</span>{label}
              </button>
            ))}
          </nav>
        </div>
        <div className="p-5">
          <a href={primary} className="flex items-center justify-between rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-xs font-semibold uppercase tracking-widest transition hover:bg-white/10" style={mono}>
            {signedIn ? 'Open dashboard' : 'Create account'} <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </aside>

      <div className="lg:pl-72">
        {/* HERO */}
        <section className="relative flex min-h-screen flex-col overflow-hidden">
          <Cosmos className="absolute inset-0 h-full w-full" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/70" />

          <div className="relative z-10 flex items-center justify-between gap-3 px-5 py-5 lg:px-10">
            <div className="flex items-center gap-4">
              <a href="#/" className="flex items-center gap-2 lg:hidden"><ChanakyaMark size={30} /><span className="text-lg font-extrabold" style={display}>Chanakya</span></a>
              <button onClick={toggleSound} aria-pressed={soundOn} className="text-[11px] uppercase tracking-widest text-white/70 hover:text-white" style={mono}>
                [ Sound {soundOn ? 'on' : 'off'} ]
              </button>
            </div>
            <nav className="flex items-center gap-5 text-[11px] uppercase tracking-widest" style={mono}>
              {!signedIn && <a href="#/login" className="text-white underline underline-offset-4">Log in</a>}
              <a href={primary} className="inline-flex items-center gap-2 bg-white px-4 py-2.5 font-semibold text-black transition hover:bg-saffron-400">
                {primaryLabel} <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </nav>
          </div>

          <div className="relative z-10 mt-auto grid gap-10 px-5 pb-10 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:px-10">
            <div className="max-w-2xl">
              <p className="mb-3 text-[10px] uppercase tracking-[0.3em] text-white/50" style={mono}>Statement</p>
              <h1 className="text-xl leading-relaxed text-white sm:text-2xl" style={mono}>
                <Typed text={STATEMENT} />
              </h1>
            </div>
            <div className="flex justify-start lg:justify-end"><TalkToChanakya /></div>
          </div>
        </section>

        {/* FEATURES */}
        <section id="features" className="mx-auto max-w-6xl px-5 py-24 lg:px-10">
          <p className="text-[10px] uppercase tracking-[0.3em] text-saffron-400" style={mono}>01 / Features</p>
          <h2 className="mt-3 max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl" style={display}>
            Everything your college life needs, in one plan.
          </h2>
          <p className="mt-3 max-w-xl text-white/60">What works today is shown plainly. What is still being built is marked “Coming soon”.</p>
          <div className="mt-12 grid gap-12 md:grid-cols-2">
            <FeatureRows title="For students" items={STUDENT_FEATURES} />
            <FeatureRows title="For teachers" items={STAFF_FEATURES} />
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how" className="border-t border-white/10 bg-[#07081c] px-5 py-24 lg:px-10">
          <div className="mx-auto max-w-6xl">
            <p className="text-[10px] uppercase tracking-[0.3em] text-saffron-400" style={mono}>02 / How it works</p>
            <h2 className="mt-3 text-4xl font-extrabold sm:text-5xl" style={display}>From one message to the parent.</h2>
            <p className="mt-3 text-white/60">How teacher attendance on WhatsApp will work. This part is coming soon.</p>
            <ol className="mt-12 grid gap-px overflow-hidden rounded-xl bg-white/10 md:grid-cols-4">
              {FLOW.map(([who, text], i) => (
                <li key={who} className="bg-[#05060F] p-6">
                  <span className="text-4xl font-extrabold text-saffron-500" style={display}>{String(i + 1).padStart(2, '0')}</span>
                  <p className="mt-4 font-semibold">{who}</p>
                  <p className="mt-1 text-sm leading-relaxed text-white/60">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl px-5 py-24 lg:px-10">
          <p className="text-[10px] uppercase tracking-[0.3em] text-saffron-400" style={mono}>03 / Questions</p>
          <h2 className="mt-3 text-4xl font-extrabold" style={display}>Good questions.</h2>
          <dl className="mt-8 divide-y divide-white/10 border-y border-white/10">
            {FAQ.map(([q, a]) => (
              <div key={q} className="py-5"><dt className="font-semibold">{q}</dt><dd className="mt-1 text-sm text-white/60">{a}</dd></div>
            ))}
          </dl>
        </section>

        {/* CTA */}
        <section id="start" className="relative overflow-hidden border-t border-white/10 px-5 py-24 text-center lg:px-10">
          <Cosmos className="absolute inset-0 h-full w-full opacity-60" />
          <div className="relative mx-auto max-w-2xl">
            <p className="text-[10px] uppercase tracking-[0.3em] text-saffron-400" style={mono}>04 / Get started</p>
            <h2 className="mt-3 text-4xl font-extrabold sm:text-5xl" style={display}>Start your first month free.</h2>
            <p className="mt-3 text-white/70">Create an account in a minute. No card needed.</p>
            <a href={primary} className="mt-8 inline-flex items-center gap-2 bg-white px-7 py-4 text-xs font-semibold uppercase tracking-widest text-black transition hover:bg-saffron-400" style={mono}>
              {primaryLabel} <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-5 py-8 text-xs text-white/50 lg:px-10" style={mono}>
          <span>© {new Date().getFullYear()} Chanakya</span>
          <span className="flex gap-5"><a href="#/login" className="underline">Log in</a><a href="#/signup" className="underline">Sign up</a></span>
        </footer>
      </div>
    </div>
  );
}
