import { currentUser, logout, onApiEvent } from './api.js';
import { linkLabels } from './ui.js';
import { openAuth } from './auth.js';
import { renderAdmin } from './pages/admin.js';
import { renderHome } from './pages/home.js';
import { renderAuthorities, renderSources } from './pages/reference.js';
import { renderVillage } from './pages/village.js';
import { renderVillages } from './pages/villages.js';
import { add, badge, clear, h, toast } from './ui.js';

const view = document.getElementById('view');

// ---------- routing ----------
const routes = [
  [/^#?\/?$/, 'home', () => renderHome(view)],
  [/^#\/villages\/?$/, 'villages', () => renderVillages(view)],
  [/^#\/villages\/([0-9a-f-]{36})(?:\/([a-z-]+))?$/i, 'villages', (m) => renderVillage(view, m[1], m[2] || 'identity')],
  [/^#\/sources$/, 'sources', () => renderSources(view)],
  [/^#\/authorities$/, 'authorities', () => renderAuthorities(view)],
  [/^#\/admin(?:\/([a-z-]+))?$/, 'admin', (m) => renderAdmin(view, m[1] || 'users')],
];

const route = () => {
  const hash = window.location.hash || '#/';
  const match = routes.find(([pattern]) => pattern.test(hash));
  document.querySelectorAll('#mainnav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === match?.[1]));
  clear(view);
  if (!match) {
    add(view, h('div', { class: 'card' }, h('h1', {}, 'Page not found'), h('a', { href: '#/' }, 'Back to start')));
    return;
  }
  match[2](hash.match(match[0]));
  view.focus({ preventScroll: true });
};

window.addEventListener('hashchange', route);

// ---------- account ----------
const account = document.getElementById('account');

const renderAccount = () => {
  const user = currentUser();
  clear(account);
  document.querySelectorAll('[data-role]').forEach((el) => {
    el.hidden = user?.role !== el.dataset.role;
  });
  if (user) {
    add(account, 
      h('span', { class: 'muted', title: user.id }, user.email),
      badge(user.role, user.role),
      h('button', { class: 'btn btn--sm', onclick: () => { logout(); toast('Signed out.'); } }, 'Sign out'),
    );
  } else {
    add(account, h('button', { class: 'btn btn--primary btn--sm', onclick: () => openAuth('login') }, 'Sign in'));
  }
};

// ---------- last API request panel ----------
const panel = {
  toggle: document.getElementById('apipanel-toggle'),
  body: document.getElementById('apipanel-body'),
  summary: document.getElementById('apipanel-summary'),
  dot: document.getElementById('apipanel-dot'),
};
panel.toggle.addEventListener('click', () => {
  const open = panel.body.hidden;
  panel.body.hidden = !open;
  panel.toggle.setAttribute('aria-expanded', String(open));
  panel.toggle.querySelector('.apipanel__hint').textContent = open ? 'Hide response' : 'Show response';
});

// The panel is visible on screen (demos, screenshots), so credentials are masked in
// what it displays: passwords in request bodies and access tokens in responses.
// The actual requests are not changed.
const SECRET_KEY = /pass(word|wd)|token|secret|authorization/i;
const redact = (value) => {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, SECRET_KEY.test(key) ? '••••••••' : redact(inner)]),
    );
  }
  return value;
};

onApiEvent((event) => {
  if (event.type === 'session') {
    renderAccount();
    route();
  }
  if (event.type === 'expired') toast('Your session expired (tokens last 15 minutes). Please sign in again.', 'error');
  if (event.type !== 'request') return;
  const level = event.status >= 500 || event.status === 0 ? 'error' : event.status >= 400 ? 'warn' : 'ok';
  panel.dot.className = `dot dot--${level}`;
  panel.summary.textContent = `${event.method} ${event.url} → ${event.status || 'network error'} · ${Math.round(event.ms)} ms`;
  const lines = [`${event.method} ${event.url}`];
  if (event.requestId) lines.push(`X-Request-Id: ${event.requestId}`);
  if (event.body !== undefined) lines.push('', 'Request body:', JSON.stringify(redact(event.body), null, 2));
  lines.push('', `Response ${event.status}:`, typeof event.payload === 'string' ? event.payload : JSON.stringify(redact(event.payload), null, 2));
  panel.body.textContent = lines.join('\n');
});

renderAccount();
route();

new MutationObserver(() => linkLabels()).observe(document.body, { childList: true, subtree: true });
