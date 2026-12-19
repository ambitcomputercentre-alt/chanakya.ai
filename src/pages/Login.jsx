import React, { useState } from 'react';
import { api } from '../api';
import { ChanakyaMark, CompassPattern } from './Art.jsx';

export const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#3A44A8] focus:ring-2 focus:ring-[#3A44A8]/20';

export function Brand({ light = false }) {
  return (
    <a href="#/" className={`inline-flex items-center gap-2.5 text-xl font-extrabold tracking-tight ${light ? 'text-white' : 'text-[#11153A]'}`} style={{ fontFamily: 'var(--font-display)' }}>
      <ChanakyaMark size={34} />
      Chanakya
    </a>
  );
}

export function AuthLayout({ children }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
      <div className="bg-[#F6F5FB] px-4 py-8 lg:px-12 lg:py-10">{children}</div>
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#0C0F33] via-[#11153A] to-[#232A6B] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <CompassPattern className="pointer-events-none absolute -bottom-40 -right-40 h-[620px] w-[620px] text-white opacity-[0.1]" />
        <a href="#/" className="relative w-fit text-sm font-medium text-indigo-200 underline">Back to home</a>
        <div className="relative">
          <p className="text-3xl font-extrabold leading-tight" style={{ fontFamily: 'var(--font-display)' }}>
            “Education is the best friend. An educated person is respected everywhere.”
          </p>
          <p className="mt-3 text-sm text-indigo-200">Chanakya, teacher and strategist (attributed)</p>
          <ul className="mt-8 space-y-2 text-sm text-indigo-100">
            <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-saffron-400" /> Attendance, deadlines, notes and marks in one place</li>
            <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-saffron-400" /> An assistant on the website and WhatsApp</li>
            <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-saffron-400" /> 30 days of AI free on every new account</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}

export default function Login({ onAuthed }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      onAuthed(await api.login({ email, password }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mx-auto max-w-md">
        <Brand />
        <div className="mt-8 rounded-xl border border-[#C3CAFF] bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-[#11153A]" style={{ fontFamily: 'var(--font-display)' }}>Log in</h1>
          <p className="mt-1 text-sm text-slate-600">Use the email and password you signed up with.</p>
          <form onSubmit={submit} className="mt-5 space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Email</span>
              <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Password</span>
              <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
            </label>
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <button disabled={busy} className="w-full rounded-lg bg-[#11153A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1A1F52] disabled:opacity-50">
              {busy ? 'Logging in...' : 'Log in'}
            </button>
          </form>
        </div>
        <p className="mt-4 text-center text-sm text-slate-600">
          New to Chanakya? <a href="#/signup" className="font-semibold text-[#3A44A8] underline">Create a free account</a>
        </p>
      </div>
    </AuthLayout>
  );
}
