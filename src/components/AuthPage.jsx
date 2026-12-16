import React, { useState } from 'react';
import { Sparkles, GraduationCap, UserCog, ArrowLeft } from 'lucide-react';
import { api } from '../api';

const SEMS = ['1', '2', '3', '4', '5', '6', '7', '8'];
const input = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500';

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
    </label>
  );
}

export default function AuthPage({ mode, initialRole, onGo, onAuthed }) {
  const [role, setRole] = useState(initialRole);
  const [f, setF] = useState({ semesters: [] });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const text = (k, props = {}) => <input className={input} value={f[k] || ''} onChange={set(k)} {...props} />;
  const toggleSem = (s) => setF((p) => ({ ...p, semesters: p.semesters.includes(s) ? p.semesters.filter((x) => x !== s) : [...p.semesters, s] }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = signup ? await api.signup({ ...f, role }) : await api.login({ email: f.email, password: f.password, role });
      onAuthed(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-indigo-50 to-white p-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <button onClick={() => onGo('home')} className="mb-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to home
        </button>
        <div className="mb-5 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-500 text-white"><Sparkles className="h-5 w-5" /></div>
          <h1 className="text-xl font-extrabold">{signup ? 'Create your account' : 'Welcome back'}</h1>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          {[['student', 'Student', GraduationCap], ['staff', 'Staff', UserCog]].map(([id, label, Icon]) => (
            <button key={id} type="button" onClick={() => { setRole(id); setError(''); }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${role === id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'}`}>
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-3">
          {signup && <Field label="Full name">{text('name', { required: true })}</Field>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Email">{text('email', { type: 'email', required: true, autoComplete: 'email' })}</Field>
            <Field label="Password">{text('password', { type: 'password', required: true, minLength: 6, autoComplete: signup ? 'new-password' : 'current-password' })}</Field>
          </div>

          {signup && (
            <>
              <Field label="Phone / WhatsApp number">{text('phone', { placeholder: '+91 98765 43210' })}</Field>
              <Field label="College name">{text('college', { required: true })}</Field>

              {role === 'student' ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Roll number">{text('roll_no', { required: true })}</Field>
                    <Field label="Department / branch">{text('department', { required: true, placeholder: 'e.g. Computer Science' })}</Field>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Current semester">
                      <select className={input} value={f.semester || ''} onChange={set('semester')} required>
                        <option value="">Select</option>
                        {SEMS.map((s) => <option key={s} value={s}>Semester {s}</option>)}
                      </select>
                    </Field>
                    <Field label="Year of study">
                      <select className={input} value={f.year || ''} onChange={set('year')}>
                        <option value="">Select</option>
                        {['1st', '2nd', '3rd', '4th'].map((y) => <option key={y}>{y}</option>)}
                      </select>
                    </Field>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Employee ID">{text('employee_id', { required: true })}</Field>
                    <Field label="Department">{text('department', { required: true })}</Field>
                  </div>
                  <Field label="Designation">{text('designation', { placeholder: 'e.g. Assistant Professor' })}</Field>
                  <Field label="Subjects you teach (comma separated)">{text('subjects', { required: true, placeholder: 'DSA, DBMS, Operating Systems' })}</Field>
                  <div>
                    <span className="mb-1 block text-xs font-semibold text-slate-600">Semesters you handle</span>
                    <div className="flex flex-wrap gap-2">
                      {SEMS.map((s) => (
                        <button key={s} type="button" onClick={() => toggleSem(s)}
                          className={`h-9 w-9 rounded-lg border text-sm font-semibold ${f.semesters.includes(s) ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
            {busy ? 'Please wait...' : signup ? `Create ${role} account` : `Log in as ${role}`}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-500">
          {signup ? 'Already have an account?' : "Don't have an account?"}{' '}
          <button onClick={() => onGo(signup ? 'login' : 'signup', role)} className="font-semibold text-indigo-600 underline">
            {signup ? 'Log in' : 'Sign up'}
          </button>
        </p>
      </div>
    </div>
  );
}
