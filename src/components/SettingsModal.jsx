import React, { useState } from 'react';
import { X, Save } from 'lucide-react';
import { api } from '../api';

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200';

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export default function SettingsModal({ workspace, onClose, onRefresh }) {
  const { profile } = workspace;
  const [form, setForm] = useState({
    name: profile?.name || '',
    branch: profile?.branch || '',
    semester_number: String(profile?.semester_number || 1),
    division: profile?.division || '',
    whatsapp_number: profile?.whatsapp_number || '',
    attendance_target: profile?.attendance_target || 75,
    parent_name: profile?.parent_name || '',
    parent_phone: profile?.parent_phone || '',
    parent_consent: Boolean(profile?.parent_consent),
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) =>
    setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function save(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.updateProfile({
        ...form,
        semester_number: Number(form.semester_number),
        attendance_target: Number(form.attendance_target),
      });
      await onRefresh();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form onSubmit={save} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Profile &amp; settings</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          {profile?.college} · {profile?.programme} · Roll no. {profile?.roll_no}. These three cannot be changed here.
        </p>

        <div className="space-y-3">
          <Field label="Full name"><input value={form.name} onChange={set('name')} className={inputCls} /></Field>
          <Field label="Branch or specialisation"><input value={form.branch} onChange={set('branch')} className={inputCls} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Semester">
              <select value={form.semester_number} onChange={set('semester_number')} className={inputCls}>
                {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
              </select>
            </Field>
            <Field label="Division"><input value={form.division} onChange={set('division')} maxLength={10} className={inputCls} /></Field>
          </div>
          <Field label="WhatsApp number" hint="Chanakya recognises your WhatsApp messages by this number.">
            <input type="tel" value={form.whatsapp_number} onChange={set('whatsapp_number')} className={inputCls} />
          </Field>
          <Field label={`Attendance target: ${form.attendance_target}%`}>
            <input type="range" min="50" max="100" value={form.attendance_target} onChange={set('attendance_target')} className="w-full" />
          </Field>
          <fieldset className="rounded-lg border border-slate-200 p-3">
            <legend className="px-1 text-xs font-semibold text-slate-700">Parent or guardian (optional)</legend>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name"><input value={form.parent_name} onChange={set('parent_name')} className={inputCls} /></Field>
              <Field label="WhatsApp number"><input type="tel" value={form.parent_phone} onChange={set('parent_phone')} className={inputCls} /></Field>
            </div>
            {form.parent_phone.trim() && (
              <label className="mt-3 flex items-start gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={form.parent_consent} onChange={set('parent_consent')} className="mt-0.5" />
                <span>My parent or guardian agrees to get attendance messages on WhatsApp.</span>
              </label>
            )}
          </fieldset>
        </div>

        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Cancel</button>
          <button disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            <Save className="h-4 w-4" /> {busy ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
