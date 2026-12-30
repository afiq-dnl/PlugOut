// Can the car make the trip, and if not, where should it charge?
import { Coordinates, EVCharger, EVVehicle } from '../types';
import { batteryAfterDrive, getRoute, RouteResult } from './routeService';
import { ChargeStop, pickChargeStop } from '../utils/chargeStop';

export interface SmartRouteAnalysis {
  distanceKm: number;
  durationMin: number;
  arrivalBatteryPct: number;
  /** `route` is the whole trip through the stop. */
  suggestion: (ChargeStop & { route: RouteResult }) | null;
}

/** Below this on arrival, suggest charging on the way. */
const LOW_ON_ARRIVAL = 20;
/** More than this out of the way usually means a rest area on the other side of the highway. */
const LONG_DETOUR_KM = 12;
const MAX_TRIES = 3;

async function findStop(origin: Coordinates, destination: Coordinates, direct: RouteResult, vehicle: EVVehicle, batteryPct: number, chargers: EVCharger[]) {
  let best: SmartRouteAnalysis['suggestion'] = null;
  let left = chargers;
  for (let i = 0; i < MAX_TRIES; i++) {
    const stop = pickChargeStop(direct.geometry, direct.distanceKm, left, vehicle, batteryPct);
    if (!stop) break;
    let route: RouteResult;
    try { route = await getRoute(origin, destination, [stop.charger.coordinates]); } catch { break; }
    if (!best || route.distanceKm < best.route.distanceKm) {
      const arrivalPct = Math.round(batteryAfterDrive(vehicle, route.distanceKm - stop.kmToStop, stop.chargeToPct));
      best = { ...stop, arrivalPct, route };
    }
    if (route.distanceKm - direct.distanceKm <= LONG_DETOUR_KM) break;
    left = left.filter(c => c.id !== stop.charger.id);
  }
  return best;
}

export async function analyzeRoute(
  origin: Coordinates, destination: Coordinates, route: RouteResult, vehicle: EVVehicle, batteryPct: number, chargers: EVCharger[],
): Promise<SmartRouteAnalysis> {
  const arrival = batteryAfterDrive(vehicle, route.distanceKm, batteryPct);
  return {
    distanceKm: route.distanceKm,
    durationMin: route.durationMin,
    arrivalBatteryPct: Math.round(arrival),
    suggestion: arrival < LOW_ON_ARRIVAL ? await findStop(origin, destination, route, vehicle, batteryPct, chargers) : null,
  };
}
