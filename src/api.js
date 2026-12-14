export const session = {
  get token() { try { return localStorage.getItem('studymate_token') || ''; } catch { return ''; } },
  set(t) { try { localStorage.setItem('studymate_token', t); } catch { /* ignore */ } },
  clear() { try { localStorage.removeItem('studymate_token'); } catch { /* ignore */ } },
};

async function request(url, options = {}) {
  const auth = session.token ? { Authorization: `Bearer ${session.token}` } : {};
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...auth, ...(options.headers || {}) },
  });
  if (res.status === 401 && session.token && !url.startsWith('/api/auth/') && !url.startsWith('/api/staff/')) {
    session.clear();
    window.dispatchEvent(new Event('studymate:logout'));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// Staff PIN lives only for the browser tab session
let staffPin = (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('studymate_staff_pin')) || '';
const staffRequest = (url, options = {}) =>
  request(url, { ...options, headers: { 'x-staff-pin': staffPin, ...(options.headers || {}) } });

export const api = {
  signup: (payload) => request('/api/auth/signup', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),
  logout: () => request('/api/auth/logout', { method: 'POST', body: '{}' }).catch(() => {}),

  staffLogin: async (pin) => {
    staffPin = pin;
    try {
      await staffRequest('/api/staff/login', { method: 'POST', body: '{}' });
      sessionStorage.setItem('studymate_staff_pin', pin);
    } catch (err) {
      staffPin = '';
      throw err;
    }
  },
  staffLogout: () => {
    staffPin = '';
    sessionStorage.removeItem('studymate_staff_pin');
  },
  staffHasPin: () => Boolean(staffPin),
  staffOverview: () => staffRequest('/api/staff/overview'),
  staffUploadTimetable: (csv, replace) =>
    staffRequest('/api/staff/timetable/upload', { method: 'POST', body: JSON.stringify({ csv, replace }) }),
  staffDeleteSlot: (id) => staffRequest(`/api/staff/timetable/${id}`, { method: 'DELETE' }),
  staffAddAssignment: (payload) =>
    staffRequest('/api/staff/assignments', { method: 'POST', body: JSON.stringify(payload) }),
  staffSaveMarks: (payload) => staffRequest('/api/staff/marks', { method: 'POST', body: JSON.stringify(payload) }),
  runReminders: () => request('/api/reminders/run', { method: 'POST' }),

  getWorkspace: () => request('/api/workspace'),
  updateProfile: (payload) => request('/api/profile', { method: 'PUT', body: JSON.stringify(payload) }),
  addCourse: (payload) => request('/api/courses', { method: 'POST', body: JSON.stringify(payload) }),
  markAttendance: (id, attended) =>
    request(`/api/courses/${id}/attendance`, { method: 'POST', body: JSON.stringify({ attended }) }),
  deleteCourse: (id) => request(`/api/courses/${id}`, { method: 'DELETE' }),
  addAssignment: (payload) => request('/api/assignments', { method: 'POST', body: JSON.stringify(payload) }),
  updateAssignment: (id, payload) =>
    request(`/api/assignments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteAssignment: (id) => request(`/api/assignments/${id}`, { method: 'DELETE' }),
  addTimetableSlot: (payload) => request('/api/timetable', { method: 'POST', body: JSON.stringify(payload) }),
  deleteTimetableSlot: (id) => request(`/api/timetable/${id}`, { method: 'DELETE' }),
  addEvent: (payload) => request('/api/events', { method: 'POST', body: JSON.stringify(payload) }),
  updateEvent: (id, payload) => request(`/api/events/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteEvent: (id) => request(`/api/events/${id}`, { method: 'DELETE' }),
  addNote: (payload) => request('/api/notes', { method: 'POST', body: JSON.stringify(payload) }),
  deleteNote: (id) => request(`/api/notes/${id}`, { method: 'DELETE' }),
  sendAIChat: (message, channel = 'web') =>
    request('/api/ai/chat', { method: 'POST', body: JSON.stringify({ message, channel }) }),
  simulateWhatsApp: (message, phone) =>
    request('/api/whatsapp/simulate', { method: 'POST', body: JSON.stringify({ message, phone }) }),
  updateSettings: (payload) => request('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  resetDemo: () => request('/api/reset-demo', { method: 'POST' }),
};
