import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient';
import { SavedItinerary } from '../../types/itinerary';

const LOCAL_STORAGE_KEY = 'squadmaps_saved_itineraries_v1';

const readLocal = (): SavedItinerary[] => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocal = (items: SavedItinerary[]) => {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(items));
  } catch (err) {
    console.warn('Could not persist itineraries locally:', err);
  }
};

const generateShareCode = () => `IT-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

export interface ItinerarySaveResult {
  itinerary: SavedItinerary;
  storage: 'supabase' | 'local';
  note?: string;
}

/**
 * Persists an itinerary to Supabase when configured and tables exist,
 * otherwise stores it safely in localStorage so the feature remains usable offline/locally.
 */
export async function saveItinerary(input: SavedItinerary): Promise<ItinerarySaveResult> {
  const itinerary: SavedItinerary = {
    ...input,
    shareCode: input.shareCode || generateShareCode(),
    updatedAt: Date.now()
  };

  // Always cache locally so offline edits and share reload work immediately
  const existing = readLocal().filter((i) => i.id !== itinerary.id);
  writeLocal([{ ...itinerary, sourceStorage: 'local' }, ...existing]);

  if (!isSupabaseConfigured() || !supabase) {
    return {
      itinerary: { ...itinerary, sourceStorage: 'local' },
      storage: 'local',
      note: 'Saved locally (Supabase env not configured).'
    };
  }

  try {
    const { error: itinError } = await supabase.from('itineraries').upsert({
      id: itinerary.id,
      share_code: itinerary.shareCode,
      title: itinerary.title,
      owner_id: itinerary.ownerId,
      owner_name: itinerary.ownerName,
      squad_id: itinerary.squadId || null,
      mode: itinerary.mode,
      base_route: itinerary.baseRoute,
      active_route: itinerary.activeRoute,
      day_plans: itinerary.dayPlans,
      cost_estimate: itinerary.costEstimate,
      created_at_ms: Math.round(itinerary.createdAt),
      updated_at_ms: Math.round(itinerary.updatedAt)
    });

    if (itinError) {
      return {
        itinerary: { ...itinerary, sourceStorage: 'local' },
        storage: 'local',
        note: 'Saved locally (run supabase/migrations/20261230_itinerary_schema.sql for cloud sync).'
      };
    }

    const p = itinerary.preferences;
    await supabase.from('itinerary_preferences').upsert({
      itinerary_id: itinerary.id,
      origin_name: p.originName,
      origin_lat: p.originCoords?.lat ?? null,
      origin_lng: p.originCoords?.lng ?? null,
      destination_name: p.destinationName,
      destination_lat: p.destinationCoords?.lat ?? null,
      destination_lng: p.destinationCoords?.lng ?? null,
      departure_date: p.departureDate,
      departure_time: p.departureTime,
      return_date: p.returnDate || null,
      vehicle_type: p.vehicleType,
      duration_preset: p.durationPreset,
      custom_days: p.customDays,
      travellers: p.travellers,
      budget: p.budget,
      interests: p.interests,
      max_detour_km: p.maxDetourKm,
      max_detour_mins: p.maxDetourMins,
      vehicle_mileage_km_per_l: p.vehicleMileageKmPerL,
      fuel_price_per_l: p.fuelPricePerL,
      daily_food_per_person: p.dailyFoodPerPerson,
      nightly_stay_per_room: p.nightlyStayPerRoom,
      estimated_tolls: p.estimatedTolls,
      other_expenses: p.otherExpenses
    });

    await supabase.from('itinerary_stops').delete().eq('itinerary_id', itinerary.id);
    if (itinerary.stops.length > 0) {
      await supabase.from('itinerary_stops').insert(
        itinerary.stops.map((s) => ({
          id: s.id,
          itinerary_id: itinerary.id,
          place_data: s.place,
          day_number: s.dayNumber,
          order_index: s.orderIndex,
          visit_duration_mins: s.visitDurationMins,
          stop_type: s.stopType,
          arrival_time: s.arrivalTime || null,
          departure_time: s.departureTime || null,
          drive_from_prev_km: s.driveFromPrevKm ?? null,
          drive_from_prev_mins: s.driveFromPrevMins ?? null,
          notes: s.notes || null,
          added_by: s.addedBy || null,
          suggested_by_community: Boolean(s.suggestedByCommunity)
        }))
      );
    }

    const updatedLocal = readLocal().map((i) =>
      i.id === itinerary.id ? { ...i, sourceStorage: 'supabase' as const } : i
    );
    writeLocal(updatedLocal);

    return { itinerary: { ...itinerary, sourceStorage: 'supabase' }, storage: 'supabase' };
  } catch {
    return {
      itinerary: { ...itinerary, sourceStorage: 'local' },
      storage: 'local',
      note: 'Saved locally (Supabase unavailable).'
    };
  }
}

export async function listItineraries(ownerId?: string): Promise<SavedItinerary[]> {
  const local = readLocal();
  if (!isSupabaseConfigured() || !supabase) {
    return ownerId ? local.filter((i) => i.ownerId === ownerId) : local;
  }

  try {
    let query = supabase
      .from('itineraries')
      .select('*, itinerary_preferences(*), itinerary_stops(*), itinerary_votes(*)')
      .order('updated_at_ms', { ascending: false })
      .limit(25);

    if (ownerId) {
      query = query.eq('owner_id', ownerId);
    }

    const { data, error } = await query;
    if (error || !data) {
      return ownerId ? local.filter((i) => i.ownerId === ownerId) : local;
    }

    const mapped = data.map(mapSupabaseItineraryRow);
    const mergedMap = new Map<string, SavedItinerary>();
    local.forEach((i) => {
      if (!ownerId || i.ownerId === ownerId) mergedMap.set(i.id, i);
    });
    mapped.forEach((i) => mergedMap.set(i.id, i));

    return Array.from(mergedMap.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return ownerId ? local.filter((i) => i.ownerId === ownerId) : local;
  }
}

export async function getItineraryByShareCode(shareCode: string): Promise<SavedItinerary | null> {
  const norm = shareCode.trim().toUpperCase();
  const localHit = readLocal().find((i) => i.shareCode.toUpperCase() === norm || i.id === shareCode);

  if (!isSupabaseConfigured() || !supabase) {
    return localHit || null;
  }

  try {
    const { data, error } = await supabase
      .from('itineraries')
      .select('*, itinerary_preferences(*), itinerary_stops(*), itinerary_votes(*)')
      .eq('share_code', norm)
      .maybeSingle();

    if (error || !data) return localHit || null;
    return mapSupabaseItineraryRow(data);
  } catch {
    return localHit || null;
  }
}

export async function deleteItinerary(id: string): Promise<void> {
  writeLocal(readLocal().filter((i) => i.id !== id));
  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase.from('itineraries').delete().eq('id', id);
    } catch {
      // ignore if table missing
    }
  }
}

export async function duplicateItinerary(source: SavedItinerary, ownerId: string, ownerName: string): Promise<ItinerarySaveResult> {
  const now = Date.now();
  const copy: SavedItinerary = {
    ...source,
    id: `itin_${now}_${Math.random().toString(36).slice(2, 6)}`,
    shareCode: generateShareCode(),
    title: `${source.title} (Copy)`,
    ownerId,
    ownerName,
    createdAt: now,
    updatedAt: now,
    stops: source.stops.map((s) => ({
      ...s,
      id: `stop_${now}_${Math.random().toString(36).slice(2, 6)}`
    }))
  };
  return saveItinerary(copy);
}

export async function voteOnItineraryStop(
  itineraryId: string,
  stopId: string,
  userId: string,
  vote: boolean
): Promise<void> {
  const local = readLocal();
  const updated = local.map((itin) => {
    if (itin.id !== itineraryId) return itin;
    return {
      ...itin,
      stops: itin.stops.map((s) =>
        s.id === stopId ? { ...s, votes: { ...s.votes, [userId]: vote } } : s
      )
    };
  });
  writeLocal(updated);

  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase.from('itinerary_votes').upsert({
        itinerary_id: itineraryId,
        stop_id: stopId,
        user_id: userId,
        vote,
        updated_at_ms: Date.now()
      });
    } catch {
      // fallback already stored locally
    }
  }
}

export function getItineraryShareUrl(shareCode: string): string {
  if (!shareCode) return '';
  const origin = window.location.origin;
  const pathname = window.location.pathname.replace(/\/$/, '');
  return `${origin}${pathname}/?itinerary=${encodeURIComponent(shareCode)}`;
}

export function parseItineraryShareCode(input: string): string | null {
  if (!input) return null;
  const match = input.match(/[?&#]itinerary=([A-Za-z0-9_-]+)/i);
  if (match) return match[1].toUpperCase();
  const direct = input.match(/IT-[A-Za-z0-9]{4,8}/i);
  if (direct) return direct[0].toUpperCase();
  return null;
}

function mapSupabaseItineraryRow(row: any): SavedItinerary {
  const prefRow = Array.isArray(row.itinerary_preferences)
    ? row.itinerary_preferences[0]
    : row.itinerary_preferences;

  const votesByStop = new Map<string, Record<string, boolean>>();
  (row.itinerary_votes || []).forEach((v: any) => {
    const existing = votesByStop.get(v.stop_id) || {};
    existing[v.user_id] = Boolean(v.vote);
    votesByStop.set(v.stop_id, existing);
  });

  const stops = (row.itinerary_stops || [])
    .map((s: any) => ({
      id: s.id,
      place: s.place_data,
      dayNumber: s.day_number,
      orderIndex: s.order_index,
      visitDurationMins: s.visit_duration_mins,
      stopType: s.stop_type,
      arrivalTime: s.arrival_time || undefined,
      departureTime: s.departure_time || undefined,
      driveFromPrevKm: s.drive_from_prev_km ?? undefined,
      driveFromPrevMins: s.drive_from_prev_mins ?? undefined,
      notes: s.notes || undefined,
      addedBy: s.added_by || undefined,
      suggestedByCommunity: Boolean(s.suggested_by_community),
      votes: votesByStop.get(s.id) || {}
    }))
    .sort((a: any, b: any) => a.dayNumber - b.dayNumber || a.orderIndex - b.orderIndex);

  return {
    id: row.id,
    shareCode: row.share_code,
    title: row.title,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    squadId: row.squad_id || undefined,
    mode: row.mode,
    preferences: {
      originName: prefRow?.origin_name || '',
      originCoords: prefRow?.origin_lat != null ? { lat: prefRow.origin_lat, lng: prefRow.origin_lng } : null,
      destinationName: prefRow?.destination_name || '',
      destinationCoords: prefRow?.destination_lat != null ? { lat: prefRow.destination_lat, lng: prefRow.destination_lng } : null,
      departureDate: prefRow?.departure_date || new Date().toISOString().slice(0, 10),
      departureTime: prefRow?.departure_time || '06:00',
      returnDate: prefRow?.return_date || undefined,
      vehicleType: prefRow?.vehicle_type || 'car',
      durationPreset: prefRow?.duration_preset || '1_day',
      customDays: prefRow?.custom_days || 1,
      travellers: prefRow?.travellers || 2,
      budget: prefRow?.budget || 'moderate',
      interests: Array.isArray(prefRow?.interests) ? prefRow.interests : [],
      maxDetourKm: prefRow?.max_detour_km ?? 25,
      maxDetourMins: prefRow?.max_detour_mins ?? 45,
      vehicleMileageKmPerL: prefRow?.vehicle_mileage_km_per_l ?? 15,
      fuelPricePerL: prefRow?.fuel_price_per_l ?? 105,
      dailyFoodPerPerson: prefRow?.daily_food_per_person ?? 600,
      nightlyStayPerRoom: prefRow?.nightly_stay_per_room ?? 2500,
      estimatedTolls: prefRow?.estimated_tolls ?? 0,
      otherExpenses: prefRow?.other_expenses ?? 0
    },
    stops,
    baseRoute: row.base_route || null,
    activeRoute: row.active_route || null,
    dayPlans: Array.isArray(row.day_plans) ? row.day_plans : [],
    costEstimate: row.cost_estimate || null,
    createdAt: Number(row.created_at_ms || Date.now()),
    updatedAt: Number(row.updated_at_ms || Date.now()),
    sourceStorage: 'supabase'
  };
}
