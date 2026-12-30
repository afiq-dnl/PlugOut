import { Alert } from 'react-native';
import { expectedKm, isPlausibleDistance } from './evStats';

/** Checks a typed distance before saving. Calls `onOk` with the km to store, or undefined for none. */
export function confirmDistance(
  kwh: number, km: number | undefined, ratedKwhPer100Km: number | undefined, onOk: (km?: number) => void,
) {
  if (km == null || isPlausibleDistance(kwh, km, ratedKwhPer100Km)) { onOk(km); return; }
  Alert.alert(
    'Check the distance',
    `${kwh} kWh usually covers about ${Math.round(expectedKm(kwh, ratedKwhPer100Km))} km, and you entered ${km} km. Enter the distance since your last charge, not just this trip.`,
    [
      { text: 'Fix distance', style: 'cancel' },
      { text: 'Save without it', onPress: () => onOk(undefined) },
    ],
  );
}
