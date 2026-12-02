import { api, currentUser, isAdmin } from '../api.js';
import { openAuth } from '../auth.js';
import { crudCard } from '../crud.js';
import { add, badge, fmtDate, h, selectInput } from '../ui.js';
import { auditCard } from './village.js';

const ROLES = ['ADMIN', 'EDITOR', 'VIEWER'];

const users = () =>
  crudCard({
    title: 'Users',
    subtitle: 'Registration always creates VIEWER. Promote to EDITOR to allow content changes. You cannot change your own role or status.',
    itemLabel: 'user',
    filters: [
      { name: 'role', label: 'Role', options: ROLES.map((r) => ({ value: r, label: r })) },
      { name: 'isActive', label: 'Status', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Deactivated' }] },
    ],
    load: async ({ page, filters }) => {
      const r = await api.get('/users', { page, limit: 20, ...filters });
      return { rows: r.data, pagination: r.pagination };
    },
    columns: [
      { label: 'Email', render: (u) => h('span', {}, u.email, u.id === currentUser()?.id ? h('small', {}, ' (you)') : null) },
      { label: 'Role', render: (u) => badge(u.role, u.role) },
      { label: 'Status', render: (u) => badge(u.isActive ? 'Active' : 'Deactivated', u.isActive ? 'ok' : 'danger') },
      { label: 'Registered', render: (u) => fmtDate(u.createdAt) },
    ],
    canWrite: isAdmin,
    fields: () => [
      { name: 'role', label: 'Role', type: 'select', required: true, options: ROLES.map((r) => ({ value: r, label: r })) },
      { name: 'isActive', label: 'Account is active', type: 'checkbox' },
    ],
    update: (row, body) => api.patch(`/users/${row.id}`, body),
  });

const audit = () => {
  const filters = { action: '', entityType: '' };
  const filterBar = h(
    'div',
    { class: 'filters' },
    h('div', { class: 'field' }, h('label', {}, 'Action'), selectInput(['', 'CREATE', 'UPDATE', 'DELETE'].map((v) => ({ value: v, label: v || 'All' })), '', { onchange: (e) => { filters.action = e.target.value; card.reload(); } })),
    h('div', { class: 'field' }, h('label', {}, 'Entity type'), h('input', { placeholder: 'e.g. Village, PopulationRecord, Landmark', onchange: (e) => { filters.entityType = e.target.value.trim(); card.reload(); } })),
  );
  const card = auditCard({
    title: 'Audit log',
    subtitle: 'Who changed what and when, across all modules. Read-only.',
    getFilters: () => filters,
    filterBar,
  });
  return card;
};

export const renderAdmin = (view, tab) => {
  if (!isAdmin()) {
    add(view, 
      h(
        'section',
        { class: 'card' },
        h('h1', {}, 'Admin'),
        h('p', {}, currentUser() ? 'This area needs the ADMIN role. The API answers 403 FORBIDDEN to other roles.' : 'Sign in as ADMIN to manage users and read the audit log.'),
        currentUser() ? null : h('button', { class: 'btn btn--primary', onclick: () => openAuth('login') }, 'Sign in'),
      ),
    );
    return;
  }
  add(view, 
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Admin'), h('p', { class: 'muted' }, 'User management and the system-wide audit trail.'))),
    h(
      'nav',
      { class: 'tabs' },
      h('a', { href: '#/admin/users', class: tab === 'users' ? 'active' : undefined }, 'Users'),
      h('a', { href: '#/admin/audit', class: tab === 'audit' ? 'active' : undefined }, 'Audit log'),
    ),
    tab === 'audit' ? audit() : users(),
  );
};
