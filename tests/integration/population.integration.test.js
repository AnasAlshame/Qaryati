const { randomUUID } = require('node:crypto');
const { UniqueConstraintError } = require('sequelize');
const request = require('supertest');
const { createSession } = require('./helpers/auth-session');
// Real users in the test database, created in beforeAll; requests carry genuine signed JWTs.
let editor;
let admin;
let viewer;
const { app } = require('../../src/app');
const { sequelize, connectDatabase, disconnectDatabase } = require('../../src/config/database');
const { Governorate, PopulationRecord, Source, Village, initializeModels } = require('../../src/models');

const base = '/api/v1/population';

describe('Population PostgreSQL integration', () => {
  beforeAll(async () => {
    initializeModels(sequelize);
    await connectDatabase();
  });
  beforeAll(async () => {
    editor = await createSession('EDITOR');
    admin = await createSession('ADMIN');
    viewer = await createSession('VIEWER');
  });

  afterAll(disconnectDatabase);

  it('rejects concurrent copies of an identical citation, including long references', async () => {
    const title = `Duplicate citation ${randomUUID()}`;
    const reference = Array.from({ length: 128 }, () => randomUUID()).join(' ');
    const addSource = (body) => request(app).post('/api/v1/sources').set('Authorization', editor.auth).send(body);

    try {
      const attempts = await Promise.all([
        addSource({ title, reference }),
        addSource({ title: ` ${title} `, url: null, reference }),
      ]);
      expect(attempts.map(({ status }) => status).sort()).toEqual([201, 409]);
      const conflict = attempts.find(({ status }) => status === 409);
      expect(conflict.body.error.code).toBe('SOURCE_ALREADY_EXISTS');
      expect(await Source.count({ where: { title } })).toBe(1);

      await addSource({ title, reference: 'Different edition' }).expect(201);
    } finally {
      await Source.destroy({ where: { title } });
    }
  });

  it('persists history, enforces constraints, and implements the full HTTP lifecycle', async () => {
    const fixtureId = randomUUID();
    const titles = [`Census ${fixtureId}`, `Archive ${fixtureId}`];
    const governorate = await Governorate.create({ nameAr: fixtureId, nameEn: fixtureId });

    try {
      const village = await Village.create({ governorateId: governorate.id });
      const sources = [];
      for (const title of titles) {
        const response = await request(app).post('/api/v1/sources').set('Authorization', editor.auth)
          .send({ title, reference: 'Archive holdings' }).expect(201);
        sources.push(response.body.data);
      }
      const sourceList = await request(app).get('/api/v1/sources').expect(200);
      expect(sourceList.body.data.filter(({ title }) => titles.includes(title)).map(({ title }) => title))
        .toEqual([...titles].sort());

      const fetchHistory = () => request(app).get(`${base}/${village.id}`).expect(200);
      expect((await fetchHistory()).body.data).toEqual([]);

      const add = (body) => request(app).post(base).set('Authorization', editor.auth).send(body);
      const earlyInput = { villageId: village.id, sourceId: sources[0].id, year: 1922, population: 750 };
      const later = (await add({ ...earlyInput, year: 1945, population: 900 }).expect(201)).body.data;
      const attempts = await Promise.all([add(earlyInput), add(earlyInput)]);
      expect(attempts.map(({ status }) => status).sort()).toEqual([201, 409]);
      const early = attempts.find(({ status }) => status === 201).body.data;

      const history = (await fetchHistory()).body.data;
      expect(history.map(({ year }) => year)).toEqual([1922, 1945]);
      expect(history[0].source).toEqual({
        id: sources[0].id, title: titles[0], url: null, reference: 'Archive holdings',
      });

      const secondEstimate = { ...earlyInput, sourceId: sources[1].id, population: 760 };
      await add(secondEstimate).expect(201);
      const sameYear = (await fetchHistory()).body.data.filter(({ year }) => year === 1922);
      expect(sameYear.map(({ sourceId }) => sourceId)).toEqual(sources.map(({ id }) => id).sort());

      await expect(PopulationRecord.create(earlyInput)).rejects.toBeInstanceOf(UniqueConstraintError);
      await expect(Source.destroy({ where: { id: sources[0].id } }))
        .rejects.toMatchObject({ name: 'SequelizeForeignKeyConstraintError' });

      await request(app).put(`${base}/${later.id}`).set('Authorization', editor.auth).send(earlyInput).expect(409);
      const replacement = { ...earlyInput, year: 1931, population: 800 };
      const updated = await request(app).put(`${base}/${later.id}`).set('Authorization', editor.auth).send(replacement).expect(200);
      expect(updated.body.data).toMatchObject({ id: later.id, ...replacement });
      await request(app).delete(`${base}/${early.id}`).set('Authorization', editor.auth).expect(204);
      await request(app).delete(`${base}/${early.id}`).set('Authorization', editor.auth).expect(404);
      expect((await fetchHistory()).body.data.map(({ year }) => year)).toEqual([1922, 1931]);

      await village.destroy();
      expect(await PopulationRecord.count({ where: { villageId: village.id } })).toBe(0);
    } finally {
      await Village.destroy({ where: { governorateId: governorate.id } });
      await Source.destroy({ where: { title: titles } });
      await governorate.destroy();
    }
  });
});
