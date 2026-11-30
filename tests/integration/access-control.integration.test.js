/**
 * System-wide access control, run against the real stack: Express app, JWT
 * verification, users and roles in the isolated PostgreSQL test database. Nothing in
 * the authentication path is mocked or bypassed.
 */
const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { app } = require('../../src/app');
const { sequelize, connectDatabase, disconnectDatabase } = require('../../src/config/database');
const { initializeModels, Governorate, User, AuditLog } = require('../../src/models');
const { getJwtSecret } = require('../../src/config/jwt-secret');
const { createSession, ensureRole, PASSWORD } = require('./helpers/auth-session');
const { PERMISSION_MATRIX } = require('../helpers/permission-matrix');

const API = '/api/v1';
const GOVERNORATE_ID = 'c0000000-0000-4000-8000-0000000000a1';
const UNAUTHORIZED_BODY = {
  success: false,
  error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
};
const FORBIDDEN_BODY = {
  success: false,
  error: { code: 'FORBIDDEN', message: 'Insufficient permissions' },
};

const MUTABLE_TABLES = [
  'villages', 'village_names', 'geographies', 'nearby_places', 'sources',
  'population_records', 'historical_overviews', 'historical_events', 'heritage_items',
  'landmarks', 'agricultural_products', 'economic_activities', 'facilities', 'audit_logs',
];

const tableCounts = async () => {
  const counts = {};
  for (const table of MUTABLE_TABLES) {
    const [[row]] = await sequelize.query(`SELECT count(*)::int AS n FROM "${table}"`);
    counts[table] = row.n;
  }
  return counts;
};

const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

const send = (method, path, authorization, body = {}) => {
  let call = request(app)[method.toLowerCase()](`${API}${path}`);
  if (authorization) call = call.set('Authorization', authorization);
  return method === 'GET' || method === 'DELETE' ? call : call.send(body);
};

describe('System-wide access control (real JWT, real PostgreSQL)', () => {
  let editor;
  let admin;
  let viewer;
  let villageId;

  const resolvePath = (template) =>
    template
      .replace(':villageId', villageId)
      .replace(/^\/villages\/:id/, `/villages/${villageId}`)
      .replace(/:[A-Za-z]+/g, () => randomUUID());

  const protectedEndpoints = () =>
    Object.entries(PERMISSION_MATRIX)
      .filter(([, policy]) => policy === 'EDITOR' || policy === 'ADMIN')
      .map(([key, policy]) => {
        const [method, template] = key.split(' ');
        return { key, method, template, policy };
      });

  beforeAll(async () => {
    initializeModels(sequelize);
    await connectDatabase();
    await Promise.all(['ADMIN', 'EDITOR', 'VIEWER'].map(ensureRole));
    await Governorate.findOrCreate({
      where: { id: GOVERNORATE_ID },
      defaults: { id: GOVERNORATE_ID, nameAr: 'محافظة اختبار الصلاحيات', nameEn: 'Access Control Fixture' },
    });
    editor = await createSession('EDITOR', { viaLogin: true });
    admin = await createSession('ADMIN', { viaLogin: true });
    viewer = await createSession('VIEWER', { viaLogin: true });
  });

  beforeEach(async () => {
    const created = await send('POST', '/villages', editor.auth, {
      currentNameAr: `قرية صلاحيات ${randomUUID().slice(0, 8)}`,
      governorateId: GOVERNORATE_ID,
    });
    expect(created.status).toBe(201);
    villageId = created.body.data.id;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  describe('permission matrix enforcement on every protected endpoint', () => {
    it('rejects anonymous requests with 401 and a Bearer challenge, changing nothing', async () => {
      const before = await tableCounts();

      for (const { key, method, template } of protectedEndpoints()) {
        const response = await send(method, resolvePath(template), undefined);
        expect({ key, status: response.status, body: response.body }).toEqual({
          key,
          status: 401,
          body: UNAUTHORIZED_BODY,
        });
        expect(response.headers['www-authenticate']).toBe('Bearer realm="qaryati-api"');
      }

      expect(await tableCounts()).toEqual(before);
    });

    it('rejects VIEWER tokens with 403 on every protected endpoint, changing nothing', async () => {
      const before = await tableCounts();

      for (const { key, method, template } of protectedEndpoints()) {
        const response = await send(method, resolvePath(template), viewer.auth);
        expect({ key, status: response.status, body: response.body }).toEqual({
          key,
          status: 403,
          body: FORBIDDEN_BODY,
        });
      }

      expect(await tableCounts()).toEqual(before);
    });

    it('rejects EDITOR tokens on ADMIN-only endpoints', async () => {
      const adminOnly = protectedEndpoints().filter(({ policy }) => policy === 'ADMIN');
      expect(adminOnly.map(({ key }) => key).sort()).toEqual([
        'DELETE /villages/:id',
        'GET /audit-logs',
        'GET /users',
        'PATCH /users/:id',
      ]);

      for (const { key, method, template } of adminOnly) {
        const response = await send(method, resolvePath(template), editor.auth, { role: 'ADMIN' });
        expect({ key, status: response.status, body: response.body }).toEqual({
          key,
          status: 403,
          body: FORBIDDEN_BODY,
        });
      }
      expect((await send('GET', `/villages/${villageId}`)).status).toBe(200);
    });
  });

  describe('invalid and forged tokens', () => {
    const now = () => Math.floor(Date.now() / 1000);
    const claims = { issuer: 'qaryati-api', audience: 'qaryati-client', algorithm: 'HS256' };

    const cases = () => [
      ['no Authorization header', undefined],
      ['empty Bearer value', 'Bearer '],
      ['non-Bearer scheme', `Basic ${Buffer.from('a:b').toString('base64')}`],
      ['malformed token', 'Bearer not.a-jwt'],
      ['two-segment token', `Bearer ${editor.token.split('.').slice(0, 2).join('.')}`],
      ['token signed with a different secret', `Bearer ${jwt.sign({}, 'x'.repeat(48), { ...claims, subject: editor.user.id, expiresIn: '15m' })}`],
      ['unsigned alg=none token', `Bearer ${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ sub: admin.user.id, iss: 'qaryati-api', aud: 'qaryati-client', iat: now(), exp: now() + 900 })}.AAAA`],
      ['expired token', `Bearer ${jwt.sign({ iat: now() - 3600 }, getJwtSecret(), { ...claims, subject: editor.user.id, expiresIn: '15m' })}`],
      ['token older than the 15-minute max age with no exp', `Bearer ${jwt.sign({ iat: now() - 3600 }, getJwtSecret(), { ...claims, subject: editor.user.id })}`],
      ['wrong issuer', `Bearer ${jwt.sign({}, getJwtSecret(), { ...claims, issuer: 'someone-else', subject: editor.user.id, expiresIn: '15m' })}`],
      ['wrong audience', `Bearer ${jwt.sign({}, getJwtSecret(), { ...claims, audience: 'other-client', subject: editor.user.id, expiresIn: '15m' })}`],
      ['HS512 instead of HS256', `Bearer ${jwt.sign({}, getJwtSecret(), { ...claims, algorithm: 'HS512', subject: editor.user.id, expiresIn: '15m' })}`],
      ['non-UUID subject', `Bearer ${jwt.sign({}, getJwtSecret(), { ...claims, subject: 'admin', expiresIn: '15m' })}`],
      ['valid signature for a user that does not exist', `Bearer ${jwt.sign({}, getJwtSecret(), { ...claims, subject: randomUUID(), expiresIn: '15m' })}`],
      ['oversized token', `Bearer ${'a'.repeat(3000)}.${'b'.repeat(1000)}.${'c'.repeat(200)}`],
    ];

    it('rejects every invalid token with the same 401 body on writes and on /auth/me', async () => {
      const before = await tableCounts();

      for (const [label, authorization] of cases()) {
        const write = await send('POST', '/sources', authorization, { title: 'Forged', reference: label });
        const me = await send('GET', '/auth/me', authorization);
        expect({ label, write: [write.status, write.body], me: [me.status, me.body] }).toEqual({
          label,
          write: [401, UNAUTHORIZED_BODY],
          me: [401, UNAUTHORIZED_BODY],
        });
      }

      expect(await tableCounts()).toEqual(before);
    });

    it('issues 15-minute HS256 tokens bound to issuer, audience and user', async () => {
      const decoded = jwt.decode(editor.token, { complete: true });

      expect(decoded.header.alg).toBe('HS256');
      expect(decoded.payload).toMatchObject({
        sub: editor.user.id,
        iss: 'qaryati-api',
        aud: 'qaryati-client',
      });
      expect(decoded.payload.exp - decoded.payload.iat).toBe(900);
      expect(Object.keys(decoded.payload).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'sub']);
    });
  });

  describe('authorized operations with real login tokens', () => {
    it('lets an EDITOR curate every module and attributes audited writes to that user', async () => {
      const auth = editor.auth;
      const expectStatus = async (promise, status) => {
        const response = await promise;
        expect({ status: response.status, body: response.body }).toMatchObject({ status });
        return response.body.data;
      };

      await expectStatus(send('PATCH', `/villages/${villageId}`, auth, { nameOrigin: 'Fixture origin' }), 200);
      const name = await expectStatus(
        send('POST', `/villages/${villageId}/names`, auth, { name: 'Fixture Alias', language: 'en', type: 'ALTERNATIVE' }),
        201,
      );
      await expectStatus(send('PATCH', `/villages/${villageId}/names/${name.id}`, auth, { name: 'Fixture Alias 2' }), 200);
      await expectStatus(send('DELETE', `/villages/${villageId}/names/${name.id}`, auth), 204);

      await expectStatus(send('PUT', `/geography/${villageId}`, auth, { latitude: 31.9, longitude: 35.2 }), 201);
      const place = await expectStatus(send('POST', `/nearby-places/${villageId}`, auth, { name: 'Fixture City', type: 'CITY', distanceKm: 4 }), 201);
      await expectStatus(send('PATCH', `/nearby-places/${villageId}/${place.id}`, auth, { distanceKm: 5 }), 200);
      await expectStatus(send('DELETE', `/nearby-places/${villageId}/${place.id}`, auth), 204);

      const source = await expectStatus(
        send('POST', '/sources', auth, { title: `Access fixture ${randomUUID()}`, reference: 'Archive' }),
        201,
      );
      const record = await expectStatus(
        send('POST', '/population', auth, { villageId, sourceId: source.id, year: 1945, population: 900 }),
        201,
      );
      await expectStatus(
        send('PUT', `/population/${record.id}`, auth, { villageId, sourceId: source.id, year: 1946, population: 910 }),
        200,
      );
      await expectStatus(send('DELETE', `/population/${record.id}`, auth), 204);

      const event = await expectStatus(
        send('POST', '/history', auth, { entryType: 'EVENT', villageId, title: 'Fixture event', startDate: { year: 1948 } }),
        201,
      );
      const heritage = await expectStatus(send('POST', '/heritage', auth, { villageId, category: 'FOOD', name: 'Fixture dish' }), 201);
      const landmark = await expectStatus(send('POST', '/landmarks', auth, { villageId, type: 'SPRING', name: 'Fixture spring' }), 201);

      const product = await expectStatus(
        send('POST', `/villages/${villageId}/agricultural-products`, auth, { nameAr: 'زيتون', nameEn: 'Olives' }),
        201,
      );
      await expectStatus(send('DELETE', `/villages/${villageId}/agricultural-products/${product.id}`, auth), 204);
      const activity = await expectStatus(
        send('POST', `/economy/${villageId}`, auth, { nameAr: 'صناعة الصابون', nameEn: 'Soap Production', sector: 'INDUSTRY' }),
        201,
      );
      await expectStatus(send('DELETE', `/economy/${villageId}/${activity.id}`, auth), 204);
      const facility = await expectStatus(
        send('POST', '/facilities', auth, { villageId, nameAr: 'مركز صحي', nameEn: 'Health Center', category: 'HEALTHCARE' }),
        201,
      );
      await expectStatus(send('DELETE', `/facilities/${facility.id}`, auth), 204);

      const audits = await AuditLog.findAll({
        where: { entityId: [event.id, heritage.id, landmark.id] },
        raw: true,
      });
      expect(audits).toHaveLength(3);
      for (const audit of audits) {
        expect(audit).toMatchObject({ actorId: editor.user.id, actorRole: 'EDITOR' });
      }
    });

    it('lets only an ADMIN delete a whole village', async () => {
      expect((await send('DELETE', `/villages/${villageId}`, admin.auth)).status).toBe(204);
      expect((await send('GET', `/villages/${villageId}`)).status).toBe(404);
    });

    it('keeps intended read endpoints public', async () => {
      const reads = [
        '/villages', `/villages/${villageId}`, `/villages/${villageId}/names`, '/sources',
        `/population/${villageId}`, `/history/${villageId}`, `/heritage/${villageId}`,
        `/landmarks/${villageId}`, `/nearby-places/${villageId}`, `/villages/${villageId}/agricultural-products`,
        `/economy/${villageId}`, `/facilities?villageId=${villageId}`, '/health',
      ];
      for (const path of reads) {
        const response = await send('GET', path);
        expect({ path, status: response.status }).toEqual({ path, status: 200 });
      }
    });
  });

  describe('privilege escalation attempts', () => {
    it('ignores self-assigned roles at registration and always creates a VIEWER', async () => {
      const email = `escalate-${randomUUID()}@example.test`;

      for (const extra of [{ role: 'ADMIN' }, { roleId: randomUUID() }, { isActive: true, role: 'EDITOR' }]) {
        const response = await send('POST', '/auth/register', undefined, { email, password: PASSWORD, ...extra });
        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
      }
      expect(await User.count({ where: { email } })).toBe(0);

      const registered = await send('POST', '/auth/register', undefined, { email, password: PASSWORD });
      expect(registered.status).toBe(201);
      expect(registered.body.data.role).toBe('VIEWER');
      const login = await send('POST', '/auth/login', undefined, { email, password: PASSWORD });
      const write = await send('POST', '/villages', `Bearer ${login.body.data.accessToken}`, {
        currentNameAr: 'محاولة', governorateId: GOVERNORATE_ID,
      });
      expect(write.status).toBe(403);
    });

    it('rejects a token whose payload was edited to impersonate an ADMIN', async () => {
      const [header, payload, signature] = viewer.token.split('.');
      const claimsJson = JSON.parse(Buffer.from(payload, 'base64url').toString());
      const forged = [header, base64url({ ...claimsJson, sub: admin.user.id }), signature].join('.');

      const response = await send('DELETE', `/villages/${villageId}`, `Bearer ${forged}`);

      expect(response.status).toBe(401);
      expect((await send('GET', `/villages/${villageId}`)).status).toBe(200);
    });

    it('never trusts client-supplied actor or role headers', async () => {
      const response = await request(app)
        .post(`${API}/landmarks`)
        .set('Authorization', viewer.auth)
        .set('X-User-Id', admin.user.id)
        .set('X-User-Role', 'ADMIN')
        .set('X-Forwarded-User', admin.email)
        .send({ villageId, type: 'SPRING', name: 'Header spoof' });

      expect(response.status).toBe(403);
    });

    it('rejects actor fields in request bodies and records the authenticated actor', async () => {
      const spoofed = await send('POST', '/heritage', editor.auth, {
        villageId, category: 'CRAFT', name: 'Spoofed craft', actorId: admin.user.id, actorRole: 'ADMIN',
      });
      expect(spoofed.status).toBe(400);

      const accepted = await send('POST', '/heritage', editor.auth, { villageId, category: 'CRAFT', name: 'Real craft' });
      expect(accepted.status).toBe(201);
      const audit = await AuditLog.findOne({ where: { entityId: accepted.body.data.id }, raw: true });
      expect(audit).toMatchObject({ actorId: editor.user.id, actorRole: 'EDITOR' });
    });

    it('applies a demotion to an already-issued token on the next request', async () => {
      const curator = await createSession('EDITOR');
      const before = await send('POST', '/sources', curator.auth, { title: `Demotion ${randomUUID()}`, reference: 'r' });
      expect(before.status).toBe(201);

      const viewerRole = await ensureRole('VIEWER');
      await User.update({ roleId: viewerRole.id }, { where: { id: curator.user.id } });

      const after = await send('POST', '/sources', curator.auth, { title: `Demotion ${randomUUID()}`, reference: 'r' });
      expect(after.status).toBe(403);
    });

    it('locks out a deactivated account immediately, for both existing tokens and login', async () => {
      const curator = await createSession('EDITOR', { viaLogin: true });
      await User.update({ isActive: false }, { where: { id: curator.user.id } });

      const write = await send('POST', '/sources', curator.auth, { title: `Inactive ${randomUUID()}`, reference: 'r' });
      const me = await send('GET', '/auth/me', curator.auth);
      const login = await send('POST', '/auth/login', undefined, { email: curator.email, password: PASSWORD });

      expect([write.status, me.status, login.status]).toEqual([401, 401, 401]);
      expect(login.body.error.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('credential storage and error hygiene', () => {
    it('stores only salted scrypt hashes and never returns them', async () => {
      // The User model's default scope hides the hash, so read the column directly.
      const storedHash = async (id) => {
        const [[row]] = await sequelize.query('SELECT password_hash FROM users WHERE id = :id', { replacements: { id } });
        return row.password_hash;
      };
      const hash = await storedHash(editor.user.id);
      expect(hash).toMatch(/^scrypt\$32768\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
      expect(hash).not.toContain(PASSWORD);

      const other = await createSession('EDITOR');

      const fresh = await send('POST', '/auth/register', undefined, {
        email: `salt-${randomUUID()}@example.test`, password: PASSWORD,
      });
      // Same password, different users: unique salts give different hashes.
      expect(await storedHash(fresh.body.data.id)).not.toBe(await storedHash(other.user.id));

      const login = await send('POST', '/auth/login', undefined, { email: editor.email, password: PASSWORD });
      const me = await send('GET', '/auth/me', editor.auth);
      for (const body of [login.body, me.body, fresh.body]) {
        expect(JSON.stringify(body)).not.toMatch(/passwordHash|password_hash|scrypt\$/);
      }
      expect(login.headers['cache-control']).toBe('no-store');
    });

    it('gives the same answer for an unknown email and a wrong password', async () => {
      const unknown = await send('POST', '/auth/login', undefined, { email: `nobody-${randomUUID()}@example.test`, password: PASSWORD });
      const wrong = await send('POST', '/auth/login', undefined, { email: editor.email, password: `${PASSWORD}x` });

      expect([unknown.status, wrong.status]).toEqual([401, 401]);
      expect(unknown.body).toEqual(wrong.body);
    });

    it('does not leak stack traces or internals in error responses', async () => {
      const responses = [
        await send('POST', '/villages', editor.auth, { currentNameAr: 'x', governorateId: 'not-a-uuid' }),
        await request(app).post(`${API}/villages`).set('Authorization', editor.auth).set('Content-Type', 'application/json').send('{"broken"'),
        await send('POST', '/villages', 'Bearer x.y.z'),
      ];
      for (const response of responses) {
        expect(response.status).toBeGreaterThanOrEqual(400);
        expect(JSON.stringify(response.body)).not.toMatch(/at \w+ \(|node_modules|Sequelize|stack/i);
      }
    });
  });
});
