'use strict';

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('yaml');
const { Spectral } = require('@stoplight/spectral-core');
const { oas } = require('@stoplight/spectral-rulesets');

// Person 5's operations now live in the unified, generated specification.
const specPath = path.resolve(__dirname, '../docs/openapi.yaml');

const expectedOperations = [
  ['post', '/api/v1/auth/register', 'registerUser', false],
  ['post', '/api/v1/auth/login', 'loginUser', false],
  ['get', '/api/v1/auth/me', 'getMyProfile', true],
  ['get', '/api/v1/villages/{villageId}/agricultural-products', 'listAgriculturalProducts', false],
  ['post', '/api/v1/villages/{villageId}/agricultural-products', 'createAgriculturalProduct', true],
  ['get', '/api/v1/villages/{villageId}/agricultural-products/{productId}', 'getAgriculturalProduct', false],
  ['patch', '/api/v1/villages/{villageId}/agricultural-products/{productId}', 'updateAgriculturalProduct', true],
  ['delete', '/api/v1/villages/{villageId}/agricultural-products/{productId}', 'deleteAgriculturalProduct', true],
  ['get', '/api/v1/economy/{villageId}', 'listEconomicActivities', false],
  ['post', '/api/v1/economy/{villageId}', 'createEconomicActivity', true],
  ['get', '/api/v1/economy/{villageId}/{activityId}', 'getEconomicActivity', false],
  ['patch', '/api/v1/economy/{villageId}/{activityId}', 'updateEconomicActivity', true],
  ['delete', '/api/v1/economy/{villageId}/{activityId}', 'deleteEconomicActivity', true],
  ['get', '/api/v1/facilities', 'listFacilities', false],
  ['post', '/api/v1/facilities', 'createFacility', true],
  ['get', '/api/v1/facilities/{facilityId}', 'getFacility', false],
  ['patch', '/api/v1/facilities/{facilityId}', 'updateFacility', true],
  ['delete', '/api/v1/facilities/{facilityId}', 'deleteFacility', true],
];

const operations = (doc) =>
  Object.entries(doc.paths).flatMap(([pathKey, item]) =>
    ['get', 'post', 'patch', 'delete', 'put'].flatMap((method) =>
      item[method] ? [[method, pathKey, item[method]]] : [],
    ),
  );

const responseSchemaName = (operation, statusCode) =>
  operation.responses[statusCode].content['application/json'].schema.$ref;

const bodySchema = (doc, method, url) => {
  const ref = doc.paths[url][method].requestBody.content['application/json'].schema.$ref;
  return doc.components.schemas[ref.split('/').at(-1)];
};

describe('Person 5 operations in the unified OpenAPI 3.1 contract', () => {
  let document;
  let raw;
  let spectralResults;

  beforeAll(async () => {
    raw = fs.readFileSync(specPath, 'utf8');
    document = yaml.parse(raw, { uniqueKeys: true });
    const spectral = new Spectral();
    spectral.setRuleset(oas);
    spectralResults = await spectral.run(raw);
  });

  it('parses as OpenAPI 3.1 with distinct metadata', () => {
    expect(document.openapi).toBe('3.1.0');
    expect(document.info.title).toBe('Qaryati API - Palestinian Villages Knowledge Platform');
    expect(document.info.version).toBe('0.1.0');
    expect(document.components.securitySchemes.bearerAuth).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
    expect(fs.existsSync(path.resolve(__dirname, '../docs/openapi.yaml'))).toBe(true);
  });

  it('passes Spectral official OpenAPI ruleset without errors or warnings', () => {
    const errors = spectralResults.filter((item) => item.severity === 0);
    const warnings = spectralResults.filter((item) => item.severity === 1);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('documents all 18 Person 5 operations on the implemented paths', () => {
    const actual = operations(document).filter(([m, p]) =>
      expectedOperations.some(([em, ep]) => em === m && ep === p),
    );
    expect(actual).toHaveLength(18);
    expect(expectedOperations).toHaveLength(18);

    for (const [method, url, operationId] of expectedOperations) {
      expect(document.paths[url][method].operationId).toBe(operationId);
    }

    expect(actual.map(([m, p, op]) => [m, p, op.operationId]).sort()).toEqual(
      expectedOperations.map(([m, p, id]) => [m, p, id]).sort(),
    );
    expect(new Set(actual.map(([, , op]) => op.operationId)).size).toBe(18);
  });

  it('requires Bearer authentication only on protected operations', () => {
    for (const [method, url, , protectedRoute] of expectedOperations) {
      const op = document.paths[url][method];
      if (protectedRoute) {
        expect(op.security).toEqual([{ bearerAuth: [] }]);
        expect(op.responses['401']).toBeDefined();
        if (op.operationId !== 'getMyProfile') {
          expect(op.responses['403']).toBeDefined();
        }
      } else {
        expect(op.security).toBeUndefined();
      }
    }
  });

  it('models registration and login constraints and the login response', () => {
    const register = bodySchema(document, 'post', '/api/v1/auth/register');
    const login = bodySchema(document, 'post', '/api/v1/auth/login');
    expect(register.required).toEqual(['email', 'password']);
    expect(register.additionalProperties).toBe(false);
    expect(register.properties.email.maxLength).toBe(254);
    expect(register.properties.password).toMatchObject({ minLength: 12, maxLength: 128 });
    expect(login.properties.password).toMatchObject({ minLength: 1, maxLength: 128 });

    const loginOperation = document.paths['/api/v1/auth/login'].post;
    expect(responseSchemaName(loginOperation, '200')).toBe('#/components/schemas/LoginResponse');
    expect(document.components.schemas.LoginData.required).toEqual([
      'user', 'accessToken', 'tokenType', 'expiresIn',
    ]);
    expect(document.components.schemas.LoginData.properties.expiresIn.const).toBe(900);
    expect(loginOperation.responses['429']).toBeDefined();
  });

  it('models immutable parent assignments and nonempty PATCH requests', () => {
    for (const [url, name] of [
      ['/api/v1/villages/{villageId}/agricultural-products/{productId}', 'AgriculturalProductUpdate'],
      ['/api/v1/economy/{villageId}/{activityId}', 'EconomicActivityUpdate'],
      ['/api/v1/facilities/{facilityId}', 'FacilityUpdate'],
    ]) {
      const schema = bodySchema(document, 'patch', url);
      expect(schema).toBe(document.components.schemas[name]);
      expect(schema.minProperties).toBe(1);
      expect(schema.additionalProperties).toBe(false);
      expect(schema.properties.villageId).toBeUndefined();
    }
  });

  it('matches category enums, required fields, and field length bounds', () => {
    const schemas = document.components.schemas;
    expect(schemas.AgriculturalProductCreate.required).toEqual(['nameAr']);
    expect(schemas.EconomicActivityCreate.required).toEqual(['nameAr', 'sector']);
    expect(schemas.FacilityCreate.required).toEqual(['villageId', 'nameAr', 'category']);
    expect(schemas.EconomicActivityCreate.properties.sector.enum).toEqual([
      'AGRICULTURE', 'CRAFTS', 'INDUSTRY', 'TRADE', 'TOURISM', 'SERVICES', 'OTHER',
    ]);
    expect(schemas.FacilityCreate.properties.category.enum).toEqual([
      'EDUCATION', 'HEALTHCARE', 'RELIGIOUS', 'GOVERNMENT', 'COMMUNITY',
      'CULTURAL', 'SPORTS', 'TRANSPORT', 'UTILITIES', 'OTHER',
    ]);
    for (const name of ['AgriculturalProductCreate', 'EconomicActivityCreate', 'FacilityCreate']) {
      expect(schemas[name].properties.nameAr.maxLength).toBe(150);
      expect(schemas[name].properties.description.maxLength).toBe(5000);
    }
    expect(schemas.FacilityCreate.properties.addressAr.maxLength).toBe(255);
  });

  it('models pagination, village scoping, and optional sector/category filters', () => {
    const agricultural = document.paths['/api/v1/villages/{villageId}/agricultural-products'].get;
    const economy = document.paths['/api/v1/economy/{villageId}'].get;
    const facilities = document.paths['/api/v1/facilities'].get;

    for (const op of [agricultural, economy, facilities]) {
      const page = op.parameters.find((p) => p.name === 'page');
      const limit = op.parameters.find((p) => p.name === 'limit');
      expect(page.schema).toMatchObject({ minimum: 1, default: 1 });
      expect(limit.schema).toMatchObject({ minimum: 1, maximum: 100, default: 20 });
    }

    expect(facilities.parameters.find((p) => p.name === 'villageId')).toMatchObject({
      in: 'query', required: true,
    });
    expect(economy.parameters.find((p) => p.name === 'sector')).toMatchObject({
      in: 'query', required: false,
    });
    expect(facilities.parameters.find((p) => p.name === 'category')).toMatchObject({
      in: 'query', required: false,
    });
    expect(agricultural.parameters.find((p) => p.name === 'villageId')).toMatchObject({
      in: 'path', required: true,
    });
    expect(document.components.schemas.Pagination.required).toEqual([
      'page', 'limit', 'totalItems', 'totalPages',
    ]);
  });

  it('models JSON success envelopes, including no content for 204', () => {
    const schemas = document.components.schemas;
    for (const key of [
      'UserResponse', 'LoginResponse', 'AgriculturalProductResponse',
      'AgriculturalProductListResponse', 'EconomicActivityResponse',
      'EconomicActivityListResponse', 'FacilityResponse', 'FacilityListResponse',
    ]) {
      expect(schemas[key].properties.success.const).toBe(true);
      expect(schemas[key].required).toContain('data');
    }
    for (const [, , op] of operations(document)) {
      if (op.responses['204']) {
        expect(op.responses['204'].content).toBeUndefined();
      }
    }
    expect(schemas.ErrorResponse.properties.success.const).toBe(false);
  });

  it('resolves every local $ref within the specification', () => {
    const refs = [];
    const collect = (value) => {
      if (!value || typeof value !== 'object') return;
      for (const [key, child] of Object.entries(value)) {
        if (key === '$ref') refs.push(child);
        else collect(child);
      }
    };
    collect(document);
    expect(refs.length).toBeGreaterThan(30);
    for (const reference of refs) {
      expect(reference.startsWith('#/components/')).toBe(true);
      const target = reference.slice(2).split('/').reduce((node, key) => node?.[key], document);
      expect(target).toBeDefined();
    }
  });
});
