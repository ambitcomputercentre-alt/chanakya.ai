import React, { useState } from 'react';
import { Calendar, MapPin, Plus, Trash2, Sparkles } from 'lucide-react';
import { api } from '../api';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function TimetableEventsView({ workspace, onRefresh }) {
  const { timetable, courses, events, todayDay } = workspace;
  const [showSlotForm, setShowSlotForm] = useState(false);
  const [showEventForm, setShowEventForm] = useState(false);

  const [slotForm, setSlotForm] = useState({
    course_id: courses[0]?.id || '',
    day_of_week: 'Mon',
    start_time: '10:00',
    end_time: '11:00',
    room: 'LH-101',
    session_type: 'Lecture',
  });

  const [eventForm, setEventForm] = useState({
    title: '',
    category: 'club',
    event_date: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
    event_time: '17:00',
    location: 'Main Auditorium',
    description: '',
  });

  async function handleAddSlot(e) {
    e.preventDefault();
    if (!slotForm.course_id) return;
    await api.addTimetableSlot(slotForm);
    setShowSlotForm(false);
    onRefresh();
  }

  async function handleAddEvent(e) {
    e.preventDefault();
    if (!eventForm.title.trim()) return;
    await api.addEvent(eventForm);
    setEventForm({
      title: '',
      category: 'club',
      event_date: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
      event_time: '17:00',
      location: 'Main Auditorium',
      description: '',
    });
    setShowEventForm(false);
    onRefresh();
  }

  return (
    <div className="space-y-8">
      {/* Timetable Section */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Weekly Class Timetable</h1>
            <p className="text-sm text-slate-500">
              Today is <strong className="text-indigo-600">{todayDay}</strong>. Ask StudyMate AI on WhatsApp &quot;What classes do I have today?&quot; anytime.
            </p>
          </div>
          <button
            onClick={() => setShowSlotForm(!showSlotForm)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> Add Class Slot
          </button>
        </div>

        {showSlotForm && (
          <form onSubmit={handleAddSlot} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-3">
            <select
              value={slotForm.course_id}
              onChange={(e) => setSlotForm({ ...slotForm, course_id: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              required
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
            <select
              value={slotForm.day_of_week}
              onChange={(e) => setSlotForm({ ...slotForm, day_of_week: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <select
              value={slotForm.session_type}
              onChange={(e) => setSlotForm({ ...slotForm, session_type: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="Lecture">Lecture</option>
              <option value="Lab">Lab</option>
              <option value="Tutorial">Tutorial</option>
            </select>
            <input
              type="time"
              value={slotForm.start_time}
              onChange={(e) => setSlotForm({ ...slotForm, start_time: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="time"
              value={slotForm.end_time}
              onChange={(e) => setSlotForm({ ...slotForm, end_time: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              placeholder="Room (e.g. LH-201)"
              value={slotForm.room}
              onChange={(e) => setSlotForm({ ...slotForm, room: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex gap-2 sm:col-span-3">
              <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
                Save Slot
              </button>
              <button type="button" onClick={() => setShowSlotForm(false)} className="rounded-xl bg-slate-100 px-4 py-2 text-sm text-slate-700">
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {DAYS.map((day) => {
            const slots = timetable.filter((t) => t.day_of_week === day);
            const isToday = day === todayDay;
            return (
              <div
                key={day}
                className={`rounded-2xl border bg-white p-4 shadow-xs ${
                  isToday ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-slate-200'
                }`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">{day}</span>
                  {isToday && (
                    <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                      TODAY
                    </span>
                  )}
                </div>
                {slots.length === 0 ? (
                  <p className="text-xs text-slate-400">No classes scheduled</p>
                ) : (
                  <div className="space-y-2">
                    {slots.map((s) => (
                      <div
                        key={s.id}
                        className="group flex items-start justify-between rounded-xl bg-slate-50 p-2.5 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: s.course_color || '#4f46e5' }}
                            />
                            <span className="font-bold text-slate-900">{s.course_code}</span>
                            <span className="text-slate-500">• {s.session_type}</span>
                          </div>
                          <p className="mt-0.5 font-medium text-slate-700">{s.course_name}</p>
                          <p className="mt-0.5 text-slate-500">
                            {s.start_time}–{s.end_time} • {s.room}
                          </p>
                        </div>
                        <button
                          onClick={() => api.deleteTimetableSlot(s.id).then(onRefresh)}
                          className="rounded p-1 text-slate-400 opacity-0 transition hover:text-rose-600 group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* College Events & Clubs Section */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">College Clubs, Hackathons &amp; Events</h2>
            <p className="text-sm text-slate-500">Keep all campus fests, club meetings, and workshops in one place.</p>
          </div>
          <button
            onClick={() => setShowEventForm(!showEventForm)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" /> Add Event
          </button>
        </div>

        {showEventForm && (
          <form onSubmit={handleAddEvent} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-3">
            <input
              placeholder="Event Title"
              value={eventForm.title}
              onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm sm:col-span-2"
              required
            />
            <select
              value={eventForm.category}
              onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="club">Club Meetup</option>
              <option value="hackathon">Hackathon</option>
              <option value="workshop">Workshop</option>
              <option value="exam">Exam / Seminar</option>
              <option value="personal">Personal</option>
            </select>
            <input
              type="date"
              value={eventForm.event_date}
              onChange={(e) => setEventForm({ ...eventForm, event_date: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              required
            />
            <input
              type="time"
              value={eventForm.event_time}
              onChange={(e) => setEventForm({ ...eventForm, event_time: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              placeholder="Location"
              value={eventForm.location}
              onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              placeholder="Description"
              value={eventForm.description}
              onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm sm:col-span-3"
            />
            <div className="flex gap-2 sm:col-span-3">
              <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
                Save Event
              </button>
              <button type="button" onClick={() => setShowEventForm(false)} className="rounded-xl bg-slate-100 px-4 py-2 text-sm text-slate-700">
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {events.map((ev) => (
            <div key={ev.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-indigo-700">
                    {ev.category}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {ev.created_via === 'whatsapp' && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        via WhatsApp
                      </span>
                    )}
                    <button
                      onClick={() => api.deleteEvent(ev.id).then(onRefresh)}
                      className="rounded p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <h3 className="mt-2.5 text-base font-bold text-slate-900">{ev.title}</h3>
                {ev.description && <p className="mt-1.5 text-xs text-slate-600">{ev.description}</p>}
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  {ev.event_date} at {ev.event_time}
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {ev.location}
                </div>
                <div className="pt-1">
                  <select
                    value={ev.rsvp_status}
                    onChange={(e) => api.updateEvent(ev.id, { rsvp_status: e.target.value }).then(onRefresh)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="going">Going</option>
                    <option value="interested">Interested</option>
                    <option value="not_going">Skipping</option>
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
