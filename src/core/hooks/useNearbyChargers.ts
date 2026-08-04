import { useEffect, useCallback } from 'react';
import { useStore } from '../store';
import { fetchNearbyChargers } from '../services/chargerService';
import { logger } from '../logger';
import { CONFIG } from '../config';

const KL_FALLBACK = CONFIG.MAP.KL_FALLBACK;

export function useNearbyChargers(autoRefreshMs = 60_000) {
  const setNearbyChargers = useStore((s) => s.setNearbyChargers);

  // Always fetch from Malaysia centre — app is Malaysia-market only.
  // Radius covers all of Peninsular Malaysia; connector filtering is left
  // to the UI chips so all charger types are always loaded.
  const refresh = useCallback(async () => {
    try {
      const chargers = await fetchNearbyChargers(KL_FALLBACK, CONFIG.SEARCH.DEFAULT_RADIUS_KM);
      logger.debug('Chargers fetched:', chargers.length);
      setNearbyChargers(chargers);
    } catch (error) {
      logger.error('useNearbyChargers refresh failed', error);
    }
  }, [setNearbyChargers]);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, autoRefreshMs);
    return () => clearInterval(interval);
  }, [refresh, autoRefreshMs]);

  return { refresh };
}
