// Keeps the nationwide charger list fresh without hammering the network.
//
// Before: the whole Malaysia list (~1,000 chargers, ~1.7 MB of JSON) was downloaded every 60 s and
// pushed into the store each time, which also made the map re-cluster 1,000 features. Now:
//   - the last good list is persisted, so the map has chargers instantly on launch;
//   - it is only re-downloaded when older than `refreshMs` (default 15 min), also when the app comes
//     back to the foreground, and never while the app is in the background;
//   - the store is only updated when the data actually changed;
//   - an empty or failed download never replaces good data; failures retry with backoff;
//   - Google alone (at most 20 results) is only a stand-in: shown when there is nothing better, never saved;
//   - one download at a time.
//
// No React Native imports on purpose (storage, timers, clock and foreground state are injected), so it
// can be exercised from plain node: `npm run test:chargers`.
import type { EVCharger } from '../types';

export interface ChargerSyncStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface ChargerSyncOptions {
  fetchChargers: () => Promise<EVCharger[]>;
  /** Called with the cached list first (if any), then only when a download changed something. */
  onChargers: (chargers: EVCharger[]) => void;
  storage: ChargerSyncStorage;
  cacheKey?: string;
  refreshMs?: number;
  /** First retry delay after a failure; doubles each time, capped at `refreshMs`. */
  retryMs?: number;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  isForeground?: () => boolean;
  log?: { debug?: (msg: string) => void; warn: (msg: string, extra?: unknown) => void };
}

interface CacheEntry { at: number; chargers: EVCharger[] }

/** Cheap change detector: what the map shows (id, status, plugs), not timestamps. */
export function chargerSignature(chargers: EVCharger[]): string {
  let h = 5381;
  const mix = (s: string) => { for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; };
  for (const c of chargers) {
    mix(c.id); mix(c.status); mix(String(c.connectors.length));
    for (const k of c.connectors) mix(`${k.status}${k.type}${k.powerKw}`);
  }
  return `${chargers.length}:${h}`;
}

/** OpenChargeMap failed and only Google answered. */
function isStandIn(chargers: EVCharger[]): boolean {
  return chargers.every(c => c.source === 'google');
}

export function createChargerSync(opts: ChargerSyncOptions) {
  const {
    fetchChargers, onChargers, storage,
    cacheKey = '@plugout_chargers_v1',
    refreshMs = 15 * 60 * 1000,
    retryMs = 2 * 60 * 1000,
    now = Date.now,
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    isForeground = () => true,
    log = { warn: () => {} },
  } = opts;

  let timer: unknown = null;
  let stopped = false;
  let inFlight: Promise<void> | null = null;
  let lastSuccessAt = 0;
  let lastSignature = '';
  let failures = 0;
  let hasFullList = false;

  function schedule(ms: number) {
    if (stopped) return;
    if (timer != null) clearTimer(timer);
    timer = setTimer(tick, Math.max(ms, 0));
  }

  function tick() {
    timer = null;
    if (stopped) return;
    if (!isForeground()) return;       // onForeground() will catch up; no polling in the background
    void refresh();
  }

  async function readCache(): Promise<CacheEntry | null> {
    try {
      const raw = await storage.getItem(cacheKey);
      if (!raw) return null;
      const entry = JSON.parse(raw) as CacheEntry;
      if (!entry || typeof entry.at !== 'number' || !Array.isArray(entry.chargers) || entry.chargers.length === 0) return null;
      if (isStandIn(entry.chargers)) return null;   // saved by an older version: download again now
      return entry;
    } catch { return null; }
  }

  async function writeCache(chargers: EVCharger[]) {
    try { await storage.setItem(cacheKey, JSON.stringify({ at: now(), chargers } satisfies CacheEntry)); } catch { /* cache only */ }
  }

  /** Download now (ignores freshness). Safe to call any time; concurrent calls share one download. */
  function refresh(): Promise<void> {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      try {
        const chargers = await fetchChargers();
        if (stopped) return;
        if (!chargers.length) throw new Error('empty charger list');   // both sources failed: keep what we have
        if (isStandIn(chargers)) {
          if (!hasFullList) onChargers(chargers);
          throw new Error('only the stand-in list arrived');
        }
        hasFullList = true;
        lastSuccessAt = now();
        failures = 0;
        const sig = chargerSignature(chargers);
        if (sig !== lastSignature) { lastSignature = sig; onChargers(chargers); }
        else log.debug?.('Chargers unchanged, store not updated');
        await writeCache(chargers);
        schedule(refreshMs);
      } catch (e) {
        if (stopped) return;
        failures++;
        const delay = Math.min(retryMs * 2 ** (failures - 1), refreshMs);
        log.warn(`Charger refresh failed (attempt ${failures}), retrying in ${Math.round(delay / 1000)} s`, e);
        schedule(delay);
      } finally {
        inFlight = null;
      }
    })();
    return inFlight;
  }

  /** Load the cache, show it, and download only if it is missing or stale. */
  async function start(): Promise<void> {
    stopped = false;
    const cached = await readCache();
    if (stopped) return;
    if (cached) {
      hasFullList = true;
      lastSuccessAt = cached.at;
      lastSignature = chargerSignature(cached.chargers);
      onChargers(cached.chargers);
      const age = now() - cached.at;
      if (age < refreshMs) { schedule(refreshMs - age); return; }
    }
    await refresh();
  }

  /** App came back to the foreground: catch up if the list is stale. */
  function onForeground() {
    if (stopped) return;
    if (now() - lastSuccessAt >= refreshMs && !inFlight) void refresh();
  }

  function stop() {
    stopped = true;
    if (timer != null) clearTimer(timer);
    timer = null;
  }

  return { start, stop, refresh, onForeground };
}
