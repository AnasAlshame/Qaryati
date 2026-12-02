// Thin client for the Qaryati REST API (same origin; nginx proxies /api to the backend).
const BASE = '/api/v1';
const SESSION_KEY = 'qaryati.session';

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const listeners = new Set();
export const onApiEvent = (fn) => listeners.add(fn);
const emit = (event) => listeners.forEach((fn) => fn(event));

// Session lives in sessionStorage only (cleared when the tab closes). The access
// token expires after 15 minutes on the server; we keep the expiry to warn early.
const readSession = () => {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    const session = raw ? JSON.parse(raw) : null;
    if (session && session.expiresAt > Date.now()) return session;
  } catch {
    /* storage unavailable */
  }
  return null;
};

let session = readSession();

export const getSession = () => (session && session.expiresAt > Date.now() ? session : null);
export const currentUser = () => getSession()?.user ?? null;
export const hasRole = (...roles) => roles.includes(currentUser()?.role);
export const canEdit = () => hasRole('ADMIN', 'EDITOR');
export const isAdmin = () => hasRole('ADMIN');

const saveSession = (value) => {
  session = value;
  try {
    if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable: session stays in memory */
  }
  emit({ type: 'session', user: value?.user ?? null });
};

const buildUrl = (path, query) => {
  const url = new URL(BASE + path, window.location.origin);
  Object.entries(query || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  });
  return url.pathname + url.search;
};

export const request = async (method, path, { body, query } = {}) => {
  const url = buildUrl(path, query);
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getSession()?.token;
  if (token) headers.Authorization = `Bearer ${token}`;

  const started = performance.now();
  let response;
  let payload = null;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    payload = text ? JSON.parse(text) : null;
  } catch (error) {
    emit({ type: 'request', method, url, status: 0, ms: performance.now() - started, body, payload: String(error) });
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the API. Is the backend running?');
  }

  emit({
    type: 'request',
    method,
    url,
    status: response.status,
    ms: performance.now() - started,
    body,
    payload,
    requestId: response.headers.get('x-request-id'),
  });

  if (response.status === 204) return { data: null };
  if (!response.ok || payload?.success === false) {
    const error = payload?.error ?? {};
    if (response.status === 401 && token) {
      saveSession(null);
      emit({ type: 'expired' });
    }
    throw new ApiError(
      response.status,
      error.code ?? 'HTTP_' + response.status,
      error.message ?? response.statusText,
      error.details,
    );
  }
  return payload ?? { data: null };
};

export const api = {
  get: (path, query) => request('GET', path, { query }),
  post: (path, body) => request('POST', path, { body }),
  put: (path, body) => request('PUT', path, { body }),
  patch: (path, body) => request('PATCH', path, { body }),
  del: (path) => request('DELETE', path),
};

export const login = async (email, password) => {
  const result = await api.post('/auth/login', { email, password });
  const { accessToken, expiresIn, user } = result.data;
  saveSession({ token: accessToken, user, expiresAt: Date.now() + (expiresIn - 5) * 1000 });
  return user;
};

export const register = (email, password) => api.post('/auth/register', { email, password });

export const logout = () => saveSession(null);

// Reference data cached for the page lifetime.
let governorates;
export const getGovernorates = async () => {
  governorates ??= (await api.get('/governorates')).data;
  return governorates;
};
