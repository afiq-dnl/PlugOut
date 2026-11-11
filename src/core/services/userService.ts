import { supabase } from './supabase';
import { EVVehicle, ChargingSession } from '../types';
import { logger } from '../logger';

// ─── Vehicle ──────────────────────────────────────────────────────────────────

export async function saveVehicle(userId: string, vehicle: EVVehicle): Promise<void> {
  const { error } = await supabase.from('vehicles').upsert({
    user_id:                  userId,
    vehicle_id:               vehicle.id,
    make:                     vehicle.make,
    model:                    vehicle.model,
    year:                     vehicle.year,
    color:                    vehicle.color ?? null,
    battery_capacity_kwh:     vehicle.batteryCapacityKwh,
    range_km:                 vehicle.rangeKm,
    efficiency_kwh_per_100km: vehicle.efficiencyKwhPer100km,
    max_charge_rate_kw:       vehicle.maxChargeRateKw,
    connector_types:          vehicle.connectorTypes,
    last_charged_at:          vehicle.lastChargedAt ?? null,
    last_serviced_at:         vehicle.lastServicedAt ?? null,
    next_service_km:          vehicle.nextServiceKm ?? null,
    updated_at:               new Date().toISOString(),
  }, { onConflict: 'user_id' });
  if (error) { logger.error('saveVehicle', error); throw error; }
}

/** Clears the user's active-vehicle row (used when their last fleet vehicle is removed). */
export async function deleteVehicle(userId: string): Promise<void> {
  const { error } = await supabase.from('vehicles').delete().eq('user_id', userId);
  if (error) { logger.error('deleteVehicle', error); throw error; }
}

export async function addFleetVehicleInDB(userId: string, vehicle: EVVehicle): Promise<void> {
  const { error } = await supabase.from('ev_fleet').upsert({
    id:                       vehicle.id,
    user_id:                  userId,
    make:                     vehicle.make,
    model:                    vehicle.model,
    year:                     vehicle.year,
    battery_capacity_kwh:     vehicle.batteryCapacityKwh,
    range_km:                 vehicle.rangeKm,
    max_charge_rate_kw:       vehicle.maxChargeRateKw,
    connector_types:          vehicle.connectorTypes,
    efficiency_kwh_per_100km: vehicle.efficiencyKwhPer100km,
  }, { onConflict: 'id' });
  if (error) { logger.error('addFleetVehicle', error); throw error; }
}

export async function removeFleetVehicleInDB(id: string): Promise<void> {
  const { error } = await supabase.from('ev_fleet').delete().eq('id', id);
  if (error) { logger.error('removeFleetVehicle', error); throw error; }
}

export async function updateFleetVehicleInDB(id: string, v: EVVehicle): Promise<void> {
  const { error } = await supabase.from('ev_fleet').update({
    make:                     v.make,
    model:                    v.model,
    year:                     v.year,
    battery_capacity_kwh:     v.batteryCapacityKwh,
    range_km:                 v.rangeKm,
    max_charge_rate_kw:       v.maxChargeRateKw,
    connector_types:          v.connectorTypes,
    efficiency_kwh_per_100km: v.efficiencyKwhPer100km,
  }).eq('id', id);
  if (error) { logger.error('updateFleetVehicle', error); throw error; }
}

export async function fetchFleet(userId: string): Promise<EVVehicle[] | null> {
  const { data, error } = await supabase
    .from('ev_fleet')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) { logger.error('fetchFleet', error); return null; }
  if (!data) return [];

  return data.map((r) => ({
    id:                    r.id,
    make:                  r.make,
    model:                 r.model,
    year:                  r.year,
    batteryCapacityKwh:    r.battery_capacity_kwh,
    rangeKm:               r.range_km,
    maxChargeRateKw:       r.max_charge_rate_kw,
    connectorTypes:        r.connector_types,
    efficiencyKwhPer100km: r.efficiency_kwh_per_100km,
  }));
}

export async function fetchVehicle(userId: string): Promise<EVVehicle | null> {
  const { data, error } = await supabase
    .from('vehicles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) { logger.error('fetchVehicle error', error); }
  if (error || !data) return null;

  return {
    id:                     data.vehicle_id,    // catalogue model identifier
    make:                   data.make,
    model:                  data.model,
    year:                   data.year,
    color:                  data.color ?? undefined,
    batteryCapacityKwh:     data.battery_capacity_kwh,
    rangeKm:                data.range_km,
    efficiencyKwhPer100km:  data.efficiency_kwh_per_100km,
    maxChargeRateKw:        data.max_charge_rate_kw,
    connectorTypes:         data.connector_types,
    lastChargedAt:          data.last_charged_at ?? undefined,
    lastServicedAt:         data.last_serviced_at ?? undefined,
    nextServiceKm:          data.next_service_km ?? undefined,
  };
}

// ─── Charging Sessions ────────────────────────────────────────────────────────

export async function saveChargingSession(userId: string, session: ChargingSession): Promise<void> {
  const { error } = await supabase.from('charging_sessions').upsert({
    id:             session.id,
    user_id:        userId,
    vehicle_id:     session.vehicleId ?? null,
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

export async function fetchChargingSessions(userId: string, vehicleId?: string): Promise<ChargingSession[]> {
  let query = supabase
    .from('charging_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('start_time', { ascending: false });

  if (vehicleId) query = query.eq('vehicle_id', vehicleId);

  const { data, error } = await query;
  if (error) { logger.error('fetchChargingSessions', error); return []; }

  return (data ?? []).map((r) => ({
    id:            r.id,
    vehicleId:     r.vehicle_id ?? undefined,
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
