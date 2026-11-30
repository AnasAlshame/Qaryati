/**
 * Privileged account provisioning: bootstrap of the first ADMIN and ADMIN-only
 * role/status management, with real JWTs against PostgreSQL.
 */
const { randomUUID } = require('node:crypto');
const request = require('supertest');
const { app } = require('../../src/app');
const { sequelize, connectDatabase, disconnectDatabase } = require('../../src/config/database');
const { initializeModels, AuditLog, User } = require('../../src/models');
const { userAdminService } = require('../../src/services/user-admin.service');
const { createSession, ensureRole, PASSWORD } = require('./helpers/auth-session');

const API = '/api/v1';
const GOVERNORATE_ID = 'c0000000-0000-4000-8000-0000000000c1';

describe('User administration', () => {
  let admin;

  const patchUser = (id, body, auth = admin.auth) =>
    request(app).patch(`${API}/users/${id}`).set('Authorization', auth).send(body);

  beforeAll(async () => {
    initializeModels(sequelize);
    await connectDatabase();
    await Promise.all(['ADMIN', 'EDITOR', 'VIEWER'].map(ensureRole));
    await sequelize.query(
      `INSERT INTO governorates (id, name_ar, name_en, created_at, updated_at)
       VALUES (:id, 'محافظة المستخدمين', 'Fixture Users Governorate', now(), now())
       ON CONFLICT DO NOTHING`,
      { replacements: { id: GOVERNORATE_ID } },
    );
    admin = await createSession('ADMIN');
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('bootstraps the first ADMIN from operator credentials, idempotently and with an audit entry', async () => {
    const email = `Bootstrap-${randomUUID()}@Example.test`;

    const first = await userAdminService.bootstrapAdmin(email, PASSWORD);
    const second = await userAdminService.bootstrapAdmin(email, PASSWORD);

    expect(first.created).toBe(true);
    expect(second).toEqual({ created: false, id: first.id });
    const login = await request(app).post(`${API}/auth/login`).send({ email: email.toLowerCase(), password: PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.data.user.role).toBe('ADMIN');
    const audit = await AuditLog.findOne({ where: { entityId: first.id }, raw: true });
    expect(audit).toMatchObject({ actorId: 'system:bootstrap-admin', action: 'CREATE', entityType: 'User' });
    expect(JSON.stringify(audit.changes)).not.toMatch(/password|scrypt/i);
  });

  it('refuses to bootstrap over an existing non-admin account', async () => {
    const viewer = await createSession('VIEWER');
    await expect(userAdminService.bootstrapAdmin(viewer.email, PASSWORD)).rejects.toThrow(/not an ADMIN/);
  });

  it('lets an ADMIN promote a self-registered VIEWER, which takes effect on the existing token', async () => {
    const email = `promote-${randomUUID()}@example.test`;
    const registered = await request(app).post(`${API}/auth/register`).send({ email, password: PASSWORD }).expect(201);
    const login = await request(app).post(`${API}/auth/login`).send({ email, password: PASSWORD }).expect(200);
    const token = `Bearer ${login.body.data.accessToken}`;
    const villageBody = { currentNameAr: `قرية ${randomUUID().slice(0, 8)}`, governorateId: GOVERNORATE_ID };

    expect((await request(app).post(`${API}/villages`).set('Authorization', token).send(villageBody)).status).toBe(403);

    const promoted = await patchUser(registered.body.data.id, { role: 'EDITOR' });
    expect(promoted.status).toBe(200);
    expect(promoted.body.data).toMatchObject({ email, role: 'EDITOR', isActive: true });

    expect((await request(app).post(`${API}/villages`).set('Authorization', token).send(villageBody)).status).toBe(201);

    const audit = await AuditLog.findOne({ where: { entityId: registered.body.data.id, entityType: 'User' }, raw: true });
    expect(audit).toMatchObject({ actorId: admin.user.id, actorRole: 'ADMIN', action: 'UPDATE' });
    expect(audit.changes.before.role).toBe('VIEWER');
    expect(audit.changes.after.role).toBe('EDITOR');
  });

  it('deactivates and reactivates an account', async () => {
    const target = await createSession('EDITOR');

    expect((await patchUser(target.user.id, { isActive: false })).body.data.isActive).toBe(false);
    expect((await request(app).get(`${API}/auth/me`).set('Authorization', target.auth)).status).toBe(401);

    await patchUser(target.user.id, { isActive: true }).expect(200);
    expect((await request(app).get(`${API}/auth/me`).set('Authorization', target.auth)).status).toBe(200);
  });

  it('stops an ADMIN from demoting or deactivating their own account', async () => {
    const response = await patchUser(admin.user.id, { role: 'VIEWER' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CANNOT_MODIFY_OWN_ACCOUNT');
    const row = await User.findByPk(admin.user.id, { include: ['role'] });
    expect(row.role.code).toBe('ADMIN');
  });

  it('denies user management to EDITORs and VIEWERs, including self-promotion', async () => {
    const editor = await createSession('EDITOR');
    const viewer = await createSession('VIEWER');

    const results = [
      await patchUser(editor.user.id, { role: 'ADMIN' }, editor.auth),
      await patchUser(viewer.user.id, { role: 'ADMIN' }, viewer.auth),
      await request(app).get(`${API}/users`).set('Authorization', editor.auth),
    ];
    expect(results.map(({ status }) => status)).toEqual([403, 403, 403]);
    const row = await User.findByPk(viewer.user.id, { include: ['role'] });
    expect(row.role.code).toBe('VIEWER');
  });

  it('lists users with filters and never exposes password hashes', async () => {
    const response = await request(app)
      .get(`${API}/users?role=ADMIN&isActive=true&limit=100`)
      .set('Authorization', admin.auth)
      .expect(200);

    expect(response.body.data.every(({ role, isActive }) => role === 'ADMIN' && isActive)).toBe(true);
    expect(response.body.data.map(({ id }) => id)).toContain(admin.user.id);
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|scrypt\$/);
  });

  it('validates the update body and target', async () => {
    const target = await createSession('VIEWER');

    expect((await patchUser(target.user.id, {})).status).toBe(400);
    expect((await patchUser(target.user.id, { role: 'SUPERUSER' })).status).toBe(400);
    expect((await patchUser(target.user.id, { email: 'x@example.test' })).status).toBe(400);
    const missing = await patchUser(randomUUID(), { role: 'EDITOR' });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('USER_NOT_FOUND');
  });
});
