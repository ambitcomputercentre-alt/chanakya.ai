import React, { useState } from 'react';
import { Plus, CheckCircle2, Circle, Clock, Trash2 } from 'lucide-react';
import { api } from '../api';

export default function AssignmentsView({ workspace, onRefresh }) {
  const { assignments, courses } = workspace;
  const [filter, setFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: '',
    course_id: '',
    type: 'assignment',
    due_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    priority: 'medium',
    notes: '',
  });

  const filtered = assignments.filter((a) => (filter === 'all' ? true : a.status === filter));

  async function handleAdd(e) {
    e.preventDefault();
    if (!form.title.trim()) return;
    await api.addAssignment({
      ...form,
      course_id: form.course_id ? Number(form.course_id) : null,
    });
    setForm({
      title: '',
      course_id: '',
      type: 'assignment',
      due_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      priority: 'medium',
      notes: '',
    });
    setShowAdd(false);
    onRefresh();
  }

  async function cycleStatus(task) {
    const next =
      task.status === 'pending'
        ? 'in_progress'
        : task.status === 'in_progress'
          ? 'completed'
          : 'pending';
    await api.updateAssignment(task.id, { status: next });
    onRefresh();
  }

  async function handleDelete(id) {
    await api.deleteAssignment(id);
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Assignments, Labs &amp; Exams</h1>
          <p className="text-sm text-slate-500">
            Keep track of every college deadline. Ask StudyMate AI in chat or WhatsApp to add or complete tasks.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> New Deadline
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-3">
          <input
            placeholder="Title (e.g. OS Memory Lab)"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500 sm:col-span-2"
            required
          />
          <select
            value={form.course_id}
            onChange={(e) => setForm({ ...form, course_id: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          >
            <option value="">General (No specific course)</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
          <select
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          >
            <option value="assignment">Assignment</option>
            <option value="exam">Exam / Quiz</option>
            <option value="lab">Lab</option>
            <option value="project">Project</option>
          </select>
          <input
            type="date"
            value={form.due_date}
            onChange={(e) => setForm({ ...form, due_date: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            required
          />
          <select
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          >
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </select>
          <input
            placeholder="Notes / instructions"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500 sm:col-span-3"
          />
          <div className="flex gap-2 sm:col-span-3">
            <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
              Add Item
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: `All (${assignments.length})` },
          { id: 'pending', label: `Pending (${assignments.filter((a) => a.status === 'pending').length})` },
          { id: 'in_progress', label: `In Progress (${assignments.filter((a) => a.status === 'in_progress').length})` },
          { id: 'completed', label: `Completed (${assignments.filter((a) => a.status === 'completed').length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === tab.id
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No items in this view.
          </div>
        ) : (
          filtered.map((task) => (
            <div
              key={task.id}
              className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <button
                  onClick={() => cycleStatus(task)}
                  title="Click to cycle status (Pending -> In Progress -> Completed)"
                  className="mt-0.5 text-slate-400 transition hover:text-indigo-600"
                >
                  {task.status === 'completed' ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  ) : task.status === 'in_progress' ? (
                    <Clock className="h-5 w-5 text-amber-500" />
                  ) : (
                    <Circle className="h-5 w-5" />
                  )}
                </button>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={`text-sm font-bold ${
                        task.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-900'
                      }`}
                    >
                      {task.title}
                    </h3>
                    {task.course_code && (
                      <span
                        className="rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                        style={{ backgroundColor: task.course_color || '#4f46e5' }}
                      >
                        {task.course_code}
                      </span>
                    )}
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-600">
                      {task.type}
                    </span>
                    {task.created_via === 'whatsapp' && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        via WhatsApp
                      </span>
                    )}
                    {task.created_via === 'staff' && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                        from staff
                      </span>
                    )}
                    {(workspace.marks || []).filter((m) => m.assignment_id === task.id).map((m) => (
                      <span key={m.id} className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        Marks {m.marks_obtained}/{m.max_marks}
                      </span>
                    ))}
                    {task.created_via === 'ai' && (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        via AI
                      </span>
                    )}
                  </div>
                  {task.notes && <p className="mt-1 text-xs text-slate-500">{task.notes}</p>}
                </div>
              </div>

              <div className="flex items-center gap-3 self-end sm:self-center">
                <span className="text-xs font-medium text-slate-600">Due {task.due_date}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                    task.priority === 'high'
                      ? 'bg-rose-50 text-rose-700'
                      : task.priority === 'medium'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {task.priority}
                </span>
                <button
                  onClick={() => handleDelete(task.id)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
