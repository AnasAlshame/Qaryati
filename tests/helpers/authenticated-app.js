const express = require('express');

/**
 * TEST DOUBLE for Person 5's `requireAuthentication` middleware.
 *
 * Production code reads the actor only from `req.authenticatedUser`, which the real
 * middleware sets after verifying a JWT. Tests wrap the real app and inject a fixed user
 * so write endpoints can be exercised before authentication is merged into main.
 * This helper is never imported by `src/`.
 */
const FIXTURE_ACTOR = Object.freeze({
  id: 'fixture-editor-0001',
  email: 'fixture-editor@example.test',
  role: 'EDITOR',
  isActive: true,
});

const withActor = (app, actor = FIXTURE_ACTOR) => {
  const wrapper = express();
  wrapper.use((req, _res, next) => {
    req.authenticatedUser = { ...actor };
    next();
  });
  wrapper.use(app);
  return wrapper;
};

module.exports = { FIXTURE_ACTOR, withActor };
