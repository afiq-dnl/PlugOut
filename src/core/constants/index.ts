import { Platform } from 'react-native';

export const OPEN_CHARGE_MAP_API_KEY = process.env.EXPO_PUBLIC_OCM_API_KEY ?? '';
export const GOOGLE_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_DIRECTIONS_KEY ?? '';
/** Google needs this to accept a key that is restricted to the iOS app. */
export const GOOGLE_HEADERS: Record<string, string> = Platform.OS === 'ios'
  ? { 'X-Ios-Bundle-Identifier': 'my.wzbgroup.plugout' }
  : {};

export const OCM_BASE_URL = 'https://api.openchargemap.io/v3';
export const GOOGLE_PLACES_BASE_URL = 'https://maps.googleapis.com/maps/api/place';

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
  unknown: '#6B7280',
};

export const PIN_COLORS: Record<string, string> = {
  available: '#22c55e',
  occupied: '#f59e0b',
  offline: '#ef4444',
  unknown: '#6B7280',
};

export const LOW_BATTERY_THRESHOLD = 20; // % — warn user below this
