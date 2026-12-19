import React, { useEffect, useState } from 'react';
import { GraduationCap, Presentation, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import { Brand, AuthLayout, inputCls } from './Login.jsx';

const PROGRAMMES = ['Engineering (B.E / B.Tech)', 'BCA', 'BBA', 'MCA', 'MBA', 'B.Com', 'B.Sc', 'M.Sc', 'Other'];
const SEMESTERS = Array.from({ length: 12 }, (_, i) => String(i + 1));

function Field({ label, error, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span role="alert" className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

function ProgrammePicker({ value, other, onChange, onOther, error }) {
  return (
    <>
      <Field label="Course" error={error}>
        <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
          {PROGRAMMES.map((p) => <option key={p}>{p}</option>)}
        </select>
      </Field>
      {value === 'Other' && (
        <Field label="Course name">
          <input value={other} onChange={(e) => onOther(e.target.value)} placeholder="e.g. B.Pharm" className={inputCls} />
        </Field>
      )}
    </>
  );
}

const finalProgramme = (p, other) => (p === 'Other' ? other.trim() : p);

export default function Signup({ onAuthed }) {
  const [step, setStep] = useState(0);
  const [role, setRole] = useState('');
  const [acct, setAcct] = useState({ full_name: '', email: '', password: '', phone: '', college_name: '' });
  const [stu, setStu] = useState({ programme: 'BCA', other: '', branch: '', semester: '1', division: '', roll_no: '', parent_name: '', parent_phone: '', parent_consent: false });
  const [staff, setStaff] = useState({ designation: '', department: '' });
  const [rows, setRows] = useState([{ programme: 'BCA', other: '', semester: '1', division: '', subject: '' }]);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [colleges, setColleges] = useState([]);

  useEffect(() => {
    const t = setTimeout(() => {
      api.colleges(acct.college_name).then((r) => setColleges(r.colleges)).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [acct.college_name]);

  const setA = (k) => (e) => setAcct({ ...acct, [k]: e.target.value });
  const setS = (k) => (e) => setStu({ ...stu, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const updateRow = (i, patch) => setRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  function checkAccountStep() {
    const e = {};
    if (acct.full_name.trim().length < 2) e.full_name = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(acct.email.trim())) e.email = 'Enter a valid email.';
    if (acct.password.length < 8) e.password = 'Use at least 8 characters.';
    if (acct.phone.replace(/\D/g, '').length < 10) e.phone = 'Enter your WhatsApp number.';
    if (acct.college_name.trim().length < 2) e.college_name = 'Enter your college name.';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(e) {
    e.preventDefault();
    setFormError('');
    const payload = { role, ...acct, consent };
    if (role === 'student') {
      payload.student = {
        programme: finalProgramme(stu.programme, stu.other),
        branch: stu.branch, semester: Number(stu.semester), division: stu.division, roll_no: stu.roll_no,
        parent_name: stu.parent_name, parent_phone: stu.parent_phone, parent_consent: stu.parent_consent,
      };
    } else {
      payload.staff = {
        ...staff,
        teaching: rows.map((r) => ({ programme: finalProgramme(r.programme, r.other), semester: Number(r.semester), division: r.division, subject: r.subject })),
      };
    }
    setBusy(true);
    try {
      onAuthed(await api.signup(payload));
    } catch (err) {
      setFormError(err.message);
      if (err.field) setErrors({ [err.field]: err.message });
      if (['full_name', 'email', 'password', 'phone', 'college_name'].includes(err.field)) setStep(1);
    } finally {
      setBusy(false);
    }
  }

  const steps = ['Who you are', 'Your account', role === 'staff' ? 'Your classes' : 'Your class'];

  return (
    <AuthLayout>
      <div className="mx-auto max-w-xl">
        <Brand />
        <ol className="mt-6 flex gap-2 text-xs font-medium text-slate-600">
          {steps.map((s, i) => (
            <li key={s} className={`flex-1 border-t-2 pt-1.5 ${i <= step ? 'border-[#11153A] text-[#11153A]' : 'border-slate-300'}`}>{s}</li>
          ))}
        </ol>

        <div className="mt-4 rounded-xl border border-[#C3CAFF] bg-white p-6 shadow-sm">
          {step === 0 && (
            <div>
              <h1 className="text-2xl font-bold text-[#11153A]" style={{ fontFamily: 'var(--font-display)' }}>Create your account</h1>
              <p className="mt-1 text-sm text-slate-600">Every new account gets 30 days of the AI assistant free.</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  { id: 'student', icon: GraduationCap, title: "I'm a student", text: 'Track attendance, deadlines, notes and ask the AI.' },
                  { id: 'staff', icon: Presentation, title: "I'm a teacher or staff", text: 'Set up the classes you teach.' },
                ].map((o) => (
                  <button key={o.id} type="button" onClick={() => { setRole(o.id); setStep(1); }}
                    className="rounded-xl border-2 border-slate-200 p-4 text-left hover:border-[#3A44A8] focus:border-[#3A44A8] focus:outline-none">
                    <o.icon className="h-6 w-6 text-[#3A44A8]" />
                    <p className="mt-2 font-bold text-[#11153A]">{o.title}</p>
                    <p className="mt-1 text-sm text-slate-600">{o.text}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-[#11153A]" style={{ fontFamily: 'var(--font-display)' }}>Your account</h1>
              <Field label="Full name" error={errors.full_name}><input value={acct.full_name} onChange={setA('full_name')} autoComplete="name" className={inputCls} /></Field>
              <Field label="Email" error={errors.email}><input type="email" value={acct.email} onChange={setA('email')} autoComplete="email" className={inputCls} /></Field>
              <Field label="Password" error={errors.password} hint="At least 8 characters."><input type="password" value={acct.password} onChange={setA('password')} autoComplete="new-password" className={inputCls} /></Field>
              <Field label="WhatsApp number" error={errors.phone} hint="Include the country code, for example +91 98765 43210. Chanakya recognises you by this number."><input type="tel" value={acct.phone} onChange={setA('phone')} autoComplete="tel" className={inputCls} /></Field>
              <Field label="College name" error={errors.college_name} hint="Pick your college from the list if it appears, so you are grouped with your teachers.">
                <input list="college-list" value={acct.college_name} onChange={setA('college_name')} className={inputCls} />
                <datalist id="college-list">{colleges.map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setStep(0)} className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Back</button>
                <button type="button" onClick={() => checkAccountStep() && setStep(2)} className="rounded-lg bg-[#11153A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1A1F52]">Continue</button>
              </div>
            </div>
          )}

          {step === 2 && (
            <form onSubmit={submit} className="space-y-4">
              <h1 className="text-2xl font-bold text-[#11153A]" style={{ fontFamily: 'var(--font-display)' }}>{role === 'staff' ? 'Classes you teach' : 'Your class'}</h1>

              {role === 'student' && (
                <>
                  <ProgrammePicker value={stu.programme} other={stu.other} onChange={(v) => setStu({ ...stu, programme: v })} onOther={(v) => setStu({ ...stu, other: v })} error={errors.programme} />
                  <Field label="Branch or specialisation (optional)"><input value={stu.branch} onChange={setS('branch')} placeholder="e.g. Computer Science" className={inputCls} /></Field>
                  <div className="grid grid-cols-3 gap-3">
                    <Field label="Semester" error={errors.semester}><select value={stu.semester} onChange={setS('semester')} className={inputCls}>{SEMESTERS.map((s) => <option key={s}>{s}</option>)}</select></Field>
                    <Field label="Division"><input value={stu.division} onChange={setS('division')} placeholder="A" maxLength={10} className={inputCls} /></Field>
                    <Field label="Roll no." error={errors.roll_no}><input value={stu.roll_no} onChange={setS('roll_no')} className={inputCls} /></Field>
                  </div>
                  <fieldset className="rounded-lg border border-slate-200 p-3">
                    <legend className="px-1 text-sm font-medium text-slate-700">Parent or guardian (optional)</legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Name"><input value={stu.parent_name} onChange={setS('parent_name')} className={inputCls} /></Field>
                      <Field label="WhatsApp number" error={errors.parent_phone}><input type="tel" value={stu.parent_phone} onChange={setS('parent_phone')} className={inputCls} /></Field>
                    </div>
                    {stu.parent_phone.trim() && (
                      <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
                        <input type="checkbox" checked={stu.parent_consent} onChange={setS('parent_consent')} className="mt-1" />
                        <span>My parent or guardian agrees to get attendance messages on WhatsApp.</span>
                      </label>
                    )}
                    {errors.parent_consent && <p role="alert" className="mt-1 text-xs text-red-600">{errors.parent_consent}</p>}
                  </fieldset>
                </>
              )}

              {role === 'staff' && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Designation (optional)"><input value={staff.designation} onChange={(e) => setStaff({ ...staff, designation: e.target.value })} placeholder="Assistant Professor" className={inputCls} /></Field>
                    <Field label="Department (optional)"><input value={staff.department} onChange={(e) => setStaff({ ...staff, department: e.target.value })} className={inputCls} /></Field>
                  </div>
                  {rows.map((r, i) => (
                    <fieldset key={i} className="space-y-3 rounded-lg border border-slate-200 p-3">
                      <legend className="px-1 text-sm font-medium text-slate-700">Class {i + 1}</legend>
                      <ProgrammePicker value={r.programme} other={r.other} onChange={(v) => updateRow(i, { programme: v })} onOther={(v) => updateRow(i, { other: v })} />
                      <div className="grid grid-cols-3 gap-3">
                        <Field label="Semester"><select value={r.semester} onChange={(e) => updateRow(i, { semester: e.target.value })} className={inputCls}>{SEMESTERS.map((s) => <option key={s}>{s}</option>)}</select></Field>
                        <Field label="Division"><input value={r.division} onChange={(e) => updateRow(i, { division: e.target.value })} placeholder="A" maxLength={10} className={inputCls} /></Field>
                        <Field label="Subject"><input value={r.subject} onChange={(e) => updateRow(i, { subject: e.target.value })} placeholder="DSA" className={inputCls} /></Field>
                      </div>
                      {rows.length > 1 && (
                        <button type="button" onClick={() => setRows(rows.filter((_, idx) => idx !== i))} className="inline-flex items-center gap-1 text-xs font-medium text-red-600"><Trash2 className="h-3.5 w-3.5" /> Remove this class</button>
                      )}
                    </fieldset>
                  ))}
                  {rows.length < 20 && (
                    <button type="button" onClick={() => setRows([...rows, { programme: 'BCA', other: '', semester: '1', division: '', subject: '' }])} className="inline-flex items-center gap-1 text-sm font-semibold text-[#3A44A8]"><Plus className="h-4 w-4" /> Add another class</button>
                  )}
                  {errors.teaching && <p role="alert" className="text-xs text-red-600">{errors.teaching}</p>}
                </>
              )}

              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
                <span>I agree to the Chanakya terms and privacy notice, and to Chanakya storing the details I enter.</span>
              </label>
              {errors.consent && <p role="alert" className="text-xs text-red-600">{errors.consent}</p>}
              {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}

              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setStep(1)} className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Back</button>
                <button disabled={busy} className="rounded-lg bg-[#11153A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1A1F52] disabled:opacity-50">{busy ? 'Creating account...' : 'Create account'}</button>
              </div>
            </form>
          )}
        </div>
        <p className="mt-4 text-center text-sm text-slate-600">Already have an account? <a href="#/login" className="font-semibold text-[#3A44A8] underline">Log in</a></p>
      </div>
    </AuthLayout>
  );
}
