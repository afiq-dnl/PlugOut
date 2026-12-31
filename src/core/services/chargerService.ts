import axios from 'axios';
import { EVCharger, Coordinates, ConnectorType } from '../types';
import {
  OCM_BASE_URL, OPEN_CHARGE_MAP_API_KEY,
  GOOGLE_PLACES_BASE_URL, GOOGLE_API_KEY, GOOGLE_HEADERS,
  CHARGER_SEARCH_RADIUS_KM,
} from '../constants';
import { logger } from '../logger';

// ── OpenChargeMap ─────────────────────────────────────────────────────────────

const OCM_CONNECTION_TYPE_MAP: Record<number, ConnectorType> = {
  2: 'CHAdeMO',
  25: 'Type2',     // socket only: bring your own cable
  1036: 'Type2',   // tethered: the usual home, mall and hotel charger in Malaysia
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
    id: `ocm-${raw.ID}`,
    name: coords?.Title ?? 'EV Charger',
    coordinates: { latitude: coords.Latitude, longitude: coords.Longitude },
    address: [coords.AddressLine1, coords.Town, coords.StateOrProvince].filter(Boolean).join(', '),
    status,
    connectors,
    operator: raw.OperatorInfo?.Title,
    network: raw.OperatorInfo?.WebsiteURL,
    pricing: raw.UsageCost ?? undefined,
    lastUpdated: raw.DateLastStatusUpdate ?? new Date().toISOString(),
    rating: undefined,
    totalReviews: raw.NumberOfPoints,
    source: 'ocm',
  };
}

async function fetchOCMChargers(
  coords: Coordinates,
  radiusKm: number,
  connectorFilter?: ConnectorType[],
): Promise<EVCharger[]> {
  const params: Record<string, any> = {
    output: 'json',
    latitude: coords.latitude,
    longitude: coords.longitude,
    distance: radiusKm,
    distanceunit: 'KM',
    maxresults: 2000,
    compact: true,
    key: OPEN_CHARGE_MAP_API_KEY,
  };

  if (connectorFilter?.length) {
    const ids = connectorFilter.flatMap(ct =>
      Object.entries(OCM_CONNECTION_TYPE_MAP)
        .filter(([, v]) => v === ct)
        .map(([k]) => k),
    );
    if (ids.length) params.connectiontypeid = ids.join(',');
  }

  const res = await axios.get(`${OCM_BASE_URL}/poi`, { params });
  return (res.data ?? []).map(mapOCMToCharger);
}

// ── Google Places ─────────────────────────────────────────────────────────────

function mapGoogleToCharger(place: any): EVCharger {
  const loc = place.geometry?.location ?? {};
  const isOpen = place.opening_hours?.open_now;

  return {
    id: `gp-${place.place_id}`,
    name: place.name ?? 'EV Charger',
    coordinates: { latitude: loc.lat, longitude: loc.lng },
    address: place.vicinity ?? '',
    status: isOpen === true ? 'available' : isOpen === false ? 'offline' : 'unknown',
    connectors: [{
      id: `gp-${place.place_id}-0`,
      type: 'Other' as ConnectorType,
      powerKw: 0,
      status: 'available' as const,
      count: 1,
    }],
    rating: place.rating,
    totalReviews: place.user_ratings_total,
    lastUpdated: new Date().toISOString(),
    source: 'google',
  };
}

async function fetchGooglePlacesChargers(
  coords: Coordinates,
  radiusKm: number,
): Promise<EVCharger[]> {
  if (!GOOGLE_API_KEY) return [];

  const radiusM = Math.min(radiusKm * 1000, 50000); // Places API max 50 km
  const res = await axios.get(`${GOOGLE_PLACES_BASE_URL}/nearbysearch/json`, {
    params: {
      location: `${coords.latitude},${coords.longitude}`,
      radius: radiusM,
      type: 'electric_vehicle_charging_station',
      key: GOOGLE_API_KEY,
    },
    headers: GOOGLE_HEADERS,
  });

  if (res.data?.status !== 'OK' && res.data?.status !== 'ZERO_RESULTS') {
    logger.warn('Google Places charger fetch issue', res.data?.status);
    return [];
  }

  return (res.data?.results ?? []).map(mapGoogleToCharger);
}

// ── Deduplication ─────────────────────────────────────────────────────────────

function haversineMeters(a: Coordinates, b: Coordinates): number {
  const R = 6371000;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const chord =
    sinLat * sinLat +
    Math.cos((a.latitude * Math.PI) / 180) *
    Math.cos((b.latitude * Math.PI) / 180) *
    sinLon * sinLon;
  return R * 2 * Math.atan2(Math.sqrt(chord), Math.sqrt(1 - chord));
}

const DEDUP_THRESHOLD_M = 100;

function mergeChargers(ocm: EVCharger[], google: EVCharger[]): EVCharger[] {
  // Keep all OCM results, then append Google results that have no OCM counterpart within threshold
  const merged = [...ocm];
  for (const g of google) {
    const isDuplicate = ocm.some(
      o => haversineMeters(o.coordinates, g.coordinates) < DEDUP_THRESHOLD_M,
    );
    if (!isDuplicate) merged.push(g);
  }
  return merged;
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function fetchNearbyChargers(
  coords: Coordinates,
  radiusKm = CHARGER_SEARCH_RADIUS_KM,
  connectorFilter?: ConnectorType[],
): Promise<EVCharger[]> {
  const [ocmResults, googleResults] = await Promise.allSettled([
    fetchOCMChargers(coords, radiusKm, connectorFilter),
    fetchGooglePlacesChargers(coords, radiusKm),
  ]);

  const ocm = ocmResults.status === 'fulfilled' ? ocmResults.value : [];
  const google = googleResults.status === 'fulfilled' ? googleResults.value : [];

  if (ocmResults.status === 'rejected') {
    logger.error('OCM fetch failed', ocmResults.reason);
  }
  if (googleResults.status === 'rejected') {
    logger.warn('Google Places fetch failed', googleResults.reason);
  }

  // If OCM completely failed, fall back to Google alone
  if (!ocm.length && google.length) return google;

  return mergeChargers(ocm, google);
}

export async function fetchChargerById(id: string): Promise<EVCharger | null> {
  // Google-sourced chargers use place_id and can't be re-fetched by OCM endpoint
  if (id.startsWith('gp-')) {
    const placeId = id.replace('gp-', '');
    try {
      const res = await axios.get(`${GOOGLE_PLACES_BASE_URL}/details/json`, {
        params: {
          place_id: placeId,
          fields: 'name,geometry,vicinity,rating,user_ratings_total,opening_hours',
          key: GOOGLE_API_KEY,
        },
        headers: GOOGLE_HEADERS,
      });
      if (res.data?.status === 'OK' && res.data.result) {
        return mapGoogleToCharger(res.data.result);
      }
    } catch (error) {
      logger.error('Google place detail fetch failed', error);
    }
    return null;
  }

  const ocmId = id.replace('ocm-', '');
  const res = await axios.get(`${OCM_BASE_URL}/poi`, {
    params: { output: 'json', chargepointid: ocmId, key: OPEN_CHARGE_MAP_API_KEY },
  });
  if (!res.data?.length) return null;
  return mapOCMToCharger(res.data[0]);
}
