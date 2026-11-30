/**
 * The committed OpenAPI document must equal what the code generates: request schemas
 * from the real Zod validators, security from the permission matrix, and one
 * operation per registered route. Run `npm run docs:openapi` after changing an API.
 * Spectral validation runs in tests/openapi-contract.test.js; swagger-parser (ESM-only)
 * runs through `npm run docs:openapi:validate`.
 */
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('yaml');
const request = require('supertest');
const { z } = require('zod');
const { buildOpenApiDocument } = require('../src/docs/openapi-document');
const { PERMISSION_MATRIX } = require('./helpers/permission-matrix');
const { createVillageSchema } = require('../src/validators/village.validator');
const { app } = require('../src/app');

const specPath = path.resolve(__dirname, '../docs/openapi.yaml');
const committed = yaml.parse(fs.readFileSync(specPath, 'utf8'));
const generated = JSON.parse(JSON.stringify(buildOpenApiDocument()));
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const operationsOf = (doc) =>
  Object.entries(doc.paths).flatMap(([p, item]) =>
    METHODS.filter((m) => item[m]).map((m) => ({ method: m, path: p, op: item[m] })),
  );
// Path templates compared with parameter names ignored.
const shape = (key) => key.replace(/\{[^/}]+\}|:[^/]+/g, ':param');

describe('Generated OpenAPI document', () => {
  it('is up to date with the code (run `npm run docs:openapi` if this fails)', () => {
    expect(committed).toEqual(generated);
  });

  it('documents exactly one operation per registered endpoint', () => {
    const documented = operationsOf(committed).map(({ method, path: p }) =>
      shape(`${method.toUpperCase()} ${p.replace(/^\/api\/v1/, '') || '/'}`),
    );
    const registered = Object.keys(PERMISSION_MATRIX).map(shape);
    expect(documented.sort()).toEqual(registered.sort());
    const operationIds = operationsOf(committed).map(({ op }) => op.operationId);
    expect(new Set(operationIds).size).toBe(operationIds.length);
  });

  it('describes every operation with tags, summary, description and a success response', () => {
    for (const { method, path: p, op } of operationsOf(committed)) {
      const at = `${method} ${p}`;
      expect({ at, described: Boolean(op.tags?.length && op.summary && op.description) }).toEqual({
        at,
        described: true,
      });
      expect(Object.keys(op.responses).some((code) => /^2\d\d$/.test(code))).toBe(true);
    }
  });

  it('derives request bodies from the same Zod validators the routes use', () => {
    const fromZod = z.toJSONSchema(createVillageSchema.shape.body, { io: 'input' });
    const documented = committed.components.schemas.CreateVillageRequest;
    expect(documented.required).toEqual(fromZod.required);
    expect(documented.additionalProperties).toBe(false);
    expect(Object.keys(documented.properties).sort()).toEqual(Object.keys(fromZod.properties).sort());
  });

  it('documents the standard 401 response, with its Bearer challenge, on protected operations', () => {
    for (const { op } of operationsOf(committed)) {
      if (op.security) {
        expect(op.responses['401'].$ref).toBe('#/components/responses/UnauthorizedError');
      }
    }
    expect(committed.components.responses.UnauthorizedError.headers['WWW-Authenticate']).toBeDefined();
  });

  it('serves the same document publicly at GET /api/v1/openapi.json', async () => {
    const response = await request(app).get('/api/v1/openapi.json').expect(200);
    expect(response.body).toEqual(committed);
  });
});
