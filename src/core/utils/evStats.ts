/**
 * Distance, petrol-cost and CO2 maths shared by Profile and Analytics, so the two screens
 * can never show different numbers. Pure module: no React Native, tested by `npm run test:evstats`.
 */

export interface StatSession {
  kwhAdded: number;
  distanceKm?: number;
}

export interface EvConstants {
  petrolRmPerLitre: number;
  petrolLPer100Km: number;
  petrolCo2KgPerLitre: number;
  gridCo2KgPerKwh: number;
}

// A logged distance is only believed if it implies a consumption within this range of the
// car's rating. Wide on purpose: hard motorway driving or a gentle crawl still passes, but
// "24 kWh for 18 km" (one short trip typed in instead of the km since the last charge) doesn't.
const MIN_RATIO = 0.4;
const MAX_RATIO = 2.5;
// Used for the check only, when no vehicle is selected. Typical EV.
const TYPICAL_KWH_PER_KM = 0.17;

export function isPlausibleDistance(kwh: number, km: number, ratedKwhPer100Km?: number | null): boolean {
  if (!(kwh > 0) || !(km > 0)) return false;
  const rated = ratedKwhPer100Km ? ratedKwhPer100Km / 100 : TYPICAL_KWH_PER_KM;
  const ratio = kwh / km / rated;
  return ratio >= MIN_RATIO && ratio <= MAX_RATIO;
}

/** Roughly how far this much energy should take the car. */
export function expectedKm(kwh: number, ratedKwhPer100Km?: number | null): number {
  return kwh / (ratedKwhPer100Km ? ratedKwhPer100Km / 100 : TYPICAL_KWH_PER_KM);
}

export function computeDrivingStats(
  sessions: StatSession[], ratedKwhPer100Km: number | null | undefined, k: EvConstants,
) {
  const totalKwh = sessions.reduce((a, r) => a + r.kwhAdded, 0);
  const ratedKwhPerKm = ratedKwhPer100Km ? ratedKwhPer100Km / 100 : null;

  const logged = sessions.filter(r => r.distanceKm != null && r.distanceKm > 0);
  const measured = logged.filter(r => isPlausibleDistance(r.kwhAdded, r.distanceKm!, ratedKwhPer100Km));
  const measuredKwh = measured.reduce((a, r) => a + r.kwhAdded, 0);
  const measuredKm = measured.reduce((a, r) => a + r.distanceKm!, 0);

  const actualKwhPerKm = measured.length > 0 ? measuredKwh / measuredKm : null;
  const perKm = actualKwhPerKm ?? ratedKwhPerKm;
  const totalDistKm = perKm && totalKwh > 0 ? totalKwh / perKm : null;

  const petrolLitres = totalDistKm != null ? (totalDistKm / 100) * k.petrolLPer100Km : null;
  const iceCo2 = petrolLitres != null ? petrolLitres * k.petrolCo2KgPerLitre : 0;
  const evCo2 = totalKwh * k.gridCo2KgPerKwh;

  return {
    totalKwh,
    ratedKwhPerKm,
    actualKwhPerKm,
    totalDistKm,
    distanceIsEstimated: actualKwhPerKm == null,
    /** Sessions whose logged km can't be right, and were therefore left out. */
    ignoredDistanceCount: logged.length - measured.length,
    iceCost: petrolLitres != null ? petrolLitres * k.petrolRmPerLitre : null,
    iceCo2,
    evCo2,
    /** null when there is no distance to compare against. */
    co2AvoidedKg: petrolLitres != null ? Math.max(0, iceCo2 - evCo2) : null,
  };
}
