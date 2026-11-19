import { EVWorkshop, Coordinates } from '../types';
import { haversineKm } from '../utils';
import { overpass, gridKey } from './overpass';


const EV_BRAND_KEYWORDS = [
  'tesla', 'byd', 'ioniq', 'hyundai ev', 'kia ev', 'chery', 'omoda',
  'proton ev', 'proton eautomate', 'volvo', 'bmw ev', 'mercedes eq',
  'mercedes-eq', 'aion', 'neta', 'deepal', 'zeekr', 'ora',
];

const EV_SERVICE_KEYWORDS = [
  'ev', 'electric vehicle', 'eautomate', 'electric', 'hybrid',
];

function detectEvCertified(tags: Record<string, string>): boolean {
  if (tags['service:vehicle:electric'] === 'yes') return true;
  if (tags['ev_service'] === 'yes') return true;

  const searchable = [tags.name, tags.brand, tags.description, tags.note]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return [...EV_BRAND_KEYWORDS, ...EV_SERVICE_KEYWORDS].some((kw) => searchable.includes(kw));
}

function mapOverpassElement(el: any, userCoords: Coordinates): EVWorkshop | null {
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (!lat || !lon) return null;

  const tags: Record<string, string> = el.tags ?? {};
  const coords: Coordinates = { latitude: lat, longitude: lon };

  const addressParts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'],
    tags['addr:city'],
  ].filter(Boolean);

  const name = tags.name ?? tags['name:en'] ?? tags.brand ?? 'Workshop';

  return {
    id: `osm-${el.type}-${el.id}`,
    name,
    coordinates: coords,
    address: addressParts.length > 0
      ? addressParts.join(', ')
      : tags['addr:full'] ?? tags.description ?? '',
    phone: tags.phone ?? tags['contact:phone'] ?? tags['contact:mobile'],
    website: tags.website ?? tags['contact:website'],
    openingHours: tags.opening_hours,
    isEvCertified: detectEvCertified(tags),
    brand: tags.brand,
    distanceKm: haversineKm(userCoords, coords),
  };
}

export async function fetchNearbyWorkshops(
  coords: Coordinates,
  radiusM = 10_000
): Promise<EVWorkshop[]> {
  const { latitude: lat, longitude: lon } = coords;

  const query = `
[out:json][timeout:25];
(
  node["shop"="car_repair"](around:${radiusM},${lat},${lon});
  way["shop"="car_repair"](around:${radiusM},${lat},${lon});
  node["amenity"="car_repair"](around:${radiusM},${lat},${lon});
  way["amenity"="car_repair"](around:${radiusM},${lat},${lon});
  node["service:vehicle:electric"="yes"](around:${radiusM},${lat},${lon});
  way["service:vehicle:electric"="yes"](around:${radiusM},${lat},${lon});
  node["shop"="car"]["service:vehicle:electric"="yes"](around:${radiusM},${lat},${lon});
  way["shop"="car"]["service:vehicle:electric"="yes"](around:${radiusM},${lat},${lon});
);
out center tags;
  `.trim();

  const elements = await overpass.query(query, gridKey('workshops', lat, lon, radiusM));

  const workshops = elements
    .map((el: any) => mapOverpassElement(el, coords))
    .filter((w: EVWorkshop | null): w is EVWorkshop => w !== null && !!w.name);

  const seen = new Set<string>();
  const deduped: EVWorkshop[] = [];
  for (const w of workshops) {
    const key = `${w.name.toLowerCase()}_${Math.round(w.coordinates.latitude * 1000)}_${Math.round(w.coordinates.longitude * 1000)}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(w);
    }
  }

  return deduped.sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
}
