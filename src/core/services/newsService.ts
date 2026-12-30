import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../storage/keys';

export interface NewsItem {
  title: string;
  source: { name: string };
  publishedAt: string;
  image: string | null;
  url: string;
}

// country=my means Malaysian publishers. Asking for "malaysia" in the text instead matches
// almost nothing inside the 30 days our GNews plan covers.
const QUERY = '"electric vehicle" OR "electric vehicles" OR "electric car" OR "electric cars" OR "EV charging" OR "EV charger" OR "EV chargers"';
const TTL_MS = 3 * 60 * 60 * 1000;
const TIMEOUT_MS = 10000;

interface Cache { at: number; items: NewsItem[] }

async function readCache(): Promise<Cache | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.NEWS);
    const c = raw ? JSON.parse(raw) : null;
    return c && Array.isArray(c.items) && c.items.length ? c : null;
  } catch { return null; }
}

/** Fresh cache first (the API quota is small), then the network, then an old cache. Throws if none work. */
export async function getEvNews(force = false): Promise<NewsItem[]> {
  const cached = await readCache();
  if (cached && !force && Date.now() - cached.at < TTL_MS) return cached.items;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const key = process.env.EXPO_PUBLIC_GNEWS_API_KEY;
    if (!key) throw new Error('News feed is not configured');
    const url = `https://gnews.io/api/v4/search?q=${encodeURIComponent(QUERY)}&country=my&lang=en&sortby=publishedAt&max=10&apikey=${key}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`News request failed (${res.status})`);
    const items: NewsItem[] = (await res.json()).articles ?? [];
    if (!items.length) return cached?.items ?? [];
    AsyncStorage.setItem(STORAGE_KEYS.NEWS, JSON.stringify({ at: Date.now(), items })).catch(() => {});
    return items;
  } catch (e) {
    if (cached) return cached.items;
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}
