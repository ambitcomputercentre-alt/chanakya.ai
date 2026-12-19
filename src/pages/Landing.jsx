import React from 'react';
import {
  CalendarDays, MessageCircle, ListChecks, FileQuestion, Presentation, Table2, ArrowRight,
  GraduationCap, BellRing, ShieldCheck, CheckCircle2,
} from 'lucide-react';
import { Brand } from './Login.jsx';
import { CompassPattern, HeroScene, Ring, Bars } from './Art.jsx';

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
  { icon: Presentation, who: 'Teacher', text: 'Sends “roll 43 and 44, 3rd sem, DSA absent” on WhatsApp.' },
  { icon: ShieldCheck, who: 'Chanakya', text: 'Repeats what it understood and waits for a YES before saving.' },
  { icon: GraduationCap, who: 'Student', text: 'Sees the absence on their dashboard straight away.' },
  { icon: BellRing, who: 'Parent', text: 'Gets a WhatsApp message with the subject and date.' },
];

const FAQ = [
  ['Do I need WhatsApp to use Chanakya?', 'No. Everything works on the website. WhatsApp is an extra way to talk to the same assistant.'],
  ['What does the free month include?', 'Every new account gets 30 days of the AI assistant at no cost.'],
  ['Who can see my notes and chats?', 'They belong to your account only. Other students cannot see them.'],
  ['My college is not in the list.', 'Type its name when you sign up. Teachers and students who type the same name are grouped together.'],
];

function Soon() {
  return <span className="ml-2 rounded-full bg-saffron-500/15 px-2 py-0.5 align-middle text-[11px] font-semibold text-[#8A5A00]">Coming soon</span>;
}

function Tile({ className = '', title, soon, icon: Icon, children, dark }) {
  return (
    <div className={`relative overflow-hidden rounded-3xl p-6 ${dark ? 'bg-[#11153A] text-white' : 'bg-white ring-1 ring-indigo-100'} ${className}`}>
      <div className="mb-3 flex items-center gap-2.5">
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${dark ? 'bg-white/10 text-saffron-400' : 'bg-indigo-50 text-indigo-700'}`}>
          <Icon className="h-5 w-5" />
        </span>
        <h3 className="text-lg font-bold" style={display}>{title}{soon && <Soon />}</h3>
      </div>
      {children}
    </div>
  );
}

function Check({ children, live }) {
  return (
    <li className="flex gap-2.5 py-2 text-sm">
      <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${live ? 'text-emerald-600' : 'text-slate-300'}`} />
      <span><span className="font-semibold">{children.name}</span>{!children.live && <Soon />}<br /><span className="opacity-75">{children.text}</span></span>
    </li>
  );
}

export default function Landing({ signedIn }) {
  const cta = signedIn ? '#/app' : '#/signup';
  return (
    <div className="min-h-screen bg-[#F6F5FB] text-slate-800">
      {/* HERO */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#0C0F33] via-[#11153A] to-[#232A6B] text-white">
        <CompassPattern className="pointer-events-none absolute -right-40 -top-40 h-[640px] w-[640px] text-white opacity-[0.09]" />
        <header className="relative mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
          <Brand light />
          <nav className="flex items-center gap-1 text-sm font-semibold">
            <a href="#features" onClick={(e) => { e.preventDefault(); document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }); }} className="hidden rounded-lg px-3 py-2 text-indigo-100 hover:bg-white/10 sm:block">Features</a>
            <a href="#how" onClick={(e) => { e.preventDefault(); document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' }); }} className="hidden rounded-lg px-3 py-2 text-indigo-100 hover:bg-white/10 sm:block">How it works</a>
            {signedIn ? (
              <a href="#/app" className="rounded-lg bg-saffron-500 px-4 py-2 text-[#11153A] hover:bg-saffron-400">Open dashboard</a>
            ) : (
              <>
                <a href="#/login" className="rounded-lg px-3 py-2 hover:bg-white/10">Log in</a>
                <a href="#/signup" className="rounded-lg bg-saffron-500 px-4 py-2 text-[#11153A] hover:bg-saffron-400">Sign up free</a>
              </>
            )}
          </nav>
        </header>

        <section className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 pb-16 pt-6 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-12">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-indigo-100 ring-1 ring-white/15">
              <span className="h-1.5 w-1.5 rounded-full bg-saffron-400" /> Built for college students and teachers
            </p>
            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl" style={display}>
              Run your semester like a strategist.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-indigo-100/90">
              Chanakya keeps attendance, deadlines, notes and marks in one place. Ask the assistant on the website or on WhatsApp, and your dashboard updates itself.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={cta} className="inline-flex items-center gap-2 rounded-xl bg-saffron-500 px-6 py-3.5 text-sm font-bold text-[#11153A] shadow-lg shadow-black/20 transition hover:bg-saffron-400">
                {signedIn ? 'Open dashboard' : 'Create a free account'} <ArrowRight className="h-4 w-4" />
              </a>
              {!signedIn && <a href="#/login" className="rounded-xl px-6 py-3.5 text-sm font-semibold text-white ring-1 ring-white/30 transition hover:bg-white/10">Log in</a>}
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-indigo-100/90">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-saffron-400" /> Student and teacher accounts</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-saffron-400" /> Website and WhatsApp</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-saffron-400" /> 30 days of AI free</li>
            </ul>
          </div>
          <HeroScene className="mx-auto w-full max-w-[560px]" />
        </section>
      </div>

      {/* QUOTE */}
      <section className="mx-auto max-w-3xl px-4 py-14 text-center">
        <p className="text-2xl font-semibold leading-snug text-[#11153A] sm:text-3xl" style={display}>
          “Education is the best friend. An educated person is respected everywhere.”
        </p>
        <p className="mt-3 text-sm text-slate-500">Chanakya, teacher and strategist (attributed)</p>
      </section>

      {/* FEATURES BENTO */}
      <section id="features" className="mx-auto max-w-6xl px-4 pb-16">
        <h2 className="text-3xl font-extrabold text-[#11153A] sm:text-4xl" style={display}>Everything your college life needs, in one plan.</h2>
        <p className="mt-2 max-w-2xl text-slate-600">What works today is shown plainly. What is still being built is marked “Coming soon”.</p>

        <div className="mt-8 grid gap-4 md:grid-cols-6">
          <Tile className="md:col-span-3" title="Attendance" icon={ListChecks}>
            <div className="flex items-center gap-6">
              <Ring pct={82} size={104} label="Overall attendance" />
              <div className="flex-1"><Bars items={[{ name: 'DSA', pct: 88 }, { name: 'DBMS', pct: 64 }, { name: 'OS', pct: 93 }]} /></div>
            </div>
            <p className="mt-4 text-sm text-slate-600">See every subject’s percentage and how many classes you can still skip. Low subjects turn amber.</p>
          </Tile>

          <Tile className="md:col-span-3" title="Assistant on WhatsApp" icon={MessageCircle} dark>
            <div className="space-y-2 text-sm">
              <div className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-tr-sm bg-[#DCF8C6] px-3 py-2 text-slate-800">Attended OS class today</div>
              <div className="w-fit max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-slate-800">Marked OS present. Attendance now 93%.</div>
              <div className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-tr-sm bg-[#DCF8C6] px-3 py-2 text-slate-800">Add DBMS quiz on Friday</div>
            </div>
            <p className="mt-4 text-sm text-indigo-100/80">Same assistant on the website and WhatsApp. Everything lands on your dashboard.</p>
          </Tile>

          <Tile className="md:col-span-2" title="Deadlines" icon={BellRing}>
            <ul className="space-y-2 text-sm">
              {[['DBMS lab record', 'Fri', '#F5A524'], ['CN mid-sem exam', '5 days', '#E0566B'], ['DSA problem set', 'Next week', '#12A594']].map(([t, d, c]) => (
                <li key={t} className="flex items-center gap-3 rounded-xl bg-[#F6F5FB] px-3 py-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />
                  <span className="flex-1 font-medium">{t}</span><span className="text-slate-500">{d}</span>
                </li>
              ))}
            </ul>
          </Tile>

          <Tile className="md:col-span-2" title="Timetable" icon={CalendarDays}>
            <div className="grid grid-cols-6 gap-1.5 text-center text-[11px] font-semibold text-slate-500">
              {['M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i}>{d}</span>)}
              {Array.from({ length: 18 }, (_, i) => {
                const on = [0, 2, 3, 6, 8, 9, 13, 15, 16].includes(i);
                return <span key={i} className="h-6 rounded-md" style={{ background: on ? (i % 3 ? '#C3CAFF' : '#F8B84E') : '#EEF0FF' }} />;
              })}
            </div>
            <p className="mt-3 text-sm text-slate-600">Your week at a glance, with today highlighted.</p>
          </Tile>

          <Tile className="md:col-span-2" title="Question bank" icon={FileQuestion} soon>
            <div className="space-y-2 text-sm">
              {['Module 1 · Arrays and linked lists', 'Module 2 · Stacks and queues', 'Module 3 · Trees and graphs'].map((m) => (
                <div key={m} className="rounded-xl border border-dashed border-indigo-200 px-3 py-2 text-slate-600">{m}</div>
              ))}
            </div>
            <p className="mt-3 text-sm text-slate-600">Upload your notes and get questions for every module.</p>
          </Tile>

          <Tile className="md:col-span-6" title="Teacher tools" icon={Table2} soon>
            <div className="grid items-center gap-6 md:grid-cols-[1.3fr_1fr]">
              <div className="overflow-hidden rounded-2xl ring-1 ring-indigo-100">
                <table className="w-full text-left text-sm">
                  <thead className="bg-indigo-50 text-xs text-indigo-800"><tr><th className="px-3 py-2">Roll</th><th className="px-3 py-2">Student</th><th className="px-3 py-2">DSA today</th><th className="px-3 py-2">Assignment 1</th></tr></thead>
                  <tbody className="divide-y divide-indigo-50">
                    {[['41', 'Ananya K.', 'P', '9/10'], ['42', 'Basavaraj P.', 'P', '8/10'], ['43', 'Chetan R.', 'A', '7/10'], ['44', 'Divya S.', 'A', '9/10']].map((r) => (
                      <tr key={r[0]}><td className="px-3 py-2 tabular-nums text-slate-500">{r[0]}</td><td className="px-3 py-2">{r[1]}</td>
                        <td className={`px-3 py-2 font-bold ${r[2] === 'A' ? 'text-[#C93A3A]' : 'text-emerald-700'}`}>{r[2]}</td><td className="px-3 py-2 tabular-nums">{r[3]}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-slate-600">Upload your class list from Excel, mark attendance from a WhatsApp message, and enter marks. Students and parents are told automatically.</p>
            </div>
          </Tile>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="bg-[#11153A] py-16 text-white">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-3xl font-extrabold sm:text-4xl" style={display}>From one message to the parent.</h2>
          <p className="mt-2 text-indigo-100/80">How teacher attendance on WhatsApp will work. This part is coming soon.</p>
          <ol className="relative mt-10 grid gap-8 md:grid-cols-4">
            <span aria-hidden="true" className="absolute left-[12%] right-[12%] top-7 hidden border-t-2 border-dashed border-saffron-500/60 md:block" />
            {FLOW.map((s, i) => (
              <li key={s.who} className="relative text-center">
                <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-saffron-500 text-[#11153A] ring-8 ring-[#11153A]"><s.icon className="h-6 w-6" /></span>
                <p className="mt-4 font-bold" style={display}>{i + 1}. {s.who}</p>
                <p className="mx-auto mt-1 max-w-[16rem] text-sm text-indigo-100/80">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* STUDENTS / TEACHERS */}
      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-16 md:grid-cols-2">
        <div className="rounded-3xl bg-white p-7 ring-1 ring-indigo-100">
          <h2 className="flex items-center gap-2 text-2xl font-extrabold text-[#11153A]" style={display}><GraduationCap className="h-6 w-6 text-indigo-700" /> For students</h2>
          <ul className="mt-3 divide-y divide-indigo-50 text-slate-800">{STUDENT_FEATURES.map((f) => <Check key={f.name} live={f.live}>{f}</Check>)}</ul>
        </div>
        <div className="rounded-3xl bg-[#FFF8E8] p-7 ring-1 ring-saffron-500/30">
          <h2 className="flex items-center gap-2 text-2xl font-extrabold text-[#11153A]" style={display}><Presentation className="h-6 w-6 text-[#B26E00]" /> For teachers</h2>
          <ul className="mt-3 divide-y divide-saffron-500/20 text-slate-800">{STAFF_FEATURES.map((f) => <Check key={f.name} live={f.live}>{f}</Check>)}</ul>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-4 pb-16">
        <h2 className="text-3xl font-extrabold text-[#11153A]" style={display}>Questions</h2>
        <dl className="mt-4 divide-y divide-indigo-100 border-y border-indigo-100">
          {FAQ.map(([q, a]) => (
            <div key={q} className="py-4"><dt className="font-semibold text-[#11153A]">{q}</dt><dd className="mt-1 text-sm text-slate-600">{a}</dd></div>
          ))}
        </dl>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#11153A] to-[#232A6B] py-16 text-center text-white">
        <CompassPattern className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 text-white opacity-[0.07]" />
        <div className="relative mx-auto max-w-2xl px-4">
          <h2 className="text-3xl font-extrabold sm:text-4xl" style={display}>Start your first month free.</h2>
          <p className="mt-2 text-indigo-100/85">Create an account in a minute. No card needed.</p>
          <a href={cta} className="mt-7 inline-flex items-center gap-2 rounded-xl bg-saffron-500 px-7 py-3.5 text-sm font-bold text-[#11153A] transition hover:bg-saffron-400">
            {signedIn ? 'Open dashboard' : 'Create a free account'} <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-8 text-sm text-slate-600">
        <span>© {new Date().getFullYear()} Chanakya</span>
        <span className="flex gap-4"><a href="#/login" className="underline">Log in</a><a href="#/signup" className="underline">Sign up</a></span>
      </footer>
    </div>
  );
}
