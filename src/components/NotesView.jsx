import React, { useState } from 'react';
import { FileText, Plus, Search, Trash2, Sparkles } from 'lucide-react';
import { api } from '../api';

export default function NotesView({ workspace, onRefresh }) {
  const { notes, courses } = workspace;
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: '',
    course_id: '',
    content: '',
    tags: '',
  });

  const filtered = notes.filter((n) => {
    const matchesCourse = courseFilter === 'all' || String(n.course_id) === courseFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      n.title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q) ||
      n.tags.toLowerCase().includes(q);
    return matchesCourse && matchesSearch;
  });

  async function handleAdd(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) return;
    await api.addNote({
      ...form,
      course_id: form.course_id ? Number(form.course_id) : null,
      module: form.module ? Number(form.module) : null,
    });
    setForm({ title: '', course_id: '', content: '', tags: '', module: '' });
    setShowAdd(false);
    onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Study Notes &amp; Revision Vault</h1>
          <p className="text-sm text-slate-500">
            Save lecture notes here or forward quick revision points to StudyMate AI on WhatsApp.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> New Note
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              placeholder="Note Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              required
            />
            <select
              value={form.course_id}
              onChange={(e) => setForm({ ...form, course_id: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            >
              <option value="">General</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={4}
            placeholder="Write lecture notes, formulas, or key concepts..."
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            required
          />
          <select
            value={form.module || ''}
            onChange={(e) => setForm({ ...form, module: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          >
            <option value="">Module / Unit (optional — needed for question banks)</option>
            {[1, 2, 3, 4, 5].map((m) => (
              <option key={m} value={m}>Module {m}</option>
            ))}
          </select>
          <input
            placeholder="Tags (comma-separated, e.g. os,midsem,paging)"
            value={form.tags}
            onChange={(e) => setForm({ ...form, tags: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
          <div className="flex gap-2">
            <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
              Save Note
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-xl bg-slate-100 px-4 py-2 text-sm text-slate-700">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search & Course Filter */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes by keyword or tag..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
        >
          <option value="all">All Subjects</option>
          {courses.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.code} — {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.map((n) => (
          <div key={n.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <FileText className="h-4 w-4 text-indigo-600" />
                  <h3 className="text-base font-bold text-slate-900">{n.title}</h3>
                  {n.course_code && (
                    <span
                      className="rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                      style={{ backgroundColor: n.course_color || '#4f46e5' }}
                    >
                      {n.course_code}
                    </span>
                  )}
                  {n.module && (
                    <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                      Module {n.module}
                    </span>
                  )}
                  {n.created_via === 'whatsapp' && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                      via WhatsApp
                    </span>
                  )}
                </div>
                <button
                  onClick={() => api.deleteNote(n.id).then(onRefresh)}
                  className="rounded p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{n.content}</p>
            </div>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
              {n.ai_summary && (
                <div className="flex items-start gap-2 rounded-xl bg-indigo-50/70 p-2.5 text-xs text-indigo-900">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                  <span>{n.ai_summary}</span>
                </div>
              )}
              {n.tags && (
                <div className="flex flex-wrap gap-1.5">
                  {n.tags.split(',').map((t) =>
                    t.trim() ? (
                      <span key={t} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        #{t.trim()}
                      </span>
                    ) : null
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
