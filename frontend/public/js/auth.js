import { currentUser, login, register } from './api.js';
import { add, clear, errorBlock, h, openModal, toast } from './ui.js';

export const openAuth = (mode = 'login') => {
  const isLogin = mode === 'login';
  const email = h('input', { type: 'email', autocomplete: 'username', required: true, placeholder: 'you@example.org' });
  const password = h('input', {
    type: 'password',
    autocomplete: isLogin ? 'current-password' : 'new-password',
    required: true,
    minlength: isLogin ? undefined : 12,
  });
  const errorSlot = h('div');
  const form = h(
    'form',
    { class: 'stack' },
    isLogin
      ? h('p', { class: 'muted' }, 'Use the administrator created with ', h('code', {}, 'npm run admin:bootstrap:dev'), ', or any account you registered.')
      : h('p', { class: 'muted' }, 'New accounts are always VIEWER (read-only). An ADMIN can promote them to EDITOR from the Admin page.'),
    errorSlot,
    h('div', { class: 'field' }, h('label', {}, 'Email'), email),
    h('div', { class: 'field' }, h('label', {}, 'Password'), password, isLogin ? null : h('span', { class: 'hint' }, '12–128 characters')),
    h(
      'div',
      { class: 'btn-row' },
      h('button', { class: 'btn btn--primary', type: 'submit' }, isLogin ? 'Sign in' : 'Create account'),
      h(
        'button',
        {
          class: 'btn btn--ghost',
          type: 'button',
          onclick: () => {
            ref.close();
            openAuth(isLogin ? 'register' : 'login');
          },
        },
        isLogin ? 'Create an account instead' : 'I already have an account',
      ),
    ),
  );
  const ref = openModal({ title: isLogin ? 'Sign in' : 'Create account', body: form });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clear(errorSlot);
    try {
      if (!isLogin) await register(email.value.trim(), password.value);
      const user = await login(email.value.trim(), password.value);
      ref.close();
      toast(`Signed in as ${user.email} (${user.role}).`);
    } catch (error) {
      add(errorSlot, errorBlock(error));
    }
  });
  setTimeout(() => email.focus(), 30);
};

/** Inline prompt shown where an action needs a signed-in EDITOR/ADMIN. */
export const editorHint = (what = 'make changes') => {
  const user = currentUser();
  if (!user) {
    return h(
      'div',
      { class: 'notice notice--info' },
      `Reading is public. To ${what}, `,
      h('button', { class: 'btn btn--sm', onclick: () => openAuth('login') }, 'sign in'),
      ' as an EDITOR or ADMIN.',
    );
  }
  if (user.role === 'VIEWER') {
    return h('div', { class: 'notice' }, `You are signed in as VIEWER, so the API answers 403 FORBIDDEN to writes. Ask an ADMIN to promote you to EDITOR to ${what}.`);
  }
  return null;
};
