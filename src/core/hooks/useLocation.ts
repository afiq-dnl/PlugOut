import { useEffect, useRef } from 'react';
import * as Location from 'expo-location';
import { useStore } from '../store';

export function useLocation() {
  const setUserLocation = useStore((s) => s.setUserLocation);
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    let timer: ReturnType<typeof setTimeout>;

    const poll = async () => {
      if (cancelledRef.current) return;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted' || cancelledRef.current) return;
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (!cancelledRef.current) {
          setUserLocation({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
        }
      } catch { /* permission denied or context gone — silently ignore */ }
      if (!cancelledRef.current) {
        timer = setTimeout(poll, 10_000);
      }
    };

    poll();
    return () => {
      cancelledRef.current = true;
      clearTimeout(timer);
    };
  }, []);
}
