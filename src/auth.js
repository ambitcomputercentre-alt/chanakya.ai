const KEY = 'chanakya_token';
export const getToken = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const setToken = (t) => { try { localStorage.setItem(KEY, t); } catch { /* storage blocked */ } };
export const clearToken = () => { try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } };
