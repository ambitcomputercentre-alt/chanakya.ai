import React from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  MessageCircle,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  GraduationCap,
  Award,
  FileWarning,
} from 'lucide-react';

export default function DashboardView({ workspace, onNavigate, onQuickAI }) {
  const { profile, todayDay, courses, assignments, timetable, events, whatsappMessages } = workspace;
  const attendanceToday = workspace.attendanceToday || [];
  const marks = workspace.marks || [];
  const materialAlerts = workspace.materialAlerts || [];

  const todayClasses = timetable.filter((t) => t.day_of_week === todayDay);
  const openTasks = assignments.filter((a) => a.status !== 'completed');
  const target = profile?.attendance_target ?? 75;
  const lowAttendance = courses.filter((c) => c.percentage < target);
  const avgAttendance = courses.length
    ? Math.round((courses.reduce((sum, c) => sum + c.percentage, 0) / courses.length) * 10) / 10
    : 100;

  const recentWaActions = whatsappMessages
    .filter((m) => m.role === 'assistant' && m.actions_taken?.length > 0)
    .slice(-4)
    .reverse();

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-emerald-600 p-6 text-white shadow-lg">
        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" />
              StudyMate AI • Synced Across Web & WhatsApp
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight md:text-3xl">
              Welcome back, {profile?.name?.split(' ')[0] || 'Student'}
            </h1>
            <p className="mt-1 text-sm text-indigo-100">
              {profile?.major} • {profile?.semester} • {profile?.college}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => onNavigate('whatsapp')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-400"
            >
              <MessageCircle className="h-4 w-4" />
              Open WhatsApp AI
            </button>
            <button
              onClick={() => onQuickAI('Make me a study plan for 4 hours today')}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/25"
            >
              <Sparkles className="h-4 w-4" />
              Generate Study Plan
            </button>
          </div>
        </div>
      </div>

      {/* Exam without study material */}
      {materialAlerts.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-xs">
          <h2 className="flex items-center gap-2 text-base font-bold text-amber-950">
            <FileWarning className="h-5 w-5 text-amber-600" />
            You have exams coming up without study material
          </h2>
          <ul className="mt-2 space-y-1 text-sm text-amber-900">
            {materialAlerts.map((a) => (
              <li key={a.id}>
                <span className="font-semibold">{a.course_code} — {a.course_name}</span>: {a.title}{' '}
                {a.daysLeft === 0 ? 'is today' : a.daysLeft === 1 ? 'is tomorrow' : `is in ${a.daysLeft} days`} ({a.due_date})
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-amber-800">
            Send your notes to StudyMate on WhatsApp (e.g. &quot;{materialAlerts[0].course_code} Module 1: ...&quot;) or add them in the Notes Vault,
            then ask for a question bank.
          </p>
          <button
            onClick={() => onNavigate('notes')}
            className="mt-3 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-amber-700"
          >
            Add study material
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div
          onClick={() => onNavigate('timetable')}
          className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Classes Today ({todayDay})
            </span>
            <Calendar className="h-5 w-5 text-indigo-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{todayClasses.length}</p>
          <p className="mt-1 text-xs text-slate-500">
            {todayClasses[0] ? `Next: ${todayClasses[0].start_time} ${todayClasses[0].course_code}` : 'No classes today'}
          </p>
        </div>

        <div
          onClick={() => onNavigate('assignments')}
          className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Open Deadlines</span>
            <Clock className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{openTasks.length}</p>
          <p className="mt-1 truncate text-xs text-slate-500">
            {openTasks[0] ? `Urgent: ${openTasks[0].title}` : 'All caught up!'}
          </p>
        </div>

        <div
          onClick={() => onNavigate('courses')}
          className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Avg Attendance</span>
            {lowAttendance.length > 0 ? (
              <AlertTriangle className="h-5 w-5 text-rose-500" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            )}
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{avgAttendance}%</p>
          <p className="mt-1 text-xs text-slate-500">
            {lowAttendance.length > 0
              ? `${lowAttendance.length} course(s) below ${target}%`
              : `All courses above ${target}% target`}
          </p>
        </div>

        <div
          onClick={() => onNavigate('whatsapp')}
          className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">WhatsApp Sync</span>
            <MessageCircle className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-2 text-lg font-bold text-emerald-700">
            {profile?.whatsapp_linked ? 'Connected' : 'Pending'}
          </p>
          <p className="mt-1 truncate text-xs text-slate-500">{profile?.whatsapp_number}</p>
        </div>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Today's Schedule & Deadlines */}
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Calendar className="h-4 w-4 text-indigo-600" />
                Today&apos;s Classes ({todayDay})
              </h2>
              <button
                onClick={() => onNavigate('timetable')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Full Timetable <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {todayClasses.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                No lectures scheduled for {todayDay}. Ask StudyMate AI to build a revision block!
              </p>
            ) : (
              <div className="space-y-2.5">
                {todayClasses.map((slot) => (
                  <div
                    key={slot.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: slot.course_color || '#4f46e5' }}
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {slot.course_code} — {slot.course_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {slot.session_type} • Room {slot.room}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {(() => {
                        const logs = attendanceToday.filter((a) => a.course_id === slot.course_id);
                        if (!logs.length) return null;
                        const attended = logs.some((l) => l.attended === 1);
                        return (
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              attended ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {attended ? '✓ Attended' : '✗ Missed'}
                            {logs[0].source === 'whatsapp' ? ' via WhatsApp' : ''}
                          </span>
                        );
                      })()}
                      <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs">
                        {slot.start_time} – {slot.end_time}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <BookOpen className="h-4 w-4 text-amber-500" />
                Upcoming Assignments & Exams
              </h2>
              <button
                onClick={() => onNavigate('assignments')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Manage All <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-2.5">
              {openTasks.slice(0, 5).map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">{task.title}</p>
                      {task.created_via === 'whatsapp' && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          via WhatsApp
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {task.course_code || 'General'} • {task.type} • Due {task.due_date}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                      task.priority === 'high'
                        ? 'bg-rose-50 text-rose-700'
                        : task.priority === 'medium'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {task.priority}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Attendance Health & WhatsApp Activity */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
              <Award className="h-4 w-4 text-emerald-600" />
              Marks from Staff
            </h2>
            {marks.length === 0 ? (
              <p className="text-xs text-slate-500">No marks uploaded yet. They appear here as soon as your staff posts them.</p>
            ) : (
              <div className="space-y-2.5">
                {marks.slice(0, 4).map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">{m.title}</p>
                      <p className="text-[11px] text-slate-500">{m.course_code || 'General'}{m.feedback ? ` • ${m.feedback}` : ''}</p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-sm font-extrabold text-white">
                      {m.marks_obtained}/{m.max_marks}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
              <GraduationCap className="h-4 w-4 text-indigo-600" />
              Attendance Radar
            </h2>
            <div className="space-y-3">
              {[...courses].sort((a, b) => a.percentage - b.percentage).map((c) => (
                <div key={c.id}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">{c.code}</span>
                    <span className={c.percentage < target ? 'font-bold text-rose-600' : 'font-semibold text-emerald-600'}>
                      {c.percentage}% ({c.attended_classes}/{c.total_classes})
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        c.percentage < target ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, c.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-emerald-950">
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              Recent WhatsApp AI Actions
            </h2>
            {recentWaActions.length === 0 ? (
              <p className="text-xs text-emerald-800">
                Try messaging StudyMate AI in the WhatsApp tab — every update syncs here automatically!
              </p>
            ) : (
              <div className="space-y-2">
                {recentWaActions.map((m) => (
                  <div key={m.id} className="rounded-xl bg-white p-3 text-xs shadow-2xs">
                    <div className="flex flex-wrap gap-1">
                      {m.actions_taken.map((a, idx) => (
                        <span
                          key={idx}
                          className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800"
                        >
                          ✓ {a}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <button
              onClick={() => onNavigate('whatsapp')}
              className="mt-3 w-full rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              Chat on WhatsApp Simulator
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 text-base font-bold text-slate-900">Upcoming Campus Events</h2>
            <div className="space-y-2.5">
              {events.slice(0, 3).map((ev) => (
                <div key={ev.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-slate-900">{ev.title}</p>
                  <p className="mt-0.5 text-slate-500">
                    {ev.event_date} • {ev.location}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
