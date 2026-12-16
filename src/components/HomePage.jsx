import React from 'react';
import { Sparkles, GraduationCap, CalendarDays, MessageCircle, FileText, UserCog, CheckSquare, ArrowRight } from 'lucide-react';

const FEATURES = [
  { icon: GraduationCap, title: 'Courses & attendance', text: 'Track subjects, GPA and know exactly how many classes you can safely skip.' },
  { icon: CheckSquare, title: 'Assignments & exams', text: 'Deadlines, priorities and marks in one place, with study-material alerts before exams.' },
  { icon: CalendarDays, title: 'Timetable & events', text: 'Your weekly schedule plus clubs, hackathons and workshops.' },
  { icon: FileText, title: 'Notes & question banks', text: 'Module-wise notes and AI-generated 2/5/10-mark question banks.' },
  { icon: MessageCircle, title: 'WhatsApp AI', text: 'Say "I attended DSA today" on WhatsApp and your dashboard updates itself.' },
  { icon: UserCog, title: 'Staff portal', text: 'Staff upload timetables, post assignments and publish marks to students.' },
];

export default function HomePage({ onGo }) {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-500 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="text-lg font-extrabold tracking-tight">studymate.ai</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => onGo('login')} className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">Log in</button>
            <button onClick={() => onGo('signup', 'student')} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">Sign up</button>
          </div>
        </div>
      </header>

      <section className="bg-gradient-to-b from-indigo-50 to-white">
        <div className="mx-auto max-w-4xl px-4 py-20 text-center">
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">College OS + WhatsApp AI</span>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-6xl">
            Your whole college life, <span className="text-indigo-600">one smart hub.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
            Attendance, assignments, timetable, notes and exam prep, managed by one AI that works on the web and inside WhatsApp.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button onClick={() => onGo('signup', 'student')} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white shadow-sm hover:bg-indigo-700">
              I'm a student <ArrowRight className="h-4 w-4" />
            </button>
            <button onClick={() => onGo('signup', 'staff')} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-800 hover:bg-slate-50">
              I'm staff <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            Already registered? <button onClick={() => onGo('login')} className="font-semibold text-indigo-600 underline">Log in</button>
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-center text-2xl font-extrabold">Everything you get after you log in</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Icon className="h-5 w-5" /></div>
              <h3 className="font-bold">{title}</h3>
              <p className="mt-1 text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-100 py-6 text-center text-xs text-slate-500">© studymate.ai</footer>
    </div>
  );
}
