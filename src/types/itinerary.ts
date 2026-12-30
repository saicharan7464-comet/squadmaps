import { LatLng, Route, VehicleMode } from './navigation';

export type ItineraryVehicleType = 'bike' | 'car' | 'suv' | 'other';

export type ItineraryDurationPreset =
  | '1_day'
  | '2_days'
  | '3_days'
  | '4_to_7_days'
  | 'custom';

export type ItineraryBudget = 'budget' | 'moderate' | 'premium' | 'none';

export type TravelInterest =
  | 'adventure'
  | 'nature'
  | 'photography'
  | 'historical'
  | 'religious'
  | 'food'
  | 'relaxation'
  | 'sightseeing';

export type ItineraryMode = 'ai_auto' | 'build_own' | 'ai_customize';

export type DiscoveryCategoryGroup =
  | 'all'
  | 'attractions'
  | 'nature'
  | 'hidden_gems'
  | 'food'
  | 'facilities'
  | 'photography';

export type DetourTier =
  | 'quick_stop'
  | 'worth_detour'
  | 'major_detour'
  | 'optional';

export interface TripPreferences {
  originName: string;
  originCoords: LatLng | null;
  destinationName: string;
  destinationCoords: LatLng | null;
  departureDate: string; // YYYY-MM-DD
  departureTime: string; // HH:mm
  returnDate?: string; // YYYY-MM-DD
  vehicleType: ItineraryVehicleType;
  durationPreset: ItineraryDurationPreset;
  customDays: number;
  travellers: number;
  budget: ItineraryBudget;
  interests: TravelInterest[];
  maxDetourKm: number;
  maxDetourMins: number;
  vehicleMileageKmPerL: number;
  fuelPricePerL: number;
  dailyFoodPerPerson: number;
  nightlyStayPerRoom: number;
  estimatedTolls: number;
  otherExpenses: number;
}

export interface DiscoveredPlace {
  id: string;
  osmId?: string;
  name: string;
  categoryGroup: Exclude<DiscoveryCategoryGroup, 'all'>;
  subCategory: string;
  coordinates: LatLng;
  address?: string;
  description?: string;
  imageUrl?: string;
  openingHours?: string;
  entryFee?: string;
  rating?: number; // Only present if sourced from a real provider
  reviewCount?: number; // Only present if sourced from a real provider
  wikipedia?: string;
  website?: string;
  phone?: string;
  cuisine?: string;
  verified: boolean; // true = OSM/public registry, false = unverified community suggestion
  source: 'osm' | 'nominatim' | 'community';
  isHiddenGem?: boolean;
  // Route-relative metrics
  routeIndex: number; // position along main route polyline (0..n)
  distanceAlongRouteKm: number;
  distanceFromRouteKm: number; // straight-line corridor distance
  detourKm: number; // real or estimated extra driving km
  detourMins: number; // real or estimated extra driving minutes
  detourMeasuredByRouting: boolean; // true when computed via real routing API
  detourTier: DetourTier;
  suggestedDurationMins: number;
  bestTimeNote?: string;
}

export interface ItineraryStop {
  id: string;
  place: DiscoveredPlace;
  dayNumber: number;
  orderIndex: number;
  visitDurationMins: number;
  stopType: 'visit' | 'food' | 'break' | 'fuel' | 'stay' | 'sunrise' | 'sunset';
  arrivalTime?: string; // HH:mm
  departureTime?: string; // HH:mm
  driveFromPrevKm?: number;
  driveFromPrevMins?: number;
  notes?: string;
  addedBy?: string;
  suggestedByCommunity?: boolean;
  votes: Record<string, boolean>; // userId -> true (up) / false (down)
}

export interface ScheduleEntry {
  id: string;
  dayNumber: number;
  timeLabel: string; // e.g. "06:00 AM"
  endTimeLabel?: string;
  title: string;
  subtitle?: string;
  type: 'depart' | 'drive' | 'visit' | 'food' | 'break' | 'fuel' | 'stay' | 'sunrise' | 'sunset' | 'arrive';
  durationMins?: number;
  distanceKm?: number;
  stopId?: string;
  coordinates?: LatLng;
}

export interface DayPlan {
  dayNumber: number;
  dateLabel: string;
  entries: ScheduleEntry[];
  totalDriveKm: number;
  totalDriveMins: number;
  sunrise?: string;
  sunset?: string;
  overnightStay?: string;
}

export interface CostEstimate {
  distanceKm: number;
  fuelLitres: number;
  fuelCost: number;
  tollsCost: number;
  foodCost: number;
  accommodationCost: number;
  entryFeesCost: number;
  otherCost: number;
  totalCost: number;
  perPersonCost: number;
  nights: number;
  days: number;
  notes: string[];
}

export interface RouteOption {
  route: Route;
  attractionsCount: number;
  hiddenGemsCount: number;
  avgDetourKm: number;
  roadSuitabilityNote: string;
}

export interface SavedItinerary {
  id: string;
  shareCode: string;
  title: string;
  ownerId: string;
  ownerName: string;
  squadId?: string;
  mode: ItineraryMode;
  preferences: TripPreferences;
  stops: ItineraryStop[];
  baseRoute: Route | null;
  activeRoute: Route | null;
  dayPlans: DayPlan[];
  costEstimate: CostEstimate | null;
  createdAt: number;
  updatedAt: number;
  sourceStorage?: 'supabase' | 'local';
}

export interface NavigationTripHandoff {
  itineraryId: string;
  title: string;
  originName: string;
  originCoords: LatLng;
  destinationName: string;
  destinationCoords: LatLng;
  vehicleMode: VehicleMode;
  stops: Array<{
    name: string;
    coordinates: LatLng;
    subCategory?: string;
    visitDurationMins?: number;
    arrivalTime?: string;
  }>;
  route: Route;
}

export const mapItineraryVehicleToNavMode = (v: ItineraryVehicleType): VehicleMode => {
  switch (v) {
    case 'bike':
      return 'motorcycle';
    case 'car':
    case 'suv':
    case 'other':
    default:
      return 'car';
  }
};
