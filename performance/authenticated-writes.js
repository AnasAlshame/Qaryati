// Authenticated write workload: an EDITOR records a new citation, adds a population
// estimate from it, then corrects that estimate. This is the curation flow the
// platform exists for. Every request carries a real JWT from POST /auth/login,
// passes RBAC and writes its audit entry in the same transaction.
//
//   k6 run -e BASE_URL=http://127.0.0.1:3000 -e VILLAGE_ID=<uuid> \
//          -e EDITOR_EMAIL=<email> -e EDITOR_PASSWORD=<password> performance/authenticated-writes.js
import exec from 'k6/execution';
import http from 'k6/http';
import { check } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const baseUrl = (__ENV.BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const villageId = __ENV.VILLAGE_ID;
const email = __ENV.EDITOR_EMAIL;
const password = __ENV.EDITOR_PASSWORD;
const runId = __ENV.RUN_ID || `${Date.now()}`;
if (!villageId || !/^[0-9a-f-]{36}$/i.test(villageId)) throw new Error('Set VILLAGE_ID to the fixture village UUID.');
if (!email || !password) throw new Error('Set EDITOR_EMAIL and EDITOR_PASSWORD for the benchmark EDITOR.');

const steadyRequests = new Counter('steady_requests');
const steadyErrors = new Rate('steady_errors');
const createSourceDuration = new Trend('write_create_source', true);
const createRecordDuration = new Trend('write_create_population', true);
const updateRecordDuration = new Trend('write_update_population', true);

export const options = {
  scenarios: {
    warmup: {
      executor: 'constant-arrival-rate',
      rate: 3,
      timeUnit: '1s',
      duration: '10s',
      preAllocatedVUs: 5,
      maxVUs: 20,
      gracefulStop: '0s',
    },
    // 10 curation flows/s = 30 authenticated writes/s, far above a realistic editorial
    // team, so headroom is visible. The rate stays equal across before/after runs.
    steady: {
      executor: 'constant-arrival-rate',
      startTime: '10s',
      rate: 10,
      timeUnit: '1s',
      duration: '60s',
      preAllocatedVUs: 20,
      maxVUs: 80,
      gracefulStop: '5s',
    },
  },
  thresholds: {
    // Interactive editing should feel immediate; 300 ms p95 per write keeps a three-step
    // flow under one second, including the transactional audit insert.
    'http_req_duration{scenario:steady}': ['p(95)<300'],
    'dropped_iterations{scenario:steady}': ['count==0'],
    steady_errors: ['rate<0.01'],
    steady_requests: ['count>=1790'],
  },
};

export function setup() {
  const login = http.post(
    `${baseUrl}/api/v1/auth/login`,
    JSON.stringify({ email, password }),
    { headers: { 'Content-Type': 'application/json' }, timeout: '10s' },
  );
  if (login.status !== 200) throw new Error(`Benchmark login failed with HTTP ${login.status}.`);
  const body = login.json();
  if (body.data.user.role !== 'EDITOR') throw new Error('The benchmark account must be an EDITOR.');
  return { token: body.data.accessToken };
}

export default function (data) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${data.token}` };
  const steady = exec.scenario.name === 'steady';
  const unique = `${runId}-${exec.vu.idInTest}-${exec.scenario.iterationInTest}-${exec.scenario.name}`;
  const record = (response, trend, expected) => {
    trend.add(response.timings.duration);
    const ok = check(response, { [`status ${expected}`]: (r) => r.status === expected });
    if (steady) {
      steadyRequests.add(1);
      steadyErrors.add(!ok);
    }
    return ok;
  };

  const source = http.post(
    `${baseUrl}/api/v1/sources`,
    JSON.stringify({ title: `k6-write-bench ${unique}`, reference: 'Synthetic benchmark citation' }),
    { headers, tags: { name: 'POST /api/v1/sources' }, timeout: '5s' },
  );
  if (!record(source, createSourceDuration, 201)) return;
  const sourceId = source.json().data.id;

  const created = http.post(
    `${baseUrl}/api/v1/population`,
    JSON.stringify({ villageId, sourceId, year: 1931, population: 700 }),
    { headers, tags: { name: 'POST /api/v1/population' }, timeout: '5s' },
  );
  if (!record(created, createRecordDuration, 201)) return;

  const updated = http.put(
    `${baseUrl}/api/v1/population/${created.json().data.id}`,
    JSON.stringify({ villageId, sourceId, year: 1931, population: 725 }),
    { headers, tags: { name: 'PUT /api/v1/population/:id' }, timeout: '5s' },
  );
  record(updated, updateRecordDuration, 200);
}
