// Never calls the real geocoding service: fetch is mocked and timers are fake.
const fetchMock = jest.fn();
const originalFetch = global.fetch;

const { NominatimProvider } = require('../src/external/nominatim.provider');
const { geocoderConfig } = require('../src/external/geocoder.config');

const place = { lat: '32.2', lon: '35.3', display_name: 'Test place' };

const jsonResponse = (body, status = 200) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
});

const abortError = () => Object.assign(new Error('aborted'), { name: 'AbortError' });

describe('NominatimProvider', () => {
  beforeAll(() => {
    global.fetch = fetchMock;
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterAll(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    fetchMock.mockReset();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('requests and results', () => {
    it('maps results and sends the identifying User-Agent and search parameters', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse([place]));
      const provider = new NominatimProvider();

      const results = await provider.geocode({
        query: 'Salem, Nablus',
        countryCodes: ['ps'],
        language: 'ar',
        limit: 3,
      });

      expect(results).toEqual([
        {
          latitude: 32.2,
          longitude: 35.3,
          displayName: 'Test place',
          provider: 'nominatim',
          attribution: expect.stringContaining('OpenStreetMap'),
        },
      ]);

      const [url, options] = fetchMock.mock.calls[0];
      const parsed = new URL(String(url));
      expect(parsed.pathname).toBe('/search');
      expect(parsed.searchParams.get('q')).toBe('Salem, Nablus');
      expect(parsed.searchParams.get('countrycodes')).toBe('ps');
      expect(parsed.searchParams.get('accept-language')).toBe('ar');
      expect(parsed.searchParams.get('limit')).toBe('3');
      expect(options.headers['User-Agent']).toBe(geocoderConfig.userAgent);
    });

    it('returns an empty list when the provider finds nothing', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse([]));
      const provider = new NominatimProvider();

      await expect(provider.geocode({ query: 'nowhere' })).resolves.toEqual([]);
    });
  });

  describe('caching', () => {
    it('serves an equivalent query from the cache without calling the provider again', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse([place]));
      const provider = new NominatimProvider();

      await provider.geocode({ query: 'Salem' });
      await provider.geocode({ query: '  salem ' });

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('returns copies, so mutating a result cannot corrupt the cache', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse([place]));
      const provider = new NominatimProvider();

      const first = await provider.geocode({ query: 'Salem' });
      first[0].latitude = 0;
      const second = await provider.geocode({ query: 'Salem' });

      expect(second[0].latitude).toBe(32.2);
    });

    it('shares one provider request between identical concurrent lookups', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse([place]));
      const provider = new NominatimProvider();

      const [a, b] = await Promise.all([
        provider.geocode({ query: 'Salem' }),
        provider.geocode({ query: 'Salem' }),
      ]);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(a).toEqual(b);
    });

    it('does not cache failures', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 429))
        .mockResolvedValueOnce(jsonResponse([place]));
      const provider = new NominatimProvider();

      await expect(provider.geocode({ query: 'flaky' })).rejects.toMatchObject({
        code: 'EXTERNAL_SERVICE_RATE_LIMITED',
      });

      const second = provider.geocode({ query: 'flaky' });
      await jest.runAllTimersAsync();

      await expect(second).resolves.toHaveLength(1);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('retries and error mapping', () => {
    it('retries a 5xx response and succeeds on the next attempt', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 503))
        .mockResolvedValueOnce(jsonResponse([place]));
      const provider = new NominatimProvider();

      const outcome = provider.geocode({ query: 'retry' });
      await jest.runAllTimersAsync();

      await expect(outcome).resolves.toHaveLength(1);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('gives up after the configured retries and keeps the original timeout error', async () => {
      fetchMock.mockRejectedValue(abortError());
      const provider = new NominatimProvider();

      const outcome = expect(provider.geocode({ query: 'slow' })).rejects.toMatchObject({
        statusCode: 504,
        code: 'EXTERNAL_SERVICE_TIMEOUT',
      });
      await jest.runAllTimersAsync();

      await outcome;
      expect(fetchMock).toHaveBeenCalledTimes(geocoderConfig.maxRetries + 1);
    });

    it('maps a network failure to EXTERNAL_SERVICE_UNAVAILABLE after retrying', async () => {
      fetchMock.mockRejectedValue(new TypeError('fetch failed'));
      const provider = new NominatimProvider();

      const outcome = expect(provider.geocode({ query: 'offline' })).rejects.toMatchObject({
        statusCode: 502,
        code: 'EXTERNAL_SERVICE_UNAVAILABLE',
      });
      await jest.runAllTimersAsync();

      await outcome;
      expect(fetchMock).toHaveBeenCalledTimes(geocoderConfig.maxRetries + 1);
    });

    it('does not retry a 429 rate-limit response', async () => {
      fetchMock.mockResolvedValue(jsonResponse({}, 429));
      const provider = new NominatimProvider();

      await expect(provider.geocode({ query: 'limited' })).rejects.toMatchObject({
        statusCode: 503,
        code: 'EXTERNAL_SERVICE_RATE_LIMITED',
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('does not retry other client errors and does not hide a 404 as "no results"', async () => {
      fetchMock.mockResolvedValue(jsonResponse({}, 404));
      const provider = new NominatimProvider();

      await expect(provider.geocode({ query: 'wrong-url' })).rejects.toMatchObject({
        statusCode: 502,
        code: 'EXTERNAL_SERVICE_REJECTED',
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['a body that is not a list', { error: 'unexpected' }],
      ['coordinates out of range', [{ lat: '999', lon: '35', display_name: 'x' }]],
      ['a missing display name', [{ lat: '32', lon: '35' }]],
    ])('rejects %s as an invalid provider response', async (_label, body) => {
      fetchMock.mockResolvedValue(jsonResponse(body));
      const provider = new NominatimProvider();

      await expect(provider.geocode({ query: 'invalid' })).rejects.toMatchObject({
        statusCode: 502,
        code: 'EXTERNAL_SERVICE_INVALID_RESPONSE',
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('rejects a malformed JSON body as an invalid provider response', async () => {
      fetchMock.mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => {
          throw new SyntaxError('Unexpected token');
        },
      });
      const provider = new NominatimProvider();

      await expect(provider.geocode({ query: 'broken' })).rejects.toMatchObject({
        code: 'EXTERNAL_SERVICE_INVALID_RESPONSE',
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('rate limiting', () => {
    it('spaces consecutive requests by at least the minimum interval', async () => {
      fetchMock.mockResolvedValue(jsonResponse([place]));
      const provider = new NominatimProvider();

      const first = provider.geocode({ query: 'one' });
      const second = provider.geocode({ query: 'two' });

      await jest.advanceTimersByTimeAsync(0);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await jest.advanceTimersByTimeAsync(geocoderConfig.minIntervalMs);
      expect(fetchMock).toHaveBeenCalledTimes(2);

      await Promise.all([first, second]);
    });
  });
});

describe('geocoder configuration', () => {
  afterEach(() => {
    delete process.env.GEOCODER_MIN_INTERVAL_MS;
  });

  it('rejects a request rate above the provider policy limit', () => {
    process.env.GEOCODER_MIN_INTERVAL_MS = '500';

    jest.isolateModules(() => {
      expect(() => require('../src/external/geocoder.config')).toThrow(
        /GEOCODER_MIN_INTERVAL_MS/,
      );
    });
  });
});
