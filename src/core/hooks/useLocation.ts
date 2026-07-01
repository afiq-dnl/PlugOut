import { useEffect, useState } from 'react';
import * as Location from 'expo-location';
import { useStore } from '../store';

export function useLocation() {
  const setUserLocation = useStore((s) => s.setUserLocation);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission denied');
        return;
      }
      setPermissionGranted(true);

      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 10 },
        (loc) => {
          setUserLocation({
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
          });
        }
      );
    })();

    return () => { sub?.remove(); };
  }, []);

  return { permissionGranted, error };
}
