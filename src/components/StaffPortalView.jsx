import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, ClipboardCheck, FilePlus2, Lock, LogOut, Upload, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../api';

const TEMPLATE = `course_code,day,start_time,end_time,room,session_type
CS301,Mon,09:00,10:00,LH-201,Lecture
CS303,Mon,14:00,16:00,CS-Lab 2,Lab
CS302,Wed,10:15,11:15,LH-104,Lecture`;

const input = 'rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500';

function PinGate({ onUnlocked }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.staffLogin(pin);
      onUnlocked();
    } catch {
      setError('Incorrect staff PIN.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex items-center gap-2 text-base font-bold text-slate-900">
        <Lock className="h-4 w-4 text-indigo-600" />
        Staff sign-in
      </div>
      <p className="text-xs text-slate-500">
        Staff-only area for uploading the timetable and student marks. Default PIN is <code>staff123</code> — set{' '}
        <code>STAFF_PIN</code> in your <code>.env</code> before sharing the app.
      </p>
      <input
        type="password"
        value={pin}
        onChange={(e) => setPin(e.target.value)}
        placeholder="Staff PIN"
        className={`${input} w-full`}
        autoFocus
      />
      {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
      <button
        disabled={busy || !pin}
        className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-semibold text-white disabled:opacity-40"
      >
        {busy ? 'Checking...' : 'Unlock Staff Portal'}
      </button>
    </form>
  );
}

function TimetableTab({ data, reload, onRefresh }) {
  const [csv, setCsv] = useState('');
  const [replace, setReplace] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function onFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsv(String(reader.result || ''));
    reader.readAsText(file);
  }

  async function upload() {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const res = await api.staffUploadTimetable(csv, replace);
      setResult(res);
      await reload();
      onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Upload className="h-4 w-4 text-indigo-600" /> Upload timetable (CSV)
        </h3>
        <p className="text-xs text-slate-500">
          Columns: course_code, day, start_time, end_time, room, session_type. Add a 7th column with the course name to
          create a course that doesn&apos;t exist yet.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input type="file" accept=".csv,.txt,text/csv" onChange={onFile} className="text-xs" />
          <button type="button" onClick={() => setCsv(TEMPLATE)} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
            Load sample
          </button>
        </div>
        <textarea
          rows={9}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          placeholder="Paste CSV rows here or choose a file..."
          className={`${input} w-full font-mono text-xs`}
        />
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          Replace the whole existing timetable (otherwise rows are added)
        </label>
        <button
          onClick={upload}
          disabled={busy || !csv.trim()}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {busy ? 'Uploading...' : 'Upload timetable'}
        </button>
        {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
        {result && (
          <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
            <p className="flex items-center gap-1.5 font-bold">
              <CheckCircle2 className="h-4 w-4" /> Imported {result.imported} slot(s){result.skipped ? `, skipped ${result.skipped}` : ''}.
            </p>
            {result.errors?.map((er, i) => (
              <p key={i} className="mt-1 text-amber-800">
                {er.line ? `Row ${er.line}: ` : ''}{er.error}
              </p>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="mb-3 text-sm font-bold text-slate-900">Current timetable ({data.timetable.length} slots)</h3>
        <div className="max-h-96 space-y-1.5 overflow-y-auto">
          {data.timetable.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
              <span>
                <b>{t.day_of_week}</b> {t.start_time}–{t.end_time} • {t.course_code} • {t.room} • {t.session_type}
              </span>
              <button
                onClick={async () => { await api.staffDeleteSlot(t.id); await reload(); onRefresh(); }}
                className="text-slate-400 hover:text-rose-600"
                aria-label="Delete slot"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function MarksTab({ data, reload, onRefresh }) {
  const gradable = data.assignments;
  const [assignmentId, setAssignmentId] = useState(gradable[0]?.id ?? '');
  const [maxMarks, setMaxMarks] = useState(10);
  const [rows, setRows] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const selected = useMemo(() => gradable.find((a) => a.id === Number(assignmentId)), [gradable, assignmentId]);

  useEffect(() => {
    if (!selected) return;
    setMaxMarks(selected.max_marks ?? 10);
    const existing = {};
    data.marks.filter((m) => m.assignment_id === selected.id).forEach((m) => {
      existing[m.student_id] = { marks: String(m.marks_obtained), feedback: m.feedback || '' };
    });
    setRows(existing);
    setMsg(null);
  }, [selected, data.marks]);

  function setRow(id, patch) {
    setRows((r) => ({ ...r, [id]: { marks: '', feedback: '', ...(r[id] || {}), ...patch } }));
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const entries = data.students.map((s) => ({
        student_id: s.id,
        marks_obtained: rows[s.id]?.marks ?? '',
        feedback: rows[s.id]?.feedback ?? '',
      }));
      const res = await api.staffSaveMarks({ assignment_id: Number(assignmentId), max_marks: Number(maxMarks), entries });
      setMsg({ ok: true, text: `Saved marks for ${res.saved} student(s).${res.notifiedStudent ? ' The student was notified on WhatsApp.' : ''}` });
      await reload();
      onRefresh();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  if (!gradable.length) return <p className="text-sm text-slate-500">No assignments yet. Post one in the next tab first.</p>;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          Assignment / exam
          <select value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)} className={input}>
            {gradable.map((a) => (
              <option key={a.id} value={a.id}>
                {a.course_code || 'General'} — {a.title} ({a.graded_count} graded)
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          Out of
          <input type="number" min="1" value={maxMarks} onChange={(e) => setMaxMarks(e.target.value)} className={`${input} w-24`} />
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-xs uppercase tracking-wider text-slate-500">
              <th className="py-2 pr-3">Roll no</th>
              <th className="py-2 pr-3">Student</th>
              <th className="py-2 pr-3">Marks</th>
              <th className="py-2">Feedback (optional)</th>
            </tr>
          </thead>
          <tbody>
            {data.students.map((s) => (
              <tr key={s.id} className="border-b border-slate-50">
                <td className="py-2 pr-3 text-xs text-slate-500">{s.roll_no}</td>
                <td className="py-2 pr-3 font-semibold text-slate-900">{s.name}</td>
                <td className="py-2 pr-3">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      max={maxMarks}
                      step="0.5"
                      value={rows[s.id]?.marks ?? ''}
                      onChange={(e) => setRow(s.id, { marks: e.target.value })}
                      className={`${input} w-20`}
                    />
                    <span className="text-xs text-slate-500">/ {maxMarks}</span>
                  </div>
                </td>
                <td className="py-2">
                  <input
                    value={rows[s.id]?.feedback ?? ''}
                    onChange={(e) => setRow(s.id, { feedback: e.target.value })}
                    className={`${input} w-full`}
                    maxLength={500}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={save} disabled={busy} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
          {busy ? 'Saving...' : 'Publish marks to student dashboards'}
        </button>
        {msg && (
          <p className={`flex items-center gap-1.5 text-xs font-semibold ${msg.ok ? 'text-emerald-700' : 'text-rose-600'}`}>
            {msg.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            {msg.text}
          </p>
        )}
      </div>
      <p className="text-xs text-slate-500">Leave a mark blank to skip that student. Re-saving updates marks that were already published.</p>
    </div>
  );
}

function PostAssignmentTab({ data, reload, onRefresh }) {
  const [form, setForm] = useState({ course_id: '', title: '', type: 'assignment', due_date: '', max_marks: 10, notes: '' });
  const [msg, setMsg] = useState(null);

  async function submit(e) {
    e.preventDefault();
    try {
      await api.staffAddAssignment({ ...form, course_id: form.course_id ? Number(form.course_id) : null, max_marks: Number(form.max_marks) });
      setMsg({ ok: true, text: 'Posted. It now appears under every student’s deadlines.' });
      setForm({ course_id: '', title: '', type: 'assignment', due_date: '', max_marks: 10, notes: '' });
      await reload();
      onRefresh();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    }
  }

  return (
    <form onSubmit={submit} className="grid max-w-3xl grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-2">
      <input required placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={`${input} sm:col-span-2`} />
      <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })} className={input}>
        <option value="">Course</option>
        {data.courses.map((c) => (
          <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
        ))}
      </select>
      <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={input}>
        {['assignment', 'lab', 'project', 'exam'].map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <input required type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className={input} />
      <input type="number" min="1" value={form.max_marks} onChange={(e) => setForm({ ...form, max_marks: e.target.value })} className={input} placeholder="Max marks" />
      <input placeholder="Notes (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={`${input} sm:col-span-2`} />
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Post to students</button>
        {msg && <p className={`text-xs font-semibold ${msg.ok ? 'text-emerald-700' : 'text-rose-600'}`}>{msg.text}</p>}
      </div>
    </form>
  );
}

const TABS = [
  { id: 'timetable', label: 'Upload Timetable', icon: CalendarDays },
  { id: 'marks', label: 'Enter Marks', icon: ClipboardCheck },
  { id: 'assign', label: 'Post Assignment', icon: FilePlus2 },
];

export default function StaffPortalView({ onRefresh }) {
  const [unlocked, setUnlocked] = useState(api.staffHasPin());
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('timetable');

  const reload = useCallback(async () => {
    try {
      setData(await api.staffOverview());
    } catch {
      api.staffLogout();
      setUnlocked(false);
    }
  }, []);

  useEffect(() => {
    if (unlocked) reload();
  }, [unlocked, reload]);

  if (!unlocked) return <PinGate onUnlocked={() => setUnlocked(true)} />;
  if (!data) return <p className="text-sm text-slate-500">Loading staff portal...</p>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Staff Portal</h1>
          <p className="text-xs text-slate-500">{data.students.length} students on the roster</p>
        </div>
        <button
          onClick={() => { api.staffLogout(); setUnlocked(false); setData(null); }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700"
        >
          <LogOut className="h-3.5 w-3.5" /> Lock
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                tab === t.id ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'timetable' && <TimetableTab data={data} reload={reload} onRefresh={onRefresh} />}
      {tab === 'marks' && <MarksTab data={data} reload={reload} onRefresh={onRefresh} />}
      {tab === 'assign' && <PostAssignmentTab data={data} reload={reload} onRefresh={onRefresh} />}
    </div>
  );
}
