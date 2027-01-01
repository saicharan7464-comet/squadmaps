import { useState, useEffect, useRef, useCallback } from 'react';
import { LatLng } from '../../types/navigation';
import { haversineDistance, calculateBearing } from '../../utils/geo';

export interface LocationState {
  coordinates: LatLng | null;
  speed: number; // km/h
  heading: number; // degrees (0-360)
  accuracy: number; // meters
  timestamp: number;
  isStationary: boolean;
  permissionGranted: boolean;
  permissionDenied: boolean;
  permissionError: string | null;
  isSharingPaused: boolean;
  isSimulating: boolean;
  isManualOverride: boolean;
  source: 'gps' | 'network' | 'manual' | 'sim' | null;
}

const MANUAL_COORDS_KEY = 'squadmaps_manual_location_v1';

const loadSavedManualCoords = (): LatLng | null => {
  try {
    const raw = localStorage.getItem(MANUAL_COORDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
      return parsed;
    }
  } catch {}
  return null;
};

export function useLocationTracker(initialCoords?: LatLng) {
  const savedManual = typeof window !== 'undefined' ? loadSavedManualCoords() : null;

  const [state, setState] = useState<LocationState>({
    coordinates: savedManual || initialCoords || null,
    speed: 0,
    heading: 0,
    accuracy: savedManual ? 10 : 0,
    timestamp: Date.now(),
    isStationary: true,
    permissionGranted: Boolean(savedManual),
    permissionDenied: false,
    permissionError: null,
    isSharingPaused: false,
    isSimulating: false,
    isManualOverride: Boolean(savedManual),
    source: savedManual ? 'manual' : null
  });

  const prevCoordsRef = useRef<LatLng | null>(savedManual || initialCoords || null);
  const prevTimeRef = useRef<number>(Date.now());
  const headingRef = useRef<number>(0);
  const bestAccuracyRef = useRef<number>(Infinity);
  const bestFixTimeRef = useRef<number>(0);
  const isManualRef = useRef<boolean>(Boolean(savedManual));
  const watchIdRef = useRef<number | null>(null);
  const fallbackWatchIdRef = useRef<number | null>(null);
  const simulationTimerRef = useRef<any>(null);

  const clearWatches = useCallback(() => {
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (fallbackWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(fallbackWatchIdRef.current);
        fallbackWatchIdRef.current = null;
      }
    }
  }, []);

  const togglePauseSharing = useCallback(() => {
    setState((prev) => ({ ...prev, isSharingPaused: !prev.isSharingPaused }));
  }, []);

  const applyPosition = useCallback((position: GeolocationPosition, source: 'gps' | 'network') => {
    if (isManualRef.current) return;

    const { latitude, longitude, speed: rawSpeed, heading: rawHeading, accuracy } = position.coords;
    const currentCoords: LatLng = { lat: latitude, lng: longitude };
    const currentTime = position.timestamp || Date.now();
    const acc = typeof accuracy === 'number' && !isNaN(accuracy) ? accuracy : 9999;

    // Ignore very coarse IP/cell jumps if we already have an accurate recent GPS fix
    const ageOfBestMs = currentTime - bestFixTimeRef.current;
    if (bestAccuracyRef.current <= 150 && ageOfBestMs < 60000 && acc > 1000) {
      return;
    }

    if (acc < bestAccuracyRef.current || ageOfBestMs > 60000) {
      bestAccuracyRef.current = acc;
      bestFixTimeRef.current = currentTime;
    }

    let speedKmh = 0;
    let calculatedHeading = headingRef.current;
    let isStationary = true;

    if (rawSpeed !== null && rawSpeed !== undefined && !isNaN(rawSpeed)) {
      if (rawSpeed >= 0.5) {
        speedKmh = rawSpeed * 3.6;
        isStationary = false;
      }
    } else if (prevCoordsRef.current) {
      const distMoved = haversineDistance(prevCoordsRef.current, currentCoords);
      const timeDiffSec = (currentTime - prevTimeRef.current) / 1000;
      if (distMoved >= 5 && timeDiffSec > 0 && acc <= 150) {
        const computedSpeed = (distMoved / timeDiffSec) * 3.6;
        if (computedSpeed >= 1.8 && computedSpeed < 240) {
          speedKmh = computedSpeed;
          isStationary = false;
        }
      }
    }

    if (prevCoordsRef.current && !isStationary) {
      calculatedHeading = calculateBearing(prevCoordsRef.current, currentCoords);
    }
    if (rawHeading !== null && rawHeading !== undefined && !isNaN(rawHeading) && rawHeading >= 0) {
      calculatedHeading = rawHeading;
    }

    headingRef.current = calculatedHeading;
    prevCoordsRef.current = currentCoords;
    prevTimeRef.current = currentTime;

    setState((prev) => ({
      ...prev,
      coordinates: currentCoords,
      speed: Math.round(speedKmh),
      heading: Math.round(calculatedHeading),
      accuracy: Math.round(acc),
      timestamp: currentTime,
      isStationary,
      permissionGranted: true,
      permissionDenied: false,
      permissionError: null,
      isManualOverride: false,
      source: acc <= 200 ? 'gps' : source
    }));
  }, []);

  const startTracking = useCallback(() => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setState((prev) => ({
        ...prev,
        permissionDenied: true,
        permissionError: 'Geolocation unavailable in this browser'
      }));
      return;
    }

    if (isManualRef.current) {
      return;
    }

    clearWatches();

    // 1. Fast initial low-accuracy fix so desktop/indoor devices don't stay stuck on null
    navigator.geolocation.getCurrentPosition(
      (pos) => applyPosition(pos, 'network'),
      () => {},
      { enableHighAccuracy: false, maximumAge: 60000, timeout: 8000 }
    );

    const startNetworkFallbackWatch = () => {
      if (fallbackWatchIdRef.current !== null || isManualRef.current) return;
      fallbackWatchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => applyPosition(pos, 'network'),
        () => {},
        { enableHighAccuracy: false, maximumAge: 30000, timeout: 15000 }
      );
    };

    const handleError = (error: GeolocationPositionError) => {
      if (isManualRef.current) return;

      if (error.code === error.PERMISSION_DENIED) {
        setState((prev) => ({
          ...prev,
          permissionDenied: true,
          permissionError: 'Location denied. Allow access in browser settings or set your pin.'
        }));
        return;
      }

      // Desktop/indoor high-accuracy timeout or unavailable -> fall back to Wi-Fi/network watch
      startNetworkFallbackWatch();
      setState((prev) => ({
        ...prev,
        permissionError:
          prev.coordinates
            ? null
            : error.code === error.TIMEOUT
            ? 'GPS signal slow. Trying network location...'
            : 'GPS unavailable. Trying network location...'
      }));
    };

    // 2. Primary high-accuracy GPS watch
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => applyPosition(pos, 'gps'),
      handleError,
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 20000
      }
    );
  }, [applyPosition, clearWatches]);

  // Manual override when browser/ISP reports the wrong city (e.g. desktop Brave resolving to Hyderabad instead of Jangaon)
  const setManualLocation = useCallback((coords: LatLng) => {
    isManualRef.current = true;
    clearWatches();
    prevCoordsRef.current = coords;
    prevTimeRef.current = Date.now();
    bestAccuracyRef.current = 10;
    bestFixTimeRef.current = Date.now();
    try {
      localStorage.setItem(MANUAL_COORDS_KEY, JSON.stringify(coords));
    } catch {}
    setState((prev) => ({
      ...prev,
      coordinates: coords,
      accuracy: 10,
      speed: 0,
      timestamp: Date.now(),
      isStationary: true,
      permissionGranted: true,
      permissionDenied: false,
      permissionError: null,
      isManualOverride: true,
      source: 'manual'
    }));
  }, [clearWatches]);

  const clearManualLocation = useCallback(() => {
    isManualRef.current = false;
    bestAccuracyRef.current = Infinity;
    bestFixTimeRef.current = 0;
    try {
      localStorage.removeItem(MANUAL_COORDS_KEY);
    } catch {}
    setState((prev) => ({
      ...prev,
      isManualOverride: false,
      permissionError: null
    }));
    startTracking();
  }, [startTracking]);

  // Simulation Mode for testing convoy navigation on desktop
  const startSimulation = useCallback((routeCoordinates: LatLng[], speedKmh = 60) => {
    if (!routeCoordinates || routeCoordinates.length === 0) return;

    clearWatches();
    if (simulationTimerRef.current) {
      clearInterval(simulationTimerRef.current);
    }

    let currentIndex = 0;
    const intervalMs = 1000;
    const metersPerSecond = speedKmh / 3.6;

    setState((prev) => ({
      ...prev,
      isSimulating: true,
      permissionGranted: true,
      permissionDenied: false,
      speed: speedKmh,
      coordinates: routeCoordinates[0],
      isStationary: false,
      source: 'sim'
    }));

    simulationTimerRef.current = setInterval(() => {
      if (currentIndex < routeCoordinates.length - 1) {
        const current = routeCoordinates[currentIndex];
        const next = routeCoordinates[currentIndex + 1];
        const distToNext = haversineDistance(current, next);
        if (distToNext <= metersPerSecond) {
          currentIndex++;
        }
        const heading = calculateBearing(current, next);
        headingRef.current = heading;
        setState((prev) => ({
          ...prev,
          coordinates: routeCoordinates[currentIndex],
          speed: speedKmh,
          heading,
          timestamp: Date.now(),
          isStationary: false
        }));
      } else {
        setState((prev) => ({
          ...prev,
          speed: 0,
          isStationary: true,
          coordinates: routeCoordinates[routeCoordinates.length - 1]
        }));
        clearInterval(simulationTimerRef.current);
      }
    }, intervalMs);
  }, [clearWatches]);

  const stopSimulation = useCallback(() => {
    if (simulationTimerRef.current) {
      clearInterval(simulationTimerRef.current);
      simulationTimerRef.current = null;
    }
    setState((prev) => ({ ...prev, isSimulating: false }));
    startTracking();
  }, [startTracking]);

  useEffect(() => {
    startTracking();
    return () => {
      clearWatches();
      if (simulationTimerRef.current) {
        clearInterval(simulationTimerRef.current);
      }
    };
  }, [startTracking, clearWatches]);

  return {
    ...state,
    startTracking,
    togglePauseSharing,
    setManualLocation,
    clearManualLocation,
    startSimulation,
    stopSimulation
  };
}
