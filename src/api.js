import { getToken, clearToken } from './auth';

async function request(url, options = {}) {
  const token = getToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.startsWith('/api/auth/login') && !url.startsWith('/api/auth/signup')) {
    clearToken();
    window.location.hash = '#/login';
  }
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.field = data.field || null;
    throw err;
  }
  return data;
}

const json = (method, body) => ({ method, body: JSON.stringify(body ?? {}) });

export const api = {
  // accounts
  signup: (payload) => request('/api/auth/signup', json('POST', payload)),
  login: (payload) => request('/api/auth/login', json('POST', payload)),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/auth/me'),
  colleges: (q = '') => request(`/api/colleges?q=${encodeURIComponent(q)}`),
  guide: (question) => request('/api/guide', json('POST', { question })),
  // student workspace
  getWorkspace: () => request('/api/workspace'),
  updateProfile: (payload) => request('/api/profile', json('PUT', payload)),
  loadSampleData: () => request('/api/sample-data', { method: 'POST' }),
  addCourse: (payload) => request('/api/courses', json('POST', payload)),
  markAttendance: (id, attended) => request(`/api/courses/${id}/attendance`, json('POST', { attended })),
  deleteCourse: (id) => request(`/api/courses/${id}`, { method: 'DELETE' }),
  addAssignment: (payload) => request('/api/assignments', json('POST', payload)),
  updateAssignment: (id, payload) => request(`/api/assignments/${id}`, json('PATCH', payload)),
  deleteAssignment: (id) => request(`/api/assignments/${id}`, { method: 'DELETE' }),
  addTimetableSlot: (payload) => request('/api/timetable', json('POST', payload)),
  deleteTimetableSlot: (id) => request(`/api/timetable/${id}`, { method: 'DELETE' }),
  addEvent: (payload) => request('/api/events', json('POST', payload)),
  updateEvent: (id, payload) => request(`/api/events/${id}`, json('PATCH', payload)),
  deleteEvent: (id) => request(`/api/events/${id}`, { method: 'DELETE' }),
  addNote: (payload) => request('/api/notes', json('POST', payload)),
  deleteNote: (id) => request(`/api/notes/${id}`, { method: 'DELETE' }),
  sendAIChat: (message) => request('/api/ai/chat', json('POST', { message })),
  simulateWhatsApp: (message) => request('/api/whatsapp/simulate', json('POST', { message })),
  // staff
  staffOverview: () => request('/api/staff/overview'),
};
