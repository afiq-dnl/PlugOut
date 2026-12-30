import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { useStore } from '../store';

export type LocationAccess = 'checking' | 'ask' | 'granted' | 'denied';

/**
 * Follows the phone's position once access is granted. Never asks by itself: the app shows why it
 * needs the location first, then calls `ask`. Access is checked again whenever the app comes back,
 * so turning it on in Settings works without a restart.
 */
export function useLocation(): { access: LocationAccess; ask: () => Promise<void> } {
  const setUserLocation = useStore((s) => s.setUserLocation);
  const [access, setAccess] = useState<LocationAccess>('checking');

  useEffect(() => {
    const check = async () => {
      try {
        const p = await Location.getForegroundPermissionsAsync();
        setAccess(p.granted ? 'granted' : p.status === 'undetermined' ? 'ask' : 'denied');
      } catch {
        setAccess('denied');
      }
    };
    check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (access !== 'granted') return;
    let stopped = false;
    let subscriber: Location.LocationSubscription | null = null;
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 3 },
      (loc) => setUserLocation({ latitude: loc.coords.latitude, longitude: loc.coords.longitude }),
    ).then((sub) => { if (stopped) sub.remove(); else subscriber = sub; }).catch(() => {});
    return () => { stopped = true; subscriber?.remove(); };
  }, [access]);

  const ask = useCallback(async () => {
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      setAccess(p.granted ? 'granted' : 'denied');
    } catch {
      setAccess('denied');
    }
  }, []);

  return { access, ask };
}
