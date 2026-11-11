import { useEffect } from 'react';
import { Alert } from 'react-native';
import * as Location from 'expo-location';
import { useStore } from '../store';

export function useLocation() {
  const setUserLocation = useStore((s) => s.setUserLocation);

  useEffect(() => {
    let subscriber: Location.LocationSubscription | null = null;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location access needed',
          'PlugOut needs location access to show nearby chargers and plan routes. Enable it in Settings.',
          [{ text: 'OK' }],
        );
        return;
      }

      try {
        const sub = await Location.watchPositionAsync(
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
        subscriber = sub;
      } catch (e) {
        // GPS unavailable or permission revoked mid-session — silent, user already saw the initial permission alert
      }
    })();

    return () => {
      subscriber?.remove();
    };
  }, []);
}
