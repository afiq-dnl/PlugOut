/**
 * What the map screen says about a charger: does it fit the car, how fast is it, how long would it
 * take, where is it. Pure module: no React Native, tested by `npm run test:chargerinfo`.
 */
import type { Connector, ConnectorType, EVCharger, EVVehicle } from '../types';

type Car = Pick<EVVehicle, 'connectorTypes' | 'batteryCapacityKwh' | 'maxChargeRateKw'>;
type Station = Pick<EVCharger, 'connectors'>;

const AC: ConnectorType[] = ['Type2', 'Type1'];
// Home and mall chargers (AC) are limited by the car's own on-board charger, not by its fast-charge
// rate. 11 kW is typical of the cars sold here.
const AC_LIMIT_KW = 11;
// Fast charging slows down as the battery fills, so the average up to 80% sits below the peak.
const DC_AVERAGE = 0.75;

/** Plugs this car can use. The CCS sockets sold in Malaysia (CCS2) also take a Type 2 plug. */
export function usablePlugs(car: Car): ConnectorType[] {
  return car.connectorTypes.includes('CCS') ? [...car.connectorTypes, 'Type2'] : car.connectorTypes;
}

/** true / false, or null when the listing doesn't say which plugs it has. */
export function fitsCar(charger: Station, car: Car | null | undefined): boolean | null {
  if (!car || charger.connectors.length === 0) return null;
  const plugs = usablePlugs(car);
  if (charger.connectors.some(c => plugs.includes(c.type))) return true;
  return charger.connectors.every(c => c.type === 'Other') ? null : false;
}

/** Fastest listed speed this car can plug into (or fastest overall without a car). 0 = not listed. */
export function topPowerKw(charger: Station, car?: Car | null): number {
  const plugs = car ? usablePlugs(car) : null;
  const usable = plugs ? charger.connectors.filter(c => plugs.includes(c.type)) : [];
  return Math.max(0, ...(usable.length ? usable : charger.connectors).map(c => c.powerKw || 0));
}

/** Rough minutes from the current battery to 80%. null when it can't be worked out, 0 when already there. */
export function minutesTo80(charger: Station, car: Car | null | undefined, batteryPct: number): number | null {
  if (!car || !car.batteryCapacityKwh || !fitsCar(charger, car)) return null;
  if (batteryPct >= 80) return 0;
  const plugs = usablePlugs(car);
  const kw = Math.max(0, ...charger.connectors.filter(c => plugs.includes(c.type) && c.powerKw > 0).map(c =>
    AC.includes(c.type) ? Math.min(c.powerKw, AC_LIMIT_KW) : Math.min(c.powerKw, car.maxChargeRateKw || c.powerKw) * DC_AVERAGE));
  if (kw <= 0) return null;
  return Math.max(1, Math.round(((80 - batteryPct) / 100) * car.batteryCapacityKwh / kw * 60));
}

/** "Lot Lot 241, Kuala Lumpur, Kuala Lumpur" -> "Lot 241, Kuala Lumpur" */
export function tidyAddress(address: string): string {
  const seen = new Set<string>();
  return address
    .split(',')
    .map(p => p.trim().replace(/\s+/g, ' ').replace(/\b([A-Za-z]+) \1\b/gi, '$1'))
    .filter(p => {
      const key = p.toLowerCase();
      if (!p || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
}

export function fmtKm(km: number): string {
  return km < 0.995 ? `${Math.round(km * 1000 / 10) * 10} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

export function fmtMin(min: number): string {
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Every word typed starts a word of the name, so "mid" finds Mid Valley but not Pyramid. */
export function nameMatches(name: string, typed: string): boolean {
  const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const have = words(name);
  const want = words(typed);
  return want.length > 0 && want.every(w => have.some(h => h.startsWith(w)));
}

/** The listings mark chargers kept for residents, staff or guests with "[Restricted]" in the name. */
export function isRestricted(charger: Pick<EVCharger, 'name'>): boolean {
  return /\[restricted\]/i.test(charger.name);
}

/** The name without the "[Public]" or "[50kW DC]" tags some listings add; the app shows those itself. */
export function placeName(charger: Pick<EVCharger, 'name'>): string {
  return charger.name.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim() || charger.name;
}

/** Plugs of the same type and speed as one entry with a count. */
export function groupPlugs(plugs: Connector[]): Connector[] {
  const out: Connector[] = [];
  for (const p of plugs) {
    const same = out.find(o => o.type === p.type && o.powerKw === p.powerKw);
    if (same) same.count += Math.max(1, p.count);
    else out.push({ ...p, count: Math.max(1, p.count) });
  }
  return out;
}
