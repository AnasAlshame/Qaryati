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

const villageCard = (v) =>
  h(
    'a',
    { class: 'vcard', href: `#/villages/${v.id}` },
    h('span', { class: 'vcard__ar', dir: 'auto' }, v.currentNameAr),
    h('span', { class: 'vcard__en' }, v.currentNameEn ?? ''),
    h('span', { class: 'vcard__meta' }, badge(v.governorate?.nameEn ?? '—')),
  );

export const renderHome = async (view) => {
  const user = currentUser();
  const stats = h('div', { class: 'hero__stats' }, badge('Checking the service…'));
  const featured = h('div', { class: 'vcards' });
  const reqGrid = h('div', { class: 'grid grid--3' });

  const search = h('input', { type: 'search', placeholder: 'Search a village, e.g. سبسطية or Battir', 'aria-label': 'Search villages', dir: 'auto' });
  const form = h(
    'form',
    {
      class: 'hero__search',
      onsubmit: (event) => {
        event.preventDefault();
        sessionStorage.setItem('qaryati.search', search.value.trim());
        window.location.hash = '#/villages';
      },
    },
    search,
    h('button', { class: 'btn btn--primary', type: 'submit' }, 'Search'),
  );

  add(
    view,
    h(
      'section',
      { class: 'hero' },
      h('h1', {}, 'Qaryati · قريتي'),
      h('p', { class: 'hero__lead' }, 'A knowledge base for Palestinian villages: names, location, population, history, heritage, farming, economy and public facilities, with a source for every record.'),
      form,
      stats,
    ),
    h('div', { class: 'page-head' }, h('div', {}, h('h2', {}, 'Villages'), h('p', {}, 'Open a village to see everything recorded about it.')), h('a', { class: 'btn', href: '#/villages' }, 'See all villages')),
    featured,
    h('h2', { class: 'section-title' }, 'What you can check'),
    h(
      'p',
      { class: 'section-sub' },
      'Each card links to the matching screen. Reading is public; adding or editing needs an EDITOR or ADMIN account. ',
      user ? `You are signed in as ${user.email} (${user.role}).` : h('button', { class: 'btn btn--ghost btn--sm', onclick: () => openAuth('login') }, 'Sign in'),
    ),
    reqGrid,
  );

  try {
    const [health, villages] = await Promise.all([api.get('/health'), api.get('/villages', { limit: 8, sort: 'name' })]);
    fill(
      stats,
      badge(`${villages.pagination.totalItems} villages`, 'ok'),
      badge(`Service ${health.data.status}`, health.data.status === 'ok' ? 'ok' : 'danger'),
      badge(`Database ${health.data.database}`, health.data.database === 'connected' ? 'ok' : 'danger'),
      h('a', { class: 'btn btn--ghost btn--sm', href: '/api/v1/openapi.json', target: '_blank', rel: 'noopener' }, 'API reference (OpenAPI)'),
    );
    fill(featured, villages.data.map(villageCard));
    const v = villages.data[0];
    const at = (tab) => (v ? `#/villages/${v.id}/${tab}` : '#/villages');
    add(
      reqGrid,
      requirement('Names and administration', ['Current Arabic and English name, name origin', 'Alternative, historical and transliterated names', 'Governorate and local authority', 'Search, filter, sort and pages'], '#/villages', 'Open villages'),
      requirement('Geography and location', ['Coordinates, description, elevation, area', 'Nearby villages and cities with distance'], at('geography'), 'Open geography'),
      requirement('Find coordinates', ['Suggestions from OpenStreetMap (Nominatim)', 'An editor picks a result and saves it'], at('geography'), 'Try it'),
      requirement('Population', ['Yearly records, each with a source', 'Table and chart'], at('population'), 'Open population'),
      requirement('History, heritage and landmarks', ['Overview with revisions', 'Dated timeline, including disputed dates', 'Heritage items and landmarks'], at('history'), 'Open history'),
      requirement('Agriculture, economy and facilities', ['Agricultural products', 'Economic activities by sector', 'Public facilities by category'], at('economy'), 'Open economy'),
      requirement('Sources and audit', ['Sources used by population and history', 'Audit log of who changed what and when'], user?.role === 'ADMIN' ? '#/admin/audit' : '#/sources', user?.role === 'ADMIN' ? 'Open audit log' : 'Open sources'),
      requirement('Accounts and roles', ['VIEWER reads, EDITOR edits, ADMIN manages users', 'Sessions last 15 minutes'], user ? null : '#/', user ? '' : ''),
      requirement('API', ['Versioned /api/v1 resources', 'Consistent success and error format', 'Validation errors list each field'], '/api/v1/openapi.json', 'View OpenAPI'),
    );
    if (!user) reqGrid.children[7].append(h('button', { class: 'btn btn--sm', onclick: () => openAuth('login') }, 'Sign in'));
  } catch (error) {
    fill(stats, badge(`Service unreachable: ${error.message}`, 'danger'));
  }
};
