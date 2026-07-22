export const OPEN_CHARGE_MAP_API_KEY = process.env.EXPO_PUBLIC_OCM_API_KEY ?? '3438d0ba-b0f5-4531-a7ff-e66f5df5340e';
export const MAPBOX_ACCESS_TOKEN = 'YOUR_MAPBOX_TOKEN';     // https://account.mapbox.com

export const OCM_BASE_URL = 'https://api.openchargemap.io/v3';

export const DEFAULT_REGION = {
  latitude: 3.1390,
  longitude: 101.6869,
  latitudeDelta: 0.1,
  longitudeDelta: 0.1,
};

export const CHARGER_SEARCH_RADIUS_KM = 25;

export const CONNECTOR_LABELS: Record<string, string> = {
  CCS: 'CCS (DC Fast)',
  CHAdeMO: 'CHAdeMO',
  Type2: 'Type 2 (AC)',
  Type1: 'Type 1 (J1772)',
  Tesla: 'Tesla',
  GBT: 'GB/T',
  Other: 'Other',
};

export const STATUS_COLORS = {
  available: '#22c55e',
  occupied: '#f59e0b',
  offline: '#ef4444',
  unknown: '#3b82f6',
};

export const PIN_COLORS: Record<string, string> = {
  available: '#22c55e',
  occupied: '#f59e0b',
  offline: '#ef4444',
  unknown: '#3b82f6',
};

export const LOW_BATTERY_THRESHOLD = 20; // % — warn user below this
