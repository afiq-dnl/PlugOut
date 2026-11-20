import { useEffect, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from '../store';
import { fetchNearbyChargers } from '../services/chargerService';
import { createChargerSync } from '../services/chargerSync';
import { logger } from '../logger';
import { CONFIG } from '../config';

const KL_FALLBACK = CONFIG.MAP.KL_FALLBACK;

/**
 * Loads the nationwide charger list into the store: cached copy first, then a refresh at most every
 * 15 minutes (and on returning to the foreground). See chargerSync.ts for the rules.
 */
export function useNearbyChargers() {
  const setNearbyChargers = useStore((s) => s.setNearbyChargers);
  const syncRef = useRef<ReturnType<typeof createChargerSync> | null>(null);

  // Always fetch from Malaysia centre — app is Malaysia-market only.
  // Radius covers all of Peninsular Malaysia; connector filtering is left
  // to the UI chips so all charger types are always loaded.
  useEffect(() => {
    const sync = createChargerSync({
      fetchChargers: async () => {
        const chargers = await fetchNearbyChargers(KL_FALLBACK, CONFIG.SEARCH.DEFAULT_RADIUS_KM);
        logger.debug(`Chargers downloaded: ${chargers.length} at ${new Date().toLocaleTimeString()}`);
        return chargers;
      },
      onChargers: setNearbyChargers,
      storage: AsyncStorage,
      isForeground: () => AppState.currentState === 'active',
      log: { debug: (m) => logger.debug(m), warn: (m, e) => logger.warn(m, e) },
    });
    syncRef.current = sync;
    void sync.start();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') sync.onForeground(); });
    return () => { sub.remove(); sync.stop(); syncRef.current = null; };
  }, [setNearbyChargers]);

  const refresh = useCallback(() => syncRef.current?.refresh() ?? Promise.resolve(), []);
  return { refresh };
}
