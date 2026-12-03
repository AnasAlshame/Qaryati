import { api, canEdit, isAdmin } from '../api.js';
import { editorHint } from '../auth.js';
import { crudCard } from '../crud.js';
import { addDemoData } from '../demo.js';
import {
  add,
  auto,
  badge,
  clear,
  confirmDialog,
  errorBlock,
  fmtDate,
  fmtNumber,
  formModal,
  h,
  humanize,
  openModal,
  pager,
  sourcesEditor,
  sourcesList,
  spinner,
  svg,
  table,
  toast,
  toastError,
  fill,
} from '../ui.js';
import { villageFields } from './villages.js';

const TABS = [
  ['identity', 'Identity & names'],
  ['geography', 'Geography'],
  ['population', 'Population'],
  ['history', 'History'],
  ['heritage', 'Heritage & landmarks'],
  ['economy', 'Economy & facilities'],
  ['audit', 'Change log'],
];

const NAME_TYPES = ['ALTERNATIVE', 'HISTORICAL', 'TRANSLITERATION', 'FORMER'];
const HERITAGE = ['CRAFT', 'FOOD', 'AGRICULTURAL_PRACTICE', 'CUSTOM', 'FOLKLORE', 'MUSIC_DANCE', 'DRESS', 'OTHER'];
const LANDMARKS = ['ARCHAEOLOGICAL_SITE', 'TRADITIONAL_BUILDING', 'SPRING', 'RELIGIOUS_SITE', 'VIEWPOINT', 'OTHER'];
const SECTORS = ['AGRICULTURE', 'CRAFTS', 'INDUSTRY', 'TRADE', 'TOURISM', 'SERVICES', 'OTHER'];
const FACILITIES = ['EDUCATION', 'HEALTHCARE', 'RELIGIOUS', 'GOVERNMENT', 'COMMUNITY', 'CULTURAL', 'SPORTS', 'TRANSPORT', 'UTILITIES', 'OTHER'];

export const renderVillage = async (view, id, tab) => {
  add(view, spinner());
  let village;
  try {
    village = (await api.get(`/villages/${id}`)).data;
  } catch (error) {
    fill(view, h('a', { href: '#/villages' }, '← All villages'), errorBlock(error));
    return;
  }
  const active = TABS.some(([key]) => key === tab) ? tab : 'identity';
  const content = h('div');

  fill(view, 
    h('a', { href: '#/villages', class: 'muted' }, '← All villages'),
    h(
      'section',
      { class: 'card' },
      h(
        'div',
        { class: 'village-head' },
        h(
          'div',
          {},
          h('div', { class: 'ar-name', dir: 'rtl' }, village.currentNameAr),
          h('div', { class: 'muted' }, village.currentNameEn ?? 'No English name'),
          h(
            'div',
            { class: 'btn-row' },
            badge(village.governorate ? `${village.governorate.nameEn} · ${village.governorate.nameAr}` : 'No governorate'),
            village.localAuthority ? badge(`${village.localAuthority.nameAr} · ${humanize(village.localAuthority.authorityType)}`) : badge('No local authority'),
          ),
        ),
        canEdit()
          ? h(
              'div',
              { class: 'btn-row' },
              h(
                'button',
                {
                  class: 'btn',
                  onclick: async () => {
                    const done = await addDemoData(village);
                    if (done) renderVillageAgain(view, id, active);
                  },
                },
                'Add demo data',
              ),
            )
          : null,
      ),
    ),
    h(
      'nav',
      { class: 'tabs', 'aria-label': 'Village sections' },
      TABS.filter(([key]) => key !== 'audit' || isAdmin()).map(([key, label]) =>
        h('a', { href: `#/villages/${id}/${key}`, class: key === active ? 'active' : undefined }, label),
      ),
    ),
    content,
  );

  // On narrow screens the tab bar scrolls; keep the selected tab visible.
  view.querySelector('.tabs a.active')?.scrollIntoView({ block: 'nearest', inline: 'center' });

  const hint = editorHint('change this village');
  if (hint && active !== 'audit') add(content, hint);
  const renderers = { identity, geography, population, history, heritage, economy, audit };
  await renderers[active](content, village, () => renderVillageAgain(view, id, active));
};

const renderVillageAgain = (view, id, tab) => {
  clear(view);
  renderVillage(view, id, tab);
};

// ---------- Identity & names ----------
const identity = async (root, village, refresh) => {
  add(root, 
    h(
      'section',
      { class: 'card' },
      h(
        'div',
        { class: 'card__head' },
        h('h2', {}, 'Identity'),
        h(
          'div',
          { class: 'btn-row' },
          canEdit()
            ? h(
                'button',
                {
                  class: 'btn',
                  onclick: async () => {
                    const saved = await formModal({
                      title: 'Edit village',
                      mode: 'update',
                      fields: await villageFields(),
                      initial: { ...village, governorateId: village.governorate?.id, localAuthorityId: village.localAuthority?.id },
                      onSubmit: async (body) => (await api.patch(`/villages/${village.id}`, body)).data,
                    });
                    if (saved) {
                      toast('Village updated.');
                      refresh();
                    }
                  },
                },
                'Edit',
              )
            : null,
          isAdmin()
            ? h(
                'button',
                {
                  class: 'btn btn--danger',
                  onclick: async () => {
                    const ok = await confirmDialog(
                      'Delete the whole village?',
                      'This is ADMIN-only because it cascades to names, geography, population, history, heritage, landmarks, economy and facilities.',
                    );
                    if (!ok) return;
                    try {
                      await api.del(`/villages/${village.id}`);
                      toast('Village deleted.');
                      window.location.hash = '#/villages';
                    } catch (error) {
                      toastError(error);
                    }
                  },
                },
                'Delete village',
              )
            : null,
        ),
      ),
      h(
        'dl',
        { class: 'kv' },
        h('dt', {}, 'Arabic name'), h('dd', {}, auto(village.currentNameAr)),
        h('dt', {}, 'English name'), h('dd', {}, village.currentNameEn ?? '—'),
        h('dt', {}, 'Governorate'), h('dd', {}, village.governorate ? `${village.governorate.nameEn} (${village.governorate.nameAr})` : '—'),
        h('dt', {}, 'Local authority'), h('dd', {}, village.localAuthority ? auto(`${village.localAuthority.nameAr} — ${humanize(village.localAuthority.authorityType)}`) : '—'),
        h('dt', {}, 'Name origin'), h('dd', {}, auto(village.nameOrigin ?? 'Not documented')),
        h('dt', {}, 'Last updated'), h('dd', {}, fmtDate(village.updatedAt)),
      ),
    ),
    crudCard({
      title: 'Other names',
      subtitle: 'Alternative spellings, historical and former names, transliterations. The current names are edited above.',
      itemLabel: 'name',
      load: async () => ({ rows: (await api.get(`/villages/${village.id}/names`)).data }),
      columns: [
        { label: 'Name', render: (n) => auto(n.name) },
        { label: 'Type', render: (n) => badge(humanize(n.type)) },
        { label: 'Language', key: 'language' },
      ],
      fields: () => [
        { name: 'name', label: 'Name', required: true },
        { name: 'type', label: 'Type', type: 'select', required: true, options: NAME_TYPES },
        { name: 'language', label: 'Language code', required: true, placeholder: 'ar, en, he…', hint: 'ISO code such as ar or en' },
      ],
      create: (body) => api.post(`/villages/${village.id}/names`, body),
      update: (row, body) => api.patch(`/villages/${village.id}/names/${row.id}`, body),
      remove: (row) => api.del(`/villages/${village.id}/names/${row.id}`),
      onChange: refresh,
    }),
  );
};

// ---------- Geography + external API ----------
const geographyFields = [
  { name: 'latitude', label: 'Latitude', type: 'number', required: true, min: -90, max: 90 },
  { name: 'longitude', label: 'Longitude', type: 'number', required: true, min: -180, max: 180 },
  { name: 'elevationMeters', label: 'Elevation (m)', type: 'number', nullable: true },
  { name: 'areaKm2', label: 'Area (km²)', type: 'number', nullable: true },
  { name: 'locationDescription', label: 'Location description', type: 'textarea', nullable: true },
];

const geography = async (root, village) => {
  const geoCard = h('section', { class: 'card' }, spinner());
  add(root, geoCard);

  const editGeo = async (initial) => {
    const saved = await formModal({
      title: 'Save location',
      fields: geographyFields,
      initial,
      intro: 'PUT replaces the whole location record.',
      onSubmit: async (body) => (await api.put(`/geography/${village.id}`, body)).data,
    });
    if (saved) {
      toast('Location saved.');
      loadGeo();
    }
  };

  const findCoordinates = () => {
    const query = h('input', { value: village.currentNameEn ?? village.currentNameAr, dir: 'auto' });
    const results = h('div');
    const search = async () => {
      fill(results, spinner('Asking the external geocoder…'));
      try {
        const { data } = await api.get(`/geography/${village.id}/suggestions`, { q: query.value.trim(), limit: 5 });
        fill(results, 
          data.suggestions.length
            ? h(
                'ul',
                { class: 'list-plain' },
                data.suggestions.map((s) =>
                  h(
                    'li',
                    {},
                    h('div', { dir: 'auto' }, s.displayName),
                    h('small', {}, `${s.latitude}, ${s.longitude} · ${s.provider} · ${s.attribution}`),
                    h('div', {}, h('button', { class: 'btn btn--sm', onclick: () => { ref.close(); editGeo({ latitude: s.latitude, longitude: s.longitude, locationDescription: s.displayName }); } }, 'Use this result')),
                  ),
                ),
              )
            : h('p', { class: 'muted' }, 'No results. Try another spelling.'),
        );
      } catch (error) {
        fill(results, errorBlock(error));
      }
    };
    const ref = openModal({
      title: 'Find coordinates (external API)',
      body: h(
        'div',
        { class: 'stack' },
        h('p', { class: 'muted' }, 'The backend calls OpenStreetMap Nominatim with a timeout, retries, 1 request/second throttling and a cache. Nothing is saved until you choose a result.'),
        h('div', { class: 'filters' }, h('div', { class: 'field' }, h('label', {}, 'Search text'), query), h('button', { class: 'btn btn--primary', onclick: search }, 'Search')),
        results,
      ),
    });
    search();
  };

  const loadGeo = async () => {
    fill(geoCard, spinner());
    let geo = null;
    let error = null;
    try {
      geo = (await api.get(`/geography/${village.id}`)).data;
    } catch (e) {
      if (e.code !== 'GEOGRAPHY_NOT_FOUND') error = e;
    }
    fill(geoCard, 
      h(
        'div',
        { class: 'card__head' },
        h('h2', {}, 'Location'),
        canEdit()
          ? h(
              'div',
              { class: 'btn-row' },
              h('button', { class: 'btn', onclick: findCoordinates }, 'Find coordinates (external API)'),
              h('button', { class: 'btn btn--primary', onclick: () => editGeo(geo ?? {}) }, geo ? 'Edit location' : 'Set location'),
            )
          : null,
      ),
      error ? errorBlock(error) : null,
      geo
        ? h(
            'dl',
            { class: 'kv' },
            h('dt', {}, 'Coordinates'),
            h('dd', {}, `${geo.latitude}, ${geo.longitude} `, h('a', { href: `https://www.openstreetmap.org/?mlat=${geo.latitude}&mlon=${geo.longitude}#map=14/${geo.latitude}/${geo.longitude}`, target: '_blank', rel: 'noopener noreferrer' }, 'view on map')),
            h('dt', {}, 'Coordinates source'), h('dd', {}, badge(geo.coordinatesSource ?? '—')),
            h('dt', {}, 'Elevation'), h('dd', {}, geo.elevationMeters != null ? `${geo.elevationMeters} m` : '—'),
            h('dt', {}, 'Area'), h('dd', {}, geo.areaKm2 != null ? `${geo.areaKm2} km²` : '—'),
            h('dt', {}, 'Description'), h('dd', {}, auto(geo.locationDescription ?? '—')),
          )
        : !error
          ? h('p', { class: 'muted' }, 'No location recorded yet (the API answers 404 GEOGRAPHY_NOT_FOUND).')
          : null,
    );
  };

  const villages = (await api.get('/villages', { limit: 100 }).catch(() => ({ data: [] }))).data.filter((v) => v.id !== village.id);
  const villageName = (vid) => villages.find((v) => v.id === vid)?.currentNameAr ?? '';

  add(root, 
    crudCard({
      title: 'Nearby villages and cities',
      itemLabel: 'nearby place',
      load: async () => ({ rows: (await api.get(`/nearby-places/${village.id}`)).data }),
      columns: [
        { label: 'Name', render: (p) => auto(p.name) },
        { label: 'Type', render: (p) => badge(humanize(p.type)) },
        { label: 'Distance', render: (p) => (p.distanceKm != null ? `${p.distanceKm} km` : '—') },
        { label: 'Linked village', render: (p) => auto(villageName(p.relatedVillageId) || '—') },
      ],
      fields: () => [
        { name: 'name', label: 'Name', required: true },
        { name: 'type', label: 'Type', type: 'select', required: true, options: ['VILLAGE', 'CITY', 'OTHER'] },
        { name: 'distanceKm', label: 'Distance (km)', type: 'number', min: 0, nullable: true },
        { name: 'relatedVillageId', label: 'Linked village in Qaryati', type: 'select', nullable: true, emptyLabel: 'None', options: villages.map((v) => ({ value: v.id, label: v.currentNameAr })) },
      ],
      create: (body) => api.post(`/nearby-places/${village.id}`, body),
      update: (row, body) => api.patch(`/nearby-places/${village.id}/${row.id}`, body),
      remove: (row) => api.del(`/nearby-places/${village.id}/${row.id}`),
    }),
  );
  loadGeo();
};

// ---------- Population ----------
const populationChart = (rows) => {
  if (!rows.length) return null;
  const sorted = [...rows].sort((a, b) => a.year - b.year);
  const max = Math.max(...sorted.map((r) => r.population), 1);
  const w = 640;
  const hgt = 200;
  const pad = 28;
  const bw = Math.min(56, (w - pad * 2) / sorted.length - 8);
  const step = (w - pad * 2) / sorted.length;
  return svg(
    'svg',
    { viewBox: `0 0 ${w} ${hgt + 40}`, class: 'chart', role: 'img', 'aria-label': 'Population by year' },
    sorted.map((r, i) => {
      const barH = Math.max(2, (r.population / max) * hgt);
      const x = pad + i * step + (step - bw) / 2;
      const y = hgt - barH + 16;
      return svg(
        'g',
        {},
        svg('rect', { class: 'bar', x, y, width: bw, height: barH, rx: 4 }),
        svg('text', { class: 'value', x: x + bw / 2, y: y - 4, 'text-anchor': 'middle' }, r.population.toLocaleString()),
        svg('text', { class: 'label', x: x + bw / 2, y: hgt + 32, 'text-anchor': 'middle' }, String(r.year)),
      );
    }),
  );
};

export const sourceOptions = async () =>
  (await api.get('/sources', { limit: 100 })).data.map((s) => ({ value: s.id, label: s.title }));

const population = async (root, village) => {
  const chartCard = h('section', { class: 'card' }, h('h2', {}, 'Population over time'));
  add(root, chartCard);
  let sources = await sourceOptions().catch(() => []);

  const card = crudCard({
    title: 'Population records',
    subtitle: 'Each record is one year with a required source. Duplicates for the same year and source are rejected (409).',
    itemLabel: 'record',
    load: async () => {
      const rows = (await api.get(`/population/${village.id}`)).data;
      fill(chartCard, h('h2', {}, 'Population over time'), populationChart(rows) ?? h('p', { class: 'muted' }, 'No records yet.'));
      return { rows: [...rows].sort((a, b) => a.year - b.year) };
    },
    columns: [
      { label: 'Year', render: (r) => String(r.year) },
      { label: 'Population', render: (r) => fmtNumber(r.population) },
      { label: 'Source', render: (r) => (r.source ? h('span', {}, auto(r.source.title), r.source.url ? [' ', h('a', { href: r.source.url, target: '_blank', rel: 'noopener noreferrer' }, 'link')] : '') : '—') },
    ],
    fields: () => [
      { name: 'year', label: 'Year', type: 'integer', required: true },
      { name: 'population', label: 'Population', type: 'integer', min: 0, required: true },
      { name: 'sourceId', label: 'Source', type: 'select', required: true, options: sources, hint: sources.length ? 'Missing one? Add it on the Sources page.' : 'Create a source first on the Sources page.' },
    ],
    create: (body) => api.post('/population', { villageId: village.id, ...body }),
    // PUT replaces the whole record, so unchanged fields are sent too.
    update: (row, body) => api.put(`/population/${row.id}`, { villageId: village.id, sourceId: row.sourceId, year: row.year, population: row.population, ...body }),
    remove: (row) => api.del(`/population/${row.id}`),
  });
  add(root, card);
  add(root, 
    canEdit()
      ? h(
          'button',
          {
            class: 'btn btn--sm',
            onclick: async () => {
              const created = await formModal({
                title: 'New source',
                fields: [
                  { name: 'title', label: 'Title', required: true },
                  { name: 'url', label: 'URL', placeholder: 'https://…', hint: 'Give a URL, a reference, or both (at least one is required).' },
                  { name: 'reference', label: 'Reference', placeholder: 'Page, table, edition…' },
                ],
                onSubmit: async (body) => (await api.post('/sources', body)).data,
              });
              if (created) {
                sources = await sourceOptions();
                toast('Source created. You can now pick it for a population record.');
              }
            },
          },
          '+ Quick-add a source',
        )
      : '',
  );
};

// ---------- History ----------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const dateText = (d) => {
  if (!d?.year) return '';
  const year = d.year < 0 ? `${Math.abs(d.year)} BCE` : String(d.year);
  const month = d.month ? MONTHS[d.month - 1] : '';
  // Only the known precision is shown, e.g. "1950", "Jun 1950" or "1 Jun 1950".
  return [d.month && d.day ? d.day : '', month, year].filter(Boolean).join(' ');
};

const datePart = (prefix) => [
  { name: `${prefix}Year`, label: `${prefix === 'start' ? 'Start' : 'End'} year${prefix === 'start' ? '' : ' (optional)'}`, type: 'integer', required: prefix === 'start', hint: prefix === 'start' ? 'Negative for BCE (−1 = 1 BCE)' : undefined },
  { name: `${prefix}Month`, label: 'Month', type: 'integer', min: 1, max: 12 },
  { name: `${prefix}Day`, label: 'Day', type: 'integer', min: 1, max: 31 },
];

const toDate = (body, prefix) => {
  const year = body[`${prefix}Year`];
  if (year === undefined) return undefined;
  const date = { year };
  if (body[`${prefix}Month`] !== undefined) date.month = body[`${prefix}Month`];
  if (body[`${prefix}Day`] !== undefined) date.day = body[`${prefix}Day`];
  return date;
};

const history = async (root, village) => {
  const box = h('div', {}, spinner());
  add(root, box);
  const load = async () => {
    let data;
    try {
      data = (await api.get(`/history/${village.id}`, { limit: 100 })).data;
    } catch (error) {
      fill(box, errorBlock(error));
      return;
    }
    const overview = data.overview;
    const editOverview = async () => {
      const saved = await formModal({
        title: overview ? `New overview revision (current: r${overview.revision})` : 'Write the historical overview',
        intro: 'Overviews are never overwritten: every save adds a revision. The API checks that “Based on revision” is still the latest — change it to an older number to see the 409 conflict response.',
        fields: [
          { name: 'summary', label: 'Overview', type: 'textarea', required: true },
          { name: 'baseRevision', label: 'Based on revision', type: 'integer', min: 1, alwaysSend: true, hint: overview ? `Latest is ${overview.revision}` : 'Leave empty for the first revision' },
          { name: 'sources', type: 'custom', render: () => sourcesEditor(overview?.sources ?? []) },
        ],
        initial: { summary: overview?.summary ?? '', baseRevision: overview?.revision },
        onSubmit: (body) => api.post('/history', { entryType: 'OVERVIEW', villageId: village.id, baseRevision: body.baseRevision ?? null, summary: body.summary, ...(body.sources ? { sources: body.sources } : {}) }),
      });
      if (saved) {
        toast('Overview revision saved.');
        load();
      }
    };
    const addEvent = async () => {
      const saved = await formModal({
        title: 'Add timeline event',
        intro: 'Record only the precision you know: a year, a month, or a full date. Conflicting accounts are kept as separate events and can be marked “Disputed”.',
        fields: [
          { name: 'title', label: 'Title', required: true, wide: true },
          ...datePart('start'),
          ...datePart('end'),
          { name: 'certainty', label: 'Certainty', type: 'select', options: ['CONFIRMED', 'PROBABLE', 'DISPUTED'], emptyLabel: 'Probable (default)' },
          { name: 'isApproximate', label: 'The date is approximate', type: 'checkbox' },
          { name: 'description', label: 'Description', type: 'textarea' },
          { name: 'sources', type: 'custom', render: () => sourcesEditor([]) },
        ],
        onSubmit: (body) =>
          api.post('/history', {
            entryType: 'EVENT',
            villageId: village.id,
            title: body.title,
            startDate: toDate(body, 'start') ?? {},
            ...(toDate(body, 'end') ? { endDate: toDate(body, 'end') } : {}),
            ...(body.certainty ? { certainty: body.certainty } : {}),
            isApproximate: Boolean(body.isApproximate),
            ...(body.description ? { description: body.description } : {}),
            ...(body.sources ? { sources: body.sources } : {}),
          }),
      });
      if (saved) {
        toast('Event added.');
        load();
      }
    };

    fill(box, 
      h(
        'section',
        { class: 'card' },
        h(
          'div',
          { class: 'card__head' },
          h('div', {}, h('h2', {}, 'Historical overview'), overview ? h('small', {}, `Revision ${overview.revision} · ${fmtDate(overview.createdAt)}`) : null),
          canEdit() ? h('button', { class: 'btn btn--primary', onclick: editOverview }, overview ? 'Add a revision' : 'Write overview') : null,
        ),
        overview ? h('p', { dir: 'auto' }, overview.summary) : h('p', { class: 'muted' }, 'No overview written yet.'),
        overview ? sourcesList(overview.sources) : null,
      ),
      h(
        'section',
        { class: 'card' },
        h(
          'div',
          { class: 'card__head' },
          h('div', {}, h('h2', {}, 'Timeline'), h('small', {}, 'Ordered by date; year-only events come first within their year.')),
          canEdit() ? h('button', { class: 'btn btn--primary', onclick: addEvent }, '+ Add event') : null,
        ),
        data.events.length
          ? h(
              'ul',
              { class: 'timeline' },
              data.events.map((e) =>
                h(
                  'li',
                  {},
                  h(
                    'div',
                    { class: 'btn-row' },
                    h('span', { class: 'date' }, `${e.isApproximate ? 'c. ' : ''}${dateText(e.startDate)}${e.endDate ? ` – ${dateText(e.endDate)}` : ''}`),
                    badge(humanize(e.certainty), e.certainty === 'DISPUTED' ? 'warn' : e.certainty === 'CONFIRMED' ? 'ok' : undefined),
                  ),
                  h('strong', { dir: 'auto' }, e.title),
                  e.description ? h('p', { dir: 'auto', class: 'muted' }, e.description) : null,
                  sourcesList(e.sources),
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'No events yet.'),
      ),
    );
  };
  load();
};

// ---------- Heritage & landmarks ----------
const heritage = async (root, village) => {
  add(root, 
    h('div', { class: 'notice notice--info' }, h('strong', {}, 'Practice vs. place: '), 'heritage items are cultural practices (crafts, foods, customs) with no location; landmarks are physical places (springs, sites, buildings) and may have coordinates.'),
    h('div', { class: 'grid grid--2' },
      crudCard({
        title: 'Cultural heritage',
        itemLabel: 'heritage item',
        filters: [{ name: 'category', label: 'Category', options: HERITAGE.map((v) => ({ value: v, label: humanize(v) })) }],
        load: async ({ page, filters }) => {
          const r = await api.get(`/heritage/${village.id}`, { page, limit: 10, ...filters });
          return { rows: r.data, pagination: r.pagination };
        },
        columns: [
          { label: 'Name', render: (i) => h('div', {}, auto(i.name), i.description ? h('div', { class: 'muted', dir: 'auto' }, i.description) : null, sourcesList(i.sources)) },
          { label: 'Category', render: (i) => badge(humanize(i.category)) },
        ],
        fields: () => [
          { name: 'name', label: 'Name', required: true },
          { name: 'category', label: 'Category', type: 'select', required: true, options: HERITAGE },
          { name: 'description', label: 'Description', type: 'textarea' },
          { name: 'sources', type: 'custom', render: () => sourcesEditor([]) },
        ],
        create: (body) => api.post('/heritage', { villageId: village.id, ...body }),
      }),
      crudCard({
        title: 'Landmarks',
        itemLabel: 'landmark',
        filters: [{ name: 'type', label: 'Type', options: LANDMARKS.map((v) => ({ value: v, label: humanize(v) })) }],
        load: async ({ page, filters }) => {
          const r = await api.get(`/landmarks/${village.id}`, { page, limit: 10, ...filters });
          return { rows: r.data, pagination: r.pagination };
        },
        columns: [
          { label: 'Name', render: (l) => h('div', {}, auto(l.name), l.historicalPeriod ? h('div', { class: 'muted' }, l.historicalPeriod) : null, sourcesList(l.sources)) },
          { label: 'Type', render: (l) => badge(humanize(l.type)) },
          { label: 'Location', render: (l) => (l.coordinates ? h('a', { href: `https://www.openstreetmap.org/?mlat=${l.coordinates.latitude}&mlon=${l.coordinates.longitude}#map=16/${l.coordinates.latitude}/${l.coordinates.longitude}`, target: '_blank', rel: 'noopener noreferrer' }, 'map') : '—') },
        ],
        fields: () => [
          { name: 'name', label: 'Name', required: true },
          { name: 'type', label: 'Type', type: 'select', required: true, options: LANDMARKS },
          { name: 'historicalPeriod', label: 'Historical period' },
          { name: 'latitude', label: 'Latitude', type: 'number', min: -90, max: 90 },
          { name: 'longitude', label: 'Longitude', type: 'number', min: -180, max: 180 },
          { name: 'description', label: 'Description', type: 'textarea' },
          { name: 'sources', type: 'custom', render: () => sourcesEditor([]) },
        ],
        create: ({ latitude, longitude, ...rest }) =>
          api.post('/landmarks', {
            villageId: village.id,
            ...rest,
            ...(latitude !== undefined || longitude !== undefined ? { coordinates: { latitude, longitude } } : {}),
          }),
      }),
    ),
  );
};

// ---------- Economy & facilities ----------
const economy = async (root, village) => {
  const named = (r) => h('div', {}, auto(r.nameAr), r.nameEn ? h('div', { class: 'muted' }, r.nameEn) : null, r.description ? h('div', { class: 'muted', dir: 'auto' }, r.description) : null);
  const nameFields = [
    { name: 'nameAr', label: 'Arabic name', required: true, hint: 'Must contain Arabic letters' },
    { name: 'nameEn', label: 'English name', nullable: true },
  ];
  add(root, 
    h('div', { class: 'grid grid--2' },
      crudCard({
        title: 'Agricultural products',
        itemLabel: 'product',
        load: async ({ page }) => {
          const r = await api.get(`/villages/${village.id}/agricultural-products`, { page, limit: 10 });
          return { rows: r.data, pagination: r.pagination };
        },
        columns: [{ label: 'Product', render: named }],
        fields: () => [...nameFields, { name: 'description', label: 'Description', type: 'textarea', nullable: true }],
        create: (body) => api.post(`/villages/${village.id}/agricultural-products`, body),
        update: (row, body) => api.patch(`/villages/${village.id}/agricultural-products/${row.id}`, body),
        remove: (row) => api.del(`/villages/${village.id}/agricultural-products/${row.id}`),
      }),
      crudCard({
        title: 'Economic activities',
        itemLabel: 'activity',
        filters: [{ name: 'sector', label: 'Sector', options: SECTORS.map((v) => ({ value: v, label: humanize(v) })) }],
        load: async ({ page, filters }) => {
          const r = await api.get(`/economy/${village.id}`, { page, limit: 10, ...filters });
          return { rows: r.data, pagination: r.pagination };
        },
        columns: [{ label: 'Activity', render: named }, { label: 'Sector', render: (r) => badge(humanize(r.sector)) }],
        fields: () => [...nameFields, { name: 'sector', label: 'Sector', type: 'select', required: true, options: SECTORS }, { name: 'description', label: 'Description', type: 'textarea', nullable: true }],
        create: (body) => api.post(`/economy/${village.id}`, body),
        update: (row, body) => api.patch(`/economy/${village.id}/${row.id}`, body),
        remove: (row) => api.del(`/economy/${village.id}/${row.id}`),
      }),
    ),
    crudCard({
      title: 'Public facilities',
      subtitle: 'Supporting context only: schools, clinics, libraries, community and sports facilities.',
      itemLabel: 'facility',
      filters: [{ name: 'category', label: 'Category', options: FACILITIES.map((v) => ({ value: v, label: humanize(v) })) }],
      load: async ({ page, filters }) => {
        const r = await api.get('/facilities', { villageId: village.id, page, limit: 10, ...filters });
        return { rows: r.data, pagination: r.pagination };
      },
      columns: [
        { label: 'Facility', render: named },
        { label: 'Category', render: (r) => badge(humanize(r.category)) },
        { label: 'Address', render: (r) => auto(r.addressAr ?? '—') },
        { label: 'Phone', render: (r) => r.contactPhone ?? '—' },
      ],
      fields: () => [
        ...nameFields,
        { name: 'category', label: 'Category', type: 'select', required: true, options: FACILITIES },
        { name: 'addressAr', label: 'Address (Arabic)', nullable: true },
        { name: 'contactPhone', label: 'Contact phone', nullable: true },
        { name: 'description', label: 'Description', type: 'textarea', nullable: true },
      ],
      create: (body) => api.post('/facilities', { villageId: village.id, ...body }),
      update: (row, body) => api.patch(`/facilities/${row.id}`, body),
      remove: (row) => api.del(`/facilities/${row.id}`),
    }),
  );
};

// ---------- Audit (ADMIN) ----------
export const auditTable = (rows) =>
  table({
    rows,
    emptyText: 'No changes recorded.',
    columns: [
      { label: 'When', render: (e) => fmtDate(e.createdAt) },
      { label: 'Who', render: (e) => h('span', { title: e.actorId }, badge(e.actorRole ?? '?', e.actorRole), ' ', h('code', {}, String(e.actorId).slice(0, 8))) },
      { label: 'Action', render: (e) => badge(e.action, e.action === 'DELETE' ? 'danger' : e.action === 'CREATE' ? 'ok' : 'warn') },
      { label: 'Entity', render: (e) => h('span', {}, e.entityType, ' ', h('code', {}, String(e.entityId).slice(0, 8))) },
      {
        label: 'Changes',
        render: (e) =>
          h('button', { class: 'btn btn--sm', onclick: () => openModal({ title: `${e.action} ${e.entityType}`, body: h('pre', {}, JSON.stringify(e.changes, null, 2)) }) }, 'View'),
      },
    ],
  });

/** Paginated audit log card; `getFilters()` returns the current query filters. */
export const auditCard = ({ title, subtitle, getFilters = () => ({}), filterBar = null }) => {
  const body = h('div');
  const load = async (page = 1) => {
    fill(body, spinner());
    try {
      const r = await api.get('/audit-logs', { ...getFilters(), page, limit: 20 });
      fill(body, auditTable(r.data), pager(r.pagination, load));
    } catch (error) {
      fill(body, errorBlock(error));
    }
  };
  const card = h('section', { class: 'card' }, h('div', { class: 'card__head' }, h('div', {}, h('h2', {}, title), subtitle ? h('small', {}, subtitle) : null)), filterBar, body);
  card.reload = () => load(1);
  load();
  return card;
};

const audit = async (root, village) => {
  if (!isAdmin()) {
    add(root, h('div', { class: 'notice' }, 'The change log is visible to ADMIN only.'));
    return;
  }
  add(root, 
    auditCard({
      title: 'Change log for this village',
      subtitle: 'Every write is audited in the same transaction as the change. Sensitive fields are redacted.',
      getFilters: () => ({ villageId: village.id }),
    }),
  );
};
