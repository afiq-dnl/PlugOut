import { TyreShop, Coordinates } from '../types';
import { haversineKm } from '../utils';
import { CONFIG } from '../config';
import { logger } from '../logger';

const OVERPASS_URL = CONFIG.API.OVERPASS;

// Keywords that suggest EV tyre expertise in shop names / descriptions
const EV_SPECIALIST_KEYWORDS = [
  'ev', 'electric', 'tesla', 'byd', 'ioniq', 'nexen', 'michelin ev',
  'continental ev', 'bridgestone ev', 'hankook ev', 'pirelli ev',
];

function detectEvSpecialist(tags: Record<string, string>): boolean {
  // Explicit OSM tag
  if (tags['ev_specialist'] === 'yes') return true;
  if (tags['service_type'] === 'ev_specialist') return true;
  if (tags['attributes'] === 'ev_specialist') return true;

  // Name or description contains EV keywords
  const searchable = [tags.name, tags.description, tags.brand, tags.note]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return EV_SPECIALIST_KEYWORDS.some((kw) => searchable.includes(kw));
}

function mapOverpassElement(el: any, userCoords: Coordinates): TyreShop | null {
  // Nodes have lat/lon directly; ways/relations have a center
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
    tags['addr:state'],
  ].filter(Boolean);

  const serviceTypes: string[] = [];
  if (tags['shop'] === 'tyres' || tags['shop'] === 'tire') serviceTypes.push('tyre_replacement');
  if (tags['service:vehicle:tyres'] === 'yes') serviceTypes.push('tyre_replacement');
  if (tags['service:vehicle:wheel_alignment'] === 'yes') serviceTypes.push('wheel_alignment');
  if (tags['service:vehicle:wheel_balancing'] === 'yes') serviceTypes.push('wheel_balancing');
  if (tags['service:vehicle:oil_change'] === 'yes') serviceTypes.push('oil_change');

  return {
    id: `osm-${el.type}-${el.id}`,
    name: tags.name ?? tags['name:en'] ?? 'Tyre Shop',
    coordinates: coords,
    address: addressParts.length > 0
      ? addressParts.join(', ')
      : tags['addr:full'] ?? tags.description ?? '',
    phone: tags.phone ?? tags['contact:phone'] ?? tags['contact:mobile'],
    website: tags.website ?? tags['contact:website'],
    openingHours: tags.opening_hours,
    isEvSpecialist: detectEvSpecialist(tags),
    serviceTypes,
    distanceKm: haversineKm(userCoords, coords),
  };
}

export async function fetchNearbyTyreShops(
  coords: Coordinates,
  radiusM = 10_000
): Promise<TyreShop[]> {
  const { latitude: lat, longitude: lon } = coords;

  // Query OSM for tyre shops and garages that service tyres within radius
  const query = `
[out:json][timeout:20];
(
  node["shop"="tyres"](around:${radiusM},${lat},${lon});
  way["shop"="tyres"](around:${radiusM},${lat},${lon});
  node["shop"="tire"](around:${radiusM},${lat},${lon});
  way["shop"="tire"](around:${radiusM},${lat},${lon});
  node["service:vehicle:tyres"="yes"](around:${radiusM},${lat},${lon});
  way["service:vehicle:tyres"="yes"](around:${radiusM},${lat},${lon});
);
out center tags;
  `.trim();

  let res: Response;
  try {
    res = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
    });
  } catch (error) {
    logger.error('fetchNearbyTyreShops network error', error);
    throw error;
  }

  if (!res.ok) {
    logger.error(`Overpass API error: ${res.status}`);
    throw new Error(`Overpass API error: ${res.status}`);
  }
  const json = await res.json();

  const shops = (json.elements ?? [])
    .map((el: any) => mapOverpassElement(el, coords))
    .filter((s: TyreShop | null): s is TyreShop => s !== null);

  // Deduplicate by proximity (same shop may appear as node + way)
  const seen = new Set<string>();
  const deduped: TyreShop[] = [];
  for (const shop of shops) {
    const key = `${shop.name.toLowerCase()}_${Math.round(shop.coordinates.latitude * 1000)}_${Math.round(shop.coordinates.longitude * 1000)}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(shop);
    }
  }

  return deduped.sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
}
