import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { api } from './api';
import { getToken, setToken, clearToken } from './auth';
import App from './App.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import StaffHome from './pages/StaffHome.jsx';

export function go(path) {
  window.location.hash = `#${path}`;
}

function Redirect({ to }) {
  useEffect(() => go(to), [to]);
  return null;
}

export default function Root() {
  const [hash, setHash] = useState(window.location.hash || '#/');
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(getToken()));

  useEffect(() => {
    const onHash = () => {
      setHash(window.location.hash || '#/');
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    api.me()
      .then((r) => setUser(r.user))
      .catch(() => clearToken())
      .finally(() => setChecking(false));
  }, []);

  function onAuthed({ token, user: u }) {
    setToken(token);
    setUser(u);
    go('/app');
  }

  async function logout() {
    try { await api.logout(); } catch { /* already signed out */ }
    clearToken();
    setUser(null);
    go('/');
  }

  const route = hash.replace(/^#/, '') || '/';

  if (route === '/app') {
    if (checking) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-600">
          <Sparkles className="mr-2 h-5 w-5 animate-spin text-indigo-600" /> Loading Chanakya...
        </div>
      );
    }
    if (!user) return <Redirect to="/login" />;
    return user.role === 'student'
      ? <App user={user} onLogout={logout} />
      : <StaffHome user={user} onLogout={logout} />;
  }
  if (route === '/login') return <Login onAuthed={onAuthed} />;
  if (route === '/signup') return <Signup onAuthed={onAuthed} />;
  return <Landing signedIn={Boolean(user)} />;
}
