import { api, currentUser } from '../api.js';
import { openAuth } from '../auth.js';
import { add, badge, fill, h } from '../ui.js';

const requirement = (title, items, link, linkLabel) =>
  h(
    'article',
    { class: 'card req' },
    h('h3', {}, title),
    h('ul', {}, items.map((item) => h('li', {}, item))),
    link ? h('a', { class: 'btn btn--sm', href: link }, linkLabel) : null,
  );

export const renderHome = async (view) => {
  const user = currentUser();
  const status = h('div', { class: 'btn-row' }, badge('checking API…'));
  const reqGrid = h('div', { class: 'grid grid--3' });

  add(view, 
    h(
      'section',
      { class: 'hero' },
      h('h1', {}, 'Qaryati — Palestinian Villages Knowledge Platform'),
      h('p', {}, 'A simple console for testing the Qaryati REST API (', h('code', {}, '/api/v1'), '). Every screen calls the real backend; the bar at the bottom shows the last request and its JSON response.'),
      status,
      h(
        'ol',
        { class: 'steps' },
        h(
          'li',
          {},
          h('div', {}, h('strong', {}, 'Sign in. '), user ? `You are signed in as ${user.email} (${user.role}).` : 'Reading is public; creating and editing needs an EDITOR or ADMIN account. ', !user ? h('button', { class: 'btn btn--sm', onclick: () => openAuth('login') }, 'Sign in') : null),
        ),
        h('li', {}, h('div', {}, h('strong', {}, 'Open a village. '), 'Search, filter, sort and page through villages, then open one to see every module in tabs.')),
        h('li', {}, h('div', {}, h('strong', {}, 'Add demo data (optional). '), 'On a village page, EDITORs can click “Add demo data” to fill each module through the API. Demo values are clearly labelled as illustrative.')),
        h('li', {}, h('div', {}, h('strong', {}, 'Check governance. '), 'As ADMIN, open Admin → Audit log to see who changed what and when, and Admin → Users to promote a VIEWER to EDITOR.')),
      ),
    ),
    h('h2', {}, 'Course requirements and where to test them'),
    reqGrid,
  );

  try {
    const [health, villages] = await Promise.all([api.get('/health'), api.get('/villages', { limit: 1, sort: 'name' })]);
    fill(status, 
      badge(`API ${health.data.status}`, 'ok'),
      badge(`database ${health.data.database}`, health.data.database === 'connected' ? 'ok' : 'danger'),
      badge(`${villages.pagination.totalItems} villages`),
      h('a', { class: 'btn btn--sm', href: '/api/v1/openapi.json', target: '_blank', rel: 'noopener' }, 'OpenAPI 3.1 (JSON)'),
    );
    const v = villages.data[0];
    const at = (tab) => (v ? `#/villages/${v.id}/${tab}` : '#/villages');
    add(reqGrid, 
      requirement('1 · Identity, names & administration', ['Current Arabic/English name and name origin', 'Alternative, historical, transliterated names', 'Governorate and local authority', 'Search, filter, sort, pagination'], '#/villages', 'Open villages'),
      requirement('2 · Geography & location', ['Coordinates, description, elevation, area', 'Nearby villages and cities with distance'], at('geography'), 'Open geography'),
      requirement('External API integration', ['Geocoding suggestions from OpenStreetMap Nominatim', 'Timeouts, retries, rate limit and caching in the backend', 'EDITOR picks and saves a verified result'], at('geography'), 'Try “Find coordinates”'),
      requirement('3 · Population records', ['Population as yearly records, not one number', 'Every record cites a source', 'History table and chart'], at('population'), 'Open population'),
      requirement('4 · History, heritage & landmarks', ['Historical overview with revisions (409 on conflict)', 'Dated timeline with partial and disputed dates', 'Cultural heritage vs. physical landmarks'], at('history'), 'Open history'),
      requirement('5 · Agriculture, economy & community', ['Agricultural products', 'Economic activities by sector', 'Public facilities by category'], at('economy'), 'Open economy'),
      requirement('Data quality & provenance', ['Sources referenced by population and history', 'Audit log: who changed what and when', 'Permission matrix: who may create, edit, delete'], user?.role === 'ADMIN' ? '#/admin/audit' : '#/sources', user?.role === 'ADMIN' ? 'Open audit log' : 'Open sources'),
      requirement('Authentication & authorization', ['JWT login (15-minute tokens)', 'Roles: VIEWER, EDITOR, ADMIN', 'Try a write as VIEWER → 403'], null),
      requirement('REST API design', ['Versioned /api/v1 resources', 'Consistent { success, data | error } format', 'Validation errors list each invalid field'], '/api/v1/openapi.json', 'View OpenAPI'),
    );
    if (!user) {
      reqGrid.children[7].append(h('button', { class: 'btn btn--sm', onclick: () => openAuth('login') }, 'Sign in'));
    }
  } catch (error) {
    fill(status, badge(`API unreachable: ${error.message}`, 'danger'));
  }
};
