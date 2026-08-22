import { useState, useCallback, useEffect, useRef } from 'react';
import { useStore } from '../store';
import { fetchNearbyWorkshops } from '../services/workshopService';
import { EVWorkshop } from '../types';

const KL_FALLBACK = { latitude: 3.1390, longitude: 101.6869 };

export type WorkshopFilter = 'all' | 'ev_certified';

export function useNearbyWorkshops() {
  const userLocation = useStore((s) => s.userLocation);

  const [workshops, setWorkshops] = useState<EVWorkshop[]>([]);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [filter, setFilter]       = useState<WorkshopFilter>('all');

  const lastFetchCoords = useRef<{ lat: number; lon: number } | null>(null);

  const fetch = useCallback(async (forceRefresh = false) => {
    const location = userLocation ?? KL_FALLBACK;

    if (!forceRefresh && lastFetchCoords.current) {
      const dlat = Math.abs(location.latitude  - lastFetchCoords.current.lat);
      const dlon = Math.abs(location.longitude - lastFetchCoords.current.lon);
      if (dlat < 0.002 && dlon < 0.002) return;
    }

    setLoading(true);
    setError(null);
    try {
      const results = await fetchNearbyWorkshops(location, 10_000);
      setWorkshops(results);
      lastFetchCoords.current = { lat: location.latitude, lon: location.longitude };
    } catch {
      setError('Could not load nearby workshops. Check your connection.');
    } finally {
      setLoading(false);
    }
  }, [userLocation]);

  useEffect(() => { fetch(); }, [fetch]);

  const filtered = filter === 'ev_certified'
    ? workshops.filter((w) => w.isEvCertified)
    : workshops;

  return {
    workshops: filtered,
    allWorkshops: workshops,
    loading,
    error,
    filter,
    setFilter,
    refresh: () => fetch(true),
  };
}
