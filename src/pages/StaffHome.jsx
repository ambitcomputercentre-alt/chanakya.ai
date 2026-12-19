import React, { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { api } from '../api';
import { Brand } from './Login.jsx';

export default function StaffHome({ user, onLogout }) {
  const [overview, setOverview] = useState(user.staff || null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.staffOverview().then(setOverview).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="min-h-screen bg-[#F6F5FB]">
      <header className="flex items-center justify-between border-b border-[#C3CAFF]/60 bg-white px-4 py-3 lg:px-8">
        <Brand />
        <button onClick={onLogout} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 p-4 lg:p-8">
        <section>
          <h1 className="text-2xl font-bold text-[#11153A]" style={{ fontFamily: 'var(--font-display)' }}>Hello, {user.name}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {[overview?.designation, overview?.department, user.college].filter(Boolean).join(' · ')}
          </p>
          <p className="mt-2 inline-block rounded-md bg-[#F5A524] px-2 py-1 text-xs font-semibold text-[#11153A]">
            {user.trial.active ? `Free AI trial: ${user.trial.daysLeft} days left` : 'Free AI trial ended'}
          </p>
        </section>

        <section className="rounded-xl border border-[#C3CAFF] bg-white p-5">
          <h2 className="text-lg font-bold text-[#11153A]">Classes you teach</h2>
          {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
          {!overview?.teaching?.length ? (
            <p className="mt-2 text-sm text-slate-600">No classes added yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-200">
              {overview.teaching.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-semibold text-slate-900">{t.subject || 'All subjects'}</p>
                    <p className="text-sm text-slate-600">{t.label}</p>
                  </div>
                  <p className="text-sm text-slate-600">{t.student_count} student{t.student_count === 1 ? '' : 's'} signed up</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-dashed border-[#C3CAFF] bg-white/60 p-5 text-sm text-slate-700">
          <h2 className="text-base font-bold text-[#11153A]">Coming next</h2>
          <p className="mt-1">Upload your student list from Excel, mark attendance on WhatsApp, and enter assignment and project marks. These are the next updates; your classes above are already saved for them.</p>
        </section>
      </main>
    </div>
  );
}
