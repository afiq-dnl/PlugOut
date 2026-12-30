import axios from 'axios';
import { Platform } from 'react-native';
import { Coordinates, EVVehicle, EVCharger, PlannedTrip, TripStop } from '../types';
import { haversineKm } from '../utils';
import { CONFIG } from '../config';

const GOOGLE_DIRECTIONS_BASE = CONFIG.API.GOOGLE_DIRECTIONS_BASE;
const GOOGLE_KEY = CONFIG.API.GOOGLE_DIRECTIONS_KEY;

export interface RouteStep {
  instruction: string;           // human-readable, e.g. "Turn left onto Jalan Ampang"
  streetName: string;            // raw street name from step data
  distance: number;              // metres to the NEXT maneuver
  duration: number;              // seconds for this step
  maneuverType: string;          // 'turn' | 'depart' | 'arrive' | 'merge' | 'continue' | etc.
  maneuverModifier?: string;     // 'left' | 'right' | 'slight left' | 'uturn' | etc.
  maneuverLocation: Coordinates; // where the maneuver happens
  exitNumber?: number;           // for roundabouts
  lanes?: { valid: boolean; indications: string[] }[]; // lane guidance
  ref?: string;                  // road reference
  destinations?: string;         // sign text
}

export interface RouteResult {
  distanceKm: number;
  durationMin: number;
  trafficFactor: number;   // duration_in_traffic / free-flow duration (>1 = congestion)
  geometry: Coordinates[];
  steps: RouteStep[];
}

// ── Google encoded polyline decoder (precision 1e-5) ─────────────────────────
function decodePolyline(encoded: string): Coordinates[] {
  const coords: Coordinates[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    coords.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return coords;
}

// ── Strip HTML tags from Google's html_instructions ───────────────────────────
function stripHtml(html: string): string {
  return html
    .replace(/<div[^>]*>\s*Pass by.*?<\/div>/gi, '')   // landmarks make the turn too long to read while driving
    .replace(/<div[^>]*>/gi, ', ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ── Map Google maneuver string → { maneuverType, maneuverModifier } ───────────
function parseManeuver(googleManeuver?: string): { maneuverType: string; maneuverModifier?: string } {
  if (!googleManeuver) return { maneuverType: 'continue' };

  const map: Record<string, { maneuverType: string; maneuverModifier?: string }> = {
    'turn-left':         { maneuverType: 'turn',     maneuverModifier: 'left' },
    'turn-right':        { maneuverType: 'turn',     maneuverModifier: 'right' },
    'turn-slight-left':  { maneuverType: 'turn',     maneuverModifier: 'slight left' },
    'turn-slight-right': { maneuverType: 'turn',     maneuverModifier: 'slight right' },
    'turn-sharp-left':   { maneuverType: 'turn',     maneuverModifier: 'sharp left' },
    'turn-sharp-right':  { maneuverType: 'turn',     maneuverModifier: 'sharp right' },
    'uturn-left':        { maneuverType: 'turn',     maneuverModifier: 'uturn' },
    'uturn-right':       { maneuverType: 'turn',     maneuverModifier: 'uturn' },
    'ramp-left':         { maneuverType: 'on ramp',  maneuverModifier: 'left' },
    'ramp-right':        { maneuverType: 'on ramp',  maneuverModifier: 'right' },
    'keep-left':         { maneuverType: 'fork',     maneuverModifier: 'slight left' },
    'keep-right':        { maneuverType: 'fork',     maneuverModifier: 'slight right' },
    'merge':             { maneuverType: 'merge' },
    'ferry':             { maneuverType: 'notification' },
    'ferry-train':       { maneuverType: 'notification' },
    'roundabout-left':   { maneuverType: 'roundabout', maneuverModifier: 'left' },
    'roundabout-right':  { maneuverType: 'roundabout', maneuverModifier: 'right' },
    'straight':          { maneuverType: 'continue' },
  };

  return map[googleManeuver] ?? { maneuverType: 'continue' };
}

// ── Parse Google Directions legs → RouteStep[] ───────────────────────────────
function parseGoogleSteps(legs: any[]): RouteStep[] {
  const steps: RouteStep[] = [];

  for (let legIdx = 0; legIdx < legs.length; legIdx++) {
    const leg = legs[legIdx];

    for (let stepIdx = 0; stepIdx < (leg.steps ?? []).length; stepIdx++) {
      const step = leg.steps[stepIdx];
      const instruction = stripHtml(step.html_instructions ?? '');

      let maneuverType: string;
      let maneuverModifier: string | undefined;

      if (!step.maneuver && legIdx === 0 && stepIdx === 0) {
        maneuverType = 'depart';
      } else if (step.maneuver) {
        const parsed = parseManeuver(step.maneuver);
        maneuverType = parsed.maneuverType;
        maneuverModifier = parsed.maneuverModifier;
      } else {
        maneuverType = 'continue';
      }

      steps.push({
        instruction,
        streetName: instruction,
        distance: step.distance?.value ?? 0,
        duration: step.duration?.value ?? 0,
        maneuverType,
        maneuverModifier,
        maneuverLocation: {
          latitude: step.start_location.lat,
          longitude: step.start_location.lng,
        },
      });
    }
  }

  // Arrive step at destination
  const lastLeg = legs[legs.length - 1];
  if (lastLeg) {
    steps.push({
      instruction: 'You have arrived at your destination',
      streetName: '',
      distance: 0,
      duration: 0,
      maneuverType: 'arrive',
      maneuverLocation: {
        latitude: lastLeg.end_location.lat,
        longitude: lastLeg.end_location.lng,
      },
    });
  }

  return steps;
}

export async function getRoute(
  origin: Coordinates,
  destination: Coordinates,
  waypoints: Coordinates[] = []
): Promise<RouteResult> {
  const params: Record<string, string> = {
    origin:        `${origin.latitude},${origin.longitude}`,
    destination:   `${destination.latitude},${destination.longitude}`,
    departure_time: 'now',
    traffic_model:  'best_guess',
    key:            GOOGLE_KEY,
  };

  if (waypoints.length > 0) {
    params.waypoints = waypoints.map((w) => `${w.latitude},${w.longitude}`).join('|');
  }

  // Google Maps Platform requires the bundle/package identifier header when
  // the API key has iOS/Android app restrictions.
  const platformHeaders: Record<string, string> = Platform.OS === 'ios'
    ? { 'X-Ios-Bundle-Identifier': 'my.wzbgroup.plugout' }
    : {};

  const res = await axios.get(GOOGLE_DIRECTIONS_BASE, { params, headers: platformHeaders });

  if (res.data.status !== 'OK' || !res.data.routes?.length) {
    const msg = res.data.error_message
      ? `${res.data.status}: ${res.data.error_message}`
      : res.data.status;
    throw new Error(`Google Directions API: ${msg}`);
  }

  const route = res.data.routes[0];
  const legs: any[] = route.legs;

  // Sum across all legs; prefer duration_in_traffic for accurate ETA
  const totalDistanceM    = legs.reduce((s, l) => s + (l.distance?.value ?? 0), 0);
  const totalFreeFlowSec  = legs.reduce((s, l) => s + (l.duration?.value ?? 0), 0);
  const totalTrafficSec   = legs.reduce(
    (s, l) => s + (l.duration_in_traffic?.value ?? l.duration?.value ?? 0),
    0,
  );
  const trafficFactor = totalFreeFlowSec > 0 ? totalTrafficSec / totalFreeFlowSec : 1;

  return {
    distanceKm: totalDistanceM / 1000,
    durationMin: Math.round(totalTrafficSec / 60),
    trafficFactor,
    geometry: decodePolyline(route.overview_polyline.points),
    steps: parseGoogleSteps(legs),
  };
}

export function estimateRangeKm(vehicle: EVVehicle, batteryPct: number): number {
  const usableRange = vehicle.rangeKm * 0.85;
  return (batteryPct / 100) * usableRange;
}

export function batteryAfterDrive(
  vehicle: EVVehicle,
  distanceKm: number,
  currentPct: number
): number {
  const kwhUsed = (distanceKm / 100) * vehicle.efficiencyKwhPer100km;
  const pctUsed = (kwhUsed / vehicle.batteryCapacityKwh) * 100;
  return Math.max(0, currentPct - pctUsed);
}

export function chargingTimeMin(
  vehicle: EVVehicle,
  fromPct: number,
  toPct: number,
  chargerKw: number
): number {
  const kwhNeeded = ((toPct - fromPct) / 100) * vehicle.batteryCapacityKwh;
  const effectiveKw = Math.min(chargerKw, vehicle.maxChargeRateKw);
  return Math.round((kwhNeeded / effectiveKw) * 60);
}

export async function planTrip(
  origin: Coordinates & { label: string },
  destination: Coordinates & { label: string },
  vehicle: EVVehicle,
  currentBatteryPct: number,
  nearbyChargers: EVCharger[]
): Promise<PlannedTrip> {
  const directRoute = await getRoute(origin, destination);
  const rangeKm = estimateRangeKm(vehicle, currentBatteryPct);
  const stops: TripStop[] = [];
  let remainingBattery = currentBatteryPct;
  let coveredKm = 0;

  if (directRoute.distanceKm > rangeKm * 0.9) {
    const targetStopKm = rangeKm * 0.8;

    const midPoint = directRoute.geometry[Math.floor(directRoute.geometry.length / 2)];
    const compatible = nearbyChargers
      .filter((c) =>
        c.status !== 'offline' &&
        c.connectors.some((cn) =>
          vehicle.connectorTypes.includes(cn.type) && cn.powerKw > 0
        )
      )
      .sort((a, b) => {
        const distA = haversineKm(midPoint, a.coordinates);
        const distB = haversineKm(midPoint, b.coordinates);
        return distA - distB;
      });

    if (compatible.length > 0) {
      const stopCharger = compatible[0];
      const bestConnector = stopCharger.connectors
        .filter((c) => vehicle.connectorTypes.includes(c.type))
        .sort((a, b) => b.powerKw - a.powerKw)[0];

      const arrivalBattery = batteryAfterDrive(vehicle, targetStopKm, remainingBattery);
      const departureBattery = 80;
      const chargeMin = chargingTimeMin(
        vehicle,
        arrivalBattery,
        departureBattery,
        bestConnector?.powerKw ?? 50
      );

      stops.push({
        charger: stopCharger,
        arrivalBatteryPct: Math.round(arrivalBattery),
        departureBatteryPct: departureBattery,
        chargeDurationMin: chargeMin,
      });

      remainingBattery = departureBattery;
      coveredKm = targetStopKm;
    }
  }

  const totalChargingMin = stops.reduce((s, stop) => s + stop.chargeDurationMin, 0);

  return {
    id: `trip-${Date.now()}`,
    origin,
    destination,
    stops,
    totalDistanceKm: directRoute.distanceKm,
    totalDurationMin: directRoute.durationMin + totalChargingMin,
    totalChargingMin,
  };
}
