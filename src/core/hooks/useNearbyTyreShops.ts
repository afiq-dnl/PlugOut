import { useState, useCallback, useEffect, useRef } from 'react';
import { useStore } from '../store';
import { fetchNearbyTyreShops } from '../services/tyreShopService';
import { TyreShop } from '../types';

const KL_FALLBACK = { latitude: 3.1390, longitude: 101.6869 };

export type TyreShopFilter = 'all' | 'ev_specialist';

/** Pass `enabled = false` while the pins are hidden: no filter on means no request. */
export function useNearbyTyreShops(enabled = true) {
  const userLocation = useStore((s) => s.userLocation);

  const [shops, setShops]     = useState<TyreShop[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [filter, setFilter]   = useState<TyreShopFilter>('all');

  const lastFetchCoords = useRef<{ lat: number; lon: number } | null>(null);

  const fetch = useCallback(async (forceRefresh = false) => {
    if (!enabled) return;
    const location = userLocation ?? KL_FALLBACK;

    // Skip re-fetch if the user hasn't moved far (the service also caches on a ~2 km grid)
    if (!forceRefresh && lastFetchCoords.current) {
      const dlat = Math.abs(location.latitude  - lastFetchCoords.current.lat);
      const dlon = Math.abs(location.longitude - lastFetchCoords.current.lon);
      if (dlat < 0.02 && dlon < 0.02) return; // ~2 km: the query radius is 10 km
    }

    setLoading(true);
    setError(null);
    try {
      const results = await fetchNearbyTyreShops(location, 10_000);
      setShops(results);
      lastFetchCoords.current = { lat: location.latitude, lon: location.longitude };
    } catch (e: any) {
      setError('Could not load nearby tyre shops. Check your connection.');
    } finally {
      setLoading(false);
    }
  }, [userLocation, enabled]);

  useEffect(() => { fetch(); }, [fetch]);

  const filtered = filter === 'ev_specialist'
    ? shops.filter((s) => s.isEvSpecialist)
    : shops;

  return { shops: filtered, allShops: shops, loading, error, filter, setFilter, refresh: () => fetch(true) };
}
