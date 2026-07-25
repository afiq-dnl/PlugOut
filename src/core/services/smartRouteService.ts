import { EVVehicle, EVCharger, Coordinates } from '../types';
import { estimateRangeKm, batteryAfterDrive, chargingTimeMin, getRoute } from './routeService';
import { haversineKm } from '../utils';
import { CONFIG } from '../config';

export type RouteStatus = 'ok' | 'warning' | 'critical';

export interface ChargingStopSuggestion {
  charger: EVCharger;
  detourKm: number;
  chargeFromPct: number;
  chargeToPct: number;
  chargingMin: number;
  arrivalBatteryAfterStop: number;
}

export interface SmartRouteAnalysis {
  status: RouteStatus;
  distanceKm: number;
  durationMin: number;
  arrivalBatteryPct: number;
  rangeKm: number;
  canReach: boolean;
  suggestion: ChargingStopSuggestion | null;
  message: string;
  detail: string;
}

// Find the charger closest to the midpoint of the route that fits the vehicle
function findBestStopCharger(
  origin: Coordinates,
  destination: Coordinates,
  chargers: EVCharger[],
  vehicle: EVVehicle
): EVCharger | null {
  // Aim to stop around 60% of the way to the destination
  const stopLat = origin.latitude + (destination.latitude - origin.latitude) * 0.6;
  const stopLng = origin.longitude + (destination.longitude - origin.longitude) * 0.6;
  const midpoint: Coordinates = { latitude: stopLat, longitude: stopLng };

  const compatible = chargers.filter(
    (c) =>
      c.status !== 'offline' &&
      c.connectors.some(
        (cn) => vehicle.connectorTypes.includes(cn.type) && cn.powerKw > 0
      )
  );

  if (compatible.length === 0) {
    // Fallback: any non-offline charger
    return chargers
      .filter((c) => c.status !== 'offline')
      .sort((a, b) => haversineKm(midpoint, a.coordinates) - haversineKm(midpoint, b.coordinates))[0] ?? null;
  }

  return compatible.sort(
    (a, b) => haversineKm(midpoint, a.coordinates) - haversineKm(midpoint, b.coordinates)
  )[0];
}

export async function analyzeRoute(
  origin: Coordinates,
  destination: Coordinates,
  vehicle: EVVehicle,
  batteryPct: number,
  nearbyChargers: EVCharger[]
): Promise<SmartRouteAnalysis> {
  // Try Mapbox Directions first, fall back to straight-line × 1.3 factor
  let distanceKm: number;
  let durationMin: number;
  try {
    const route = await getRoute(origin, destination);
    distanceKm = route.distanceKm;
    durationMin = route.durationMin;
  } catch {
    distanceKm = haversineKm(origin, destination) * CONFIG.TRIP.DETOUR_MULTIPLIER;
    durationMin = Math.round((distanceKm / 80) * 60);
  }
  const rangeKm = estimateRangeKm(vehicle, batteryPct);
  const arrivalBattery = batteryAfterDrive(vehicle, distanceKm, batteryPct);
  const canReach = arrivalBattery > 10; // keep 10% buffer

  let status: RouteStatus = 'ok';
  if (arrivalBattery < 10) status = 'critical';
  else if (arrivalBattery < 20) status = 'warning';

  let suggestion: ChargingStopSuggestion | null = null;
  let message = '';
  let detail = '';

  if (status === 'ok') {
    message = `✅ Battery is sufficient`;
    detail = `You'll arrive with ~${Math.round(arrivalBattery)}% battery remaining (${Math.round(rangeKm - distanceKm)} km to spare). No charging stop needed.`;
  } else {
    const stopCharger = findBestStopCharger(origin, destination, nearbyChargers, vehicle);

    if (stopCharger) {
      const distToStop = haversineKm(origin, stopCharger.coordinates);
      const distStopToDest = haversineKm(stopCharger.coordinates, destination);
      const detourKm = Math.max(0, distToStop + distStopToDest - distanceKm);
      const batteryAtStop = batteryAfterDrive(vehicle, distToStop, batteryPct);
      const chargeTo = 80;
      const bestConnector = stopCharger.connectors
        .filter((c) => vehicle.connectorTypes.includes(c.type))
        .sort((a, b) => b.powerKw - a.powerKw)[0] ?? stopCharger.connectors[0];
      const chargeMin = chargingTimeMin(vehicle, Math.max(0, batteryAtStop), chargeTo, bestConnector?.powerKw ?? 50);
      const batteryAfterStop = batteryAfterDrive(vehicle, distStopToDest, chargeTo);

      suggestion = {
        charger: stopCharger,
        detourKm,
        chargeFromPct: Math.round(Math.max(0, batteryAtStop)),
        chargeToPct: chargeTo,
        chargingMin: chargeMin,
        arrivalBatteryAfterStop: Math.round(Math.max(0, batteryAfterStop)),
      };

      if (status === 'critical') {
        message = `🚨 Cannot reach destination`;
        detail = `Your ${Math.round(rangeKm)} km range falls short of the ${Math.round(distanceKm)} km trip. A charging stop is required.`;
      } else {
        message = `⚠️ Low battery on arrival`;
        detail = `You'd arrive with only ~${Math.round(arrivalBattery)}% battery. A quick charge stop is recommended.`;
      }
    } else {
      message = status === 'critical' ? `🚨 Cannot reach destination` : `⚠️ Low battery on arrival`;
      detail = `No compatible chargers found along this route. Consider charging before departure.`;
    }
  }

  return { status, distanceKm, durationMin, arrivalBatteryPct: Math.round(arrivalBattery), rangeKm, canReach, suggestion, message, detail };
}
