import AsyncStorage from '@react-native-async-storage/async-storage';
import { CONFIG } from '../config';
import { logger } from '../logger';
import { createOverpassClient } from './overpassClient';

export { gridKey } from './overpassClient';

export const overpass = createOverpassClient({
  endpoints: [CONFIG.API.OVERPASS, ...CONFIG.API.OVERPASS_MIRRORS],
  fetchImpl: fetch,
  headers: { Accept: 'application/json', 'User-Agent': 'PlugOut/1.0 (EV charging app, Malaysia)' },
  storage: AsyncStorage,
  timeoutMs: 15_000,   // a healthy answer takes 1-3 s; fail over fast instead of hanging on a dead server
  log: { warn: (msg, extra) => logger.warn(msg, extra) },
});
