import { LatLng, Route, RouteStep, VehicleMode } from '../../types/navigation';
import { DetourTier, ItineraryVehicleType, mapItineraryVehicleToNavMode } from '../../types/itinerary';
import { haversineDistance, distanceToSegment } from '../../utils/geo';

export interface RouteLegSummary {
  distanceMeters: number;
  durationSeconds: number;
}

export interface MultiStopRouteResult {
  route: Route;
  legs: RouteLegSummary[];
}

export interface RouteProjection {
  routeIndex: number;
  distanceAlongRouteKm: number;
  distanceFromRouteKm: number;
}

const getOsrmProfile = (mode: VehicleMode): string => {
  switch (mode) {
    case 'walking':
      return 'walking';
    case 'bicycle':
      return 'cycling';
    case 'motorcycle':
    case 'car':
    case 'transit':
    default:
      return 'driving';
  }
};

export const computeBounds = (polyline: LatLng[]) => {
  let north = -90;
  let south = 90;
  let east = -180;
  let west = 180;
  polyline.forEach((p) => {
    if (p.lat > north) north = p.lat;
    if (p.lat < south) south = p.lat;
    if (p.lng > east) east = p.lng;
    if (p.lng < west) west = p.lng;
  });
  return { north, south, east, west };
};

export const buildCumulativeKm = (polyline: LatLng[]): number[] => {
  const cum: number[] = [0];
  for (let i = 1; i < polyline.length; i++) {
    cum.push(cum[i - 1] + haversineDistance(polyline[i - 1], polyline[i]) / 1000);
  }
  return cum;
};

/**
 * Projects a coordinate onto the actual route polyline (sampled for speed on very dense lines).
 */
export function projectPointOntoRoute(
  point: LatLng,
  polyline: LatLng[],
  cumulativeKm?: number[]
): RouteProjection {
  if (!polyline || polyline.length === 0) {
    return { routeIndex: 0, distanceAlongRouteKm: 0, distanceFromRouteKm: 0 };
  }
  if (polyline.length === 1) {
    return {
      routeIndex: 0,
      distanceAlongRouteKm: 0,
      distanceFromRouteKm: haversineDistance(point, polyline[0]) / 1000
    };
  }

  const step = polyline.length > 800 ? Math.ceil(polyline.length / 400) : 1;
  let minMeters = Infinity;
  let bestIdx = 0;

  for (let i = 0; i < polyline.length - 1; i += step) {
    const nextIdx = Math.min(i + step, polyline.length - 1);
    const d = distanceToSegment(point, polyline[i], polyline[nextIdx]);
    if (d < minMeters) {
      minMeters = d;
      bestIdx = i;
    }
  }

  const cum = cumulativeKm || buildCumulativeKm(polyline);
  return {
    routeIndex: bestIdx,
    distanceAlongRouteKm: Number((cum[bestIdx] || 0).toFixed(1)),
    distanceFromRouteKm: Number((minMeters / 1000).toFixed(2))
  };
}

export function classifyDetourTier(detourKm: number, detourMins: number): DetourTier {
  if (detourKm <= 3 && detourMins <= 10) return 'quick_stop';
  if (detourKm <= 15 && detourMins <= 30) return 'worth_detour';
  if (detourKm <= 35 && detourMins <= 60) return 'major_detour';
  return 'optional';
}

export function getDetourTierLabel(tier: DetourTier): string {
  switch (tier) {
    case 'quick_stop':
      return 'Quick stop';
    case 'worth_detour':
      return 'Worth the detour';
    case 'major_detour':
      return 'Major detour';
    case 'optional':
    default:
      return 'Optional';
  }
}

const parseRawOsrmRoute = (rawRoute: any, index: number, prefix: string): MultiStopRouteResult => {
  const polyline: LatLng[] = (rawRoute.geometry?.coordinates || []).map((coord: [number, number]) => ({
    lat: coord[1],
    lng: coord[0]
  }));

  const steps: RouteStep[] = [];
  const legs: RouteLegSummary[] = [];

  (rawRoute.legs || []).forEach((leg: any) => {
    legs.push({
      distanceMeters: leg.distance || 0,
      durationSeconds: leg.duration || 0
    });
    (leg.steps || []).forEach((step: any) => {
      const maneuver = step.maneuver || {};
      let instruction = maneuver.instruction;
      if (!instruction) {
        const type = maneuver.type || 'turn';
        const modifier = maneuver.modifier ? ` ${maneuver.modifier}` : '';
        const street = step.name ? ` onto ${step.name}` : '';
        instruction = `${type}${modifier}${street}`;
        instruction = instruction.charAt(0).toUpperCase() + instruction.slice(1);
      }
      steps.push({
        instruction,
        distance: step.distance || 0,
        duration: step.duration || 0,
        startLocation: {
          lat: maneuver.location ? maneuver.location[1] : 0,
          lng: maneuver.location ? maneuver.location[0] : 0
        },
        endLocation: {
          lat: maneuver.location ? maneuver.location[1] : 0,
          lng: maneuver.location ? maneuver.location[0] : 0
        },
        maneuver: {
          type: maneuver.type || 'turn',
          modifier: maneuver.modifier,
          instruction
        },
        streetName: step.name || ''
      });
    });
  });

  const firstSummary = rawRoute.legs?.[0]?.summary;
  const routeName = firstSummary ? `Via ${firstSummary}` : `Route ${index + 1}`;

  return {
    route: {
      id: `${prefix}-${index + 1}-${Date.now()}`,
      name: routeName,
      distance: rawRoute.distance || 0,
      duration: rawRoute.duration || 0,
      summary: firstSummary || routeName,
      polyline,
      steps,
      bounds: computeBounds(polyline)
    },
    legs
  };
};

/**
 * Calculates a real multi-waypoint route using OSRM.
 * Returns per-leg distance & duration so schedules are grounded in real road geometry.
 */
export async function calculateMultiStopRoute(
  waypoints: LatLng[],
  vehicleType: ItineraryVehicleType
): Promise<MultiStopRouteResult> {
  if (waypoints.length < 2) {
    throw new Error('At least origin and destination are required');
  }

  const navMode = mapItineraryVehicleToNavMode(vehicleType);
  const profile = getOsrmProfile(navMode);
  const coordStr = waypoints.map((w) => `${w.lng.toFixed(6)},${w.lat.toFixed(6)}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/${profile}/${coordStr}?overview=full&geometries=geojson&steps=true`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Routing service error (${response.status})`);
  }
  const data = await response.json();
  if (!data.routes || data.routes.length === 0) {
    throw new Error('No drivable route found between selected points');
  }

  return parseRawOsrmRoute(data.routes[0], 0, 'itin-route');
}

/**
 * Fetches real alternative routes between origin and destination for route comparison.
 */
export async function calculateAlternativeRoutes(
  origin: LatLng,
  destination: LatLng,
  vehicleType: ItineraryVehicleType
): Promise<Route[]> {
  const navMode = mapItineraryVehicleToNavMode(vehicleType);
  const profile = getOsrmProfile(navMode);
  const coordStr = `${origin.lng.toFixed(6)},${origin.lat.toFixed(6)};${destination.lng.toFixed(6)},${destination.lat.toFixed(6)}`;
  const url = `https://router.project-osrm.org/route/v1/${profile}/${coordStr}?overview=full&geometries=geojson&steps=true&alternatives=3`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Routing service error (${response.status})`);
  }
  const data = await response.json();
  if (!data.routes || data.routes.length === 0) {
    throw new Error('No routes found');
  }

  return data.routes.map((r: any, idx: number) => parseRawOsrmRoute(r, idx, 'itin-alt').route);
}

const detourCache = new Map<string, { detourKm: number; detourMins: number }>();

/**
 * Measures real extra driving distance and duration to visit a stop from the main route.
 * Compares OSRM route (anchorBefore -> stop -> anchorAfter) against (anchorBefore -> anchorAfter).
 */
export async function measureRealDetour(
  polyline: LatLng[],
  routeIndex: number,
  stopCoords: LatLng,
  vehicleType: ItineraryVehicleType
): Promise<{ detourKm: number; detourMins: number; measured: boolean }> {
  const cacheKey = `${stopCoords.lat.toFixed(4)},${stopCoords.lng.toFixed(4)}:${vehicleType}:${routeIndex}`;
  const cached = detourCache.get(cacheKey);
  if (cached) {
    return { ...cached, measured: true };
  }

  const offset = Math.max(4, Math.min(40, Math.floor(polyline.length * 0.04)));
  const beforeIdx = Math.max(0, routeIndex - offset);
  const afterIdx = Math.min(polyline.length - 1, routeIndex + offset);
  const anchorBefore = polyline[beforeIdx];
  const anchorAfter = polyline[afterIdx];

  if (!anchorBefore || !anchorAfter) {
    return { detourKm: 0, detourMins: 0, measured: false };
  }

  const navMode = mapItineraryVehicleToNavMode(vehicleType);
  const profile = getOsrmProfile(navMode);

  try {
    const baseUrl = `https://router.project-osrm.org/route/v1/${profile}/${anchorBefore.lng.toFixed(5)},${anchorBefore.lat.toFixed(5)};${anchorAfter.lng.toFixed(5)},${anchorAfter.lat.toFixed(5)}?overview=false`;
    const viaUrl = `https://router.project-osrm.org/route/v1/${profile}/${anchorBefore.lng.toFixed(5)},${anchorBefore.lat.toFixed(5)};${stopCoords.lng.toFixed(5)},${stopCoords.lat.toFixed(5)};${anchorAfter.lng.toFixed(5)},${anchorAfter.lat.toFixed(5)}?overview=false`;

    const [baseRes, viaRes] = await Promise.all([fetch(baseUrl), fetch(viaUrl)]);
    if (!baseRes.ok || !viaRes.ok) {
      return { detourKm: 0, detourMins: 0, measured: false };
    }
    const [baseData, viaData] = await Promise.all([baseRes.json(), viaRes.json()]);
    const baseRoute = baseData.routes?.[0];
    const viaRoute = viaData.routes?.[0];
    if (!baseRoute || !viaRoute) {
      return { detourKm: 0, detourMins: 0, measured: false };
    }

    const extraMeters = Math.max(0, viaRoute.distance - baseRoute.distance);
    const extraSeconds = Math.max(0, viaRoute.duration - baseRoute.duration);
    const result = {
      detourKm: Number((extraMeters / 1000).toFixed(1)),
      detourMins: Math.round(extraSeconds / 60)
    };
    detourCache.set(cacheKey, result);
    return { ...result, measured: true };
  } catch {
    return { detourKm: 0, detourMins: 0, measured: false };
  }
}

/**
 * Samples evenly spaced corridor points along a polyline for Overpass POI queries.
 */
export function sampleCorridorPoints(polyline: LatLng[], maxSamples = 6): LatLng[] {
  if (!polyline || polyline.length === 0) return [];
  if (polyline.length <= maxSamples) return polyline;

  const samples: LatLng[] = [];
  const totalKm = buildCumulativeKm(polyline);
  const lengthKm = totalKm[totalKm.length - 1] || 0;

  if (lengthKm <= 1) {
    return [polyline[0], polyline[polyline.length - 1]];
  }

  for (let i = 0; i < maxSamples; i++) {
    const targetKm = (lengthKm * (i + 0.5)) / maxSamples;
    const idx = totalKm.findIndex((d) => d >= targetKm);
    const point = polyline[idx >= 0 ? idx : polyline.length - 1];
    samples.push(point);
  }
  return samples;
}
