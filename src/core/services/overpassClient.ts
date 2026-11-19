// Shared Overpass (OpenStreetMap) client for workshops and tyre shops.
//
// Why this exists: the public overpass-api.de server rate-limits hard (429) and is often briefly
// down (502/503/504). Every caller used to hit it directly, with no cache and no retry, so the
// pins failed silently. This client adds:
//   - a cache (memory + persisted) keyed by a coarse location grid, so panning around a city or
//     re-opening the map does not re-query;
//   - retry with backoff, rotating through mirror servers, and honouring Retry-After;
//   - one request at a time with a small gap, so the workshop and tyre queries do not collide;
//   - de-duplication of identical in-flight requests;
//   - "stale on error": if every server fails, an older cached answer beats an empty map.
//
// This file has no React Native imports on purpose (storage, fetch and timers are injected), so
// it can be exercised from plain node.

export interface OverpassStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface OverpassClientOptions {
  endpoints: string[];
  fetchImpl: typeof fetch;
  storage?: OverpassStorage;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** Cache answers younger than this are served without any network call. */
  freshMs?: number;
  /** Total attempts across all endpoints per query. */
  maxAttempts?: number;
  /** Per-request timeout. */
  timeoutMs?: number;
  /** Minimum gap between requests that actually hit the network. */
  minGapMs?: number;
  /** Sent with every request; overpass-api.de answers 406 to anonymous clients. */
  headers?: Record<string, string>;
  log?: { warn: (msg: string, extra?: unknown) => void };
}

interface CacheEntry { at: number; elements: any[] }

const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);

class NonRetryableError extends Error {}

function hostOf(url: string): string {
  const m = /^https?:\/\/([^/]+)/.exec(url);
  return m ? m[1] : url;
}

export function createOverpassClient(opts: OverpassClientOptions) {
  const {
    endpoints, fetchImpl, storage,
    now = Date.now,
    sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)),
    freshMs = 6 * 60 * 60 * 1000,
    maxAttempts = 4,
    timeoutMs = 25_000,
    minGapMs = 1_000,
    headers = {},
    log = { warn: () => {} },
  } = opts;

  const memory = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<any[]>>();
  let queue: Promise<unknown> = Promise.resolve();
  let lastNetworkAt = 0;
  let preferred = 0; // index of the endpoint that answered last: start there next time

  async function readCache(key: string): Promise<CacheEntry | null> {
    const m = memory.get(key);
    if (m) return m;
    if (!storage) return null;
    try {
      const raw = await storage.getItem(`overpass:${key}`);
      if (!raw) return null;
      const entry = JSON.parse(raw) as CacheEntry;
      if (!entry || !Array.isArray(entry.elements) || typeof entry.at !== 'number') return null;
      memory.set(key, entry);
      return entry;
    } catch { return null; }
  }

  async function writeCache(key: string, elements: any[]) {
    const entry: CacheEntry = { at: now(), elements };
    memory.set(key, entry);
    if (!storage) return;
    try { await storage.setItem(`overpass:${key}`, JSON.stringify(entry)); } catch { /* cache only */ }
  }

  async function fetchOnce(url: string, query: string): Promise<{ ok: true; elements: any[] } | { ok: false; status: number; retryAfterMs?: number }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!res.ok) {
        const ra = Number(res.headers?.get?.('retry-after'));
        return { ok: false, status: res.status, retryAfterMs: Number.isFinite(ra) && ra > 0 ? Math.min(ra, 5) * 1000 : undefined };
      }
      const json = await res.json();
      return { ok: true, elements: Array.isArray(json?.elements) ? json.elements : [] };
    } finally {
      clearTimeout(timer);
    }
  }

  /** Runs the network part for one query: rotate endpoints, back off, one request at a time. */
  function fromNetwork(key: string, query: string): Promise<any[]> {
    const job = async (): Promise<any[]> => {
      let lastError: unknown = new Error('Overpass unavailable');
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const idx = (preferred + attempt) % endpoints.length;
        const url = endpoints[idx];
        const isLast = attempt === maxAttempts - 1;
        const gap = lastNetworkAt + minGapMs - now();
        if (gap > 0) await sleep(gap);
        lastNetworkAt = now();
        try {
          const r = await fetchOnce(url, query);
          if (r.ok) { preferred = idx; await writeCache(key, r.elements); return r.elements; }
          if (!RETRYABLE.has(r.status)) throw new NonRetryableError(`Overpass ${r.status}`); // a bad query will not get better
          lastError = new Error(`Overpass ${r.status}`);
          log.warn(`Overpass ${r.status} from ${hostOf(url)} (attempt ${attempt + 1}/${maxAttempts})`);
          if (!isLast) await sleep(r.retryAfterMs ?? 500 * 2 ** attempt);
        } catch (e) {
          if (e instanceof NonRetryableError) throw e;
          lastError = e;
          log.warn(`Overpass request failed on ${hostOf(url)} (attempt ${attempt + 1}/${maxAttempts})`, e);
          if (!isLast) await sleep(500 * 2 ** attempt);
        }
      }
      throw lastError;
    };
    const run = queue.then(job, job);
    queue = run.catch(() => undefined);
    return run;
  }

  /**
   * Returns the `elements` of an Overpass answer for `query`. `cacheKey` should identify the query
   * and a coarse location (see `gridKey`), not the exact coordinates.
   */
  async function query(overpassQL: string, cacheKey: string): Promise<any[]> {
    const cached = await readCache(cacheKey);
    if (cached && now() - cached.at < freshMs) return cached.elements;

    const pending = inFlight.get(cacheKey);
    if (pending) return pending;

    const p = fromNetwork(cacheKey, overpassQL)
      .catch(err => {
        if (cached) {                                   // stale beats nothing
          log.warn('Overpass unavailable, serving cached results', err);
          return cached.elements;
        }
        throw err;
      })
      .finally(() => { inFlight.delete(cacheKey); });
    inFlight.set(cacheKey, p);
    return p;
  }

  return { query, _memory: memory };
}

/** ~2.2 km grid (0.02°): nearby positions share one cache entry. */
export function gridKey(kind: string, lat: number, lon: number, radiusM: number): string {
  const g = (v: number) => (Math.round(v / 0.02) * 0.02).toFixed(2);
  return `${kind}:${g(lat)},${g(lon)}:${radiusM}`;
}
