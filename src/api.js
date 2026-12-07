async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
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
