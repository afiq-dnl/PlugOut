import { useEffect } from 'react';
import * as Location from 'expo-location';
import { useStore } from '../store';

export function useLocation() {
  const setUserLocation = useStore((s) => s.setUserLocation);

  useEffect(() => {
    let subscriber: Location.LocationSubscription | null = null;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;

      subscriber = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 1000,      // at most every 1 second
          distanceInterval: 3,     // or every 3 metres moved
        },
        (loc) => {
          setUserLocation({
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
          });
        },
      );
    })();

    return () => {
      subscriber?.remove();
    };
  }, []);
}
