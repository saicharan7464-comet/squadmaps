import { Route } from '../../types/navigation';
import {
  CostEstimate,
  DayPlan,
  DiscoveredPlace,
  ItineraryDurationPreset,
  ItineraryStop,
  ItineraryVehicleType,
  RouteOption,
  ScheduleEntry,
  TravelInterest,
  TripPreferences
} from '../../types/itinerary';
import { calculateSolarTimes, formatMinutesTo12h } from '../../utils/solar';
import { RouteLegSummary } from './itineraryRoutingService';

export function getTripDayCount(preset: ItineraryDurationPreset, customDays: number): number {
  switch (preset) {
    case '1_day':
      return 1;
    case '2_days':
      return 2;
    case '3_days':
      return 3;
    case '4_to_7_days':
      return 5;
    case 'custom':
    default:
      return Math.max(1, Math.min(14, Math.round(customDays || 1)));
  }
}

const parseTimeToMinutes = (hhmm: string): number => {
  const [h, m] = (hhmm || '06:00').split(':').map((n) => parseInt(n, 10));
  if (isNaN(h) || isNaN(m)) return 360;
  return h * 60 + m;
};

const addDaysToDate = (dateStr: string, offsetDays: number): string => {
  const base = dateStr ? new Date(`${dateStr}T12:00:00`) : new Date();
  if (isNaN(base.getTime())) return '';
  const d = new Date(base);
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};

const formatDateLabel = (dateStr: string): string => {
  const d = new Date(`${dateStr}T12:00:00`);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
};

/**
 * Scores a discovered place against user travel interests, budget, and detour cost.
 */
function scorePlace(place: DiscoveredPlace, prefs: TripPreferences): number {
  let score = 10;

  // Interest matching
  const sub = place.subCategory.toLowerCase();
  const group = place.categoryGroup;

  if (prefs.interests.includes('nature') && (group === 'nature' || sub.includes('waterfall') || sub.includes('lake') || sub.includes('forest'))) {
    score += 18;
  }
  if (prefs.interests.includes('adventure') && (sub.includes('peak') || sub.includes('cave') || sub.includes('waterfall') || sub.includes('fort'))) {
    score += 16;
  }
  if (prefs.interests.includes('photography') && (group === 'photography' || sub.includes('viewpoint') || sub.includes('waterfall') || sub.includes('fort'))) {
    score += 18;
  }
  if (prefs.interests.includes('historical') && (sub.includes('fort') || sub.includes('castle') || sub.includes('palace') || sub.includes('monument') || sub.includes('ruins') || sub.includes('museum'))) {
    score += 20;
  }
  if (prefs.interests.includes('religious') && (sub.includes('temple') || sub.includes('shrine') || sub.includes('worship'))) {
    score += 20;
  }
  if (prefs.interests.includes('food') && group === 'food') {
    score += 16;
  }
  if (prefs.interests.includes('relaxation') && (sub.includes('lake') || sub.includes('cafe') || sub.includes('rest') || sub.includes('reserve'))) {
    score += 14;
  }
  if (prefs.interests.includes('sightseeing') && (group === 'attractions' || group === 'photography')) {
    score += 14;
  }

  // Boost lesser-known hidden gems moderately
  if (place.isHiddenGem) score += 6;
  if (place.wikipedia) score += 4;
  if (place.openingHours) score += 2;

  // Penalize large detours
  score -= place.detourKm * 0.6;
  score -= place.detourMins * 0.25;

  // Bike riders benefit from tighter detours
  if (prefs.vehicleType === 'bike' && place.detourKm > 20) {
    score -= 6;
  }

  return score;
}

/**
 * Generates an initial stop list using either an optional configured backend AI endpoint
 * or our deterministic real-data route-corridor planner.
 */
export async function generateSmartStops(
  prefs: TripPreferences,
  baseRoute: Route,
  discovered: DiscoveredPlace[],
  currentUserName: string
): Promise<{ stops: ItineraryStop[]; plannerUsed: 'ai_proxy' | 'route_corridor'; aiSummary?: string }> {
  const aiEndpoint = (import.meta.env.VITE_AI_ITINERARY_ENDPOINT as string | undefined) || '/api/plan-itinerary';

  // Optional server-side AI proxy (keeps secret LLM keys out of the browser)
  if (aiEndpoint && aiEndpoint.trim()) {
    try {
      const res = await fetch(aiEndpoint.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preferences: prefs,
          distanceKm: Math.round(baseRoute.distance / 1000),
          durationMins: Math.round(baseRoute.duration / 60),
          candidates: discovered.slice(0, 60).map((p) => ({
            id: p.id,
            name: p.name,
            categoryGroup: p.categoryGroup,
            subCategory: p.subCategory,
            detourKm: p.detourKm,
            detourMins: p.detourMins,
            distanceAlongRouteKm: p.distanceAlongRouteKm
          }))
        })
      });
      if (res.ok) {
        const data = await res.json();
        const pickedIds: string[] = Array.isArray(data.stopIds) ? data.stopIds : [];
        const byId = new Map(discovered.map((p) => [p.id, p]));
        const stops = pickedIds
          .map((id, idx): ItineraryStop | null => {
            const p = byId.get(id);
            if (!p) return null;
            return {
              id: `stop_${Date.now()}_${idx}`,
              place: p,
              dayNumber: 1,
              orderIndex: idx,
              visitDurationMins: p.suggestedDurationMins || 45,
              stopType: p.categoryGroup === 'food' ? 'food' : p.subCategory.toLowerCase().includes('fuel') ? 'fuel' : 'visit',
              addedBy: 'AI',
              votes: {}
            };
          })
          .filter(Boolean) as ItineraryStop[];
        if (stops.length > 0) {
          return {
            stops,
            plannerUsed: 'ai_proxy',
            aiSummary: typeof data.summary === 'string' ? data.summary : undefined
          };
        }
      }
    } catch {
      // Fallback transparently to deterministic route-corridor planner
    }
  }

  // Deterministic route-corridor auto planner using real discovered OSM places
  const days = getTripDayCount(prefs.durationPreset, prefs.customDays);
  const totalKm = baseRoute.distance / 1000;
  const maxStops = Math.min(days * 4 + 2, 10);

  const withinDetour = discovered.filter(
    (p) => p.detourKm <= prefs.maxDetourKm && p.detourMins <= prefs.maxDetourMins
  );

  const attractions = withinDetour
    .filter((p) => ['attractions', 'nature', 'hidden_gems', 'photography'].includes(p.categoryGroup))
    .map((p) => ({ p, s: scorePlace(p, prefs) }))
    .sort((a, b) => b.s - a.s);

  const foods = withinDetour
    .filter((p) => p.categoryGroup === 'food')
    .sort((a, b) => a.detourKm - b.detourKm || a.distanceAlongRouteKm - b.distanceAlongRouteKm);

  const fuels = withinDetour
    .filter((p) => p.subCategory.toLowerCase().includes('fuel') || (prefs.vehicleType === 'other' && p.subCategory.toLowerCase().includes('ev')))
    .sort((a, b) => a.detourKm - b.detourKm);

  // Pick well-spaced attractions across the route corridor
  const chosen: DiscoveredPlace[] = [];
  const targetAttractionCount = Math.min(Math.max(2, days * 2 + 1), maxStops - 2);
  const minSpacingKm = Math.max(4, totalKm / (targetAttractionCount + 2));

  for (const item of attractions) {
    if (chosen.length >= targetAttractionCount) break;
    const tooClose = chosen.some((c) => Math.abs(c.distanceAlongRouteKm - item.p.distanceAlongRouteKm) < minSpacingKm);
    if (!tooClose) {
      chosen.push(item.p);
    }
  }

  // Add one well-placed food stop near mid-route
  if (foods.length > 0) {
    const midKm = totalKm * 0.45;
    const bestFood = [...foods].sort(
      (a, b) => Math.abs(a.distanceAlongRouteKm - midKm) - Math.abs(b.distanceAlongRouteKm - midKm)
    )[0];
    if (bestFood && !chosen.some((c) => c.id === bestFood.id)) {
      chosen.push(bestFood);
    }
  }

  // Add one fuel stop for longer journeys (> 140 km) or bikes (> 90 km)
  const fuelThreshold = prefs.vehicleType === 'bike' ? 90 : 140;
  if (totalKm >= fuelThreshold && fuels.length > 0) {
    const midKm = totalKm * 0.55;
    const bestFuel = [...fuels].sort(
      (a, b) => Math.abs(a.distanceAlongRouteKm - midKm) - Math.abs(b.distanceAlongRouteKm - midKm)
    )[0];
    if (bestFuel && !chosen.some((c) => c.id === bestFuel.id)) {
      chosen.push(bestFuel);
    }
  }

  // Order all selected stops strictly along route progression
  chosen.sort((a, b) => a.distanceAlongRouteKm - b.distanceAlongRouteKm);

  const stops: ItineraryStop[] = chosen.map((place, idx) => {
    const sub = place.subCategory.toLowerCase();
    const stopType: ItineraryStop['stopType'] =
      place.categoryGroup === 'food'
        ? 'food'
        : sub.includes('fuel') || sub.includes('charging')
        ? 'fuel'
        : sub.includes('rest') || sub.includes('washroom')
        ? 'break'
        : sub.includes('hotel') || sub.includes('guest') || sub.includes('motel')
        ? 'stay'
        : 'visit';

    return {
      id: `stop_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      place,
      dayNumber: Math.min(days, Math.floor((idx / Math.max(1, chosen.length)) * days) + 1),
      orderIndex: idx,
      visitDurationMins: place.suggestedDurationMins || (stopType === 'food' ? 45 : stopType === 'fuel' ? 15 : 45),
      stopType,
      addedBy: currentUserName,
      votes: {}
    };
  });

  return { stops, plannerUsed: 'route_corridor' };
}

/**
 * Generates a realistic chronological multi-day schedule grounded in real routing legs,
 * smart driving-fatigue breaks (stricter for bikes), meal slots, and solar sunrise/sunset times.
 */
export function buildChronologicalSchedule(
  prefs: TripPreferences,
  stops: ItineraryStop[],
  legs: RouteLegSummary[],
  discoveredPlaces: DiscoveredPlace[]
): { dayPlans: DayPlan[]; updatedStops: ItineraryStop[] } {
  const days = getTripDayCount(prefs.durationPreset, prefs.customDays);
  const startMins = parseTimeToMinutes(prefs.departureTime);
  const maxDriveBeforeBreakMins = prefs.vehicleType === 'bike' ? 75 : 120;
  const breakDurationMins = prefs.vehicleType === 'bike' ? 20 : 15;
  const hotels = discoveredPlaces.filter((p) => {
    const s = p.subCategory.toLowerCase();
    return s.includes('hotel') || s.includes('motel') || s.includes('guest') || s.includes('resort') || s.includes('hostel');
  });

  const dayPlans: DayPlan[] = [];
  const updatedStops: ItineraryStop[] = [];
  let cursorDay = 1;
  let clockMins = startMins;
  let continuousDriveMins = 0;
  let dayDriveKm = 0;
  let dayDriveMins = 0;
  let currentEntries: ScheduleEntry[] = [];

  const getSolarForDay = (dayNum: number, lat: number, lng: number) => {
    const dateStr = addDaysToDate(prefs.departureDate, dayNum - 1);
    return calculateSolarTimes(lat, lng, dateStr);
  };

  const originLat = prefs.originCoords?.lat ?? 17.385;
  const originLng = prefs.originCoords?.lng ?? 78.4867;
  let currentSolar = getSolarForDay(1, originLat, originLng);

  const pushDay = (overnightHint?: string) => {
    const dateStr = addDaysToDate(prefs.departureDate, cursorDay - 1);
    dayPlans.push({
      dayNumber: cursorDay,
      dateLabel: formatDateLabel(dateStr),
      entries: currentEntries,
      totalDriveKm: Number(dayDriveKm.toFixed(1)),
      totalDriveMins: Math.round(dayDriveMins),
      sunrise: currentSolar?.sunrise,
      sunset: currentSolar?.sunset,
      overnightStay: overnightHint
    });
  };

  // Start Day 1
  currentEntries.push({
    id: `sched_depart_1`,
    dayNumber: 1,
    timeLabel: formatMinutesTo12h(clockMins),
    title: `Depart ${prefs.originName || 'Start'}`,
    subtitle: prefs.vehicleType === 'bike' ? 'Bike pacing: breaks every 75 min' : 'Breaks every 2 hr',
    type: 'depart',
    coordinates: prefs.originCoords || undefined
  });

  stops.forEach((stop, idx) => {
    const leg = legs[idx];
    const legKm = leg ? leg.distanceMeters / 1000 : 0;
    const legMins = leg ? Math.round(leg.durationSeconds / 60) : 0;

    // Move to next day if explicitly placed later or if clock gets late (> 20:30)
    const targetDay = Math.min(days, Math.max(cursorDay, stop.dayNumber));
    if ((targetDay > cursorDay || (clockMins > 1230 && cursorDay < days)) && currentEntries.length > 1) {
      const nearestHotel = hotels.sort(
        (a, b) => Math.abs(a.routeIndex - stop.place.routeIndex) - Math.abs(b.routeIndex - stop.place.routeIndex)
      )[0];
      if (nearestHotel) {
        currentEntries.push({
          id: `sched_stay_${cursorDay}`,
          dayNumber: cursorDay,
          timeLabel: formatMinutesTo12h(clockMins),
          title: `Overnight: ${nearestHotel.name}`,
          subtitle: nearestHotel.address || nearestHotel.subCategory,
          type: 'stay',
          coordinates: nearestHotel.coordinates
        });
      }
      pushDay(nearestHotel?.name);
      cursorDay = Math.min(days, Math.max(cursorDay + 1, targetDay));
      clockMins = 450; // 07:30 AM next day
      continuousDriveMins = 0;
      dayDriveKm = 0;
      dayDriveMins = 0;
      currentSolar = getSolarForDay(cursorDay, stop.place.coordinates.lat, stop.place.coordinates.lng);
      currentEntries = [
        {
          id: `sched_depart_${cursorDay}`,
          dayNumber: cursorDay,
          timeLabel: formatMinutesTo12h(clockMins),
          title: `Start Day ${cursorDay}`,
          type: 'depart'
        }
      ];
    }

    // Smart fatigue break before long driving leg
    if (continuousDriveMins + legMins > maxDriveBeforeBreakMins && legMins > 25) {
      const preBreakStart = clockMins;
      currentEntries.push({
        id: `sched_break_${cursorDay}_${idx}`,
        dayNumber: cursorDay,
        timeLabel: formatMinutesTo12h(preBreakStart),
        endTimeLabel: formatMinutesTo12h(preBreakStart + breakDurationMins),
        title: prefs.vehicleType === 'bike' ? 'Rider rest break' : 'Smart break',
        subtitle: `After ~${Math.round(continuousDriveMins)} min driving`,
        type: 'break',
        durationMins: breakDurationMins
      });
      clockMins += breakDurationMins;
      continuousDriveMins = 0;
    }

    // Driving leg
    if (legMins > 0 || legKm > 0) {
      currentEntries.push({
        id: `sched_drive_${cursorDay}_${idx}`,
        dayNumber: cursorDay,
        timeLabel: formatMinutesTo12h(clockMins),
        title: `Drive to ${stop.place.name}`,
        distanceKm: Number(legKm.toFixed(1)),
        durationMins: legMins,
        type: 'drive'
      });
      clockMins += legMins;
      continuousDriveMins += legMins;
      dayDriveKm += legKm;
      dayDriveMins += legMins;
    }

    // Sunrise/sunset alignment note for viewpoints
    const stopSolar = calculateSolarTimes(
      stop.place.coordinates.lat,
      stop.place.coordinates.lng,
      addDaysToDate(prefs.departureDate, cursorDay - 1)
    );
    let stopSubtitle = stop.place.subCategory;
    if (stop.place.categoryGroup === 'photography' && stopSolar) {
      if (Math.abs(clockMins - stopSolar.sunriseMins) <= 60) {
        stopSubtitle = `Sunrise window (${stopSolar.sunrise})`;
      } else if (Math.abs(clockMins - stopSolar.sunsetMins) <= 60) {
        stopSubtitle = `Sunset window (${stopSolar.sunset})`;
      } else {
        stopSubtitle = `Golden hr: ${stopSolar.sunrise} / ${stopSolar.goldenEveningStart}`;
      }
    }

    const arriveStr = formatMinutesTo12h(clockMins);
    const visitMins = stop.visitDurationMins || 0;
    const departStr = formatMinutesTo12h(clockMins + visitMins);

    currentEntries.push({
      id: `sched_stop_${stop.id}`,
      dayNumber: cursorDay,
      timeLabel: arriveStr,
      endTimeLabel: visitMins > 0 ? departStr : undefined,
      title: stop.place.name,
      subtitle: stopSubtitle,
      type:
        stop.stopType === 'food'
          ? 'food'
          : stop.stopType === 'fuel'
          ? 'fuel'
          : stop.stopType === 'break'
          ? 'break'
          : stop.stopType === 'stay'
          ? 'stay'
          : 'visit',
      durationMins: visitMins,
      stopId: stop.id,
      coordinates: stop.place.coordinates
    });

    updatedStops.push({
      ...stop,
      dayNumber: cursorDay,
      orderIndex: idx,
      arrivalTime: arriveStr,
      departureTime: departStr,
      driveFromPrevKm: Number(legKm.toFixed(1)),
      driveFromPrevMins: legMins
    });

    clockMins += visitMins;
    if (stop.stopType === 'food' || stop.stopType === 'break' || stop.stopType === 'fuel') {
      continuousDriveMins = 0;
    }
  });

  // Final leg to destination
  const finalLeg = legs[stops.length];
  if (finalLeg) {
    const fKm = finalLeg.distanceMeters / 1000;
    const fMins = Math.round(finalLeg.durationSeconds / 60);
    currentEntries.push({
      id: `sched_drive_final`,
      dayNumber: cursorDay,
      timeLabel: formatMinutesTo12h(clockMins),
      title: `Drive to ${prefs.destinationName || 'Destination'}`,
      distanceKm: Number(fKm.toFixed(1)),
      durationMins: fMins,
      type: 'drive'
    });
    clockMins += fMins;
    dayDriveKm += fKm;
    dayDriveMins += fMins;
  }

  currentEntries.push({
    id: `sched_arrive`,
    dayNumber: cursorDay,
    timeLabel: formatMinutesTo12h(clockMins),
    title: `Arrive at ${prefs.destinationName || 'Destination'}`,
    type: 'arrive',
    coordinates: prefs.destinationCoords || undefined
  });

  pushDay();

  return { dayPlans, updatedStops };
}

/**
 * Estimates trip cost using real route distance and explicit user-editable inputs.
 * Clearly documents assumptions when entry fees are unavailable from OSM.
 */
export function calculateCostEstimate(
  prefs: TripPreferences,
  activeRoute: Route | null,
  stops: ItineraryStop[]
): CostEstimate {
  const distanceKm = activeRoute ? Number((activeRoute.distance / 1000).toFixed(1)) : 0;
  const mileage = Math.max(1, prefs.vehicleMileageKmPerL || 15);
  const fuelPrice = Math.max(0, prefs.fuelPricePerL || 0);
  const travellers = Math.max(1, prefs.travellers || 1);
  const days = getTripDayCount(prefs.durationPreset, prefs.customDays);
  const nights = Math.max(0, days - 1);
  const rooms = Math.ceil(travellers / 2);

  const fuelLitres = Number((distanceKm / mileage).toFixed(1));
  const fuelCost = Math.round(fuelLitres * fuelPrice);
  const tollsCost = Math.round(Math.max(0, prefs.estimatedTolls || 0));
  const foodCost = Math.round(Math.max(0, prefs.dailyFoodPerPerson || 0) * travellers * days);
  const accommodationCost = Math.round(Math.max(0, prefs.nightlyStayPerRoom || 0) * rooms * nights);

  // Sum only numeric entry fees explicitly parsed from OSM tags
  let entryFeesCost = 0;
  let paidStopsWithoutPrice = 0;
  stops.forEach((s) => {
    const fee = s.place.entryFee;
    if (!fee || fee.toLowerCase() === 'free') return;
    const match = fee.match(/(\d+(?:\.\d+)?)/);
    if (match) {
      entryFeesCost += Math.round(parseFloat(match[1]) * travellers);
    } else {
      paidStopsWithoutPrice++;
    }
  });

  const otherCost = Math.round(Math.max(0, prefs.otherExpenses || 0));
  const totalCost = fuelCost + tollsCost + foodCost + accommodationCost + entryFeesCost + otherCost;
  const perPersonCost = Math.round(totalCost / travellers);

  const notes: string[] = [];
  if (paidStopsWithoutPrice > 0) {
    notes.push(`${paidStopsWithoutPrice} stop(s) have paid entry without a listed price`);
  }
  if (nights > 0 && accommodationCost === 0) {
    notes.push('Set nightly stay rate to include accommodation');
  }
  if (tollsCost === 0 && prefs.vehicleType !== 'bike') {
    notes.push('Tolls default to 0 until entered');
  }

  return {
    distanceKm,
    fuelLitres,
    fuelCost,
    tollsCost,
    foodCost,
    accommodationCost,
    entryFeesCost,
    otherCost,
    totalCost,
    perPersonCost,
    nights,
    days,
    notes
  };
}

/**
 * Evaluates alternative routes for comparison table.
 */
export function buildRouteOptions(
  altRoutes: Route[],
  discovered: DiscoveredPlace[],
  vehicleType: ItineraryVehicleType
): RouteOption[] {
  return altRoutes.map((route) => {
    const nearby = discovered.filter((p) => {
      if (!route.bounds) return false;
      const pad = 0.25;
      return (
        p.coordinates.lat >= route.bounds.south - pad &&
        p.coordinates.lat <= route.bounds.north + pad &&
        p.coordinates.lng >= route.bounds.west - pad &&
        p.coordinates.lng <= route.bounds.east + pad
      );
    });
    const attractionsCount = nearby.filter((p) => ['attractions', 'nature', 'photography'].includes(p.categoryGroup)).length;
    const hiddenGemsCount = nearby.filter((p) => p.isHiddenGem).length;
    const avgDetourKm =
      nearby.length > 0
        ? Number((nearby.reduce((sum, p) => sum + p.detourKm, 0) / nearby.length).toFixed(1))
        : 0;

    const km = route.distance / 1000;
    const roadSuitabilityNote =
      vehicleType === 'bike'
        ? km > 200
          ? 'Plan fuel & rest stops every 75 min'
          : 'Suitable for two-wheelers'
        : vehicleType === 'suv'
        ? 'Suited for long highway & hill segments'
        : 'Standard highway routing';

    return { route, attractionsCount, hiddenGemsCount, avgDetourKm, roadSuitabilityNote };
  });
}

export function exportItineraryAsText(
  title: string,
  prefs: TripPreferences,
  dayPlans: DayPlan[],
  cost: CostEstimate | null
): string {
  const lines: string[] = [
    title,
    `${prefs.originName} -> ${prefs.destinationName}`,
    `Date: ${prefs.departureDate} ${prefs.departureTime} | Vehicle: ${prefs.vehicleType} | Travellers: ${prefs.travellers}`,
    ''
  ];

  dayPlans.forEach((d) => {
    lines.push(`DAY ${d.dayNumber} — ${d.dateLabel} (${d.totalDriveKm} km)`);
    if (d.sunrise && d.sunset) {
      lines.push(`  Sunrise: ${d.sunrise} | Sunset: ${d.sunset}`);
    }
    d.entries.forEach((e) => {
      const span = e.endTimeLabel ? `${e.timeLabel} - ${e.endTimeLabel}` : e.timeLabel;
      const extra = e.distanceKm ? ` (${e.distanceKm} km, ${e.durationMins} min)` : '';
      lines.push(`  ${span}  ${e.title}${extra}`);
    });
    lines.push('');
  });

  if (cost) {
    lines.push(`ESTIMATED TOTAL: ${cost.totalCost} (${cost.perPersonCost} / person)`);
    lines.push(`  Fuel: ${cost.fuelCost} (${cost.fuelLitres} L) | Tolls: ${cost.tollsCost} | Food: ${cost.foodCost} | Stay: ${cost.accommodationCost} | Entry: ${cost.entryFeesCost}`);
  }

  return lines.join('\n');
}

export const ALL_INTERESTS: Array<{ id: TravelInterest; label: string }> = [
  { id: 'adventure', label: 'Adventure' },
  { id: 'nature', label: 'Nature' },
  { id: 'photography', label: 'Photography' },
  { id: 'historical', label: 'Historical' },
  { id: 'religious', label: 'Religious' },
  { id: 'food', label: 'Food' },
  { id: 'relaxation', label: 'Relaxation' },
  { id: 'sightseeing', label: 'Sightseeing' }
];
