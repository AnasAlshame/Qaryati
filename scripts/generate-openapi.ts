/**
 * Writes docs/openapi.yaml from src/docs/openapi-document.ts.
 *   npm run docs:openapi
 * tests/openapi-contract.test.js fails if the committed file is out of date.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stringify } from 'yaml';
import { buildOpenApiDocument } from '../src/docs/openapi-document';

const header =
  '# GENERATED FILE - do not edit by hand.\n' +
  '# Source: src/docs/openapi-document.ts (Zod validators + permission matrix).\n' +
  '# Regenerate with: npm run docs:openapi\n';

const target = resolve(__dirname, '../docs/openapi.yaml');
writeFileSync(target, header + stringify(buildOpenApiDocument(), { lineWidth: 0 }));
console.log(`Wrote ${target}`);
