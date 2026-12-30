/**
 * Where to stop and charge on a trip the battery can't finish. Pure module: no React Native, tested
 * by `npm run test:chargestop`.
 *
 * A stop is only ever suggested if the car can get there. Among those it takes the one that costs the
 * least time (leaving the route plus charging to 80%) and still arrives with charge to spare.
 */
import type { Coordinates, EVCharger, EVVehicle } from '../types';
import { fitsCar, isRestricted, minutesTo80 } from './chargers';
import { haversineKm } from './index';

const CHARGE_TO = 80;
const SPARE_PCT = 15;        // keep this much on reaching the stop, and at the end of the trip
const LAST_RESORT_PCT = 5;   // with a low battery, a stop reached on this much still beats none
const NEAR_KM = [5, 15];     // look close to the route first, then further out
const ROAD_FACTOR = 1.3;     // roads are longer than a straight line
const LOCAL_KMH = 45;        // speed on the way off the route and back

export interface ChargeStop {
  charger: EVCharger;
  kmToStop: number;
  arriveAtStopPct: number;
  chargeToPct: number;
  chargingMin: number;
  arrivalPct: number;
}

/** Which way the listing says a rest area faces, as [north, east]. null when it doesn't say. */
export function boundFor(charger: Pick<EVCharger, 'name' | 'address'>): [number, number] | null {
  const text = `${charger.name} ${charger.address ?? ''}`.toLowerCase();
  if (/north ?bound|arah utara/.test(text)) return [1, 0];
  if (/south ?bound|jb bound|arah selatan/.test(text)) return [-1, 0];
  if (/east ?bound|arah timur/.test(text)) return [0, 1];
  if (/west ?bound|arah barat/.test(text)) return [0, -1];
  return null;
}

export function pickChargeStop(
  route: Coordinates[], distanceKm: number, chargers: EVCharger[], car: EVVehicle, batteryPct: number,
): ChargeStop | null {
  if (route.length < 2 || distanceKm <= 0 || !car.batteryCapacityKwh || !car.efficiencyKwhPer100km) return null;
  const pctPerKm = car.efficiencyKwhPer100km / car.batteryCapacityKwh;

  // Distance along the route at each point, scaled to the real road distance, thinned to ~1 km steps.
  const all = [0];
  for (let i = 1; i < route.length; i++) all.push(all[i - 1] + haversineKm(route[i - 1], route[i]));
  const total = all[all.length - 1];
  if (total <= 0) return null;
  const pts: { at: Coordinates; km: number }[] = [];
  route.forEach((at, i) => {
    const km = all[i] / total * distanceKm;
    if (!pts.length || km - pts[pts.length - 1].km >= 1 || i === route.length - 1) pts.push({ at, km });
  });
  const lats = route.map(p => p.latitude), lngs = route.map(p => p.longitude);
  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  for (const v of lats) { minLat = Math.min(minLat, v); maxLat = Math.max(maxLat, v); }
  for (const v of lngs) { minLng = Math.min(minLng, v); maxLng = Math.max(maxLng, v); }
  const pad = 0.15;          // about 16 km

  const options: (ChargeStop & { offKm: number; costMin: number })[] = [];
  for (const charger of chargers) {
    const { latitude: lat, longitude: lng } = charger.coordinates;
    if (lat < minLat - pad || lat > maxLat + pad || lng < minLng - pad || lng > maxLng + pad) continue;
    if (charger.status === 'offline' || isRestricted(charger) || !fitsCar(charger, car)) continue;

    let near = 0, straight = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = haversineKm(pts[i].at, charger.coordinates);
      if (d < straight) { straight = d; near = i; }
    }
    if (straight > NEAR_KM[1]) continue;

    // A rest area on the other carriageway can't be driven into.
    const faces = boundFor(charger);
    if (faces) {
      const a = pts.find(p => p.km >= pts[near].km - 15)!.at;
      const b = (pts.find(p => p.km >= pts[near].km + 15) ?? pts[pts.length - 1]).at;
      if (faces[0] * (b.latitude - a.latitude) + faces[1] * (b.longitude - a.longitude) < 0) continue;
    }

    const offKm = straight * ROAD_FACTOR;
    const kmToStop = pts[near].km + offKm;
    const atStop = batteryPct - kmToStop * pctPerKm;
    if (atStop < LAST_RESORT_PCT || atStop >= CHARGE_TO) continue;
    const chargingMin = minutesTo80(charger, car, atStop);
    if (chargingMin == null) continue;
    options.push({
      charger, kmToStop, offKm: straight, arriveAtStopPct: Math.round(atStop), chargeToPct: CHARGE_TO, chargingMin,
      arrivalPct: Math.max(0, Math.round(CHARGE_TO - (distanceKm - pts[near].km + offKm) * pctPerKm)),
      costMin: chargingMin + (2 * offKm / LOCAL_KMH) * 60,
    });
  }

  const quickest = (list: typeof options) => list.reduce((a, b) => (b.costMin < a.costMin ? b : a));
  for (const spare of [SPARE_PCT, LAST_RESORT_PCT]) {
    for (const within of NEAR_KM) {
      const safe = options.filter(o => o.arriveAtStopPct >= spare && o.offKm <= within);
      const enough = safe.filter(o => o.arrivalPct >= SPARE_PCT);
      if (enough.length) return strip(quickest(enough));
    }
  }
  // One stop isn't enough. Offer a quick one as far along as the battery safely allows.
  for (const spare of [SPARE_PCT, LAST_RESORT_PCT]) {
    const safe = options.filter(o => o.arriveAtStopPct >= spare);
    if (!safe.length) continue;
    const furthest = Math.max(...safe.map(o => o.kmToStop));
    return strip(quickest(safe.filter(o => o.kmToStop >= furthest * 0.75)));
  }
  return null;
}

function strip({ offKm: _off, costMin: _cost, ...stop }: ChargeStop & { offKm: number; costMin: number }): ChargeStop {
  return stop;
}
