'use strict';

const fs = require('fs');
const path = require('path');

describe('OpenAPI 3.1 Specification Contract & Consistency Verification', () => {
  const openapiPath = path.resolve(__dirname, '../docs/openapi.yaml');
  let openapiContent;

  beforeAll(() => {
    expect(fs.existsSync(openapiPath)).toBe(true);
    openapiContent = fs.readFileSync(openapiPath, 'utf8');
  });

  it('declares valid OpenAPI 3.1.0 root structure', () => {
    expect(openapiContent).toMatch(/^openapi:\s*3\.1\.0/m);
    expect(openapiContent).toMatch(/title:\s*Qaryati API/);
    expect(openapiContent).toMatch(/version:\s*0\.1\.0/);
  });

  it('documents all 10 Village Core and Health endpoints accurately', () => {
    const requiredEndpoints = [
      '/api/v1/health',
      '/api/v1/villages',
      '/api/v1/villages/{id}',
      '/api/v1/villages/{id}/names',
      '/api/v1/villages/{id}/names/{nameId}',
    ];

    for (const ep of requiredEndpoints) {
      expect(openapiContent).toContain(ep + ':');
    }

    // Verify HTTP methods
    expect(openapiContent).toMatch(/patch:\s*tags:\s*-\s*Villages/m);
    expect(openapiContent).toMatch(/delete:\s*tags:\s*-\s*Villages/m);
  });

  it('matches actual Zod validation constraints for name lengths (1-255) and nameOrigin (5000)', () => {
    // Current name Ar & En: 1-255
    expect(openapiContent).toMatch(/currentNameAr:[\s\S]*?minLength:\s*1[\s\S]*?maxLength:\s*255/);
    expect(openapiContent).toMatch(/currentNameEn:[\s\S]*?minLength:\s*1[\s\S]*?maxLength:\s*255/);

    // nameOrigin: max 5000 chars and OpenAPI 3.1 nullable type array [string, 'null']
    expect(openapiContent).toMatch(/nameOrigin:[\s\S]*?maxLength:\s*5000/);
    expect(openapiContent).toMatch(/type:\s*-\s*string\s*-\s*'null'/);

    // Village name secondary: 1-255
    expect(openapiContent).toMatch(/CreateVillageNameRequest:[\s\S]*?name:[\s\S]*?minLength:\s*1[\s\S]*?maxLength:\s*255/);
  });

  it('matches actual API response envelopes (success: true / false)', () => {
    expect(openapiContent).toMatch(/VillageSingleResponse:[\s\S]*?success:\s*type:\s*boolean/);
    expect(openapiContent).toMatch(/VillageListResponse:[\s\S]*?success:\s*type:\s*boolean[\s\S]*?pagination:/);
    expect(openapiContent).toMatch(/ErrorResponse:[\s\S]*?success:\s*type:\s*boolean[\s\S]*?error:/);
  });
});
