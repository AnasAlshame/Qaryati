// Small DOM helpers. Text is always set with textContent, never innerHTML, so data
// coming from the API cannot inject markup.
export const h = (tag, attrs = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, value);
  }
  append(el, children);
  return el;
};

const append = (el, children) => {
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
};

export const clear = (el) => {
  while (el.firstChild) el.firstChild.remove();
  return el;
};

/** Append children, skipping null/undefined/false. */
export const add = (el, ...children) => {
  append(el, children);
  return el;
};

/** Replace an element's children, skipping null/undefined/false (native append would print "null"). */
export const fill = (el, ...children) => {
  clear(el);
  append(el, children);
  return el;
};

export const svg = (tag, attrs = {}, ...children) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  children.flat().forEach((c) => c && el.append(c instanceof Node ? c : document.createTextNode(String(c))));
  return el;
};

export const humanize = (value) =>
  value == null ? '' : String(value).toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export const fmtDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};

export const fmtNumber = (value) => (value == null ? '—' : Number(value).toLocaleString());

/** Text that may be Arabic: let the browser pick direction. */
export const auto = (text, cls) => h('span', { dir: 'auto', class: cls }, text ?? '—');

export const badge = (text, variant) => h('span', { class: `badge${variant ? ` badge--${variant}` : ''}` }, text);

export const spinner = (text = 'Loading…') => h('div', { class: 'spinner' }, text);

export const empty = (text) => h('div', { class: 'empty' }, text);

// ---------- toasts ----------
export const toast = (message, kind = 'ok') => {
  const el = h('div', { class: `toast${kind === 'error' ? ' toast--error' : ''}` }, message);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), kind === 'error' ? 6000 : 3500);
};

/** Readable message for an ApiError, including validation details. */
export const errorBlock = (error) => {
  const details = Array.isArray(error?.details) ? error.details : null;
  return h(
    'div',
    { class: 'form-error', role: 'alert' },
    h('strong', {}, `${error?.status ? error.status + ' · ' : ''}${error?.code ?? 'ERROR'}`),
    ' — ',
    error?.message ?? String(error),
    details &&
      h(
        'ul',
        {},
        details.map((d) => {
          // "body.title" → "title"; a whole-body rule (path "body") has no field name to show.
          const field = String(d.path ?? '').replace(/^(body|query|params)\.?/, '');
          return h('li', {}, field ? `${field}: ${d.message}` : d.message);
        }),
      ),
    !details && error?.details && h('div', {}, h('code', {}, JSON.stringify(error.details))),
  );
};

export const toastError = (error) => toast(`${error.code ?? 'Error'}: ${error.message}`, 'error');

// ---------- modal ----------
// Each modal gets its own <dialog>. A dialog's `close` event is dispatched
// asynchronously, so reusing one element let the close event of a dialog that had
// just been closed resolve the next dialog opened in it (e.g. "Use this result"
// → "Save location" was treated as cancelled and the page did not refresh).
export const openModal = ({ title, body, actions = [] }) => {
  const modal = h('dialog', { class: 'modal' });
  document.body.append(modal);
  const onNavigate = () => modal.close();
  window.addEventListener('hashchange', onNavigate);
  modal.addEventListener('close', () => {
    window.removeEventListener('hashchange', onNavigate);
    setTimeout(() => modal.remove(), 0);
  }, { once: true });
  const close = () => modal.close();
  fill(
    modal,
    h('div', { class: 'modal__head' }, h('h2', {}, title), h('button', { class: 'btn btn--ghost', type: 'button', 'aria-label': 'Close', onclick: close }, '✕')),
    h('div', { class: 'modal__body' }, body),
    actions.length ? h('div', { class: 'modal__foot' }, actions) : null,
  );
  modal.showModal();
  return { close, el: modal };
};

export const confirmDialog = (title, message, confirmLabel = 'Delete') =>
  new Promise((resolve) => {
    let decided = false;
    const done = (value) => {
      decided = true;
      ref.close();
      resolve(value);
    };
    const ref = openModal({
      title,
      body: h('p', {}, message),
      actions: [
        h('button', { class: 'btn', type: 'button', onclick: () => done(false) }, 'Cancel'),
        h('button', { class: 'btn btn--primary', type: 'button', onclick: () => done(true) }, confirmLabel),
      ],
    });
    ref.el.addEventListener('close', () => !decided && resolve(false), { once: true });
  });

// ---------- forms ----------
const optionList = (options) =>
  (options || []).map((o) => (typeof o === 'object' ? o : { value: o, label: humanize(o) }));

const renderField = (field, value) => {
  const id = `f-${field.name}-${Math.random().toString(36).slice(2, 7)}`;
  if (field.type === 'custom') {
    const control = field.render(value);
    return { wrap: h('div', { class: 'field field--wide' }, control.el), read: control.get };
  }
  let input;
  if (field.type === 'textarea') {
    input = h('textarea', { id, name: field.name, dir: 'auto', placeholder: field.placeholder, required: field.required }, value ?? '');
  } else if (field.type === 'select') {
    input = h(
      'select',
      { id, name: field.name, required: field.required },
      !field.required || value == null ? h('option', { value: '' }, field.emptyLabel ?? '—') : null,
      optionList(field.options).map((o) => h('option', { value: o.value, selected: String(o.value) === String(value ?? '') }, o.label)),
    );
  } else if (field.type === 'checkbox') {
    input = h('input', { id, name: field.name, type: 'checkbox', checked: Boolean(value) });
    return {
      wrap: h('label', { class: 'check field', for: id }, input, field.label),
      read: () => input.checked,
    };
  } else {
    const isNumber = field.type === 'number' || field.type === 'integer';
    input = h('input', {
      id,
      name: field.name,
      type: isNumber ? 'number' : field.type || 'text',
      step: field.type === 'integer' ? '1' : field.step ?? (isNumber ? 'any' : undefined),
      min: field.min,
      max: field.max,
      dir: isNumber ? undefined : 'auto',
      placeholder: field.placeholder,
      required: field.required,
      autocomplete: field.autocomplete,
      value: value ?? '',
    });
  }
  const read = () => {
    const raw = input.value.trim();
    if (raw === '') return undefined;
    if (field.type === 'number' || field.type === 'integer') return Number(raw);
    return raw;
  };
  return {
    wrap: h(
      'div',
      { class: `field${field.wide || field.type === 'textarea' ? ' field--wide' : ''}` },
      h('label', { for: id }, field.label, field.required ? ' *' : ''),
      input,
      field.hint ? h('span', { class: 'hint' }, field.hint) : null,
    ),
    read,
  };
};

/**
 * Builds the request body from form values.
 * create: empty fields are omitted. update: empty nullable fields become null,
 * other empty fields are omitted (so PATCH only sends what the user set).
 */
export const formModal = ({ title, fields, initial = {}, mode = 'create', submitLabel = 'Save', intro, onSubmit }) =>
  new Promise((resolve) => {
    const controls = fields.map((field) => ({ field, ...renderField(field, initial[field.name]) }));
    const errorSlot = h('div');
    const form = h(
      'form',
      { class: 'stack', novalidate: true },
      intro ? h('p', { class: 'muted' }, intro) : null,
      errorSlot,
      h('div', { class: 'form-grid' }, controls.map((c) => c.wrap)),
    );
    const submitBtn = h('button', { class: 'btn btn--primary', type: 'submit' }, submitLabel);
    let finished = false;
    const ref = openModal({
      title,
      body: form,
      actions: [h('button', { class: 'btn', type: 'button', onclick: () => ref.close() }, 'Cancel'), submitBtn],
    });
    // The submit button lives in the modal footer, outside the <form>.
    submitBtn.addEventListener('click', (event) => {
      event.preventDefault();
      form.requestSubmit();
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clear(errorSlot);
      form.querySelectorAll('.field-error').forEach((n) => n.remove());
      form.querySelectorAll('[aria-invalid]').forEach((n) => n.removeAttribute('aria-invalid'));
      const missing = controls.filter(({ field, read }) => field.required && !field.readOnly && field.type !== 'checkbox' && field.type !== 'custom' && read() === undefined);
      if (missing.length) {
        for (const { wrap } of missing) {
          wrap.querySelector('input,select,textarea')?.setAttribute('aria-invalid', 'true');
          wrap.append(h('span', { class: 'hint field-error', role: 'alert' }, 'This field is required.'));
        }
        errorSlot.append(h('div', { class: 'form-error', role: 'alert' }, `Fill in the required field${missing.length > 1 ? 's' : ''}: ${missing.map((m) => m.field.label).join(', ')}.`));
        missing[0].wrap.querySelector('input,select,textarea')?.focus();
        return;
      }
      const body = {};
      for (const { field, read } of controls) {
        if (field.readOnly) continue;
        const value = read();
        if (value === undefined) {
          if (mode === 'update' && field.nullable && initial[field.name] != null) body[field.name] = null;
          continue;
        }
        if (mode === 'update' && !field.alwaysSend && JSON.stringify(value) === JSON.stringify(initial[field.name])) continue;
        body[field.name] = value;
      }
      if (mode === 'update' && Object.keys(body).length === 0) {
        errorSlot.append(h('div', { class: 'form-error', role: 'status' }, 'Nothing has changed yet. Edit a field, or press Cancel.'));
        return;
      }
      submitBtn.disabled = true;
      try {
        const result = await onSubmit(body);
        finished = true;
        ref.close();
        resolve(result);
      } catch (error) {
        errorSlot.append(errorBlock(error));
        submitBtn.disabled = false;
      }
    });
    ref.el.addEventListener('close', () => !finished && resolve(undefined), { once: true });
    setTimeout(() => form.querySelector('input,select,textarea')?.focus(), 30);
  });

/** Repeater for inline source/reference metadata used by history, heritage and landmarks. */
export const sourcesEditor = (initial = []) => {
  const rows = h('div', { class: 'stack' });
  const addRow = (source = {}) => {
    const title = h('input', { placeholder: 'Title *', value: source.title ?? '', dir: 'auto' });
    const author = h('input', { placeholder: 'Author', value: source.author ?? '', dir: 'auto' });
    const year = h('input', { placeholder: 'Year', type: 'number', step: '1', value: source.year ?? '' });
    const url = h('input', { placeholder: 'https://…', value: source.url ?? '' });
    const row = h(
      'div',
      { class: 'form-grid' },
      h('div', { class: 'field' }, title),
      h('div', { class: 'field' }, author),
      h('div', { class: 'field' }, year),
      h('div', { class: 'field' }, url),
      h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: () => row.remove() }, 'Remove'),
    );
    row.read = () => {
      const value = { title: title.value.trim() };
      if (author.value.trim()) value.author = author.value.trim();
      if (year.value.trim()) value.year = Number(year.value);
      if (url.value.trim()) value.url = url.value.trim();
      return value;
    };
    rows.append(row);
  };
  initial.forEach(addRow);
  const el = h(
    'fieldset',
    { class: 'fieldset' },
    h('legend', {}, 'Sources / references'),
    rows,
    h('button', { type: 'button', class: 'btn btn--sm', onclick: () => addRow() }, '+ Add source'),
  );
  return {
    el,
    get: () => {
      const values = [...rows.children].map((row) => row.read()).filter((s) => s.title || Object.keys(s).length > 1);
      return values.length ? values : undefined;
    },
  };
};

export const sourcesList = (sources) =>
  sources?.length
    ? h(
        'ul',
        { class: 'sources' },
        sources.map((s) =>
          h(
            'li',
            {},
            h('span', { dir: 'auto' }, s.title),
            s.author ? ` — ${s.author}` : '',
            s.year ? ` (${s.year})` : '',
            s.url ? [' ', h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, 'link')] : '',
          ),
        ),
      )
    : null;

// ---------- tables ----------
export const table = ({ columns, rows, onRowClick, actions, emptyText = 'Nothing here yet.' }) => {
  if (!rows?.length) return h('div', { class: 'table-wrap' }, empty(emptyText));
  return h(
    'div',
    { class: 'table-wrap' },
    h(
      'table',
      {},
      h('thead', {}, h('tr', {}, columns.map((c) => h('th', {}, c.label)), actions ? h('th', {}, h('span', { class: 'visually-hidden' }, 'Actions')) : null)),
      h(
        'tbody',
        {},
        rows.map((row) =>
          h(
            'tr',
            { class: onRowClick ? 'clickable' : undefined, onclick: onRowClick ? () => onRowClick(row) : undefined },
            columns.map((c) => h('td', {}, c.render ? c.render(row) : auto(row[c.key]))),
            actions ? h('td', { class: 'actions', onclick: (e) => e.stopPropagation() }, actions(row)) : null,
          ),
        ),
      ),
    ),
  );
};

export const pager = (pagination, onPage) => {
  if (!pagination) return null;
  const { page, totalPages, totalItems } = pagination;
  return h(
    'div',
    { class: 'pager' },
    h('small', {}, `${totalItems} item${totalItems === 1 ? '' : 's'} · page ${totalPages ? page : 0} of ${totalPages}`),
    h(
      'div',
      { class: 'btn-row' },
      h('button', { class: 'btn btn--sm', disabled: page <= 1, onclick: () => onPage(page - 1) }, '← Previous'),
      h('button', { class: 'btn btn--sm', disabled: page >= totalPages, onclick: () => onPage(page + 1) }, 'Next →'),
    ),
  );
};

export const selectInput = (options, value, attrs = {}) =>
  h(
    'select',
    attrs,
    optionList(options).map((o) => h('option', { value: o.value, selected: String(o.value) === String(value ?? '') }, o.label)),
  );

export const debounce = (fn, ms = 300) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
};

// Gives every <label> that sits next to a control (without a "for") a real association.
let labelSeq = 0;
export const linkLabels = (root = document) => {
  root.querySelectorAll('.field > label:not([for])').forEach((label) => {
    const control = label.parentElement.querySelector('input,select,textarea');
    if (!control) return;
    if (!control.id) control.id = `auto-${++labelSeq}`;
    label.setAttribute('for', control.id);
  });
};
