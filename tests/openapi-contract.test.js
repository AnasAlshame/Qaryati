'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('yaml');
const { Spectral } = require('@stoplight/spectral-core');
const { oas } = require('@stoplight/spectral-rulesets');

describe('OpenAPI 3.1 Specification Standards-Compliant Parser & Contract Verification', () => {
  const openapiPath = path.resolve(__dirname, '../docs/openapi.yaml');
  let openapiRaw;
  let parsedDoc;
  let spectral;
  let spectralResults;

  beforeAll(async () => {
    expect(fs.existsSync(openapiPath)).toBe(true);
    openapiRaw = fs.readFileSync(openapiPath, 'utf8');

    // 1. Strict YAML parsing with duplicate key detection
    parsedDoc = yaml.parse(openapiRaw, { uniqueKeys: true });

    // 2. Official Spectral OpenAPI Validator with OAS ruleset
    spectral = new Spectral();
    spectral.setRuleset(oas);
    spectralResults = await spectral.run(openapiRaw);
  });

  it('parses valid YAML with zero duplicate keys and valid OpenAPI 3.1.0 root structure', () => {
    expect(parsedDoc).toBeDefined();
    expect(parsedDoc.openapi).toBe('3.1.0');
    expect(parsedDoc.info.title).toBe('Qaryati API - Palestinian Villages Knowledge Platform');
    expect(parsedDoc.info.version).toBe('0.1.0');
    expect(parsedDoc.info.contact).toBeDefined();
    expect(parsedDoc.info.contact.url).toBe('https://github.com/AnasAlshame/Qaryati');
    expect(Array.isArray(parsedDoc.servers)).toBe(true);
    expect(parsedDoc.servers.length).toBeGreaterThanOrEqual(1);
  });

  it('passes official Spectral OpenAPI validator with ZERO errors and ZERO warnings', () => {
    const errors = spectralResults.filter((r) => r.severity === 0);
    const warnings = spectralResults.filter((r) => r.severity === 1);
    expect(errors).toHaveLength(0);
    expect(warnings).toHaveLength(0);
  });

  it('verifies that all local $ref references resolve correctly to declared components', () => {
    // Collect all declared component schemas
    const schemaKeys = new Set(Object.keys(parsedDoc.components.schemas));
    const responseKeys = new Set(Object.keys(parsedDoc.components.responses));

    // Recursively collect all $ref in document
    const foundRefs = [];
    function scanRefs(obj) {
      if (!obj || typeof obj !== 'object') return;
      for (const [k, v] of Object.entries(obj)) {
        if (k === '$ref' && typeof v === 'string') {
          foundRefs.push(v);
        } else {
          scanRefs(v);
        }
      }
    }
    scanRefs(parsedDoc);

    expect(foundRefs.length).toBeGreaterThanOrEqual(10);
    for (const ref of foundRefs) {
      if (ref.startsWith('#/components/schemas/')) {
        const key = ref.replace('#/components/schemas/', '');
        expect(schemaKeys.has(key)).toBe(true);
      } else if (ref.startsWith('#/components/responses/')) {
        const key = ref.replace('#/components/responses/', '');
        expect(responseKeys.has(key)).toBe(true);
      } else {
        throw new Error(`Unexpected ref format: ${ref}`);
      }
    }
  });

  it('documents all 10 Village Core and Health operations with their stable operationIds', () => {
    const expectedOperations = [
      { path: '/api/v1/health', method: 'get', opId: 'getHealth' },
      { path: '/api/v1/villages', method: 'post', opId: 'createVillage' },
      { path: '/api/v1/villages', method: 'get', opId: 'listVillages' },
      { path: '/api/v1/villages/{id}', method: 'get', opId: 'getVillageById' },
      { path: '/api/v1/villages/{id}', method: 'patch', opId: 'updateVillage' },
      { path: '/api/v1/villages/{id}', method: 'delete', opId: 'deleteVillage' },
      { path: '/api/v1/villages/{id}/names', method: 'get', opId: 'listVillageNames' },
      { path: '/api/v1/villages/{id}/names', method: 'post', opId: 'createVillageName' },
      { path: '/api/v1/villages/{id}/names/{nameId}', method: 'patch', opId: 'updateVillageName' },
      { path: '/api/v1/villages/{id}/names/{nameId}', method: 'delete', opId: 'deleteVillageName' },
    ];

    // The unified specification documents every module; Person 1's operations must all
    // be present with unchanged operationIds (full coverage is checked in
    // tests/openapi-generated.test.js).
    for (const { path: pathKey, method, opId } of expectedOperations) {
      expect(parsedDoc.paths[pathKey][method].operationId).toBe(opId);
    }
  });

  it('strictly matches Zod validator constraints (1-255 name lengths, 5000 max nameOrigin)', () => {
    const schemas = parsedDoc.components.schemas;

    // CreateVillageRequest
    const createReq = schemas.CreateVillageRequest.properties;
    expect(createReq.currentNameAr.minLength).toBe(1);
    expect(createReq.currentNameAr.maxLength).toBe(255);
    expect(createReq.currentNameEn.minLength).toBe(1);
    expect(createReq.currentNameEn.maxLength).toBe(255);
    expect(createReq.nameOrigin.maxLength).toBe(5000);
    expect(createReq.nameOrigin.type).toEqual(['string', 'null']);

    // UpdateVillageRequest
    const updateReq = schemas.UpdateVillageRequest.properties;
    expect(updateReq.currentNameAr.minLength).toBe(1);
    expect(updateReq.currentNameAr.maxLength).toBe(255);
    expect(updateReq.nameOrigin.maxLength).toBe(5000);
    expect(updateReq.nameOrigin.type).toEqual(['string', 'null']);

    // CreateVillageNameRequest
    const createNameReq = schemas.CreateVillageNameRequest.properties;
    expect(createNameReq.name.minLength).toBe(1);
    expect(createNameReq.name.maxLength).toBe(255);
    expect(createNameReq.type.enum).toEqual([
      'ALTERNATIVE',
      'HISTORICAL',
      'TRANSLITERATION',
      'FORMER',
    ]);
  });

  it('strictly matches JSON response envelopes (success, data, pagination, error)', () => {
    const schemas = parsedDoc.components.schemas;

    // Single response
    expect(schemas.VillageSingleResponse.required).toEqual(['success', 'data']);
    expect(schemas.VillageSingleResponse.properties.success.type).toBe('boolean');

    // List response
    expect(schemas.VillageListResponse.required).toEqual(['success', 'data', 'pagination']);
    expect(schemas.VillageListResponse.properties.success.type).toBe('boolean');
    expect(schemas.VillageListResponse.properties.pagination.$ref).toBe('#/components/schemas/PaginationMetadata');

    // Error response
    expect(schemas.ErrorResponse.required).toEqual(['success', 'error']);
    expect(schemas.ErrorResponse.properties.success.type).toBe('boolean');
    expect(schemas.ErrorResponse.properties.error.$ref).toBe('#/components/schemas/ErrorObject');
  });

  it('documents bearer security exactly where the permission matrix requires authentication', () => {
    const { PERMISSION_MATRIX } = require('./helpers/permission-matrix');
    expect(parsedDoc.components.securitySchemes.bearerAuth).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
    for (const [pathKey, pathItem] of Object.entries(parsedDoc.paths)) {
      for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
        if (!pathItem[method]) continue;
        const route = pathKey.replace(/^\/api\/v1/, '').replace(/\{(\w+)\}/g, ':$1') || '/';
        // Compare templates with parameter names ignored (e.g. /population/:id vs :villageId).
        const shape = (key) => key.replace(/:[^/]+/g, ':param');
        const policy = Object.entries(PERMISSION_MATRIX).find(
          ([key]) => shape(key) === shape(`${method.toUpperCase()} ${route}`),
        )?.[1];
        expect(policy).toBeDefined();
        if (policy === 'PUBLIC') {
          expect(pathItem[method].security).toBeUndefined();
        } else {
          expect(pathItem[method].security).toEqual([{ bearerAuth: [] }]);
          expect(pathItem[method].responses['401'].$ref).toBe('#/components/responses/UnauthorizedError');
          if (policy === 'EDITOR' || policy === 'ADMIN') {
            expect(pathItem[method].responses['403'].$ref).toBe('#/components/responses/ForbiddenError');
          }
        }
      }
    }
  });

  it('negative test: Spectral validator correctly rejects an intentionally broken OpenAPI fixture', async () => {
    // Create an invalid fixture missing required 'info.version' and having an invalid path
    const invalidYaml = `
openapi: 3.1.0
info:
  title: Broken API
paths:
  invalid-path-without-slash: {}
`;

    const brokenResults = await spectral.run(invalidYaml);
    const brokenErrors = brokenResults.filter((r) => r.severity === 0);
    expect(brokenErrors.length).toBeGreaterThanOrEqual(1);
    expect(brokenErrors.some((e) => e.code === 'oas3-schema')).toBe(true);
  });
});
