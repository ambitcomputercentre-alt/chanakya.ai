import React, { useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { api, session } from './api';
import App from './App.jsx';
import HomePage from './components/HomePage.jsx';
import AuthPage from './components/AuthPage.jsx';

export default function Root() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(session.token));
  const [page, setPage] = useState('home'); // home | login | signup
  const [role, setRole] = useState('student');

  useEffect(() => {
    if (session.token) api.me().then((r) => setUser(r.user)).catch(() => session.clear()).finally(() => setChecking(false));
    const onLogout = () => { setUser(null); setPage('login'); };
    window.addEventListener('studymate:logout', onLogout);
    return () => window.removeEventListener('studymate:logout', onLogout);
  }, []);

  const logout = async () => { await api.logout(); session.clear(); setUser(null); setPage('home'); };
  const go = (p, r) => { if (r) setRole(r); setPage(p); window.scrollTo(0, 0); };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Sparkles className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }
  if (user) return <App user={user} onLogout={logout} />;
  if (page === 'home') return <HomePage onGo={go} />;
  return (
    <AuthPage
      key={`${page}-${role}`}
      mode={page}
      initialRole={role}
      onGo={go}
      onAuthed={(token, u) => { session.set(token); setUser(u); }}
    />
  );
}
