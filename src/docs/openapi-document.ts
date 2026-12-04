/**
 * Builds the OpenAPI 3.1 document for the whole API.
 *
 * Request schemas are generated from the same Zod validators the routes use, and
 * security comes from the permission matrix, so the documentation cannot drift from
 * the code without failing tests/openapi-contract.test.js. `npm run docs:openapi`
 * writes the result to docs/openapi.yaml; GET /api/v1/openapi.json serves it live.
 */
import { z } from 'zod';
import { AUDIT_ACTIONS } from '../interfaces/audit.interface';
import { ECONOMIC_SECTORS } from '../models/economic-activity.model';
import { FACILITY_CATEGORIES } from '../models/facility.model';
import { COORDINATE_SOURCES } from '../models/geography.model';
import { HERITAGE_CATEGORIES } from '../models/heritage-item.model';
import { HISTORICAL_EVENT_CERTAINTY } from '../models/historical-event.model';
import { LANDMARK_TYPES } from '../models/landmark.model';
import { LOCAL_AUTHORITY_TYPES } from '../models/local-authority.model';
import { NEARBY_PLACE_SOURCES, NEARBY_PLACE_TYPES } from '../models/nearby-place.model';
import { ROLE_CODES } from '../models/role.model';
import { VILLAGE_NAME_TYPES } from '../models/village-name.model';
import * as agriculture from '../validators/agricultural-product.validator';
import * as audit from '../validators/audit.validator';
import * as auth from '../validators/auth.validator';
import { emptyParams, emptyQuery } from '../validators/common.validator';
import * as economy from '../validators/economic-activity.validator';
import * as facility from '../validators/facility.validator';
import * as suggestion from '../validators/geography-suggestion.validator';
import * as geography from '../validators/geography.validator';
import * as heritage from '../validators/heritage.validator';
import * as history from '../validators/history.validator';
import * as landmark from '../validators/landmark.validator';
import * as localAuthority from '../validators/local-authority.validator';
import * as nearby from '../validators/nearby-place.validator';
import * as population from '../validators/population.validator';
import { sourceReferenceSchema } from '../validators/source-reference.validator';
import * as source from '../validators/source.validator';
import * as user from '../validators/user.validator';
import * as village from '../validators/village.validator';
import { PERMISSION_MATRIX } from './permission-matrix';

type Json = Record<string, unknown>;
type RequestSchema = z.ZodObject<{ body?: z.ZodType; params?: z.ZodType; query?: z.ZodType }>;

// ---------------------------------------------------------------------------
// Zod → JSON Schema (OpenAPI 3.1 uses JSON Schema 2020-12)
// ---------------------------------------------------------------------------

/** Makes Zod output idiomatic OpenAPI 3.1 and keeps the document readable. */
const normalize = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(normalize);
  if (!value || typeof value !== 'object') return value;
  const node: Json = {};
  for (const [key, child] of Object.entries(value as Json)) {
    if (key === '$schema') continue;
    node[key] = normalize(child);
  }
  // UUIDs: keep `format: uuid`, drop Zod's long regex.
  if (node.format === 'uuid') delete node.pattern;
  // JavaScript's MAX_SAFE_INTEGER is an implementation detail, not a contract.
  if (node.maximum === Number.MAX_SAFE_INTEGER) delete node.maximum;
  // anyOf [X, null] → X with `type: [t, 'null']` when X has a single type.
  if (Array.isArray(node.anyOf) && node.anyOf.length === 2) {
    const [first, second] = node.anyOf as Json[];
    const nullable = [first, second].find((s) => s?.type === 'null' && Object.keys(s).length === 1);
    const other = nullable === first ? second : first;
    if (nullable && other && typeof other.type === 'string') {
      delete node.anyOf;
      Object.assign(node, other, { type: [other.type, 'null'] });
    }
  }
  return node;
};

const toJsonSchema = (schema: z.ZodType): Json =>
  normalize(z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' })) as Json;

const isEmptyObject = (schema: z.ZodType | undefined) =>
  !schema || schema === emptyParams || schema === emptyQuery;

// ---------------------------------------------------------------------------
// Shared components
// ---------------------------------------------------------------------------

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const responseRef = (name: string) => ({ $ref: `#/components/responses/${name}` });
const uuidString = { type: 'string', format: 'uuid' };
const dateTime = { type: 'string', format: 'date-time' };
const nullableString = { type: ['string', 'null'] };

const paginationSchema = {
  type: 'object',
  required: ['page', 'limit', 'totalItems', 'totalPages'],
  properties: {
    page: { type: 'integer', minimum: 1 },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
    totalItems: { type: 'integer', minimum: 0 },
    totalPages: { type: 'integer', minimum: 0 },
  },
};

const envelope = (data: Json, list = false, paginationName = 'PaginationMetadata'): Json => ({
  type: 'object',
  required: list ? ['success', 'data', 'pagination'] : ['success', 'data'],
  properties: {
    success: { type: 'boolean', const: true },
    data: list ? { type: 'array', items: data } : data,
    ...(list ? { pagination: ref(paginationName) } : {}),
  },
});

const entity = (properties: Json, required: string[] = Object.keys(properties)): Json => ({
  type: 'object',
  required,
  properties,
});

const timestamps = { createdAt: dateTime, updatedAt: dateTime };

const dataSchemas: Record<string, Json> = {
  Health: entity({
    status: { type: 'string', const: 'ok' },
    database: { type: 'string', const: 'connected' },
    timestamp: dateTime,
  }),
  ApiInfo: entity({ name: { type: 'string' }, version: { type: 'string' } }),
  User: entity({
    id: uuidString,
    email: { type: 'string', format: 'email' },
    role: { type: 'string', enum: [...ROLE_CODES] },
    isActive: { type: 'boolean' },
    ...timestamps,
  }),
  LoginData: entity({
    user: ref('User'),
    accessToken: { type: 'string', description: 'HS256 JWT; send as `Authorization: Bearer <token>`.' },
    tokenType: { type: 'string', const: 'Bearer' },
    expiresIn: { type: 'integer', const: 900, description: 'Token lifetime in seconds (15 minutes).' },
  }),
  Governorate: entity({ id: uuidString, nameAr: { type: 'string' }, nameEn: { type: 'string' } }),
  LocalAuthority: entity({
    id: uuidString,
    governorateId: uuidString,
    nameAr: { type: 'string' },
    nameEn: nullableString,
    authorityType: { type: 'string', enum: [...LOCAL_AUTHORITY_TYPES] },
    ...timestamps,
  }),
  VillageName: entity({
    id: uuidString,
    villageId: uuidString,
    name: { type: 'string' },
    language: { type: 'string', examples: ['ar', 'en'] },
    type: { type: 'string', enum: [...VILLAGE_NAME_TYPES] },
    ...timestamps,
  }),
  Village: entity({
    id: uuidString,
    currentNameAr: nullableString,
    currentNameEn: nullableString,
    nameOrigin: nullableString,
    governorate: ref('Governorate'),
    localAuthority: {
      type: ['object', 'null'],
      required: ['id', 'nameAr', 'nameEn', 'authorityType'],
      properties: {
        id: uuidString,
        nameAr: { type: 'string' },
        nameEn: nullableString,
        authorityType: { type: 'string', enum: [...LOCAL_AUTHORITY_TYPES] },
      },
    },
    names: { type: 'array', items: ref('VillageName') },
    ...timestamps,
  }),
  Geography: entity({
    villageId: uuidString,
    latitude: { type: 'number', minimum: -90, maximum: 90 },
    longitude: { type: 'number', minimum: -180, maximum: 180 },
    locationDescription: nullableString,
    elevationMeters: { type: ['number', 'null'] },
    areaKm2: { type: ['number', 'null'] },
    coordinatesSource: { type: 'string', enum: [...COORDINATE_SOURCES] },
    governorate: { oneOf: [ref('Governorate'), { type: 'null' }] },
    ...timestamps,
  }),
  GeographySuggestions: entity({
    villageId: uuidString,
    query: { type: 'string' },
    suggestions: {
      type: 'array',
      items: entity({
        latitude: { type: 'number' },
        longitude: { type: 'number' },
        displayName: { type: 'string' },
        provider: { type: 'string' },
        attribution: { type: 'string' },
      }),
    },
  }),
  NearbyPlace: entity({
    id: uuidString,
    villageId: uuidString,
    relatedVillageId: { type: ['string', 'null'], format: 'uuid' },
    name: { type: 'string' },
    type: { type: 'string', enum: [...NEARBY_PLACE_TYPES] },
    distanceKm: { type: ['number', 'null'] },
    source: { type: 'string', enum: [...NEARBY_PLACE_SOURCES] },
    ...timestamps,
  }),
  Source: entity({ id: uuidString, title: { type: 'string' }, url: nullableString, reference: nullableString, ...timestamps }),
  PopulationRecord: entity(
    {
      id: uuidString,
      villageId: uuidString,
      sourceId: uuidString,
      year: { type: 'integer', minimum: 1 },
      population: { type: 'integer', minimum: 0 },
      source: ref('Source'),
      ...timestamps,
    },
    ['id', 'villageId', 'sourceId', 'year', 'population'],
  ),
  SourceReference: toJsonSchema(sourceReferenceSchema),
  PartialDate: entity(
    {
      year: { type: 'integer', description: 'Negative for BCE; 0 is not a valid year.' },
      month: { type: ['integer', 'null'], minimum: 1, maximum: 12 },
      day: { type: ['integer', 'null'], minimum: 1, maximum: 31 },
    },
    ['year'],
  ),
  HistoricalOverview: entity({
    entryType: { type: 'string', const: 'OVERVIEW' },
    id: uuidString,
    villageId: uuidString,
    revision: { type: 'integer', minimum: 1 },
    supersedesRevision: { type: ['integer', 'null'] },
    summary: { type: 'string' },
    sources: { type: 'array', items: ref('SourceReference') },
    ...timestamps,
  }),
  HistoricalEvent: entity({
    entryType: { type: 'string', const: 'EVENT' },
    id: uuidString,
    villageId: uuidString,
    title: { type: 'string' },
    description: nullableString,
    startDate: ref('PartialDate'),
    endDate: { oneOf: [ref('PartialDate'), { type: 'null' }] },
    isApproximate: { type: 'boolean' },
    certainty: { type: 'string', enum: [...HISTORICAL_EVENT_CERTAINTY] },
    sources: { type: 'array', items: ref('SourceReference') },
    ...timestamps,
  }),
  VillageHistory: entity({
    villageId: uuidString,
    overview: { oneOf: [ref('HistoricalOverview'), { type: 'null' }] },
    events: { type: 'array', items: ref('HistoricalEvent') },
  }),
  HeritageItem: entity({
    id: uuidString,
    villageId: uuidString,
    category: { type: 'string', enum: [...HERITAGE_CATEGORIES] },
    name: { type: 'string' },
    description: nullableString,
    sources: { type: 'array', items: ref('SourceReference') },
    ...timestamps,
  }),
  Landmark: entity({
    id: uuidString,
    villageId: uuidString,
    type: { type: 'string', enum: [...LANDMARK_TYPES] },
    name: { type: 'string' },
    description: nullableString,
    historicalPeriod: nullableString,
    coordinates: {
      type: ['object', 'null'],
      required: ['latitude', 'longitude'],
      properties: { latitude: { type: 'number' }, longitude: { type: 'number' } },
    },
    sources: { type: 'array', items: ref('SourceReference') },
    ...timestamps,
  }),
  AgriculturalProduct: entity({
    id: uuidString,
    villageId: uuidString,
    nameAr: { type: 'string' },
    nameEn: nullableString,
    description: nullableString,
    ...timestamps,
  }),
  EconomicActivity: entity({
    id: uuidString,
    villageId: uuidString,
    nameAr: { type: 'string' },
    nameEn: nullableString,
    sector: { type: 'string', enum: [...ECONOMIC_SECTORS] },
    description: nullableString,
    ...timestamps,
  }),
  Facility: entity({
    id: uuidString,
    villageId: uuidString,
    nameAr: { type: 'string' },
    nameEn: nullableString,
    category: { type: 'string', enum: [...FACILITY_CATEGORIES] },
    description: nullableString,
    addressAr: nullableString,
    contactPhone: nullableString,
    ...timestamps,
  }),
  AuditLogEntry: entity({
    id: uuidString,
    actorId: { type: 'string', description: 'Authenticated user ID (or `system:*` for operator tasks).' },
    actorRole: nullableString,
    action: { type: 'string', enum: [...AUDIT_ACTIONS] },
    entityType: { type: 'string' },
    entityId: { type: 'string' },
    villageId: { type: ['string', 'null'], format: 'uuid' },
    changes: {
      type: 'object',
      description: 'CREATE: { before: null, after }. UPDATE: only changed fields. DELETE: { before, after: null }. Credential-like keys are redacted.',
      properties: { before: { type: ['object', 'null'] }, after: { type: ['object', 'null'] } },
    },
    createdAt: dateTime,
  }),
};

// Response envelopes. Names used by earlier contract tests are kept stable.
const envelopes: Record<string, Json> = {
  HealthResponse: envelope(ref('Health')),
  ApiInfoResponse: envelope(ref('ApiInfo')),
  UserResponse: envelope(ref('User')),
  UserListResponse: envelope(ref('User'), true),
  LoginResponse: envelope(ref('LoginData')),
  GovernorateListResponse: { ...envelope({ type: 'array', items: ref('Governorate') }) },
  LocalAuthorityResponse: envelope(ref('LocalAuthority')),
  LocalAuthorityListResponse: envelope(ref('LocalAuthority'), true),
  VillageSingleResponse: envelope(ref('Village')),
  VillageListResponse: envelope(ref('Village'), true),
  VillageNameResponse: envelope(ref('VillageName')),
  VillageNameListResponse: envelope({ type: 'array', items: ref('VillageName') }),
  GeographyResponse: envelope(ref('Geography')),
  GeographySuggestionsResponse: envelope(ref('GeographySuggestions')),
  NearbyPlaceResponse: envelope(ref('NearbyPlace')),
  NearbyPlaceListResponse: envelope({ type: 'array', items: ref('NearbyPlace') }),
  SourceResponse: envelope(ref('Source')),
  SourceListResponse: envelope(ref('Source'), true),
  PopulationRecordResponse: envelope(ref('PopulationRecord')),
  PopulationRecordListResponse: envelope({ type: 'array', items: ref('PopulationRecord') }),
  HistoryEntryResponse: envelope({ oneOf: [ref('HistoricalOverview'), ref('HistoricalEvent')] }),
  VillageHistoryResponse: envelope(ref('VillageHistory'), true),
  HeritageItemResponse: envelope(ref('HeritageItem')),
  HeritageItemListResponse: envelope(ref('HeritageItem'), true),
  LandmarkResponse: envelope(ref('Landmark')),
  LandmarkListResponse: envelope(ref('Landmark'), true),
  AgriculturalProductResponse: envelope(ref('AgriculturalProduct')),
  AgriculturalProductListResponse: envelope(ref('AgriculturalProduct'), true, 'Pagination'),
  EconomicActivityResponse: envelope(ref('EconomicActivity')),
  EconomicActivityListResponse: envelope(ref('EconomicActivity'), true, 'Pagination'),
  FacilityResponse: envelope(ref('Facility')),
  FacilityListResponse: envelope(ref('Facility'), true, 'Pagination'),
  AuditLogListResponse: envelope(ref('AuditLogEntry'), true),
};

const errorResponses = {
  ValidationError: 'Invalid path parameter, query or body (`VALIDATION_ERROR`, with per-field `details`), or malformed JSON (`INVALID_JSON`).',
  UnauthorizedError:
    'Missing, malformed, expired or forged bearer token, or an unknown or inactive account. Every cause returns the same body.',
  ForbiddenError: 'Authenticated, but the role is not allowed for this operation (`FORBIDDEN`).',
  NotFoundError: 'The resource or a referenced parent does not exist (e.g. `VILLAGE_NOT_FOUND`).',
  ConflictError: 'Uniqueness, concurrency or reference conflict (e.g. `VILLAGE_ALREADY_EXISTS`, `REFERENCE_CONFLICT`).',
  RateLimitError: 'Too many authentication attempts from this client (`RATE_LIMIT_EXCEEDED`).',
  ExternalServiceError: 'The external geocoding provider failed, timed out or rate-limited the request.',
} as const;

// ---------------------------------------------------------------------------
// Operation catalog
// ---------------------------------------------------------------------------

interface Operation {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string; // Express style, relative to /api/v1
  operationId: string;
  tag: string;
  summary: string;
  description: string;
  request?: RequestSchema;
  /** Component name for the body schema (kept stable for existing contract tests). */
  bodyName?: string;
  /** Documented URL when it differs from the Express path (same template, other param name). */
  docPath?: string;
  /** Renames validator path params to match docPath, with an operation-specific description. */
  paramAliases?: Record<string, { name: string; description: string }>;
  /** PATCH bodies refined to "at least one field". */
  nonEmptyBody?: boolean;
  success: { status: number; schema?: string; description: string };
  errors?: Array<keyof typeof errorResponses>;
}

const created = (schema: string, what: string) => ({ status: 201, schema, description: `${what} created` });
const ok = (schema: string, description = 'Success') => ({ status: 200, schema, description });
const noContent = (what: string) => ({ status: 204, description: `${what} deleted` });
const CRUD_ERRORS: Operation['errors'] = ['ValidationError', 'NotFoundError', 'ConflictError'];

const operations: Operation[] = [
  // System
  { method: 'get', path: '/', operationId: 'getApiInfo', tag: 'System', summary: 'API information', description: 'Returns the API name and version.', success: ok('ApiInfoResponse') },
  { method: 'get', path: '/health', operationId: 'getHealth', tag: 'Health', summary: 'Health check', description: 'Checks that the API is running and PostgreSQL is reachable.', success: ok('HealthResponse', 'Service healthy') },
  { method: 'get', path: '/openapi.json', operationId: 'getOpenApiDocument', tag: 'System', summary: 'OpenAPI document', description: 'Returns this OpenAPI 3.1 document as JSON.', success: { status: 200, description: 'OpenAPI 3.1 document' } },

  // Authentication and users
  { method: 'post', path: '/auth/register', operationId: 'registerUser', tag: 'Authentication', summary: 'Register', description: 'Creates a VIEWER account. Roles cannot be self-assigned: unknown fields are rejected. Rate limited per client.', request: auth.registerSchema, bodyName: 'RegisterRequest', success: created('UserResponse', 'Account'), errors: ['ValidationError', 'ConflictError', 'RateLimitError'] },
  { method: 'post', path: '/auth/login', operationId: 'loginUser', tag: 'Authentication', summary: 'Log in', description: 'Returns a 15-minute HS256 access token. Unknown email, wrong password and inactive account all return the same 401 (`INVALID_CREDENTIALS`). Failed attempts are rate limited.', request: auth.loginSchema, bodyName: 'LoginRequest', success: ok('LoginResponse', 'Authenticated'), errors: ['ValidationError', 'UnauthorizedError', 'RateLimitError'] },
  { method: 'get', path: '/auth/me', operationId: 'getMyProfile', tag: 'Authentication', summary: 'Current user', description: 'Returns the profile of the authenticated user, reloaded from the database.', request: auth.getMeSchema, success: ok('UserResponse') },
  { method: 'get', path: '/users', operationId: 'listUsers', tag: 'Users', summary: 'List users', description: 'ADMIN only. Paginated, filterable by role and active status. Password hashes are never returned.', request: user.listUsersSchema, success: ok('UserListResponse'), errors: ['ValidationError'] },
  { method: 'patch', path: '/users/:id', operationId: 'updateUserAccess', tag: 'Users', summary: 'Change role or status', description: 'ADMIN only. Changes a user\'s role and/or active status; applies to existing tokens on their next request. Administrators cannot modify their own account (`CANNOT_MODIFY_OWN_ACCOUNT`). Audited.', request: user.updateUserAccessSchema, bodyName: 'UpdateUserAccessRequest', nonEmptyBody: true, success: ok('UserResponse'), errors: CRUD_ERRORS },
  { method: 'get', path: '/audit-logs', operationId: 'listAuditLogs', tag: 'Audit', summary: 'Audit trail', description: 'ADMIN only, read-only. Newest first; filter by entity, village, actor or action. The table rejects UPDATE and DELETE at the database level.', request: audit.listAuditLogsSchema, success: ok('AuditLogListResponse'), errors: ['ValidationError'] },

  // Administrative structure
  { method: 'get', path: '/governorates', operationId: 'listGovernorates', tag: 'Administrative Structure', summary: 'List governorates', description: 'The 16 PCBS governorates with their stable IDs.', request: localAuthority.listGovernoratesSchema, success: ok('GovernorateListResponse') },
  { method: 'get', path: '/local-authorities', operationId: 'listLocalAuthorities', tag: 'Administrative Structure', summary: 'List local authorities', description: 'Municipalities and councils, filterable by governorate and name.', request: localAuthority.listLocalAuthoritiesSchema, success: ok('LocalAuthorityListResponse'), errors: ['ValidationError'] },
  { method: 'post', path: '/local-authorities', operationId: 'createLocalAuthority', tag: 'Administrative Structure', summary: 'Create local authority', description: 'Arabic names are unique per governorate (case- and space-insensitive). Audited.', request: localAuthority.createLocalAuthoritySchema, bodyName: 'CreateLocalAuthorityRequest', success: created('LocalAuthorityResponse', 'Local authority'), errors: CRUD_ERRORS },
  { method: 'get', path: '/local-authorities/:id', operationId: 'getLocalAuthority', tag: 'Administrative Structure', summary: 'Get local authority', description: 'Returns one local authority.', request: localAuthority.localAuthorityIdSchema, success: ok('LocalAuthorityResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'patch', path: '/local-authorities/:id', operationId: 'updateLocalAuthority', tag: 'Administrative Structure', summary: 'Update local authority', description: 'The governorate cannot change, because villages reference the authority within it. Audited.', request: localAuthority.updateLocalAuthoritySchema, bodyName: 'UpdateLocalAuthorityRequest', nonEmptyBody: true, success: ok('LocalAuthorityResponse'), errors: CRUD_ERRORS },
  { method: 'delete', path: '/local-authorities/:id', operationId: 'deleteLocalAuthority', tag: 'Administrative Structure', summary: 'Delete local authority', description: 'Villages it served are kept; only their link is cleared. Audited.', request: localAuthority.localAuthorityIdSchema, success: noContent('Local authority'), errors: ['ValidationError', 'NotFoundError'] },

  // Village core
  { method: 'post', path: '/villages', operationId: 'createVillage', tag: 'Villages', summary: 'Create village', description: 'Creates a village with its current Arabic (and optional English) name. The local authority, if given, must be in the same governorate. Audited.', request: village.createVillageSchema, bodyName: 'CreateVillageRequest', success: created('VillageSingleResponse', 'Village'), errors: CRUD_ERRORS },
  { method: 'get', path: '/villages', operationId: 'listVillages', tag: 'Villages', summary: 'Search and list villages', description: 'Case-insensitive search across every name type (current, alternative, historical, transliteration, former), filters, whitelisted sorting and pagination.', request: village.listVillagesSchema, success: ok('VillageListResponse'), errors: ['ValidationError'] },
  { method: 'get', path: '/villages/:id', operationId: 'getVillageById', tag: 'Villages', summary: 'Get village', description: 'Returns a village with its governorate, local authority and all names.', request: village.villageIdSchema, success: ok('VillageSingleResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'patch', path: '/villages/:id', operationId: 'updateVillage', tag: 'Villages', summary: 'Update village', description: 'Partial update. Moving to another governorate requires a local authority in that governorate (or null). Audited.', request: village.updateVillageSchema, bodyName: 'UpdateVillageRequest', nonEmptyBody: true, success: ok('VillageSingleResponse'), errors: CRUD_ERRORS },
  { method: 'delete', path: '/villages/:id', operationId: 'deleteVillage', tag: 'Villages', summary: 'Delete village', description: 'ADMIN only. Cascades to every module\'s records for the village; audit entries are kept. Audited.', request: village.villageIdSchema, success: noContent('Village'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'get', path: '/villages/:id/names', operationId: 'listVillageNames', tag: 'Village Names', summary: 'List secondary names', description: 'Alternative, historical, transliterated and former names.', request: village.listVillageNamesSchema, success: ok('VillageNameListResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'post', path: '/villages/:id/names', operationId: 'createVillageName', tag: 'Village Names', summary: 'Add secondary name', description: 'Unique per village, language and type (case-insensitive). Audited.', request: village.createVillageNameSchema, bodyName: 'CreateVillageNameRequest', success: created('VillageNameResponse', 'Name'), errors: CRUD_ERRORS },
  { method: 'patch', path: '/villages/:id/names/:nameId', operationId: 'updateVillageName', tag: 'Village Names', summary: 'Update secondary name', description: 'Partial update of a secondary name. Audited.', request: village.updateVillageNameSchema, bodyName: 'UpdateVillageNameRequest', nonEmptyBody: true, success: ok('VillageNameResponse'), errors: CRUD_ERRORS },
  { method: 'delete', path: '/villages/:id/names/:nameId', operationId: 'deleteVillageName', tag: 'Village Names', summary: 'Delete secondary name', description: 'Current names are managed through the village itself. Audited.', request: village.villageNameIdSchema, success: noContent('Name'), errors: ['ValidationError', 'NotFoundError'] },

  // Geography
  { method: 'get', path: '/geography/:villageId', operationId: 'getGeography', tag: 'Geography', summary: 'Get geography', description: 'Coordinates, elevation, area and their provenance.', request: geography.villageGeographyIdSchema, success: ok('GeographyResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'put', path: '/geography/:villageId', operationId: 'upsertGeography', tag: 'Geography', summary: 'Create or replace geography', description: 'Saving coordinates is the verification step: values are stored as MANUAL. Returns 201 when created and 200 when replaced. Audited.', request: geography.upsertGeographySchema, bodyName: 'UpsertGeographyRequest', success: { status: 200, schema: 'GeographyResponse', description: 'Geography replaced (201 when created)' }, errors: ['ValidationError', 'NotFoundError', 'ConflictError'] },
  { method: 'get', path: '/geography/:villageId/suggestions', operationId: 'getGeographySuggestions', tag: 'Geography', summary: 'Geocoding suggestions', description: 'Unverified candidates from the external geocoder (Nominatim) with timeout, retry, throttling and caching. Nothing is saved.', request: suggestion.geographySuggestionsSchema, success: ok('GeographySuggestionsResponse'), errors: ['ValidationError', 'NotFoundError', 'ExternalServiceError'] },
  { method: 'get', path: '/nearby-places/:villageId', operationId: 'listNearbyPlaces', tag: 'Nearby Places', summary: 'List nearby places', description: 'Nearby villages, cities and other places with distances.', request: nearby.nearbyPlacesParamsSchema, success: ok('NearbyPlaceListResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'post', path: '/nearby-places/:villageId', operationId: 'createNearbyPlace', tag: 'Nearby Places', summary: 'Add nearby place', description: '`relatedVillageId` is allowed only for VILLAGE places and must differ from the village. Audited.', request: nearby.createNearbyPlaceSchema, bodyName: 'CreateNearbyPlaceRequest', success: created('NearbyPlaceResponse', 'Nearby place'), errors: CRUD_ERRORS },
  { method: 'patch', path: '/nearby-places/:villageId/:placeId', operationId: 'updateNearbyPlace', tag: 'Nearby Places', summary: 'Update nearby place', description: 'Partial update; the final state is validated. Audited.', request: nearby.updateNearbyPlaceSchema, bodyName: 'UpdateNearbyPlaceRequest', nonEmptyBody: true, success: ok('NearbyPlaceResponse'), errors: CRUD_ERRORS },
  { method: 'delete', path: '/nearby-places/:villageId/:placeId', operationId: 'deleteNearbyPlace', tag: 'Nearby Places', summary: 'Delete nearby place', description: 'Audited.', request: nearby.nearbyPlaceParamsSchema, success: noContent('Nearby place'), errors: ['ValidationError', 'NotFoundError'] },

  // Population and sources
  { method: 'get', path: '/sources', operationId: 'listSources', tag: 'Sources', summary: 'List sources', description: 'Citations, paginated and searchable by title or reference.', request: source.listSourcesSchema, success: ok('SourceListResponse'), errors: ['ValidationError'] },
  { method: 'post', path: '/sources', operationId: 'createSource', tag: 'Sources', summary: 'Create source', description: 'At least one of `url` or `reference` is required. Duplicate citations return 409 `SOURCE_ALREADY_EXISTS`. Audited.', request: source.createSourceSchema, bodyName: 'CreateSourceRequest', success: created('SourceResponse', 'Source'), errors: ['ValidationError', 'ConflictError'] },
  { method: 'post', path: '/population', operationId: 'createPopulationRecord', tag: 'Population', summary: 'Add population estimate', description: 'One estimate per village, year and source; conflicting sources are kept side by side. Audited.', request: population.createPopulationSchema, bodyName: 'PopulationRecordRequest', success: created('PopulationRecordResponse', 'Population record'), errors: CRUD_ERRORS },
  { method: 'get', path: '/population/:villageId', operationId: 'listPopulationHistory', tag: 'Population', summary: 'Population history', description: 'The full time series for a village, ordered by year and source, each with its citation.', request: population.listPopulationSchema, docPath: '/population/:id', paramAliases: { villageId: { name: 'id', description: 'Village ID. On this path GET takes a village ID, while PUT and DELETE take a population record ID (existing contract kept for compatibility).' } }, success: ok('PopulationRecordListResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'put', path: '/population/:id', operationId: 'replacePopulationRecord', tag: 'Population', summary: 'Replace population estimate', description: 'Full replacement of one estimate. Audited.', request: population.updatePopulationSchema, paramAliases: { id: { name: 'id', description: 'Population record ID.' } }, bodyName: 'PopulationRecordRequest', success: ok('PopulationRecordResponse'), errors: CRUD_ERRORS },
  { method: 'delete', path: '/population/:id', operationId: 'deletePopulationRecord', tag: 'Population', summary: 'Delete population estimate', description: 'Audited.', request: population.deletePopulationSchema, paramAliases: { id: { name: 'id', description: 'Population record ID.' } }, success: noContent('Population record'), errors: ['ValidationError', 'NotFoundError'] },

  // History, heritage, landmarks
  { method: 'post', path: '/history', operationId: 'createHistoryEntry', tag: 'History', summary: 'Add overview revision or timeline event', description: '`entryType` OVERVIEW appends a revision (optimistic concurrency through `baseRevision`); EVENT adds a timeline event with partial dates and certainty. Audited.', request: history.createHistoryEntrySchema, bodyName: 'CreateHistoryEntryRequest', success: created('HistoryEntryResponse', 'History entry'), errors: CRUD_ERRORS },
  { method: 'get', path: '/history/:villageId', operationId: 'getVillageHistory', tag: 'History', summary: 'Village history', description: 'Latest overview and a paginated chronological timeline.', request: history.getHistorySchema, success: ok('VillageHistoryResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'post', path: '/heritage', operationId: 'createHeritageItem', tag: 'Heritage', summary: 'Add heritage item', description: 'Intangible heritage (crafts, food, practices) with source references. Audited.', request: heritage.createHeritageItemSchema, bodyName: 'CreateHeritageItemRequest', success: created('HeritageItemResponse', 'Heritage item'), errors: CRUD_ERRORS },
  { method: 'get', path: '/heritage/:villageId', operationId: 'listVillageHeritage', tag: 'Heritage', summary: 'Village heritage', description: 'Paginated, filterable by category.', request: heritage.listHeritageItemsSchema, success: ok('HeritageItemListResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'post', path: '/landmarks', operationId: 'createLandmark', tag: 'Landmarks', summary: 'Add landmark', description: 'Physical landmarks with optional coordinates (both or neither) and source references. Audited.', request: landmark.createLandmarkSchema, bodyName: 'CreateLandmarkRequest', success: created('LandmarkResponse', 'Landmark'), errors: CRUD_ERRORS },
  { method: 'get', path: '/landmarks/:villageId', operationId: 'listVillageLandmarks', tag: 'Landmarks', summary: 'Village landmarks', description: 'Paginated, filterable by type.', request: landmark.listLandmarksSchema, success: ok('LandmarkListResponse'), errors: ['ValidationError', 'NotFoundError'] },

  // Agriculture, economy, facilities
  { method: 'get', path: '/villages/:villageId/agricultural-products', operationId: 'listAgriculturalProducts', tag: 'Agriculture', summary: 'List agricultural products', description: 'Paginated products of a village.', request: agriculture.listAgriculturalProductsSchema, success: ok('AgriculturalProductListResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'post', path: '/villages/:villageId/agricultural-products', operationId: 'createAgriculturalProduct', tag: 'Agriculture', summary: 'Add agricultural product', description: 'Audited.', request: agriculture.createAgriculturalProductSchema, bodyName: 'AgriculturalProductCreate', success: created('AgriculturalProductResponse', 'Agricultural product'), errors: CRUD_ERRORS },
  { method: 'get', path: '/villages/:villageId/agricultural-products/:productId', operationId: 'getAgriculturalProduct', tag: 'Agriculture', summary: 'Get agricultural product', description: 'Only products of the given village are returned.', request: agriculture.agriculturalProductIdSchema, success: ok('AgriculturalProductResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'patch', path: '/villages/:villageId/agricultural-products/:productId', operationId: 'updateAgriculturalProduct', tag: 'Agriculture', summary: 'Update agricultural product', description: 'The parent village cannot change. Audited.', request: agriculture.updateAgriculturalProductSchema, bodyName: 'AgriculturalProductUpdate', nonEmptyBody: true, success: ok('AgriculturalProductResponse'), errors: CRUD_ERRORS },
  { method: 'delete', path: '/villages/:villageId/agricultural-products/:productId', operationId: 'deleteAgriculturalProduct', tag: 'Agriculture', summary: 'Delete agricultural product', description: 'Audited.', request: agriculture.agriculturalProductIdSchema, success: noContent('Agricultural product'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'get', path: '/economy/:villageId', operationId: 'listEconomicActivities', tag: 'Economy', summary: 'List economic activities', description: 'Paginated, filterable by sector.', request: economy.listEconomicActivitiesSchema, success: ok('EconomicActivityListResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'post', path: '/economy/:villageId', operationId: 'createEconomicActivity', tag: 'Economy', summary: 'Add economic activity', description: 'Audited.', request: economy.createEconomicActivitySchema, bodyName: 'EconomicActivityCreate', success: created('EconomicActivityResponse', 'Economic activity'), errors: CRUD_ERRORS },
  { method: 'get', path: '/economy/:villageId/:activityId', operationId: 'getEconomicActivity', tag: 'Economy', summary: 'Get economic activity', description: 'Only activities of the given village are returned.', request: economy.economicActivityIdSchema, success: ok('EconomicActivityResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'patch', path: '/economy/:villageId/:activityId', operationId: 'updateEconomicActivity', tag: 'Economy', summary: 'Update economic activity', description: 'The parent village cannot change. Audited.', request: economy.updateEconomicActivitySchema, bodyName: 'EconomicActivityUpdate', nonEmptyBody: true, success: ok('EconomicActivityResponse'), errors: CRUD_ERRORS },
  { method: 'delete', path: '/economy/:villageId/:activityId', operationId: 'deleteEconomicActivity', tag: 'Economy', summary: 'Delete economic activity', description: 'Audited.', request: economy.economicActivityIdSchema, success: noContent('Economic activity'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'get', path: '/facilities', operationId: 'listFacilities', tag: 'Facilities', summary: 'List facilities', description: 'Facilities of a village (`villageId` query parameter is required), paginated, filterable by category.', request: facility.listFacilitiesSchema, success: ok('FacilityListResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'post', path: '/facilities', operationId: 'createFacility', tag: 'Facilities', summary: 'Add facility', description: 'Audited.', request: facility.createFacilitySchema, bodyName: 'FacilityCreate', success: created('FacilityResponse', 'Facility'), errors: CRUD_ERRORS },
  { method: 'get', path: '/facilities/:facilityId', operationId: 'getFacility', tag: 'Facilities', summary: 'Get facility', description: 'Returns one facility.', request: facility.facilityIdSchema, success: ok('FacilityResponse'), errors: ['ValidationError', 'NotFoundError'] },
  { method: 'patch', path: '/facilities/:facilityId', operationId: 'updateFacility', tag: 'Facilities', summary: 'Update facility', description: 'The parent village cannot change. Audited.', request: facility.updateFacilitySchema, bodyName: 'FacilityUpdate', nonEmptyBody: true, success: ok('FacilityResponse'), errors: CRUD_ERRORS },
  { method: 'delete', path: '/facilities/:facilityId', operationId: 'deleteFacility', tag: 'Facilities', summary: 'Delete facility', description: 'Audited.', request: facility.facilityIdSchema, success: noContent('Facility'), errors: ['ValidationError', 'NotFoundError'] },
];

const TAGS: Array<{ name: string; description: string }> = [
  { name: 'System', description: 'API metadata and documentation' },
  { name: 'Health', description: 'Operational readiness' },
  { name: 'Authentication', description: 'Registration, login (JWT) and the current user' },
  { name: 'Users', description: 'ADMIN-only account administration' },
  { name: 'Audit', description: 'ADMIN-only, read-only audit trail' },
  { name: 'Administrative Structure', description: 'Governorates and local (municipal) authorities' },
  { name: 'Villages', description: 'Village identity and administrative affiliation' },
  { name: 'Village Names', description: 'Multilingual secondary, historical and former names' },
  { name: 'Geography', description: 'Coordinates, elevation, area and geocoding suggestions' },
  { name: 'Nearby Places', description: 'Nearby villages, cities and places' },
  { name: 'Sources', description: 'Citations used by population records' },
  { name: 'Population', description: 'Historical population estimates per source' },
  { name: 'History', description: 'Historical overview revisions and timeline events' },
  { name: 'Heritage', description: 'Intangible cultural heritage' },
  { name: 'Landmarks', description: 'Physical landmarks and sites' },
  { name: 'Agriculture', description: 'Agricultural products' },
  { name: 'Economy', description: 'Economic activities' },
  { name: 'Facilities', description: 'Public facilities and services' },
];

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

const toOpenApiPath = (path: string) =>
  path === '/' ? '/api/v1' : `/api/v1${path.replace(/:(\w+)/g, '{$1}')}`;

const parametersFrom = (
  schema: z.ZodType | undefined,
  location: 'path' | 'query',
  aliases: Operation['paramAliases'] = {},
): Json[] => {
  if (isEmptyObject(schema)) return [];
  const json = toJsonSchema(schema as z.ZodType);
  const properties = (json.properties ?? {}) as Record<string, Json>;
  const required = new Set((json.required as string[] | undefined) ?? []);
  return Object.entries(properties).map(([name, propertySchema]) => ({
    name: aliases[name]?.name ?? name,
    in: location,
    required: location === 'path' ? true : required.has(name),
    description:
      aliases[name]?.description ??
      (propertySchema.description as string | undefined) ??
      `${name} (${location})`,
    schema: propertySchema,
  }));
};

export const buildOpenApiDocument = (): Json => {
  const schemas: Record<string, Json> = {
    PaginationMetadata: paginationSchema,
    Pagination: paginationSchema,
    ErrorObject: entity(
      {
        code: { type: 'string', examples: ['VALIDATION_ERROR', 'UNAUTHORIZED', 'VILLAGE_NOT_FOUND'] },
        message: { type: 'string' },
        details: { description: 'Per-field validation issues: [{ path, message }].' },
      },
      ['code', 'message'],
    ),
    ErrorResponse: entity({ success: { type: 'boolean', const: false }, error: ref('ErrorObject') }),
    ...dataSchemas,
    ...envelopes,
  };
  const paths: Record<string, Json> = {};

  for (const operation of operations) {
    const matrixKey = `${operation.method.toUpperCase()} ${operation.path}`;
    const policy = PERMISSION_MATRIX[matrixKey];
    if (!policy) throw new Error(`No permission-matrix entry for ${matrixKey}`);

    const shape = operation.request?.shape;
    const parameters = [
      ...parametersFrom(shape?.params, 'path', operation.paramAliases),
      ...parametersFrom(shape?.query, 'query'),
    ];

    let requestBody: Json | undefined;
    if (operation.bodyName && shape?.body) {
      const bodySchema = toJsonSchema(shape.body);
      if (operation.nonEmptyBody) bodySchema.minProperties = 1;
      schemas[operation.bodyName] = bodySchema;
      requestBody = {
        required: true,
        content: { 'application/json': { schema: ref(operation.bodyName) } },
      };
    }

    const responses: Json = {};
    const { status, schema, description } = operation.success;
    responses[String(status)] = schema
      ? { description, content: { 'application/json': { schema: ref(schema) } } }
      : status === 204
        ? { description }
        : { description, content: { 'application/json': { schema: { type: 'object' } } } };
    if (operation.operationId === 'upsertGeography') {
      responses['201'] = { description: 'Geography created', content: { 'application/json': { schema: ref('GeographyResponse') } } };
    }
    const statusFor: Record<keyof typeof errorResponses, string> = {
      ValidationError: '400',
      UnauthorizedError: '401',
      ForbiddenError: '403',
      NotFoundError: '404',
      ConflictError: '409',
      RateLimitError: '429',
      ExternalServiceError: '502',
    };
    for (const error of operation.errors ?? []) responses[statusFor[error]] = responseRef(error);
    if (policy !== 'PUBLIC') responses['401'] = responseRef('UnauthorizedError');
    if (policy === 'EDITOR' || policy === 'ADMIN') responses['403'] = responseRef('ForbiddenError');

    const roleNote =
      policy === 'EDITOR' ? ' Requires role ADMIN or EDITOR.' : policy === 'ADMIN' ? ' Requires role ADMIN.' : policy === 'AUTHENTICATED' ? ' Requires any authenticated, active user.' : '';
    const path = toOpenApiPath(operation.docPath ?? operation.path);
    paths[path] = {
      ...(paths[path] ?? {}),
      [operation.method]: {
        operationId: operation.operationId,
        tags: [operation.tag],
        summary: operation.summary,
        description: `${operation.description}${roleNote}`,
        ...(parameters.length ? { parameters } : {}),
        ...(requestBody ? { requestBody } : {}),
        ...(policy === 'PUBLIC' ? {} : { security: [{ bearerAuth: [] }] }),
        responses,
      },
    };
  }

  const missing = Object.keys(PERMISSION_MATRIX).filter(
    (key) => !operations.some((op) => `${op.method.toUpperCase()} ${op.path}` === key),
  );
  if (missing.length) throw new Error(`Undocumented endpoints: ${missing.join(', ')}`);

  return {
    openapi: '3.1.0',
    info: {
      title: 'Qaryati API - Palestinian Villages Knowledge Platform',
      version: '0.1.0',
      description: [
        'API-centric backend organizing structured, sourced information about Palestinian villages:',
        'identity and names, administrative affiliation, geography, population, history, heritage,',
        'landmarks, agriculture, economy and facilities.',
        '',
        '- Successful responses: `{ "success": true, "data": ..., "pagination"? }`',
        '- Errors: `{ "success": false, "error": { "code", "message", "details"? } }`',
        '- Reads are public; writes need a bearer token from `POST /api/v1/auth/login` and the role shown on each operation.',
        '- Every write is recorded in the append-only audit trail with the authenticated actor.',
        '',
        'Generated from the route validators by `npm run docs:openapi`; do not edit by hand.',
      ].join('\n'),
      contact: { name: 'Qaryati Engineering Team', url: 'https://github.com/AnasAlshame/Qaryati' },
    },
    servers: [
      { url: 'http://localhost:3000', description: 'Local Docker / development server' },
      { url: 'http://127.0.0.1:3000', description: 'Loopback development server' },
    ],
    tags: TAGS,
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'HS256 access token from POST /api/v1/auth/login (15-minute lifetime).',
        },
      },
      schemas,
      responses: Object.fromEntries(
        Object.entries(errorResponses).map(([name, description]) => [
          name,
          {
            description,
            ...(name === 'UnauthorizedError'
              ? { headers: { 'WWW-Authenticate': { description: 'Always `Bearer realm="qaryati-api"`.', schema: { type: 'string' } } } }
              : {}),
            content: { 'application/json': { schema: ref('ErrorResponse') } },
          },
        ]),
      ),
    },
  };
};
