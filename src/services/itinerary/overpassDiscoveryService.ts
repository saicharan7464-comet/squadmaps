import { LatLng, Route } from '../../types/navigation';
import {
  DiscoveredPlace,
  DiscoveryCategoryGroup,
  ItineraryVehicleType
} from '../../types/itinerary';
import {
  buildCumulativeKm,
  classifyDetourTier,
  measureRealDetour,
  projectPointOntoRoute,
  sampleCorridorPoints
} from './itineraryRoutingService';
import { calculateSolarTimes } from '../../utils/solar';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

interface RawOsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const discoveryCache = new Map<string, DiscoveredPlace[]>();
const wikiCache = new Map<string, { description?: string; imageUrl?: string }>();

const classifyOsmElement = (
  tags: Record<string, string>
): {
  categoryGroup: Exclude<DiscoveryCategoryGroup, 'all'>;
  subCategory: string;
  suggestedDurationMins: number;
  isHiddenGem?: boolean;
} | null => {
  const tourism = (tags.tourism || '').toLowerCase();
  const historic = (tags.historic || '').toLowerCase();
  const natural = (tags.natural || '').toLowerCase();
  const amenity = (tags.amenity || '').toLowerCase();
  const leisure = (tags.leisure || '').toLowerCase();
  const highway = (tags.highway || '').toLowerCase();
  const water = (tags.water || '').toLowerCase();
  const hasWiki = Boolean(tags.wikipedia || tags.wikidata);

  // Food
  if (amenity === 'restaurant' || amenity === 'food_court') {
    return { categoryGroup: 'food', subCategory: tags.cuisine ? `${tags.cuisine} restaurant` : 'Restaurant', suggestedDurationMins: 50 };
  }
  if (amenity === 'cafe') {
    return { categoryGroup: 'food', subCategory: 'Cafe / Tea stop', suggestedDurationMins: 30 };
  }
  if (amenity === 'fast_food') {
    return { categoryGroup: 'food', subCategory: 'Quick meal', suggestedDurationMins: 30 };
  }

  // Facilities
  if (amenity === 'fuel') {
    return { categoryGroup: 'facilities', subCategory: 'Fuel station', suggestedDurationMins: 15 };
  }
  if (amenity === 'charging_station') {
    return { categoryGroup: 'facilities', subCategory: 'EV charging', suggestedDurationMins: 40 };
  }
  if (amenity === 'toilets') {
    return { categoryGroup: 'facilities', subCategory: 'Washroom', suggestedDurationMins: 10 };
  }
  if (highway === 'rest_area' || highway === 'services' || amenity === 'rest_area') {
    return { categoryGroup: 'facilities', subCategory: 'Rest stop', suggestedDurationMins: 20 };
  }
  if (tourism === 'hotel' || tourism === 'motel' || tourism === 'guest_house' || tourism === 'hostel' || tourism === 'resort') {
    return { categoryGroup: 'facilities', subCategory: tourism.replace('_', ' '), suggestedDurationMins: 0 };
  }
  if (amenity === 'hospital' || amenity === 'clinic') {
    return { categoryGroup: 'facilities', subCategory: 'Medical facility', suggestedDurationMins: 0 };
  }

  // Nature & Photography
  if (natural === 'waterfall' || tags.waterway === 'waterfall') {
    return { categoryGroup: 'nature', subCategory: 'Waterfall', suggestedDurationMins: 60, isHiddenGem: !hasWiki };
  }
  if (tourism === 'viewpoint') {
    if (!hasWiki) {
      return { categoryGroup: 'photography', subCategory: 'Scenic viewpoint', suggestedDurationMins: 30, isHiddenGem: true };
    }
    return { categoryGroup: 'photography', subCategory: 'Viewpoint', suggestedDurationMins: 35 };
  }
  if (natural === 'peak' || natural === 'cave_entrance' || natural === 'spring' || leisure === 'nature_reserve') {
    return {
      categoryGroup: hasWiki ? 'nature' : 'hidden_gems',
      subCategory: natural ? natural.replace('_', ' ') : 'Nature reserve',
      suggestedDurationMins: 60,
      isHiddenGem: !hasWiki
    };
  }
  if (water === 'lake' || natural === 'water' || natural === 'wood') {
    return {
      categoryGroup: 'nature',
      subCategory: water === 'lake' ? 'Lake' : natural === 'wood' ? 'Forest' : 'Water body',
      suggestedDurationMins: 45,
      isHiddenGem: !hasWiki
    };
  }

  // Historic & Tourist Attractions
  if (historic === 'fort' || historic === 'castle') {
    return { categoryGroup: 'attractions', subCategory: historic === 'fort' ? 'Fort' : 'Castle', suggestedDurationMins: 75, isHiddenGem: !hasWiki };
  }
  if (historic === 'palace' || historic === 'monument' || historic === 'memorial' || historic === 'ruins' || historic === 'archaeological_site') {
    return {
      categoryGroup: !hasWiki && (historic === 'ruins' || historic === 'archaeological_site') ? 'hidden_gems' : 'attractions',
      subCategory: historic.replace('_', ' '),
      suggestedDurationMins: 50,
      isHiddenGem: !hasWiki
    };
  }
  if (tourism === 'museum' || tourism === 'gallery') {
    return { categoryGroup: 'attractions', subCategory: tourism === 'museum' ? 'Museum' : 'Gallery', suggestedDurationMins: 60 };
  }
  if (tourism === 'attraction' || tourism === 'artwork' || tourism === 'theme_park') {
    return {
      categoryGroup: hasWiki ? 'attractions' : 'hidden_gems',
      subCategory: 'Tourist attraction',
      suggestedDurationMins: 50,
      isHiddenGem: !hasWiki
    };
  }
  if (amenity === 'place_of_worship' && (tags.religion || tags.historic || hasWiki || tags.tourism)) {
    return {
      categoryGroup: 'attractions',
      subCategory: tags.religion ? `${tags.religion} temple / shrine` : 'Place of worship',
      suggestedDurationMins: 40,
      isHiddenGem: !hasWiki
    };
  }

  return null;
};

const formatAddress = (tags: Record<string, string>): string | undefined => {
  const parts = [
    tags['addr:street'],
    tags['addr:suburb'],
    tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
    tags['addr:state']
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : undefined;
};

const buildOverpassQuery = (samples: LatLng[], radiusMeters: number): string => {
  const aroundClauses: string[] = [];

  // Keep query tight and respectful of public Overpass rate limits
  samples.forEach((s) => {
    const pt = `around:${radiusMeters},${s.lat.toFixed(4)},${s.lng.toFixed(4)}`;
    aroundClauses.push(
      `nwr["tourism"~"^(attraction|viewpoint|museum|gallery|hotel|motel|guest_house|hostel)$"]["name"](${pt});`,
      `nwr["historic"~"^(fort|castle|palace|monument|memorial|ruins|archaeological_site)$"]["name"](${pt});`,
      `nwr["natural"~"^(waterfall|peak|cave_entrance|spring)$"]["name"](${pt});`,
      `node["waterway"="waterfall"]["name"](${pt});`,
      `node["amenity"~"^(restaurant|cafe|fuel|charging_station|toilets|hospital)$"]["name"](${pt});`,
      `node["highway"~"^(rest_area|services)$"](${pt});`,
      `nwr["amenity"="place_of_worship"]["historic"]["name"](${pt});`,
      `nwr["amenity"="place_of_worship"]["tourism"]["name"](${pt});`
    );
  });

  return `[out:json][timeout:25];(${aroundClauses.join('')});out center 180;`;
};

async function fetchOverpass(query: string): Promise<RawOsmElement[]> {
  let lastError: unknown;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: `data=${encodeURIComponent(query)}`
      });
      if (!res.ok) {
        lastError = new Error(`Overpass returned ${res.status}`);
        continue;
      }
      const data = await res.json();
      return (data.elements || []) as RawOsmElement[];
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Overpass API unreachable');
}

/**
 * Discovers real OpenStreetMap places strictly along the active route corridor.
 * Zero fabricated ratings, prices, or descriptions.
 */
export async function discoverPlacesAlongRoute(
  route: Route,
  departureDate: string,
  maxCorridorKm = 25
): Promise<DiscoveredPlace[]> {
  const polyline = route.polyline;
  if (!polyline || polyline.length < 2) return [];

  const totalKm = route.distance / 1000;
  const cacheKey = `${polyline[0].lat.toFixed(3)},${polyline[0].lng.toFixed(3)}:${polyline[polyline.length - 1].lat.toFixed(3)},${polyline[polyline.length - 1].lng.toFixed(3)}:${Math.round(maxCorridorKm)}`;
  const cached = discoveryCache.get(cacheKey);
  if (cached) return cached;

  // Choose corridor radius proportional to trip length (clamped reasonably for Overpass speed)
  const radiusMeters = Math.round(Math.min(Math.max(maxCorridorKm * 1000, 4000), totalKm > 200 ? 18000 : 12000));
  const sampleCount = totalKm > 300 ? 6 : totalKm > 100 ? 5 : totalKm > 30 ? 4 : 3;
  const samples = sampleCorridorPoints(polyline, sampleCount);

  const query = buildOverpassQuery(samples, radiusMeters);
  const elements = await fetchOverpass(query);
  const cumulativeKm = buildCumulativeKm(polyline);

  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const discovered: DiscoveredPlace[] = [];

  for (const el of elements) {
    const tags = el.tags || {};
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (lat === undefined || lon === undefined) continue;

    const classification = classifyOsmElement(tags);
    if (!classification) continue;

    const rawName = (tags.name || tags['name:en'] || '').trim();
    const displayName = rawName || (classification.subCategory === 'Rest stop' ? 'Highway Rest Area' : '');
    if (!displayName) continue;

    const osmId = `${el.type}/${el.id}`;
    const normName = `${displayName.toLowerCase()}_${lat.toFixed(2)}_${lon.toFixed(2)}`;
    if (seenIds.has(osmId) || seenNames.has(normName)) continue;
    seenIds.add(osmId);
    seenNames.add(normName);

    const coords: LatLng = { lat, lng: lon };
    const projection = projectPointOntoRoute(coords, polyline, cumulativeKm);

    if (projection.distanceFromRouteKm > maxCorridorKm) continue;

    // Conservative straight-line detour estimate until measured via OSRM
    const estDetourKm = Number((projection.distanceFromRouteKm * 2.35).toFixed(1));
    const estDetourMins = Math.round((estDetourKm / 42) * 60);

    // Best visiting time note derived from real solar math / opening hours
    let bestTimeNote: string | undefined;
    if (classification.categoryGroup === 'photography' || classification.subCategory.toLowerCase().includes('viewpoint')) {
      const solar = calculateSolarTimes(lat, lon, departureDate);
      if (solar) {
        bestTimeNote = `Sunrise ${solar.sunrise} · Sunset ${solar.sunset}`;
      }
    } else if (tags.opening_hours) {
      bestTimeNote = `Hours: ${tags.opening_hours}`;
    }

    const entryFee = tags.fee === 'no' ? 'Free' : tags.charge ? tags.charge : tags.fee === 'yes' ? 'Paid (check venue)' : undefined;

    discovered.push({
      id: `osm_${el.type}_${el.id}`,
      osmId,
      name: displayName,
      categoryGroup: classification.categoryGroup,
      subCategory: classification.subCategory,
      coordinates: coords,
      address: formatAddress(tags),
      description: tags.description || undefined,
      openingHours: tags.opening_hours || undefined,
      entryFee,
      wikipedia: tags.wikipedia || undefined,
      website: tags.website || tags['contact:website'] || undefined,
      phone: tags.phone || tags['contact:phone'] || undefined,
      cuisine: tags.cuisine || undefined,
      verified: true,
      source: 'osm',
      isHiddenGem: classification.isHiddenGem,
      routeIndex: projection.routeIndex,
      distanceAlongRouteKm: projection.distanceAlongRouteKm,
      distanceFromRouteKm: projection.distanceFromRouteKm,
      detourKm: estDetourKm,
      detourMins: estDetourMins,
      detourMeasuredByRouting: false,
      detourTier: classifyDetourTier(estDetourKm, estDetourMins),
      suggestedDurationMins: classification.suggestedDurationMins,
      bestTimeNote
    });
  }

  // Sort along route progression
  discovered.sort((a, b) => a.distanceAlongRouteKm - b.distanceAlongRouteKm);
  discoveryCache.set(cacheKey, discovered);
  return discovered;
}

/**
 * Measures real road detour via OSRM for a limited batch of top candidate places.
 */
export async function refineDetoursWithRouting(
  places: DiscoveredPlace[],
  route: Route,
  vehicleType: ItineraryVehicleType,
  maxToMeasure = 12
): Promise<DiscoveredPlace[]> {
  const candidates = places.slice(0, maxToMeasure);
  const refined = new Map<string, DiscoveredPlace>();

  // Measure in small batches to stay polite with public OSRM
  const batchSize = 3;
  for (let i = 0; i < candidates.length; i += batchSize) {
    const batch = candidates.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (p) => {
        if (p.detourMeasuredByRouting) return;
        const measured = await measureRealDetour(route.polyline, p.routeIndex, p.coordinates, vehicleType);
        if (measured.measured) {
          refined.set(p.id, {
            ...p,
            detourKm: measured.detourKm,
            detourMins: measured.detourMins,
            detourMeasuredByRouting: true,
            detourTier: classifyDetourTier(measured.detourKm, measured.detourMins)
          });
        }
      })
    );
  }

  return places.map((p) => refined.get(p.id) || p);
}

/**
 * Fetches real Wikipedia summary & thumbnail ONLY when the OSM entry provides a wikipedia tag.
 */
export async function enrichPlaceFromWikipedia(
  place: DiscoveredPlace
): Promise<Partial<DiscoveredPlace>> {
  if (!place.wikipedia) return {};
  const cached = wikiCache.get(place.wikipedia);
  if (cached) return cached;

  try {
    const raw = place.wikipedia.trim();
    const colonIdx = raw.indexOf(':');
    const lang = colonIdx > 0 && colonIdx <= 5 ? raw.slice(0, colonIdx) : 'en';
    const title = colonIdx > 0 && colonIdx <= 5 ? raw.slice(colonIdx + 1) : raw;
    const url = `https://${encodeURIComponent(lang)}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`;
    const res = await fetch(url);
    if (!res.ok) return {};
    const data = await res.json();
    const result = {
      description: data.extract ? String(data.extract).slice(0, 220) : undefined,
      imageUrl: data.thumbnail?.source || undefined
    };
    wikiCache.set(place.wikipedia, result);
    return result;
  } catch {
    return {};
  }
}
