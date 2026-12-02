import { canEdit } from './api.js';
import {
  clear,
  confirmDialog,
  errorBlock,
  formModal,
  h,
  pager,
  selectInput,
  spinner,
  table,
  toast,
  toastError,
  fill,
} from './ui.js';

/**
 * Generic list + create/edit/delete card for one API resource.
 * config: { title, subtitle, columns, load({ page, filters }), fields(row?),
 *           create?(body), update?(row, body), remove?(row), filters?, canWrite?, canRemove? }
 */
export const crudCard = (config) => {
  const state = { page: 1, filters: {} };
  const body = h('div');
  const writable = () => (config.canWrite ?? canEdit)();
  const removable = () => (config.canRemove ?? writable)();

  const filterBar = config.filters?.length
    ? h(
        'div',
        { class: 'filters' },
        config.filters.map((f) =>
          h(
            'div',
            { class: 'field' },
            h('label', {}, f.label),
            selectInput([{ value: '', label: 'All' }, ...f.options], '', {
              onchange: (e) => {
                state.filters[f.name] = e.target.value || undefined;
                state.page = 1;
                load();
              },
            }),
          ),
        ),
      )
    : null;

  const openForm = async (row) => {
    const result = await formModal({
      title: row ? `Edit ${config.itemLabel ?? 'item'}` : `Add ${config.itemLabel ?? 'item'}`,
      fields: config.fields(row),
      initial: row ? config.toForm?.(row) ?? row : config.defaults ?? {},
      mode: row ? 'update' : 'create',
      onSubmit: (values) => (row ? config.update(row, values) : config.create(values)),
    });
    if (result !== undefined) {
      toast(row ? 'Saved.' : 'Created.');
      load();
      config.onChange?.();
    }
  };

  const remove = async (row) => {
    const ok = await confirmDialog(`Delete ${config.itemLabel ?? 'item'}?`, 'This cannot be undone. The change is recorded in the audit log.');
    if (!ok) return;
    try {
      await config.remove(row);
      toast('Deleted.');
      load();
      config.onChange?.();
    } catch (error) {
      toastError(error);
    }
  };

  const load = async () => {
    fill(body, spinner());
    try {
      const { rows, pagination } = await config.load(state);
      const actions =
        (config.update && writable()) || (config.remove && removable())
          ? (row) =>
              h(
                'div',
                { class: 'btn-row' },
                config.update && writable() ? h('button', { class: 'btn btn--sm', onclick: () => openForm(row) }, 'Edit') : null,
                config.remove && removable() ? h('button', { class: 'btn btn--sm btn--danger', onclick: () => remove(row) }, 'Delete') : null,
              )
          : undefined;
      fill(body, 
        table({ columns: config.columns, rows, actions, onRowClick: config.onRowClick, emptyText: config.emptyText }),
        pagination
          ? pager(pagination, (page) => {
              state.page = page;
              load();
            })
          : null,
      );
    } catch (error) {
      fill(body, errorBlock(error));
    }
  };

  const card = h(
    'section',
    { class: 'card' },
    h(
      'div',
      { class: 'card__head' },
      h('div', {}, h('h2', {}, config.title), config.subtitle ? h('small', {}, config.subtitle) : null),
      config.create && writable() ? h('button', { class: 'btn btn--primary', onclick: () => openForm(null) }, `+ Add ${config.itemLabel ?? ''}`) : null,
    ),
    filterBar,
    body,
  );
  load();
  card.reload = load;
  return card;
};
