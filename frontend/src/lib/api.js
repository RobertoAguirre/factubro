import { API_URL } from '$app/env/public';

const API = API_URL || 'http://localhost:3001';

export function getToken() {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem('factubro_token');
}

export function setSession(token, user) {
  localStorage.setItem('factubro_token', token);
  localStorage.setItem('factubro_user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('factubro_token');
  localStorage.removeItem('factubro_user');
}

export function currentUser() {
  if (typeof localStorage === 'undefined') return null;
  const raw = localStorage.getItem('factubro_user');
  return raw ? JSON.parse(raw) : null;
}

export async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!(options.body instanceof FormData) && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Error de red');
  return data;
}

export async function apiImage(path) {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('No se pudo cargar la captura');
  return URL.createObjectURL(await res.blob());
}

export { API };
