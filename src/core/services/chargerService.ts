import axios from 'axios';
import { EVCharger, Coordinates, ConnectorType } from '../types';
import { OCM_BASE_URL, OPEN_CHARGE_MAP_API_KEY, CHARGER_SEARCH_RADIUS_KM } from '../constants';
import { logger } from '../logger';

// Maps OpenChargeMap connection type IDs to our connector types
const OCM_CONNECTION_TYPE_MAP: Record<number, ConnectorType> = {
  2: 'CHAdeMO',
  25: 'Type2',
  1: 'Type1',
  33: 'CCS',
  30: 'Tesla',
  32: 'CCS',
};

function mapOCMToCharger(raw: any): EVCharger {
  const coords = raw.AddressInfo;
  const connections = raw.Connections ?? [];

  const connectors = connections.map((c: any, i: number) => ({
    id: `${raw.ID}-${i}`,
    type: OCM_CONNECTION_TYPE_MAP[c.ConnectionTypeID] ?? 'Other',
    powerKw: c.PowerKW ?? 0,
    status: 'unknown' as const,
    count: c.Quantity ?? 1,
  }));

  const statusType = raw.StatusType?.IsOperational;
  let status: EVCharger['status'] = 'unknown';
  if (statusType === true) status = 'available';
  else if (statusType === false) status = 'offline';

  return {
    id: String(raw.ID),
    name: coords?.Title ?? 'EV Charger',
    coordinates: { latitude: coords.Latitude, longitude: coords.Longitude },
    address: [coords.AddressLine1, coords.Town, coords.StateOrProvince].filter(Boolean).join(', '),
    status,
    connectors,
    operator: raw.OperatorInfo?.Title,
    network: raw.OperatorInfo?.WebsiteURL,
    lastUpdated: raw.DateLastStatusUpdate ?? new Date().toISOString(),
    rating: undefined,
    totalReviews: raw.NumberOfPoints,
  };
}

export async function fetchNearbyChargers(
  coords: Coordinates,
  radiusKm = CHARGER_SEARCH_RADIUS_KM,
  connectorFilter?: ConnectorType[]
): Promise<EVCharger[]> {
  const params: Record<string, any> = {
    output: 'json',
    latitude: coords.latitude,
    longitude: coords.longitude,
    distance: radiusKm,
    distanceunit: 'KM',
    maxresults: 500,
    compact: true,
    verbose: false,
    key: OPEN_CHARGE_MAP_API_KEY,
  };

  if (connectorFilter && connectorFilter.length > 0) {
    // Map back to OCM connection type IDs
    const ids = connectorFilter.flatMap((ct) =>
      Object.entries(OCM_CONNECTION_TYPE_MAP)
        .filter(([, v]) => v === ct)
        .map(([k]) => k)
    );
    if (ids.length) params.connectiontypeid = ids.join(',');
  }

  try {
    const res = await axios.get(`${OCM_BASE_URL}/poi`, { params });
    return (res.data ?? []).map(mapOCMToCharger);
  } catch (error) {
    logger.error('fetchNearbyChargers failed', error);
    throw error;
  }
}

export async function fetchChargerById(id: string): Promise<EVCharger | null> {
  try {
    const res = await axios.get(`${OCM_BASE_URL}/poi`, {
      params: { output: 'json', chargepointid: id, key: OPEN_CHARGE_MAP_API_KEY },
    });
    if (!res.data?.length) return null;
    return mapOCMToCharger(res.data[0]);
  } catch (error) {
    logger.error('fetchChargerById failed', error);
    throw error;
  }
}
