import React, { useState } from 'react';
import { Plus, Check, X, Trash2, GraduationCap, AlertCircle } from 'lucide-react';
import { api } from '../api';

export default function CoursesView({ workspace, onRefresh }) {
  const { courses, profile } = workspace;
  const target = profile?.attendance_target ?? 75;
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    professor: '',
    credits: 3,
    grade_points: '',
    syllabus_summary: '',
  });

  const graded = courses.filter((c) => c.grade_points !== null && c.grade_points !== undefined);
  const totalCredits = graded.reduce((acc, c) => acc + Number(c.credits || 0), 0);
  const gpa =
    totalCredits > 0
      ? (graded.reduce((acc, c) => acc + c.credits * c.grade_points, 0) / totalCredits).toFixed(2)
      : '—';

  async function handleAdd(e) {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) return;
    await api.addCourse(form);
    setForm({ code: '', name: '', professor: '', credits: 3, grade_points: '', syllabus_summary: '' });
    setShowAdd(false);
    onRefresh();
  }

  async function handleAttendance(id, attended) {
    await api.markAttendance(id, attended);
    onRefresh();
  }

  async function handleDelete(id) {
    await api.deleteCourse(id);
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Courses, Attendance &amp; GPA</h1>
          <p className="text-sm text-slate-500">
            Track attendance against your {target}% target. You can also update these by texting StudyMate AI on WhatsApp.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm">
            <GraduationCap className="h-4 w-4 text-indigo-600" />
            <span className="text-indigo-800">Estimated GPA:</span>
            <strong className="text-indigo-950">{gpa}</strong>
          </div>
          <button
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> Add Course
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-3">
          <input
            placeholder="Code (e.g. CS305)"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            required
          />
          <input
            placeholder="Course Name (e.g. Machine Learning)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            required
          />
          <input
            placeholder="Professor"
            value={form.professor}
            onChange={(e) => setForm({ ...form, professor: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
          <input
            type="number"
            min="1"
            max="6"
            placeholder="Credits"
            value={form.credits}
            onChange={(e) => setForm({ ...form, credits: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
          <input
            type="number"
            step="0.1"
            min="0"
            max="10"
            placeholder="Current Grade Points (0-10)"
            value={form.grade_points}
            onChange={(e) => setForm({ ...form, grade_points: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
          <input
            placeholder="Syllabus overview"
            value={form.syllabus_summary}
            onChange={(e) => setForm({ ...form, syllabus_summary: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
          <div className="flex gap-2 sm:col-span-3">
            <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
              Save Course
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {courses.map((c) => {
          const isLow = c.percentage < target;
          return (
            <div key={c.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="rounded-lg px-2.5 py-0.5 text-xs font-bold text-white"
                        style={{ backgroundColor: c.color || '#4f46e5' }}
                      >
                        {c.code}
                      </span>
                      <span className="text-xs font-medium text-slate-500">{c.credits} Credits</span>
                      {c.grade_points !== null && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          GP {c.grade_points}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-base font-bold text-slate-900">{c.name}</h3>
                    <p className="text-xs text-slate-500">{c.professor}</p>
                  </div>
                  <button
                    onClick={() => handleDelete(c.id)}
                    title="Remove course"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {c.syllabus_summary && (
                  <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                    {c.syllabus_summary}
                  </p>
                )}
              </div>

              <div className="mt-4 border-t border-slate-100 pt-4">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    Attendance: {c.attended_classes} / {c.total_classes} classes
                  </span>
                  <span className={`font-bold ${isLow ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {c.percentage}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${isLow ? 'bg-rose-500' : 'bg-emerald-500'}`}
                    style={{ width: `${Math.min(100, c.percentage)}%` }}
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1 text-xs font-medium ${isLow ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {isLow ? (
                      <>
                        <AlertCircle className="h-3.5 w-3.5" />
                        Attend next {c.classesNeeded} class(es) for {target}%
                      </>
                    ) : (
                      <>Safe to skip {c.canSkip} class(es)</>
                    )}
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleAttendance(c.id, true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                    >
                      <Check className="h-3.5 w-3.5" /> Attended
                    </button>
                    <button
                      onClick={() => handleAttendance(c.id, false)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                    >
                      <X className="h-3.5 w-3.5" /> Missed
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
