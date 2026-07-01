import { supabase } from './supabase';
import { EVVehicle, ChargingSession } from '../types';
import { logger } from '../logger';

// ─── Vehicle ──────────────────────────────────────────────────────────────────

export async function saveVehicle(userId: string, vehicle: EVVehicle): Promise<void> {
  const { error } = await supabase.from('vehicles').upsert({
    id:                       vehicle.id,
    user_id:                  userId,
    make:                     vehicle.make,
    model:                    vehicle.model,
    year:                     vehicle.year,
    battery_capacity_kwh:     vehicle.batteryCapacityKwh,
    range_km:                 vehicle.rangeKm,
    efficiency_kwh_per_100km: vehicle.efficiencyKwhPer100km,
    max_charge_rate_kw:       vehicle.maxChargeRateKw,
    connector_types:          vehicle.connectorTypes,
  });
  if (error) { logger.error('saveVehicle', error); throw error; }
}

export async function fetchVehicle(userId: string): Promise<EVVehicle | null> {
  const { data, error } = await supabase
    .from('vehicles')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) return null;

  return {
    id:                     data.id,
    make:                   data.make,
    model:                  data.model,
    year:                   data.year,
    batteryCapacityKwh:     data.battery_capacity_kwh,
    rangeKm:                data.range_km,
    efficiencyKwhPer100km:  data.efficiency_kwh_per_100km,
    maxChargeRateKw:        data.max_charge_rate_kw,
    connectorTypes:         data.connector_types,
  };
}

// ─── Charging Sessions ────────────────────────────────────────────────────────

export async function saveChargingSession(userId: string, session: ChargingSession): Promise<void> {
  const { error } = await supabase.from('charging_sessions').upsert({
    id:             session.id,
    user_id:        userId,
    charger_id:     session.chargerId,
    charger_name:   session.chargerName,
    start_time:     session.startTime,
    end_time:       session.endTime ?? null,
    kwh_added:      session.kwhAdded,
    cost:           session.cost ?? null,
    connector_type: session.connectorType,
    distance_km:    session.distanceKm ?? null,
  });
  if (error) { logger.error('saveChargingSession', error); throw error; }
}

export async function fetchChargingSessions(userId: string): Promise<ChargingSession[]> {
  const { data, error } = await supabase
    .from('charging_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('start_time', { ascending: false });

  if (error) { logger.error('fetchChargingSessions', error); return []; }

  return (data ?? []).map((r) => ({
    id:            r.id,
    chargerId:     r.charger_id,
    chargerName:   r.charger_name,
    startTime:     r.start_time,
    endTime:       r.end_time ?? undefined,
    kwhAdded:      r.kwh_added,
    cost:          r.cost ?? undefined,
    connectorType: r.connector_type,
    distanceKm:    r.distance_km ?? undefined,
  }));
}
