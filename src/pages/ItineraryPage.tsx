import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LatLng, Route } from '../types/navigation';
import { Place } from '../types/places';
import {
  DayPlan,
  DiscoveredPlace,
  DiscoveryCategoryGroup,
  ItineraryBudget,
  ItineraryDurationPreset,
  ItineraryMode,
  ItineraryStop,
  ItineraryVehicleType,
  mapItineraryVehicleToNavMode,
  NavigationTripHandoff,
  RouteOption,
  SavedItinerary,
  TravelInterest,
  TripPreferences
} from '../types/itinerary';
import { PlaceSearchBox } from '../components/places/PlaceSearchBox';
import { ItineraryMap } from '../components/itinerary/ItineraryMap';
import { ItineraryPlaceCard } from '../components/itinerary/ItineraryPlaceCard';
import { TimelineView } from '../components/itinerary/TimelineView';
import { CostAndSharePanel } from '../components/itinerary/CostAndSharePanel';
import {
  calculateAlternativeRoutes,
  calculateMultiStopRoute,
  classifyDetourTier,
  projectPointOntoRoute,
  RouteLegSummary
} from '../services/itinerary/itineraryRoutingService';
import {
  discoverPlacesAlongRoute,
  enrichPlaceFromWikipedia,
  refineDetoursWithRouting
} from '../services/itinerary/overpassDiscoveryService';
import {
  ALL_INTERESTS,
  buildChronologicalSchedule,
  buildRouteOptions,
  calculateCostEstimate,
  exportItineraryAsText,
  generateSmartStops,
  getTripDayCount
} from '../services/itinerary/itineraryPlannerService';
import {
  deleteItinerary,
  duplicateItinerary,
  getItineraryByShareCode,
  getItineraryShareUrl,
  listItineraries,
  saveItinerary,
  voteOnItineraryStop
} from '../services/itinerary/itineraryDataService';
import { nominatimPlacesProvider } from '../services/places/nominatimPlacesProvider';
import { useAuth } from '../features/auth/AuthContext';
import { useSquad } from '../features/squad/SquadContext';
import { formatDistance, formatDuration } from '../utils/format';
import {
  Bike,
  Car,
  Compass,
  Crosshair,
  Navigation,
  Plus,
  RefreshCw,
  Route as RouteIcon,
  Sparkles,
  Wrench
} from 'lucide-react';

interface ItineraryPageProps {
  onStartTrip: (handoff: NavigationTripHandoff) => void;
  initialShareCode?: string | null;
}

const DEFAULT_PREFERENCES: TripPreferences = {
  originName: '',
  originCoords: null,
  destinationName: '',
  destinationCoords: null,
  departureDate: new Date().toISOString().slice(0, 10),
  departureTime: '06:00',
  returnDate: '',
  vehicleType: 'car',
  durationPreset: '1_day',
  customDays: 1,
  travellers: 2,
  budget: 'moderate',
  interests: ['nature', 'photography', 'food'],
  maxDetourKm: 25,
  maxDetourMins: 45,
  vehicleMileageKmPerL: 15,
  fuelPricePerL: 105,
  dailyFoodPerPerson: 600,
  nightlyStayPerRoom: 2500,
  estimatedTolls: 0,
  otherExpenses: 0
};

const CATEGORY_TABS: Array<{ id: DiscoveryCategoryGroup; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'attractions', label: 'Attractions' },
  { id: 'nature', label: 'Nature' },
  { id: 'hidden_gems', label: 'Hidden gems' },
  { id: 'food', label: 'Food' },
  { id: 'facilities', label: 'Facilities' },
  { id: 'photography', label: 'Photography' }
];

const VEHICLE_OPTIONS: Array<{ id: ItineraryVehicleType; label: string; icon: any; defaultMileage: number }> = [
  { id: 'bike', label: 'Bike', icon: Bike, defaultMileage: 35 },
  { id: 'car', label: 'Car', icon: Car, defaultMileage: 15 },
  { id: 'suv', label: 'SUV', icon: Car, defaultMileage: 11 },
  { id: 'other', label: 'Other', icon: RouteIcon, defaultMileage: 12 }
];

const DURATION_OPTIONS: Array<{ id: ItineraryDurationPreset; label: string }> = [
  { id: '1_day', label: '1 day' },
  { id: '2_days', label: '2 days' },
  { id: '3_days', label: '3 days' },
  { id: '4_to_7_days', label: '4–7 days' },
  { id: 'custom', label: 'Custom' }
];

const BUDGET_OPTIONS: Array<{ id: ItineraryBudget; label: string }> = [
  { id: 'budget', label: 'Budget' },
  { id: 'moderate', label: 'Moderate' },
  { id: 'premium', label: 'Premium' },
  { id: 'none', label: 'No limit' }
];

export const ItineraryPage: React.FC<ItineraryPageProps> = ({ onStartTrip, initialShareCode }) => {
  const { user } = useAuth();
  const { squad, sendChat } = useSquad();

  const [mode, setMode] = useState<ItineraryMode>('ai_auto');
  const [preferences, setPreferences] = useState<TripPreferences>(DEFAULT_PREFERENCES);
  const [itineraryId, setItineraryId] = useState<string>(() => `itin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const [shareCode, setShareCode] = useState<string | null>(null);
  const [tripTitle, setTripTitle] = useState<string>('');

  const [baseRoute, setBaseRoute] = useState<Route | null>(null);
  const [altRoutes, setAltRoutes] = useState<Route[]>([]);
  const [activeRoute, setActiveRoute] = useState<Route | null>(null);
  const [routeLegs, setRouteLegs] = useState<RouteLegSummary[]>([]);
  const [discoveredPlaces, setDiscoveredPlaces] = useState<DiscoveredPlace[]>([]);
  const [stops, setStops] = useState<ItineraryStop[]>([]);
  const [dayPlans, setDayPlans] = useState<DayPlan[]>([]);

  const [categoryFilter, setCategoryFilter] = useState<DiscoveryCategoryGroup>('all');
  const [activeTab, setActiveTab] = useState<'discover' | 'schedule' | 'cost'>('discover');
  const [pickMode, setPickMode] = useState<'origin' | 'destination' | 'stop' | null>(null);
  const [focusedCoords, setFocusedCoords] = useState<LatLng | null>(null);
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);

  const [isPlanning, setIsPlanning] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [isMeasuringDetours, setIsMeasuringDetours] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [savedList, setSavedList] = useState<SavedItinerary[]>([]);

  // Community unverified suggestion form
  const [showCommunityForm, setShowCommunityForm] = useState(false);
  const [communityName, setCommunityName] = useState('');
  const [communityNote, setCommunityNote] = useState('');
  const [communityCoords, setCommunityCoords] = useState<LatLng | null>(null);

  const currentUserId = user?.id || 'guest_local';
  const currentUserName = user?.name || 'Traveller';

  // Fetch user's current GPS once for search bias
  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {},
        { timeout: 4000, maximumAge: 120000 }
      );
    }
  }, []);

  // Load saved itineraries
  const refreshSavedList = useCallback(async () => {
    const items = await listItineraries();
    setSavedList(items);
  }, []);

  useEffect(() => {
    refreshSavedList();
  }, [refreshSavedList]);

  // Load shared itinerary if opened via ?itinerary=IT-XXXX
  useEffect(() => {
    if (!initialShareCode) return;
    getItineraryByShareCode(initialShareCode).then((found) => {
      if (found) {
        loadSavedItinerary(found);
        setStatusMsg(`Loaded shared itinerary ${found.shareCode}`);
      } else {
        setErrorMsg(`Itinerary ${initialShareCode} not found`);
      }
    });
  }, [initialShareCode]);

  const updatePreference = <K extends keyof TripPreferences>(key: K, value: TripPreferences[K]) => {
    setPreferences((prev) => ({ ...prev, [key]: value }));
  };

  const toggleInterest = (interest: TravelInterest) => {
    setPreferences((prev) => {
      const exists = prev.interests.includes(interest);
      return {
        ...prev,
        interests: exists ? prev.interests.filter((i) => i !== interest) : [...prev.interests, interest]
      };
    });
  };

  // Recalculate multi-stop route & chronological schedule whenever stops change
  const recomputeRouteAndSchedule = useCallback(
    async (
      nextStops: ItineraryStop[],
      prefsOverride?: TripPreferences,
      baseOverride?: Route | null,
      discoveredOverride?: DiscoveredPlace[]
    ) => {
      const p = prefsOverride || preferences;
      const base = baseOverride !== undefined ? baseOverride : baseRoute;
      const disc = discoveredOverride || discoveredPlaces;

      if (!p.originCoords || !p.destinationCoords) return;

      setIsRecalculating(true);
      try {
        const waypoints: LatLng[] = [
          p.originCoords,
          ...nextStops.map((s) => s.place.coordinates),
          p.destinationCoords
        ];
        const multi = await calculateMultiStopRoute(waypoints, p.vehicleType);
        setActiveRoute(multi.route);
        setRouteLegs(multi.legs);

        const { dayPlans: computedPlans, updatedStops } = buildChronologicalSchedule(
          p,
          nextStops,
          multi.legs,
          disc
        );
        setDayPlans(computedPlans);
        setStops(updatedStops);
      } catch (err: any) {
        setErrorMsg(err?.message || 'Route recalculation failed');
        if (base) {
          setActiveRoute(base);
        }
      } finally {
        setIsRecalculating(false);
      }
    },
    [preferences, baseRoute, discoveredPlaces]
  );

  // Main Plan Generation Action
  const handleGeneratePlan = async () => {
    if (!preferences.originCoords || !preferences.destinationCoords) {
      setErrorMsg('Select both starting location and destination');
      return;
    }

    setErrorMsg(null);
    setStatusMsg(null);
    setIsPlanning(true);

    try {
      const routes = await calculateAlternativeRoutes(
        preferences.originCoords,
        preferences.destinationCoords,
        preferences.vehicleType
      );
      const chosenBase = routes[0];
      setAltRoutes(routes);
      setBaseRoute(chosenBase);
      setActiveRoute(chosenBase);
      if (!tripTitle.trim()) {
        setTripTitle(`${preferences.originName} to ${preferences.destinationName}`);
      }

      // Discover real OpenStreetMap places along the route corridor
      let discovered: DiscoveredPlace[] = [];
      try {
        discovered = await discoverPlacesAlongRoute(
          chosenBase,
          preferences.departureDate,
          preferences.maxDetourKm
        );
      } catch (discErr: any) {
        setStatusMsg('Route calculated. Live place discovery (Overpass API) is temporarily unavailable — you can still add stops manually.');
      }

      setDiscoveredPlaces(discovered);

      if (mode === 'build_own') {
        const emptyLeg: RouteLegSummary[] = [{ distanceMeters: chosenBase.distance, durationSeconds: chosenBase.duration }];
        setRouteLegs(emptyLeg);
        const { dayPlans: plans } = buildChronologicalSchedule(preferences, [], emptyLeg, discovered);
        setDayPlans(plans);
        setStops([]);
        setActiveTab('discover');
        setStatusMsg(`Found ${discovered.length} real places along the route. Add stops to build your trip.`);
      } else {
        const { stops: plannedStops, plannerUsed, aiSummary } = await generateSmartStops(
          preferences,
          chosenBase,
          discovered,
          currentUserName
        );
        await recomputeRouteAndSchedule(plannedStops, preferences, chosenBase, discovered);
        setActiveTab('schedule');
        setStatusMsg(
          plannerUsed === 'ai_proxy'
            ? aiSummary
              ? `Gemini AI: ${aiSummary} (${plannedStops.length} stops)`
              : `Gemini AI curated ${plannedStops.length} stops.`
            : `Planned ${plannedStops.length} stops from ${discovered.length} real OSM places along your route.`
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to plan route');
    } finally {
      setIsPlanning(false);
    }
  };

  // Select alternative route for comparison
  const handleSelectAltRoute = async (route: Route) => {
    setBaseRoute(route);
    setActiveRoute(route);
    setErrorMsg(null);
    setIsPlanning(true);
    try {
      const discovered = await discoverPlacesAlongRoute(
        route,
        preferences.departureDate,
        preferences.maxDetourKm
      );
      setDiscoveredPlaces(discovered);
      await recomputeRouteAndSchedule(stops, preferences, route, discovered);
    } catch {
      setStatusMsg('Switched route (place refresh skipped).');
    } finally {
      setIsPlanning(false);
    }
  };

  // Measure real road detours via OSRM for filtered places
  const handleMeasureRealDetours = async () => {
    if (!baseRoute || filteredPlaces.length === 0) return;
    setIsMeasuringDetours(true);
    try {
      const refined = await refineDetoursWithRouting(filteredPlaces, baseRoute, preferences.vehicleType, 12);
      const refinedMap = new Map(refined.map((p) => [p.id, p]));
      setDiscoveredPlaces((prev) => prev.map((p) => refinedMap.get(p.id) || p));
      setStatusMsg('Updated detour estimates using live OSRM road routing.');
    } catch {
      setErrorMsg('Could not measure detours right now');
    } finally {
      setIsMeasuringDetours(false);
    }
  };

  // Enrich single place from Wikipedia (only if OSM has wikipedia tag)
  const handleLoadPlaceDetails = async (place: DiscoveredPlace) => {
    const extra = await enrichPlaceFromWikipedia(place);
    if (!extra.description && !extra.imageUrl) {
      setStatusMsg(`No Wikipedia summary available for ${place.name}.`);
      return;
    }
    setDiscoveredPlaces((prev) =>
      prev.map((p) => (p.id === place.id ? { ...p, ...extra } : p))
    );
    setStops((prev) =>
      prev.map((s) => (s.place.id === place.id ? { ...s, place: { ...s.place, ...extra } } : s))
    );
  };

  // Add a discovered or manual place to the itinerary
  const handleAddPlace = async (place: DiscoveredPlace) => {
    if (stops.some((s) => s.place.id === place.id)) return;
    const days = getTripDayCount(preferences.durationPreset, preferences.customDays);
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

    const newStop: ItineraryStop = {
      id: `stop_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      place,
      dayNumber: Math.min(days, Math.max(1, stops.length > 0 ? stops[stops.length - 1].dayNumber : 1)),
      orderIndex: stops.length,
      visitDurationMins: place.suggestedDurationMins || 45,
      stopType,
      addedBy: currentUserName,
      suggestedByCommunity: !place.verified,
      votes: { [currentUserId]: true }
    };

    const nextStops = [...stops, newStop];
    setStops(nextStops);
    await recomputeRouteAndSchedule(nextStops);
    setStatusMsg(`Added ${place.name}`);
  };

  // Add manual search stop (in Build My Own or Customize)
  const handleAddSearchPlaceAsStop = async (place: Place) => {
    const base = activeRoute || baseRoute;
    const proj = base?.polyline
      ? projectPointOntoRoute(place.coordinates, base.polyline)
      : { routeIndex: 0, distanceAlongRouteKm: 0, distanceFromRouteKm: 0 };

    const estDetourKm = Number((proj.distanceFromRouteKm * 2.3).toFixed(1));
    const estDetourMins = Math.round((estDetourKm / 42) * 60);
    const group: Exclude<DiscoveryCategoryGroup, 'all'> =
      place.category === 'restaurant' || place.category === 'cafe'
        ? 'food'
        : place.category === 'petrol' || place.category === 'ev_charging' || place.category === 'hotel' || place.category === 'hospital'
        ? 'facilities'
        : 'attractions';

    const discovered: DiscoveredPlace = {
      id: `nom_${place.id}`,
      name: place.name,
      categoryGroup: group,
      subCategory: place.category,
      coordinates: place.coordinates,
      address: place.address,
      verified: true,
      source: 'nominatim',
      routeIndex: proj.routeIndex,
      distanceAlongRouteKm: proj.distanceAlongRouteKm,
      distanceFromRouteKm: proj.distanceFromRouteKm,
      detourKm: estDetourKm,
      detourMins: estDetourMins,
      detourMeasuredByRouting: false,
      detourTier: classifyDetourTier(estDetourKm, estDetourMins),
      suggestedDurationMins: group === 'food' ? 45 : 50
    };

    setDiscoveredPlaces((prev) => (prev.some((p) => p.id === discovered.id) ? prev : [discovered, ...prev]));
    await handleAddPlace(discovered);
  };

  // Community unverified suggestion
  const handleAddCommunitySuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCoords = communityCoords || focusedCoords || preferences.originCoords;
    if (!communityName.trim() || !targetCoords) {
      setErrorMsg('Enter a place name and pick a point on the map');
      return;
    }

    const base = activeRoute || baseRoute;
    const proj = base?.polyline
      ? projectPointOntoRoute(targetCoords, base.polyline)
      : { routeIndex: 0, distanceAlongRouteKm: 0, distanceFromRouteKm: 0 };

    const estDetourKm = Number((proj.distanceFromRouteKm * 2.3).toFixed(1));
    const estDetourMins = Math.round((estDetourKm / 42) * 60);

    const gem: DiscoveredPlace = {
      id: `comm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: communityName.trim(),
      categoryGroup: 'hidden_gems',
      subCategory: 'Community spot',
      coordinates: targetCoords,
      description: communityNote.trim() || undefined,
      verified: false,
      source: 'community',
      isHiddenGem: true,
      routeIndex: proj.routeIndex,
      distanceAlongRouteKm: proj.distanceAlongRouteKm,
      distanceFromRouteKm: proj.distanceFromRouteKm,
      detourKm: estDetourKm,
      detourMins: estDetourMins,
      detourMeasuredByRouting: false,
      detourTier: classifyDetourTier(estDetourKm, estDetourMins),
      suggestedDurationMins: 40
    };

    setDiscoveredPlaces((prev) => [gem, ...prev]);
    await handleAddPlace(gem);
    setCommunityName('');
    setCommunityNote('');
    setCommunityCoords(null);
    setShowCommunityForm(false);
  };

  // Handle interactive map pick
  const handleMapPick = async (coords: LatLng) => {
    const label = await nominatimPlacesProvider.reverseGeocode(coords);
    const shortLabel = label ? label.split(',').slice(0, 2).join(', ') : `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`;

    if (pickMode === 'origin') {
      setPreferences((prev) => ({ ...prev, originName: shortLabel, originCoords: coords }));
    } else if (pickMode === 'destination') {
      setPreferences((prev) => ({ ...prev, destinationName: shortLabel, destinationCoords: coords }));
    } else if (pickMode === 'stop') {
      setCommunityCoords(coords);
      setFocusedCoords(coords);
      setShowCommunityForm(true);
      setCommunityName((prev) => prev || shortLabel);
    }
    setPickMode(null);
  };

  const handleMoveStop = async (stopId: string, direction: 'up' | 'down') => {
    const idx = stops.findIndex((s) => s.id === stopId);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= stops.length) return;
    const copy = [...stops];
    [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
    await recomputeRouteAndSchedule(copy);
  };

  const handleRemoveStop = async (stopId: string) => {
    const next = stops.filter((s) => s.id !== stopId);
    await recomputeRouteAndSchedule(next);
  };

  const handleUpdateDuration = async (stopId: string, mins: number) => {
    const next = stops.map((s) => (s.id === stopId ? { ...s, visitDurationMins: mins } : s));
    await recomputeRouteAndSchedule(next);
  };

  const handleMoveStopDay = async (stopId: string, day: number) => {
    const next = stops.map((s) => (s.id === stopId ? { ...s, dayNumber: day } : s));
    await recomputeRouteAndSchedule(next);
  };

  const handleVoteStop = async (stopId: string, vote: boolean) => {
    setStops((prev) =>
      prev.map((s) => (s.id === stopId ? { ...s, votes: { ...s.votes, [currentUserId]: vote } } : s))
    );
    await voteOnItineraryStop(itineraryId, stopId, currentUserId, vote);
  };

  const costEstimate = useMemo(
    () => calculateCostEstimate(preferences, activeRoute || baseRoute, stops),
    [preferences, activeRoute, baseRoute, stops]
  );

  const routeOptions: RouteOption[] = useMemo(
    () => buildRouteOptions(altRoutes, discoveredPlaces, preferences.vehicleType),
    [altRoutes, discoveredPlaces, preferences.vehicleType]
  );

  const filteredPlaces = useMemo(() => {
    return discoveredPlaces.filter((p) => {
      if (categoryFilter === 'hidden_gems') {
        if (!p.isHiddenGem && p.categoryGroup !== 'hidden_gems') return false;
      } else if (categoryFilter !== 'all' && p.categoryGroup !== categoryFilter) {
        return false;
      }
      if (p.detourKm > preferences.maxDetourKm) return false;
      if (p.detourMins > preferences.maxDetourMins) return false;
      return true;
    });
  }, [discoveredPlaces, categoryFilter, preferences.maxDetourKm, preferences.maxDetourMins]);

  const stopPlaceIds = useMemo(() => new Set(stops.map((s) => s.place.id)), [stops]);

  const handleSave = async () => {
    setIsSaving(true);
    setStorageNotice(null);
    const record: SavedItinerary = {
      id: itineraryId,
      shareCode: shareCode || `IT-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      title: tripTitle.trim() || `${preferences.originName || 'Trip'} to ${preferences.destinationName || 'Destination'}`,
      ownerId: currentUserId,
      ownerName: currentUserName,
      squadId: squad?.squadId,
      mode,
      preferences,
      stops,
      baseRoute,
      activeRoute: activeRoute || baseRoute,
      dayPlans,
      costEstimate,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    const result = await saveItinerary(record);
    setShareCode(result.itinerary.shareCode);
    setStorageNotice(result.note || null);
    setStatusMsg(result.storage === 'supabase' ? 'Saved to cloud' : 'Saved locally');
    await refreshSavedList();
    setIsSaving(false);
  };

  const loadSavedItinerary = (item: SavedItinerary) => {
    setItineraryId(item.id);
    setShareCode(item.shareCode);
    setTripTitle(item.title);
    setMode(item.mode);
    setPreferences(item.preferences);
    setStops(item.stops);
    setBaseRoute(item.baseRoute);
    setActiveRoute(item.activeRoute);
    setDayPlans(item.dayPlans);
    setActiveTab('schedule');
  };

  const handleDuplicateSaved = async (item: SavedItinerary) => {
    await duplicateItinerary(item, currentUserId, currentUserName);
    await refreshSavedList();
    setStatusMsg(`Duplicated ${item.title}`);
  };

  const handleDeleteSaved = async (id: string) => {
    await deleteItinerary(id);
    await refreshSavedList();
  };

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportText = () => {
    const text = exportItineraryAsText(
      tripTitle || `${preferences.originName} to ${preferences.destinationName}`,
      preferences,
      dayPlans,
      costEstimate
    );
    downloadBlob(text, `${(tripTitle || 'squadmaps-itinerary').replace(/\s+/g, '-').toLowerCase()}.txt`, 'text/plain');
  };

  const handleExportJson = () => {
    const payload = { title: tripTitle, mode, preferences, stops, dayPlans, costEstimate };
    downloadBlob(JSON.stringify(payload, null, 2), `${(tripTitle || 'squadmaps-itinerary').replace(/\s+/g, '-').toLowerCase()}.json`, 'application/json');
  };

  const handleShareToSquad = async () => {
    if (!squad) return;
    let code = shareCode;
    if (!code) {
      await handleSave();
      code = shareCode;
    }
    const url = code ? getItineraryShareUrl(code) : '';
    await sendChat(`Itinerary: ${tripTitle || preferences.destinationName} (${stops.length} stops)${url ? ` — ${url}` : ''}`);
    setStatusMsg('Shared itinerary in squad chat');
  };

  const handleStartThisTrip = () => {
    const routeToUse = activeRoute || baseRoute;
    if (!preferences.originCoords || !preferences.destinationCoords || !routeToUse) {
      setErrorMsg('Plan a route first before starting navigation');
      return;
    }
    onStartTrip({
      itineraryId,
      title: tripTitle || `${preferences.originName} to ${preferences.destinationName}`,
      originName: preferences.originName,
      originCoords: preferences.originCoords,
      destinationName: preferences.destinationName,
      destinationCoords: preferences.destinationCoords,
      vehicleMode: mapItineraryVehicleToNavMode(preferences.vehicleType),
      stops: stops.map((s) => ({
        name: s.place.name,
        coordinates: s.place.coordinates,
        subCategory: s.place.subCategory,
        visitDurationMins: s.visitDurationMins,
        arrivalTime: s.arrivalTime
      })),
      route: routeToUse
    });
  };

  const totalDays = getTripDayCount(preferences.durationPreset, preferences.customDays);

  return (
    <div
      className="page-scroll-container mobile-no-overflow"
      style={{
        width: '100%',
        height: '100%',
        overflowY: 'auto',
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)'
      }}
    >
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '20px 20px 96px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {/* Page Header */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '16px' }}>
          <div>
            <h1 style={{ fontSize: 'clamp(26px, 3.6vw, 38px)', fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.12, margin: 0 }}>
              Your Journey, Your Adventure.
            </h1>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginTop: '6px', maxWidth: '640px' }}>
              Discover amazing places, plan unforgettable road trips and explore everything along your journey.
            </p>
          </div>

          <button
            type="button"
            className="btn-cyan"
            onClick={handleStartThisTrip}
            disabled={!activeRoute && !baseRoute}
            style={{ height: '42px', padding: '0 20px', fontSize: '14px', flexShrink: 0 }}
          >
            <Navigation size={16} strokeWidth={1.5} />
            <span>Start This Trip</span>
          </button>
        </div>

        {/* Three Mode Tabs */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {[
            { id: 'ai_auto' as ItineraryMode, label: 'AI Auto Plan', icon: Sparkles },
            { id: 'build_own' as ItineraryMode, label: 'Build My Own', icon: Wrench },
            { id: 'ai_customize' as ItineraryMode, label: 'AI + Customize', icon: Compass }
          ].map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                style={{
                  height: '38px',
                  padding: '0 14px',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '13px',
                  fontWeight: 500,
                  backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                  border: `1px solid ${active ? 'var(--accent-primary)' : 'var(--border-subtle)'}`
                }}
              >
                <Icon size={15} strokeWidth={1.5} />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--status-alert-dim)', border: '1px solid rgba(229, 72, 77, 0.35)', color: 'var(--status-alert)', fontSize: '13px' }}>
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--accent-primary-dim)', border: '1px solid rgba(59, 130, 246, 0.3)', color: 'var(--text-primary)', fontSize: '13px' }}>
            {statusMsg}
          </div>
        )}

        {/* Main Responsive Grid: Left Config + Right Map & Results */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))',
            gap: '20px',
            alignItems: 'start'
          }}
        >
          {/* LEFT: Trip Configuration Card */}
          <div className="surface-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '15px', fontWeight: 500, margin: 0 }}>Trip setup</h2>
              <input
                type="text"
                value={tripTitle}
                onChange={(e) => setTripTitle(e.target.value)}
                placeholder="Trip title"
                className="input-base"
                style={{ width: '56%', height: '32px', padding: '0 8px', fontSize: '12px' }}
              />
            </div>

            {/* Origin */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Starting location</label>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setPickMode(pickMode === 'origin' ? null : 'origin')}
                  style={{ fontSize: '11px', padding: '2px 6px', color: pickMode === 'origin' ? 'var(--accent-cyan)' : 'var(--text-muted)' }}
                >
                  <Crosshair size={12} strokeWidth={1.5} /> {pickMode === 'origin' ? 'Cancel pick' : 'Pick on map'}
                </button>
              </div>
              <PlaceSearchBox
                userLocation={userLocation}
                onSelectPlace={(p) => setPreferences((prev) => ({ ...prev, originName: p.name, originCoords: p.coordinates }))}
                placeholder={preferences.originName || 'Search starting city or place'}
                showCategories={false}
              />
              {preferences.originName && (
                <div style={{ fontSize: '11px', color: 'var(--status-live)', marginTop: '4px' }}>
                  Selected: {preferences.originName}
                </div>
              )}
            </div>

            {/* Destination */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Final destination</label>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setPickMode(pickMode === 'destination' ? null : 'destination')}
                  style={{ fontSize: '11px', padding: '2px 6px', color: pickMode === 'destination' ? 'var(--accent-cyan)' : 'var(--text-muted)' }}
                >
                  <Crosshair size={12} strokeWidth={1.5} /> {pickMode === 'destination' ? 'Cancel pick' : 'Pick on map'}
                </button>
              </div>
              <PlaceSearchBox
                userLocation={preferences.originCoords || userLocation}
                onSelectPlace={(p) => setPreferences((prev) => ({ ...prev, destinationName: p.name, destinationCoords: p.coordinates }))}
                placeholder={preferences.destinationName || 'Search destination'}
                showCategories={false}
              />
              {preferences.destinationName && (
                <div style={{ fontSize: '11px', color: 'var(--accent-cyan)', marginTop: '4px' }}>
                  Selected: {preferences.destinationName}
                </div>
              )}
            </div>

            {/* Date & Time */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Departure date</label>
                <input
                  type="date"
                  className="input-base"
                  style={{ height: '34px', padding: '0 8px', fontSize: '12px' }}
                  value={preferences.departureDate}
                  onChange={(e) => updatePreference('departureDate', e.target.value)}
                />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Departure time</label>
                <input
                  type="time"
                  className="input-base"
                  style={{ height: '34px', padding: '0 8px', fontSize: '12px' }}
                  value={preferences.departureTime}
                  onChange={(e) => updatePreference('departureTime', e.target.value)}
                />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Return date (optional)</label>
                <input
                  type="date"
                  className="input-base"
                  style={{ height: '34px', padding: '0 8px', fontSize: '12px' }}
                  value={preferences.returnDate || ''}
                  onChange={(e) => updatePreference('returnDate', e.target.value)}
                />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Travellers</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  className="input-base font-mono"
                  style={{ height: '34px', padding: '0 8px', fontSize: '12px' }}
                  value={preferences.travellers}
                  onChange={(e) => updatePreference('travellers', Math.max(1, Number(e.target.value) || 1))}
                />
              </div>
            </div>

            {/* Vehicle */}
            <div>
              <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Vehicle</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                {VEHICLE_OPTIONS.map((v) => {
                  const Icon = v.icon;
                  const active = preferences.vehicleType === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        setPreferences((prev) => ({
                          ...prev,
                          vehicleType: v.id,
                          vehicleMileageKmPerL: v.defaultMileage
                        }))
                      }
                      style={{
                        height: '34px',
                        fontSize: '12px',
                        borderRadius: 'var(--radius-xs)',
                        backgroundColor: active ? 'var(--accent-primary-dim)' : 'var(--bg-primary)',
                        color: active ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'var(--border-active)' : 'var(--border-subtle)'}`,
                        gap: '4px'
                      }}
                    >
                      <Icon size={13} strokeWidth={1.5} />
                      {v.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Duration */}
            <div>
              <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Duration</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {DURATION_OPTIONS.map((d) => {
                  const active = preferences.durationPreset === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => updatePreference('durationPreset', d.id)}
                      style={{
                        height: '30px',
                        padding: '0 10px',
                        fontSize: '12px',
                        borderRadius: 'var(--radius-xs)',
                        backgroundColor: active ? 'var(--text-primary)' : 'var(--bg-primary)',
                        color: active ? 'var(--text-inverse)' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'var(--text-primary)' : 'var(--border-subtle)'}`
                      }}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
              {preferences.durationPreset === 'custom' && (
                <input
                  type="number"
                  min={1}
                  max={14}
                  className="input-base font-mono"
                  style={{ height: '32px', width: '100px', marginTop: '8px', fontSize: '12px' }}
                  value={preferences.customDays}
                  onChange={(e) => updatePreference('customDays', Math.max(1, Number(e.target.value) || 1))}
                />
              )}
            </div>

            {/* Budget */}
            <div>
              <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Budget</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                {BUDGET_OPTIONS.map((b) => {
                  const active = preferences.budget === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => updatePreference('budget', b.id)}
                      style={{
                        height: '30px',
                        fontSize: '11px',
                        padding: '0 6px',
                        borderRadius: 'var(--radius-xs)',
                        backgroundColor: active ? 'var(--accent-primary-dim)' : 'var(--bg-primary)',
                        color: active ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'var(--border-active)' : 'var(--border-subtle)'}`
                      }}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interests */}
            <div>
              <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Interests</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {ALL_INTERESTS.map((item) => {
                  const active = preferences.interests.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleInterest(item.id)}
                      style={{
                        height: '28px',
                        padding: '0 10px',
                        fontSize: '12px',
                        borderRadius: 'var(--radius-xs)',
                        backgroundColor: active ? 'var(--accent-primary-dim)' : 'var(--bg-primary)',
                        color: active ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'var(--border-active)' : 'var(--border-subtle)'}`
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Max Detour Filters */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span>Max detour km</span>
                  <span className="font-mono">{preferences.maxDetourKm}</span>
                </label>
                <input
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  value={preferences.maxDetourKm}
                  onChange={(e) => updatePreference('maxDetourKm', Number(e.target.value))}
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span>Max detour min</span>
                  <span className="font-mono">{preferences.maxDetourMins}</span>
                </label>
                <input
                  type="range"
                  min={10}
                  max={120}
                  step={5}
                  value={preferences.maxDetourMins}
                  onChange={(e) => updatePreference('maxDetourMins', Number(e.target.value))}
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            {/* Generate / Plan Button */}
            <button
              type="button"
              className="btn-primary"
              onClick={handleGeneratePlan}
              disabled={isPlanning || !preferences.originCoords || !preferences.destinationCoords}
              style={{ width: '100%', height: '42px', fontSize: '14px' }}
            >
              {isPlanning ? (
                <>
                  <RefreshCw size={15} className="animate-spin" />
                  <span>Planning route & places...</span>
                </>
              ) : (
                <>
                  <Sparkles size={15} strokeWidth={1.5} />
                  <span>{mode === 'build_own' ? 'Calculate Route & Discover' : 'Generate Itinerary'}</span>
                </>
              )}
            </button>

            <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.4 }}>
              Uses live OSRM routing & OpenStreetMap Overpass POIs. Optional server proxy: <code style={{ fontFamily: 'var(--font-mono)' }}>VITE_AI_ITINERARY_ENDPOINT</code>.
            </div>
          </div>

          {/* RIGHT: Interactive Map + Route Comparison + Workspace Tabs */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
            {/* Route Stats Strip */}
            {(activeRoute || baseRoute) && (
              <div
                className="surface-card"
                style={{
                  padding: '12px 16px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  backgroundColor: 'var(--bg-primary)'
                }}
              >
                <div className="font-mono" style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', fontSize: '13px' }}>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>{formatDistance((activeRoute || baseRoute)!.distance)}</strong>
                    <span style={{ color: 'var(--text-muted)', marginLeft: '4px' }}>total</span>
                  </span>
                  <span>
                    <strong style={{ color: 'var(--status-live)' }}>{formatDuration((activeRoute || baseRoute)!.duration)}</strong>
                    <span style={{ color: 'var(--text-muted)', marginLeft: '4px' }}>drive</span>
                  </span>
                  <span>
                    <strong style={{ color: 'var(--accent-cyan)' }}>{stops.length}</strong>
                    <span style={{ color: 'var(--text-muted)', marginLeft: '4px' }}>stops</span>
                  </span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>{totalDays}</strong>
                    <span style={{ color: 'var(--text-muted)', marginLeft: '4px' }}>{totalDays === 1 ? 'day' : 'days'}</span>
                  </span>
                </div>
                {isRecalculating && (
                  <span style={{ fontSize: '12px', color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <RefreshCw size={13} className="animate-spin" /> Recalculating
                  </span>
                )}
              </div>
            )}

            {/* Leaflet Map */}
            <div style={{ height: '380px', width: '100%' }}>
              <ItineraryMap
                origin={preferences.originCoords}
                originName={preferences.originName}
                destination={preferences.destinationCoords}
                destinationName={preferences.destinationName}
                baseRoute={baseRoute}
                activeRoute={activeRoute}
                stops={stops}
                discoveredPlaces={filteredPlaces}
                focusedCoords={focusedCoords}
                pickMode={pickMode}
                onMapPick={handleMapPick}
                onAddPlace={handleAddPlace}
                userLocation={userLocation}
              />
            </div>

            {/* Alternative Routes Comparison */}
            {routeOptions.length > 1 && (
              <div className="surface-card" style={{ padding: '14px', backgroundColor: 'var(--bg-primary)' }}>
                <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                  Alternative routes comparison
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px' }}>
                  {routeOptions.map((opt) => {
                    const isActive = baseRoute?.id === opt.route.id;
                    return (
                      <button
                        key={opt.route.id}
                        type="button"
                        onClick={() => handleSelectAltRoute(opt.route)}
                        style={{
                          padding: '10px',
                          borderRadius: 'var(--radius-sm)',
                          backgroundColor: isActive ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                          border: `1px solid ${isActive ? 'var(--border-active)' : 'var(--border-subtle)'}`,
                          textAlign: 'left',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          gap: '4px'
                        }}
                      >
                        <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)' }}>{opt.route.name}</span>
                        <span className="font-mono" style={{ fontSize: '11px', color: 'var(--accent-cyan)' }}>
                          {formatDistance(opt.route.distance)} · {formatDuration(opt.route.duration)}
                        </span>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {opt.attractionsCount} POIs · {opt.hiddenGemsCount} gems · avg +{opt.avgDetourKm} km
                        </span>
                        <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{opt.roadSuitabilityNote}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tabs: Discover / Schedule / Cost & Save */}
            <div className="surface-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', gap: '6px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '10px' }}>
                {[
                  { id: 'discover' as const, label: `Discover (${filteredPlaces.length})` },
                  { id: 'schedule' as const, label: `Schedule (${stops.length} stops)` },
                  { id: 'cost' as const, label: 'Cost & Save' }
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    style={{
                      height: '32px',
                      padding: '0 12px',
                      borderRadius: 'var(--radius-xs)',
                      fontSize: '13px',
                      fontWeight: 500,
                      backgroundColor: activeTab === t.id ? 'var(--bg-elevated)' : 'transparent',
                      color: activeTab === t.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                      border: `1px solid ${activeTab === t.id ? 'var(--border-medium)' : 'transparent'}`
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* DISCOVER TAB */}
              {activeTab === 'discover' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {/* Manual Stop Search */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                    <div style={{ flex: 1, minWidth: '200px' }}>
                      <PlaceSearchBox
                        userLocation={preferences.originCoords || userLocation}
                        onSelectPlace={handleAddSearchPlaceAsStop}
                        placeholder="Add any stop manually"
                        showCategories={false}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setShowCommunityForm((v) => !v);
                        setPickMode('stop');
                      }}
                      style={{ height: '40px', fontSize: '12px', padding: '0 12px' }}
                    >
                      <Plus size={14} strokeWidth={1.5} /> Add gem
                    </button>
                    {baseRoute && filteredPlaces.length > 0 && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={handleMeasureRealDetours}
                        disabled={isMeasuringDetours}
                        style={{ height: '40px', fontSize: '12px', padding: '0 12px' }}
                      >
                        <RefreshCw size={13} className={isMeasuringDetours ? 'animate-spin' : ''} />
                        <span>{isMeasuringDetours ? 'Measuring' : 'Verify detours'}</span>
                      </button>
                    )}
                  </div>

                  {/* Community unverified spot form */}
                  {showCommunityForm && (
                    <form
                      onSubmit={handleAddCommunitySuggestion}
                      style={{
                        padding: '12px',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: 'var(--bg-primary)',
                        border: '1px solid var(--border-medium)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px'
                      }}
                    >
                      <div style={{ fontSize: '12px', color: 'var(--status-warning)' }}>
                        Community suggestion (labeled unverified)
                      </div>
                      <input
                        type="text"
                        className="input-base"
                        style={{ height: '34px', fontSize: '12px' }}
                        placeholder="Spot name"
                        value={communityName}
                        onChange={(e) => setCommunityName(e.target.value)}
                        required
                      />
                      <input
                        type="text"
                        className="input-base"
                        style={{ height: '34px', fontSize: '12px' }}
                        placeholder="Note (optional)"
                        value={communityNote}
                        onChange={(e) => setCommunityNote(e.target.value)}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <span className="font-mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {communityCoords ? `${communityCoords.lat.toFixed(4)}, ${communityCoords.lng.toFixed(4)}` : 'Click map to place pin'}
                        </span>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" className="btn-ghost" onClick={() => { setShowCommunityForm(false); setPickMode(null); }} style={{ fontSize: '12px' }}>Cancel</button>
                          <button type="submit" className="btn-primary" style={{ height: '32px', fontSize: '12px', padding: '0 12px' }}>Add spot</button>
                        </div>
                      </div>
                    </form>
                  )}

                  {/* Category Filter Pills */}
                  <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
                    {CATEGORY_TABS.map((cat) => {
                      const active = categoryFilter === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategoryFilter(cat.id)}
                          style={{
                            height: '28px',
                            padding: '0 10px',
                            borderRadius: 'var(--radius-xs)',
                            fontSize: '12px',
                            whiteSpace: 'nowrap',
                            backgroundColor: active ? 'var(--text-primary)' : 'var(--bg-primary)',
                            color: active ? 'var(--text-inverse)' : 'var(--text-secondary)',
                            border: `1px solid ${active ? 'var(--text-primary)' : 'var(--border-subtle)'}`
                          }}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Places Grid */}
                  {filteredPlaces.length === 0 ? (
                    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                      {baseRoute
                        ? 'No places match this filter. Try raising the detour limit or switching to All.'
                        : 'Select origin and destination and generate a route to discover places along the corridor.'}
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '10px', maxHeight: '520px', overflowY: 'auto' }}>
                      {filteredPlaces.slice(0, 60).map((p) => (
                        <ItineraryPlaceCard
                          key={p.id}
                          place={p}
                          isAdded={stopPlaceIds.has(p.id)}
                          onAdd={handleAddPlace}
                          onFocus={(pl) => setFocusedCoords(pl.coordinates)}
                          onLoadDetails={handleLoadPlaceDetails}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SCHEDULE TAB */}
              {activeTab === 'schedule' && (
                <TimelineView
                  dayPlans={dayPlans}
                  stops={stops}
                  currentUserId={currentUserId}
                  onMoveStop={handleMoveStop}
                  onRemoveStop={handleRemoveStop}
                  onUpdateDuration={handleUpdateDuration}
                  onVoteStop={handleVoteStop}
                  onFocusStop={(s) => setFocusedCoords(s.place.coordinates)}
                  onMoveStopDay={handleMoveStopDay}
                  totalDays={totalDays}
                />
              )}

              {/* COST & SAVE TAB */}
              {activeTab === 'cost' && (
                <CostAndSharePanel
                  preferences={preferences}
                  costEstimate={costEstimate}
                  onUpdatePreference={updatePreference}
                  onSave={handleSave}
                  onExportText={handleExportText}
                  onExportJson={handleExportJson}
                  onShareToSquad={handleShareToSquad}
                  hasActiveSquad={Boolean(squad)}
                  activeShareCode={shareCode}
                  storageNotice={storageNotice}
                  isSaving={isSaving}
                  savedList={savedList}
                  onLoadSaved={loadSavedItinerary}
                  onDuplicateSaved={handleDuplicateSaved}
                  onDeleteSaved={handleDeleteSaved}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
