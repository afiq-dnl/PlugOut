import { useEffect, useCallback } from 'react';
import { useStore } from '../store';
import { fetchNearbyChargers } from '../services/chargerService';
import { logger } from '../logger';
import { CONFIG } from '../config';

const KL_FALLBACK = CONFIG.MAP.KL_FALLBACK;

export function useNearbyChargers(autoRefreshMs = 60_000) {
  const vehicle      = useStore((s) => s.vehicle);
  const userLocation = useStore((s) => s.userLocation);
  const setNearbyChargers = useStore((s) => s.setNearbyChargers);

  const refresh = useCallback(async () => {
    try {
      const location = userLocation ?? KL_FALLBACK;
      const connectorFilter = vehicle?.connectorTypes;
      const chargers = await fetchNearbyChargers(location, CONFIG.SEARCH.DEFAULT_RADIUS_KM, connectorFilter);
      logger.debug('Chargers fetched:', chargers.length);
      setNearbyChargers(chargers);
    } catch (error) {
      logger.warn('useNearbyChargers refresh failed: ' + (error instanceof Error ? error.message : String(error)));
    }
  }, [userLocation, vehicle, setNearbyChargers]);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, autoRefreshMs);
    return () => clearInterval(interval);
  }, [refresh, autoRefreshMs]);

  return { refresh };
}
