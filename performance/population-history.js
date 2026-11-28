import exec from 'k6/execution';
import http from 'k6/http';
import { Counter, Rate } from 'k6/metrics';

const baseUrl = (__ENV.BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const villageId = __ENV.VILLAGE_ID;
if (!villageId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(villageId)) {
  throw new Error('Set VILLAGE_ID to the UUID of a seeded village.');
}
const expectedRecords = Number(__ENV.EXPECTED_RECORDS ?? 500);
if (!Number.isSafeInteger(expectedRecords) || expectedRecords < 1) {
  throw new Error('EXPECTED_RECORDS must be a positive integer.');
}
const historyUrl = `${baseUrl}/api/v1/population/${villageId}`;

const steadyRequests = new Counter('steady_requests');
const steadyErrors = new Rate('steady_errors');

export const options = {
  scenarios: {
    warmup: {
      executor: 'constant-arrival-rate',
      rate: 10,
      timeUnit: '1s',
      duration: '10s',
      preAllocatedVUs: 5,
      maxVUs: 20,
      gracefulStop: '0s',
    },
    steady: {
      executor: 'constant-arrival-rate',
      startTime: '10s',
      rate: 40,
      timeUnit: '1s',
      duration: '60s',
      preAllocatedVUs: 20,
      maxVUs: 80,
      gracefulStop: '5s',
    },
  },
  thresholds: {
    'http_req_duration{scenario:steady}': ['p(95)<250'],
    'dropped_iterations{scenario:steady}': ['count==0'],
    steady_errors: ['rate<0.01'],
    steady_requests: ['count>=2380'],
  },
};

export function setup() {
  const response = http.get(historyUrl, { redirects: 0, timeout: '5s' });
  if (response.status !== 200) {
    throw new Error(`Population benchmark fixture returned HTTP ${response.status}.`);
  }
  const history = response.json();
  if (history.success !== true || !Array.isArray(history.data)
      || history.data.length !== expectedRecords) {
    throw new Error(`Population benchmark requires ${expectedRecords} records for the target village.`);
  }
}

export default function () {
  const response = http.get(historyUrl, {
    tags: { name: 'GET /api/v1/population/:villageId' },
    redirects: 0,
    timeout: '5s',
  });

  if (exec.scenario.name === 'steady') {
    steadyRequests.add(1);
    steadyErrors.add(response.status !== 200);
  }
}
