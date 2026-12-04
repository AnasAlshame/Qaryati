import { api, getGovernorates } from '../api.js';
import { editorHint } from '../auth.js';
import { crudCard } from '../crud.js';
import { add, auto, badge, debounce, fmtDate, h, humanize } from '../ui.js';

const AUTHORITY_TYPES = ['MUNICIPALITY', 'VILLAGE_COUNCIL', 'LOCAL_COUNCIL', 'JOINT_SERVICES_COUNCIL', 'PROJECTS_COMMITTEE'];

const searchBox = (placeholder, onSearch) =>
  h(
    'div',
    { class: 'filters' },
    h('div', { class: 'field' }, h('label', {}, 'Search'), h('input', { type: 'search', dir: 'auto', placeholder, oninput: debounce((e) => onSearch(e.target.value.trim())) })),
  );

export const renderSources = (view) => {
  let search = '';
  const card = crudCard({
    title: 'Sources',
    subtitle: 'Shared references cited by population records (provenance). History, heritage and landmarks also carry their own inline citations.',
    itemLabel: 'source',
    load: async ({ page }) => {
      const r = await api.get('/sources', { page, limit: 20, search });
      return { rows: r.data, pagination: r.pagination };
    },
    columns: [
      { label: 'Title', render: (s) => auto(s.title) },
      { label: 'Reference', render: (s) => auto(s.reference ?? '—') },
      { label: 'Link', render: (s) => (s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, 'open') : '—') },
      { label: 'Added', render: (s) => fmtDate(s.createdAt) },
    ],
    fields: () => [
      { name: 'title', label: 'Title', required: true, wide: true },
      { name: 'url', label: 'URL', placeholder: 'https://…', hint: 'Give a URL, a reference, or both (at least one is required).' },
      { name: 'reference', label: 'Reference', placeholder: 'Edition, page, table…' },
    ],
    create: (body) => api.post('/sources', body),
  });
  add(view, 
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Sources'), h('p', { class: 'muted' }, 'Where the data comes from.'))),
    editorHint('add sources') ?? '',
    searchBox('Title or reference', (value) => {
      search = value;
      card.reload();
    }),
    card,
  );
};

export const renderAuthorities = async (view) => {
  const governorates = await getGovernorates().catch(() => []);
  const govOptions = governorates.map((g) => ({ value: g.id, label: `${g.nameEn} — ${g.nameAr}` }));
  const govName = (id) => governorates.find((g) => g.id === id)?.nameEn ?? '—';
  let search = '';
  const card = crudCard({
    title: 'Local authorities',
    subtitle: 'Municipalities and councils that villages can be affiliated with. Each belongs to one governorate.',
    itemLabel: 'local authority',
    filters: [{ name: 'governorateId', label: 'Governorate', options: governorates.map((g) => ({ value: g.id, label: g.nameEn })) }],
    load: async ({ page, filters }) => {
      const r = await api.get('/local-authorities', { page, limit: 20, search, ...filters });
      return { rows: r.data, pagination: r.pagination };
    },
    columns: [
      { label: 'Arabic name', render: (a) => auto(a.nameAr) },
      { label: 'English name', render: (a) => a.nameEn ?? '—' },
      { label: 'Type', render: (a) => badge(humanize(a.authorityType)) },
      { label: 'Governorate', render: (a) => a.governorate?.nameEn ?? govName(a.governorateId) },
    ],
    fields: (row) => [
      { name: 'nameAr', label: 'Arabic name', required: true, hint: 'Must contain Arabic letters' },
      { name: 'nameEn', label: 'English name', nullable: true },
      { name: 'authorityType', label: 'Type', type: 'select', required: true, options: AUTHORITY_TYPES },
      // The governorate is fixed after creation (the PATCH schema does not accept it).
      row ? null : { name: 'governorateId', label: 'Governorate', type: 'select', required: true, options: govOptions },
    ].filter(Boolean),
    create: (body) => api.post('/local-authorities', body),
    update: (row, body) => api.patch(`/local-authorities/${row.id}`, body),
    remove: (row) => api.del(`/local-authorities/${row.id}`),
  });
  add(view, 
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Local authorities'), h('p', { class: 'muted' }, 'Administrative affiliation for villages.'))),
    editorHint('manage local authorities') ?? '',
    searchBox('Name', (value) => {
      search = value;
      card.reload();
    }),
    card,
  );
};
