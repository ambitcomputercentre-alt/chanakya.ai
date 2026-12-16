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
  UserCog,
  LogOut,
} from 'lucide-react';
import { api } from './api';
import DashboardView from './components/DashboardView';
import CoursesView from './components/CoursesView';
import AssignmentsView from './components/AssignmentsView';
import TimetableEventsView from './components/TimetableEventsView';
import NotesView from './components/NotesView';
import AIChatView from './components/AIChatView';
import WhatsAppHubView from './components/WhatsAppHubView';
import SettingsModal from './components/SettingsModal';
import StaffPortalView from './components/StaffPortalView';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'courses', label: 'Courses & Attendance', icon: GraduationCap },
  { id: 'assignments', label: 'Assignments & Exams', icon: CheckSquare },
  { id: 'timetable', label: 'Timetable & Events', icon: CalendarDays },
  { id: 'notes', label: 'Notes Vault', icon: FileText },
  { id: 'ai', label: 'StudyMate AI', icon: Sparkles },
  { id: 'whatsapp', label: 'WhatsApp AI', icon: MessageCircle, badge: 'Live' },
  { id: 'staff', label: 'Staff Portal', icon: UserCog, badge: 'Staff' },
];

export default function App({ user, onLogout }) {
  const [workspace, setWorkspace] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [showSettings, setShowSettings] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navItems = NAV_ITEMS.filter((i) => i.id !== 'staff' || user.role === 'staff');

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
      const res = await api.sendAIChat(text, 'web');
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
          Loading StudyMate.ai...
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-500 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-extrabold tracking-tight text-slate-900">studymate.ai</span>
              <p className="text-[11px] font-medium text-slate-500">College OS + WhatsApp AI</p>
            </div>
          </div>
          <button onClick={() => setMobileMenuOpen(false)} className="rounded-lg p-1 text-slate-500 lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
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
                      : 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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

        <div className="border-t border-slate-100 p-3">
          <div className="mb-2 rounded-xl bg-slate-50 p-3 text-xs">
            <p className="font-bold text-slate-800">{workspace.profile?.name}</p>
            <p className="truncate text-slate-500">{workspace.profile?.semester} • {workspace.profile?.major}</p>
            <p className="truncate text-slate-400">{workspace.profile?.college}</p>
          </div>
          <button
            onClick={() => setShowSettings(true)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <Settings className="h-4 w-4" />
            Profile, AI &amp; WhatsApp Setup
          </button>
          <button
            onClick={onLogout}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4" />
            Log out ({user.role})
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
          {activeTab === 'staff' && user.role === 'staff' && <StaffPortalView onRefresh={loadWorkspace} />}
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
