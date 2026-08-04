import AsyncStorage from '@react-native-async-storage/async-storage';
import { GeoResult } from './geocodingService';

const KEY = 'ev_recent_destinations';
const MAX = 6;

export async function saveDestination(result: GeoResult): Promise<void> {
  const existing = await getRecentDestinations();
  const deduped = existing.filter(r => r.label !== result.label);
  const updated = [result, ...deduped].slice(0, MAX);
  await AsyncStorage.setItem(KEY, JSON.stringify(updated));
}

export async function getRecentDestinations(): Promise<GeoResult[]> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}
