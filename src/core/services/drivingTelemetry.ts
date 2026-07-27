import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../logger';

const PROFILE_KEY = '@ev_navigator/driver_profile_v1';

// ── Types ────────────────────────────────────────────────────────────────────

export interface DriverProfile {
  etaFactor:        number;  // multiply OSRM ETA by this; <1 = faster driver, >1 = slower
  avgSpeedKmh:      number;  // driver's real average moving speed
  efficiencyFactor: number;  // multiply vehicle spec consumption; >1 = heavier usage
  drivingStyle:     'smooth' | 'moderate' | 'aggressive';
  tripsRecorded:    number;
  lastUpdated:      string;
}

export interface TripSummary {
  actualDurationMin:    number;
  estimatedDurationMin: number;
  avgSpeedKmh:          number;
  peakSpeedKmh:         number;
  speedVariance:        number;
}

export const DEFAULT_PROFILE: DriverProfile = {
  etaFactor:        1.0,
  avgSpeedKmh:      50,
  efficiencyFactor: 1.0,
  drivingStyle:     'moderate',
  tripsRecorded:    0,
  lastUpdated:      new Date().toISOString(),
};

// ── Active trip state (module-level singleton) ────────────────────────────────

interface ActiveTrip {
  startedAt:            number;
  estimatedDurationMin: number;
  estimatedDistanceKm:  number;
  speedSamples:         number[];
}

let _trip: ActiveTrip | null = null;

// ── Trip lifecycle ────────────────────────────────────────────────────────────

export function startTrip(estimatedDurationMin: number, estimatedDistanceKm: number): void {
  _trip = {
    startedAt: Date.now(),
    estimatedDurationMin,
    estimatedDistanceKm,
    speedSamples: [],
  };
}

export function recordSpeed(speedKmh: number): void {
  if (!_trip || speedKmh < 0) return;
  _trip.speedSamples.push(Math.min(speedKmh, 200));
}

export function endTrip(): TripSummary | null {
  if (!_trip) return null;
  const { startedAt, estimatedDurationMin, speedSamples } = _trip;
  _trip = null;

  const actualDurationMin = (Date.now() - startedAt) / 60_000;
  if (actualDurationMin < 1 || speedSamples.length < 5) return null;

  const moving = speedSamples.filter(s => s > 5);
  if (moving.length < 3) return null;

  const avgSpeedKmh = moving.reduce((a, b) => a + b, 0) / moving.length;
  const peakSpeedKmh = Math.max(...moving);
  const variance = moving.reduce((acc, s) => acc + (s - avgSpeedKmh) ** 2, 0) / moving.length;

  return { actualDurationMin, estimatedDurationMin, avgSpeedKmh, peakSpeedKmh, speedVariance: variance };
}

// ── Profile CRUD ──────────────────────────────────────────────────────────────

export async function loadDriverProfile(): Promise<DriverProfile> {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export async function updateDriverProfile(summary: TripSummary): Promise<DriverProfile> {
  const existing = await loadDriverProfile();

  // Learn faster for first 5 trips, slower once calibrated
  const alpha = existing.tripsRecorded < 5 ? 0.45 : 0.2;

  // ETA factor: EMA of actual/estimated
  const tripEtaFactor = summary.actualDurationMin / Math.max(1, summary.estimatedDurationMin);
  const newEtaFactor  = alpha * tripEtaFactor + (1 - alpha) * existing.etaFactor;

  // Average speed: EMA
  const newAvgSpeed = alpha * summary.avgSpeedKmh + (1 - alpha) * existing.avgSpeedKmh;

  // Efficiency from speed: spec assumes ~60 km/h; faster = more drag = more energy
  const speedEfficiency = 1 + Math.max(-0.15, (summary.avgSpeedKmh - 60) / 200);
  const newEfficiency   = alpha * speedEfficiency + (1 - alpha) * existing.efficiencyFactor;

  // Driving style from variance + peak speed
  let drivingStyle: DriverProfile['drivingStyle'];
  if (summary.speedVariance > 450 || summary.peakSpeedKmh > 110) {
    drivingStyle = 'aggressive';
  } else if (summary.speedVariance < 150 && summary.avgSpeedKmh < 75) {
    drivingStyle = 'smooth';
  } else {
    drivingStyle = 'moderate';
  }

  const updated: DriverProfile = {
    etaFactor:        +(Math.min(2.0, Math.max(0.5,  newEtaFactor)).toFixed(3)),
    avgSpeedKmh:      +(Math.min(120,  Math.max(20,   newAvgSpeed)).toFixed(1)),
    efficiencyFactor: +(Math.min(1.6,  Math.max(0.7,  newEfficiency)).toFixed(3)),
    drivingStyle,
    tripsRecorded:    existing.tripsRecorded + 1,
    lastUpdated:      new Date().toISOString(),
  };

  try {
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(updated));
  } catch (e) {
    logger.error('updateDriverProfile', e);
  }
  return updated;
}

// ── Derived calculations ──────────────────────────────────────────────────────

export function calcSmartRange(batteryPct: number, vehicleRangeKm: number, profile: DriverProfile): number {
  return Math.round((batteryPct / 100) * vehicleRangeKm / profile.efficiencyFactor);
}

export function calcSmartETA(osrmMinutes: number, profile: DriverProfile): number {
  return Math.max(1, Math.round(osrmMinutes * profile.etaFactor));
}
