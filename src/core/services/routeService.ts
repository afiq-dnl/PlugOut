import axios from 'axios';
import { Coordinates, EVVehicle, EVCharger, PlannedTrip, TripStop } from '../types';
import { haversineKm } from '../utils';
import { CONFIG } from '../config';

const MAPBOX_DIRECTIONS_BASE = CONFIG.API.MAPBOX_DIRECTIONS_BASE;
const MAPBOX_TOKEN = CONFIG.API.MAPBOX_TOKEN;

export interface RouteStep {
  instruction: string;           // human-readable, e.g. "Turn left onto Jalan Ampang"
  streetName: string;            // raw street name from OSM data
  distance: number;              // metres to the NEXT maneuver
  duration: number;              // seconds for this step
  maneuverType: string;          // OSRM type: 'turn' | 'depart' | 'arrive' | 'merge' | etc.
  maneuverModifier?: string;     // 'left' | 'right' | 'slight left' | 'uturn' | etc.
  maneuverLocation: Coordinates; // where the maneuver happens
  exitNumber?: number;           // for roundabouts
  lanes?: { valid: boolean; indications: string[] }[]; // lane guidance
  ref?: string;                  // road reference, e.g. "E6" or "Federal Route 2"
  destinations?: string;         // sign text, e.g. "KLCC;Ampang"
}

export interface RouteResult {
  distanceKm: number;
  durationMin: number;
  geometry: Coordinates[];
  steps: RouteStep[];
}

// ── Ordinal suffix helper ──────────────────────────────────────────────────────
function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]);
}

// ── Cardinal direction from bearing ──────────────────────────────────────────
function bearingToCardinal(bearing: number): string {
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  return dirs[Math.round(((bearing % 360) + 360) % 360 / 45) % 8];
}

// ── Human-readable instruction from OSRM step ────────────────────────────────
function buildInstruction(step: any): string {
  const type: string      = step.maneuver?.type ?? '';
  const modifier: string  = step.maneuver?.modifier ?? '';
  const name: string      = step.name ?? '';
  const ref: string       = step.ref ?? '';
  const dest: string      = step.destinations ?? '';

  // Build "onto X" suffix — prefer street name, fall back to ref, then sign text
  const roadLabel = name || ref || dest.split(';')[0] || '';
  const onto  = roadLabel ? ` onto ${roadLabel}` : '';
  const refTag = ref && name ? ` (${ref})` : '';
  const on    = roadLabel ? ` on ${roadLabel}` : '';

  switch (type) {
    case 'depart': {
      const dir = bearingToCardinal(step.maneuver?.bearing_after ?? 0);
      return `Head ${dir}${on}${refTag}`;
    }
    case 'arrive':
      return modifier === 'left'  ? 'Destination is on the left'
           : modifier === 'right' ? 'Destination is on the right'
           : 'You have arrived at your destination';

    case 'turn':
    case 'end of road':
      switch (modifier) {
        case 'left':         return `Turn left${onto}${refTag}`;
        case 'right':        return `Turn right${onto}${refTag}`;
        case 'slight left':  return `Keep left${onto}${refTag}`;
        case 'slight right': return `Keep right${onto}${refTag}`;
        case 'sharp left':   return `Turn sharp left${onto}${refTag}`;
        case 'sharp right':  return `Turn sharp right${onto}${refTag}`;
        case 'uturn':        return 'Make a U-turn';
        default:             return `Continue straight${onto}${refTag}`;
      }

    case 'new name':
    case 'continue':
      return `Continue${onto}${refTag}`;

    case 'merge':
      return modifier?.includes('left')  ? `Merge left${onto}${refTag}`
           : modifier?.includes('right') ? `Merge right${onto}${refTag}`
           : `Merge${onto}${refTag}`;

    case 'on ramp':
      return modifier?.includes('left')  ? `Take the ramp on the left${onto}${refTag}`
           : modifier?.includes('right') ? `Take the ramp on the right${onto}${refTag}`
           : `Take the ramp${onto}${refTag}`;

    case 'off ramp': {
      const toward = dest.split(';')[0] || roadLabel;
      return toward ? `Take the exit toward ${toward}${refTag}` : `Take the exit${refTag}`;
    }

    case 'fork':
      return modifier?.includes('left')  ? `Keep left at the fork${onto}${refTag}`
           : modifier?.includes('right') ? `Keep right at the fork${onto}${refTag}`
           : `At the fork${onto}${refTag}`;

    case 'use lane':
      return `Use the lane${onto}${refTag}`;

    case 'roundabout':
    case 'rotary': {
      const exit = step.maneuver?.exit;
      return exit
        ? `At the roundabout, take the ${ordinal(exit)} exit${onto}${refTag}`
        : `Enter the roundabout${onto}${refTag}`;
    }

    case 'roundabout turn':
      return `At the roundabout${onto}${refTag}`;

    case 'exit roundabout':
    case 'exit rotary':
      return `Exit the roundabout${onto}${refTag}`;

    case 'notification':
    default:
      return roadLabel ? `Continue on ${roadLabel}${refTag}` : 'Continue straight';
  }
}

// ── Parse OSRM legs → RouteStep[] ────────────────────────────────────────────
function parseSteps(legs: any[]): RouteStep[] {
  const steps: RouteStep[] = [];

  for (const leg of legs) {
    for (const step of (leg.steps ?? [])) {
      const [lon, lat] = step.maneuver?.location ?? [0, 0];

      // Extract lane info from first intersection
      const firstIntersection = step.intersections?.[0];
      const lanes = firstIntersection?.lanes?.map((l: any) => ({
        valid: l.valid ?? false,
        indications: l.indications ?? [],
      }));

      steps.push({
        instruction:      buildInstruction(step),
        streetName:       step.name ?? step.ref ?? '',
        distance:         step.distance ?? 0,
        duration:         step.duration ?? 0,
        maneuverType:     step.maneuver?.type ?? 'continue',
        maneuverModifier: step.maneuver?.modifier,
        maneuverLocation: { latitude: lat, longitude: lon },
        exitNumber:       step.maneuver?.exit,
        lanes:            lanes?.length > 0 ? lanes : undefined,
        ref:              step.ref,
        destinations:     step.destinations,
      });
    }
  }

  return steps;
}

export async function getRoute(
  origin: Coordinates,
  destination: Coordinates,
  waypoints: Coordinates[] = []
): Promise<RouteResult> {
  const points = [origin, ...waypoints, destination]
    .map((c) => `${c.longitude},${c.latitude}`)
    .join(';');

  const res = await axios.get(`${MAPBOX_DIRECTIONS_BASE}/${points}`, {
    params: {
      overview: 'full',
      geometries: 'geojson',
      steps: true,
      annotations: false,
      access_token: MAPBOX_TOKEN,
    },
  });

  const route = res.data.routes[0];
  const coords: Coordinates[] = route.geometry.coordinates.map(([lng, lat]: number[]) => ({
    latitude: lat,
    longitude: lng,
  }));

  return {
    distanceKm: route.distance / 1000,
    durationMin: Math.round(route.duration / 60),
    geometry: coords,
    steps: parseSteps(route.legs ?? []),
  };
}

export function estimateRangeKm(vehicle: EVVehicle, batteryPct: number): number {
  // Adjust for real-world conditions (85% of rated range is typical)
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

  // Simple greedy stop planner: if destination exceeds range, insert a stop
  if (directRoute.distanceKm > rangeKm * 0.9) {
    const targetStopKm = rangeKm * 0.8; // aim to stop at 20% buffer

    // Find a charger roughly at the target distance along the route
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
      const departureBattery = 80; // charge to 80% for speed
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

