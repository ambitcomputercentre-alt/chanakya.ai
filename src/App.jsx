import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  GraduationCap,
  CheckSquare,
  CalendarDays,
  FileText,
  Sparkles,
  MessageCircle,
  Settings,
  Send,
  Menu,
  X,
  LogOut,
} from 'lucide-react';
import { api } from './api';
import { ChanakyaMark, CompassPattern } from './pages/Art.jsx';
import DashboardView from './components/DashboardView';
import CoursesView from './components/CoursesView';
import AssignmentsView from './components/AssignmentsView';
import TimetableEventsView from './components/TimetableEventsView';
import NotesView from './components/NotesView';
import AIChatView from './components/AIChatView';
import WhatsAppHubView from './components/WhatsAppHubView';
import SettingsModal from './components/SettingsModal';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'courses', label: 'Courses & Attendance', icon: GraduationCap },
  { id: 'assignments', label: 'Assignments & Exams', icon: CheckSquare },
  { id: 'timetable', label: 'Timetable & Events', icon: CalendarDays },
  { id: 'notes', label: 'Notes Vault', icon: FileText },
  { id: 'ai', label: 'Chanakya', icon: Sparkles },
  { id: 'whatsapp', label: 'WhatsApp AI', icon: MessageCircle, badge: 'Live' },
];

export default function App({ user, onLogout }) {
  const [workspace, setWorkspace] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [showSettings, setShowSettings] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    const data = await api.getWorkspace();
    setWorkspace(data);
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  async function handleQuickAI(promptText) {
    const text = (promptText ?? quickPrompt).trim();
    if (!text || quickBusy) return;
    if (promptText === undefined) setQuickPrompt('');
    setQuickBusy(true);
    try {
      const res = await api.sendAIChat(text);
      await loadWorkspace();
      const summary = res.actionsTaken?.length
        ? `Done: ${res.actionsTaken.join(', ')}`
        : res.reply.split('\n')[0];
      setToast({ message: summary, reply: res.reply });
      setTimeout(() => setToast(null), 6000);
    } finally {
      setQuickBusy(false);
    }
  }

  if (!workspace) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-600">
          <Sparkles className="h-5 w-5 animate-spin text-indigo-600" />
          Loading Chanakya...
        </div>
      </div>
    );
  }

  const firstName = (workspace.profile?.name || '').split(' ')[0] || 'there';
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const dueSoon = workspace.assignments.filter(
    (a) => a.status !== 'completed' && (new Date(`${a.due_date}T00:00:00`) - startOfToday) / 86400000 <= 3
  ).length;
  const classesToday = workspace.timetable.filter((t) => t.day_of_week === workspace.todayDay).length;
  const summaryLine = `${classesToday} class${classesToday === 1 ? '' : 'es'} today · ${dueSoon} deadline${dueSoon === 1 ? '' : 's'} in the next 3 days`;

  return (
    <div className="flex min-h-screen bg-[#F6F5FB] text-slate-900">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-[#11153A] text-indigo-100 transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ChanakyaMark size={36} />
            <div>
              <span className="text-lg font-extrabold tracking-tight text-white" style={{ fontFamily: 'var(--font-display)' }}>Chanakya</span>
              <p className="text-[11px] font-medium text-indigo-300">Your college command centre</p>
            </div>
          </div>
          <button onClick={() => setMobileMenuOpen(false)} className="rounded-lg p-1 text-indigo-200 lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? item.id === 'whatsapp'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-saffron-500 text-[#11153A] shadow-xs'
                    : 'text-indigo-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className="mb-2 rounded-xl bg-white/10 p-3 text-xs">
            <p className="font-bold text-white">{workspace.profile?.name}</p>
            <p className="truncate text-indigo-200">{workspace.profile?.semester} • {workspace.profile?.major}</p>
            {user?.trial && (
              <p className="mt-1 font-semibold text-saffron-400">
                {user.trial.active ? `Free AI trial: ${user.trial.daysLeft} days left` : 'Free AI trial ended'}
              </p>
            )}
          </div>
          <button
            onClick={() => setShowSettings(true)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-white/10 hover:text-white"
          >
            <Settings className="h-4 w-4" />
            Profile &amp; settings
          </button>
          <button
            onClick={onLogout}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Command Bar */}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:px-6">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleQuickAI();
            }}
            className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 focus-within:border-indigo-500 focus-within:bg-white"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-indigo-600" />
            <input
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder='Quick AI Bar: e.g. "Attended OS today" or "Add DBMS quiz tomorrow"'
              className="w-full bg-transparent text-sm outline-none"
            />
            <button
              type="submit"
              disabled={quickBusy || !quickPrompt.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-40"
            >
              <Send className="h-3 w-3" />
              {quickBusy ? 'Running...' : 'Ask AI'}
            </button>
          </form>

          <button
            onClick={() => setActiveTab('whatsapp')}
            className="hidden items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 sm:inline-flex"
          >
            <MessageCircle className="h-4 w-4 text-emerald-600" />
            WhatsApp AI
          </button>
        </header>

        {/* Action Toast */}
        {toast && (
          <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-950 shadow-xs lg:mx-6">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-emerald-600" />
              <span className="font-semibold">{toast.message}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('ai')}
                className="font-bold text-emerald-700 underline"
              >
                View in AI Chat
              </button>
              <button onClick={() => setToast(null)} className="text-emerald-700">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6">
          {workspace.courses.length === 0 && workspace.assignments.length === 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-950">
              <span>Your account is empty. Add your courses in Courses &amp; Attendance, or fill it with example data to explore.</span>
              <button
                onClick={() => api.loadSampleData().then(loadWorkspace)}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Load example data
              </button>
            </div>
          )}
          {activeTab === 'dashboard' && (
            <div className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0C0F33] via-[#11153A] to-[#232A6B] p-6 text-white">
              <CompassPattern className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 text-white opacity-[0.1]" />
              <p className="relative text-sm text-indigo-200">
                {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>
              <h1 className="relative mt-1 text-2xl font-extrabold sm:text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
                Namaste, {firstName}.
              </h1>
              <p className="relative mt-1 text-indigo-100/90">{summaryLine}</p>
            </div>
          )}
          {activeTab === 'dashboard' && (
            <DashboardView
              workspace={workspace}
              onNavigate={setActiveTab}
              onQuickAI={(p) => handleQuickAI(p)}
            />
          )}
          {activeTab === 'courses' && <CoursesView workspace={workspace} onRefresh={loadWorkspace} />}
          {activeTab === 'assignments' && <AssignmentsView workspace={workspace} onRefresh={loadWorkspace} />}
          {activeTab === 'timetable' && <TimetableEventsView workspace={workspace} onRefresh={loadWorkspace} />}
          {activeTab === 'notes' && <NotesView workspace={workspace} onRefresh={loadWorkspace} />}
          {activeTab === 'ai' && <AIChatView workspace={workspace} onRefresh={loadWorkspace} />}
          {activeTab === 'whatsapp' && (
            <WhatsAppHubView
              workspace={workspace}
              onRefresh={loadWorkspace}
              onOpenSettings={() => setShowSettings(true)}
            />
          )}
        </main>
      </div>

      {showSettings && (
        <SettingsModal
          workspace={workspace}
          onClose={() => setShowSettings(false)}
          onRefresh={loadWorkspace}
        />
      )}
    </div>
  );
}
