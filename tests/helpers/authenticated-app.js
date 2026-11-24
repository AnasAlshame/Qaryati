const express = require('express');

/**
 * TEST DOUBLE for Person 5's authentication middleware.
 *
 * Production code reads the actor only from `req.user`, which real auth middleware
 * sets after verifying a token. Tests wrap the real app and inject a fixed actor so
 * write endpoints can be exercised before authentication is merged. This helper is
 * never imported by `src/`.
 */
const FIXTURE_ACTOR = Object.freeze({
  id: 'fixture-editor-0001',
  role: 'EDITOR',
});

const withActor = (app, actor = FIXTURE_ACTOR) => {
  const wrapper = express();
  wrapper.use((req, _res, next) => {
    req.user = { ...actor };
    next();
  });
  wrapper.use(app);
  return wrapper;
};

module.exports = { FIXTURE_ACTOR, withActor };
