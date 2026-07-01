import axios from 'axios';
import { Coordinates } from '../types';

export interface GeoResult {
  label: string;
  coordinates: Coordinates;
}

// Malaysia bounding box for biasing results
const MY_BBOX = '99.6,-4.0,119.3,7.5';

async function searchNominatim(query: string): Promise<GeoResult[]> {
  try {
    const res = await axios.get('https://nominatim.openstreetmap.org/search', {
      params: {
        q: query,
        format: 'json',
        limit: 5,
        countrycodes: 'my',
        addressdetails: 1,
        'accept-language': 'en',
      },
      headers: { 'User-Agent': 'EVNavigator/1.0' },
      timeout: 5000,
    });
    return (res.data ?? []).map((r: any) => ({
      label: r.display_name.split(',').slice(0, 4).join(',').trim(),
      coordinates: { latitude: parseFloat(r.lat), longitude: parseFloat(r.lon) },
    }));
  } catch {
    return [];
  }
}

async function searchPhoton(query: string): Promise<GeoResult[]> {
  try {
    const res = await axios.get('https://photon.komoot.io/api/', {
      params: {
        q: query,
        limit: 5,
        bbox: MY_BBOX,
        lang: 'en',
      },
      timeout: 5000,
    });
    const features: any[] = res.data?.features ?? [];
    return features
      .filter((f: any) => {
        const country = f.properties?.country;
        return !country || country === 'Malaysia';
      })
      .map((f: any) => {
        const p = f.properties;
        const parts = [p.name, p.city ?? p.county, p.state, 'Malaysia']
          .filter(Boolean)
          .filter((v, i, a) => a.indexOf(v) === i);
        return {
          label: parts.slice(0, 4).join(', '),
          coordinates: {
            latitude: f.geometry.coordinates[1],
            longitude: f.geometry.coordinates[0],
          },
        };
      });
  } catch {
    return [];
  }
}

function dedupeResults(results: GeoResult[]): GeoResult[] {
  const seen = new Set<string>();
  return results.filter((r) => {
    const key = r.label.toLowerCase().split(',')[0].trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function searchPlaces(query: string): Promise<GeoResult[]> {
  if (!query.trim()) return [];

  // Run both sources in parallel
  const [photon, nominatim] = await Promise.all([
    searchPhoton(query),
    searchNominatim(query),
  ]);

  // Photon first (better relevance), then fill with Nominatim results
  const combined = dedupeResults([...photon, ...nominatim]);
  return combined.slice(0, 6);
}
