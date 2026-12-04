import { api, canEdit, getGovernorates } from '../api.js';
import { editorHint } from '../auth.js';
import { add, badge, clear, debounce, errorBlock, fill, formModal, h, humanize, pager, selectInput, spinner, toast } from '../ui.js';

export const loadAuthorities = async (governorateId) =>
  (await api.get('/local-authorities', { limit: 100, governorateId })).data;

const govLabel = (g) => (g ? `${g.nameEn} — ${g.nameAr}` : '—');

/** Field specs shared by "new village" and "edit village". */
export const villageFields = async () => {
  const [governorates, authorities] = await Promise.all([getGovernorates(), loadAuthorities()]);
  return [
    { name: 'currentNameAr', label: 'Current Arabic name', required: true, hint: 'Must contain Arabic letters, e.g. سبسطية' },
    { name: 'currentNameEn', label: 'English name', nullable: true },
    { name: 'governorateId', label: 'Governorate', type: 'select', required: true, options: governorates.map((g) => ({ value: g.id, label: govLabel(g) })) },
    {
      name: 'localAuthorityId',
      label: 'Local authority',
      type: 'select',
      nullable: true,
      emptyLabel: 'None',
      // Show each authority's governorate: the API only accepts one from the village's own governorate.
      options: authorities.map((a) => ({
        value: a.id,
        label: `${a.nameAr}${a.nameEn ? ` (${a.nameEn})` : ''} · ${humanize(a.authorityType)} · ${governorates.find((g) => g.id === a.governorateId)?.nameEn ?? '—'}`,
      })),
      hint: 'Must belong to the same governorate. Manage them under “Local authorities”.',
    },
    { name: 'nameOrigin', label: 'Meaning / origin of the name', type: 'textarea', nullable: true },
  ];
};

export const renderVillages = async (view) => {
  const initialSearch = sessionStorage.getItem('qaryati.search') ?? '';
  sessionStorage.removeItem('qaryati.search');
  const state = { page: 1, limit: 12, search: initialSearch, governorateId: '', localAuthorityId: '', sort: 'name', order: 'asc' };
  const results = h('div');
  const governorates = await getGovernorates().catch(() => []);
  const authoritySelect = selectInput([{ value: '', label: 'All' }], '', {
    onchange: (e) => update({ localAuthorityId: e.target.value }),
  });

  const refreshAuthorities = async () => {
    const list = await loadAuthorities(state.governorateId || undefined).catch(() => []);
    fill(authoritySelect, 
      h('option', { value: '' }, 'All'),
      list.map((a) => h('option', { value: a.id }, a.nameAr)),
    );
  };

  const load = async () => {
    fill(results, spinner());
    try {
      const { data, pagination } = await api.get('/villages', {
        page: state.page,
        limit: state.limit,
        search: state.search,
        governorateId: state.governorateId,
        localAuthorityId: state.localAuthorityId,
        sort: state.sort,
        order: state.order,
      });
      fill(results, 
        data.length
          ? h(
              'div',
              { class: 'vcards' },
              data.map((village) =>
                h(
                  'a',
                  { class: 'vcard', href: `#/villages/${village.id}` },
                  h('span', { class: 'vcard__ar', dir: 'auto' }, village.currentNameAr),
                  h('span', { class: 'vcard__en' }, village.currentNameEn ?? ''),
                  h(
                    'span',
                    { class: 'vcard__meta' },
                    badge(village.governorate?.nameEn ?? '—'),
                    village.localAuthority ? badge(village.localAuthority.nameAr) : null,
                  ),
                ),
              ),
            )
          : h('p', { class: 'empty' }, 'No villages match. Clear the search or choose another governorate.'),
        pager(pagination, (page) => update({ page }, false)),
      );
    } catch (error) {
      fill(results, errorBlock(error));
    }
  };

  const update = (patch, resetPage = true) => {
    Object.assign(state, patch);
    if (resetPage) state.page = patch.page ?? 1;
    load();
  };

  const field = (label, control) => h('div', { class: 'field' }, h('label', {}, label), control);

  add(view, 
    h(
      'div',
      { class: 'page-head' },
      h('div', {}, h('h1', {}, 'Villages'), h('p', { class: 'muted' }, 'Search finds current, alternative and historical names, in Arabic or English.')),
      canEdit()
        ? h(
            'button',
            {
              class: 'btn btn--primary',
              onclick: async () => {
                const created = await formModal({
                  title: 'New village',
                  fields: await villageFields(),
                  onSubmit: async (body) => (await api.post('/villages', body)).data,
                });
                if (created) {
                  toast('Village created.');
                  window.location.hash = `#/villages/${created.id}`;
                }
              },
            },
            '+ New village',
          )
        : null,
    ),
    editorHint('add villages') ?? '',
    h(
      'section',
      { class: 'card' },
      h(
        'div',
        { class: 'filters' },
        field('Search', h('input', { type: 'search', value: state.search, placeholder: 'e.g. دير or Sebastia', dir: 'auto', oninput: debounce((e) => update({ search: e.target.value.trim() })) })),
        field(
          'Governorate',
          selectInput([{ value: '', label: 'All' }, ...governorates.map((g) => ({ value: g.id, label: g.nameEn }))], '', {
            onchange: async (e) => {
              state.localAuthorityId = '';
              state.governorateId = e.target.value;
              await refreshAuthorities();
              update({});
            },
          }),
        ),
      ),
      h(
        'details',
        { class: 'more' },
        h('summary', {}, 'More filters and sorting'),
        h(
          'div',
          { class: 'filters' },
        field('Local authority', authoritySelect),
        field(
          'Sort by',
          selectInput(
            [
              { value: 'name', label: 'Arabic name' },
              { value: 'createdAt', label: 'Date created' },
              { value: 'updatedAt', label: 'Last updated' },
            ],
            state.sort,
            { onchange: (e) => update({ sort: e.target.value }) },
          ),
        ),
        field('Order', selectInput([{ value: 'asc', label: 'Ascending' }, { value: 'desc', label: 'Descending' }], state.order, { onchange: (e) => update({ order: e.target.value }) })),
        field('Per page', selectInput(['12', '24', '48'].map((v) => ({ value: v, label: v })), String(state.limit), { onchange: (e) => update({ limit: Number(e.target.value) }) })),
        ),
      ),
      results,
    ),
  );
  refreshAuthorities();
  load();
};
