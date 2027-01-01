import React, { useState, useEffect, useRef } from 'react';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { SquadProvider, useSquad } from './features/squad/SquadContext';
import { useLocationTracker } from './features/tracking/useLocationTracker';
import { useTurnByTurn } from './features/navigation/useTurnByTurn';
import { MapView } from './components/map/MapView';
import { TurnByTurnHUD } from './components/navigation/TurnByTurnHUD';
import { PlaceSearchBox } from './components/places/PlaceSearchBox';
import { SquadPanel } from './components/squad/SquadPanel';
import { SquadChatDrawer } from './components/chat/SquadChatDrawer';
import { RegroupModal } from './components/regroup/RegroupModal';
import { PlaceVotingBanner } from './components/places/PlaceVotingBanner';
import { HostSettingsModal } from './components/host/HostSettingsModal';
import { CreateSquadWizard } from './components/host/CreateSquadWizard';
import { HomePage } from './pages/HomePage';
import { JoinSquadPage } from './pages/JoinSquadPage';
import { ItineraryPage } from './pages/ItineraryPage';
import { parseItineraryShareCode } from './services/itinerary/itineraryDataService';
import { NavigationTripHandoff } from './types/itinerary';
import { routingProvider } from './services/routing';
import { Place } from './types/places';
import { Route, LatLng, VehicleMode } from './types/navigation';
import { SquadMember } from './types/squad';
import { squadDataService } from './services/squad/squadDataService';
import { nominatimPlacesProvider } from './services/places/nominatimPlacesProvider';
import { parseSquadId } from './utils/inviteUrl';
import { formatETA } from './utils/format';
import {
  Users,
  MessageSquare,
  Navigation,
  Play,
  Pause,
  AlertTriangle,
  Home,
  X,
  MapPin,
  Car,
  Bike,
  Footprints,
  Menu
} from 'lucide-react';

import { GlobalHeader } from './components/common/GlobalHeader';
import { MobileBottomNav } from './components/common/MobileBottomNav';
import { UserAccountModal } from './components/auth/UserAccountModal';

type AppView = 'home' | 'join' | 'map' | 'itinerary';

const NavigationCockpit: React.FC<{
  onGoHome: () => void;
  openCreateSquadOnMount?: boolean;
  autoStartNavigationOnMount?: boolean;
  onOpenAccount?: () => void;
  openSquadPanelTrigger?: number;
  pendingTrip?: NavigationTripHandoff | null;
  onClearPendingTrip?: () => void;
}> = ({
  onGoHome,
  openCreateSquadOnMount = false,
  autoStartNavigationOnMount = false,
  onOpenAccount,
  openSquadPanelTrigger = 0,
  pendingTrip = null,
  onClearPendingTrip
}) => {
  const { user, updateProfileName } = useAuth();
  const {
    squad,
    members,
    enrichedMembers,
    messages,
    suggestions,
    squadProgress,
    isHost,
    activeRegroupPoint,
    fallingBehindAlert,
    arrivalNotification,
    focusedMemberId,
    sessionEndedNotice,
    clearSessionEndedNotice,
    createSquad,
    updateMyLocation,
    sendChat,
    suggestPlace,
    votePlace,
    proposeRegroup,
    voteRegroup,
    setFocusedMemberId,
    setViewerCoords,
    renameSquad,
    removeMember,
    endSquad,
    updateSettings
  } = useSquad();

  // Location Tracker
  const location = useLocationTracker();

  // Responsive state
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 768);
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Navigation State
  const [activeRoute, setActiveRoute] = useState<Route | null>(squad?.canonicalRoute || null);
  const [isNavigating, setIsNavigating] = useState(
    Boolean(autoStartNavigationOnMount && squad?.canonicalRoute && (isHost || squad?.settings?.navigationStarted))
  );
  const [selectedDestination, setSelectedDestination] = useState<Place | null>(null);

  // UI Drawers & Modals
  const [isCreateSquadOpen, setIsCreateSquadOpen] = useState(openCreateSquadOnMount);
  const [isSquadPanelOpen, setIsSquadPanelOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isRegroupOpen, setIsRegroupOpen] = useState(false);
  const [isHostSettingsOpen, setIsHostSettingsOpen] = useState(false);

  useEffect(() => {
    if (openSquadPanelTrigger > 0) {
      setIsSquadPanelOpen(true);
    }
  }, [openSquadPanelTrigger]);

  // Google Maps-Style Meeting Point Selection ("Let's Meet Here")
  const [isSelectingMeetingPoint, setIsSelectingMeetingPoint] = useState(false);
  const [selectedMeetingCoords, setSelectedMeetingCoords] = useState<LatLng | null>(null);
  const [selectedMeetingName, setSelectedMeetingName] = useState<string>('');
  const [mapCenterPoint, setMapCenterPoint] = useState<LatLng | null>(null);
  const [previewMeetingRoute, setPreviewMeetingRoute] = useState<Route | null>(null);

  // Destination Search & Alternative Routes State (Flow B)
  const [availableRoutes, setAvailableRoutes] = useState<Route[]>([]);
  const [selectedTransportMode, setSelectedTransportMode] = useState<VehicleMode>('car');
  const [isCalculatingRoutes, setIsCalculatingRoutes] = useState<boolean>(false);

  // Flow B: Short Create Squad Modal
  const [isShortCreateSquadOpen, setIsShortCreateSquadOpen] = useState(false);
  const [shortHostName, setShortHostName] = useState(user?.name || '');
  const [shortGroupName, setShortGroupName] = useState('');
  const [shortSquadError, setShortSquadError] = useState<string | null>(null);
  const [isSubmittingShortSquad, setIsSubmittingShortSquad] = useState(false);

  // Demo / Convoy Simulator Mode
  const [isConvoyDemoActive, setIsConvoyDemoActive] = useState(false);
  const convoyIntervalRef = useRef<any>(null);

  // Sync active route with squad canonical route or recalculate from member position to destination
  useEffect(() => {
    if (squad?.canonicalRoute) {
      if (autoStartNavigationOnMount && (isHost || squad?.settings?.navigationStarted)) {
        setIsNavigating(true);
      }
      if (!isHost && location.coordinates && squad.destinationCoordinates) {
        routingProvider
          .calculateRoutes(location.coordinates, squad.destinationCoordinates, squad.vehicleMode || 'car')
          .then((routes) => {
            if (routes && routes.length > 0) {
              setActiveRoute(routes[0]);
            } else {
              setActiveRoute(squad.canonicalRoute);
            }
          })
          .catch(() => {
            setActiveRoute(squad.canonicalRoute);
          });
      } else {
        setActiveRoute(squad.canonicalRoute);
      }
    } else {
      // Squad ended or left: clean up navigation, HUD, and panels
      setActiveRoute(null);
      setIsNavigating(false);
      setSelectedDestination(null);
      setIsSquadPanelOpen(false);
      setIsHostSettingsOpen(false);
      setIsChatOpen(false);
      setIsRegroupOpen(false);
      if (isConvoyDemoActive) {
        clearInterval(convoyIntervalRef.current);
        setIsConvoyDemoActive(false);
      }
    }
  }, [squad?.canonicalRoute, squad?.squadId, location.coordinates, isHost, autoStartNavigationOnMount, squad?.settings?.navigationStarted]);

  // Sync member navigation state with host's navigationStarted setting
  useEffect(() => {
    if (!isHost && squad) {
      if (squad.settings?.navigationStarted) {
        if (!isNavigating) {
          setIsNavigating(true);
          setIsSquadPanelOpen(false);
        }
      } else {
        if (isNavigating) {
          setIsNavigating(false);
        }
      }
    }
  }, [isHost, squad?.settings?.navigationStarted]);


  // Turn-by-turn engine
  const turnByTurn = useTurnByTurn({
    route: activeRoute,
    currentLocation: location.coordinates,
    currentSpeed: location.speed,
    isNavigating,
    onRerouteNeeded: async () => {
      if (!location.coordinates || !activeRoute) return;
      const endPoint = activeRoute.polyline[activeRoute.polyline.length - 1];
      const recalculated = await routingProvider.calculateRoutes(
        location.coordinates,
        endPoint,
        squad?.vehicleMode || 'car'
      );
      if (recalculated.length > 0) {
        setActiveRoute(recalculated[0]);
      }
    },
    onArrival: () => {
      setIsNavigating(false);
    }
  });

  // Manual "Set My Location" pin mode (helps when desktop/Brave IP location resolves to wrong city)
  const [isSettingMyLocation, setIsSettingMyLocation] = useState(false);

  // Sync live location coordinates into SquadContext so inter-member distances ALWAYS compute
  useEffect(() => {
    setViewerCoords(location.coordinates);
  }, [location.coordinates, setViewerCoords]);

  // Center map on user's first real GPS/manual fix if not navigating and no route bounds are active
  const didAutoCenterRef = useRef(false);
  const usedFallbackOriginRef = useRef(false);
  useEffect(() => {
    if (!location.coordinates || isNavigating || activeRoute || didAutoCenterRef.current) return;
    didAutoCenterRef.current = true;
    setMapCenterPoint(location.coordinates);
  }, [location.coordinates, isNavigating, activeRoute]);

  // If user searched a destination before GPS locked, auto-recalculate route once real GPS arrives
  useEffect(() => {
    if (!location.coordinates || !usedFallbackOriginRef.current || !selectedDestination || squad) return;
    usedFallbackOriginRef.current = false;
    routingProvider
      .calculateRoutes(location.coordinates, selectedDestination.coordinates, selectedTransportMode)
      .then((routes) => {
        if (routes.length > 0) {
          setAvailableRoutes(routes);
          setActiveRoute(routes[0]);
        }
      })
      .catch(() => {});
  }, [location.coordinates, selectedDestination, selectedTransportMode, squad]);

  // Broadcast current user's live coordinates & metrics to squad
  useEffect(() => {
    if (!location.coordinates || !squad) return;

    const remainingDist = turnByTurn.distanceRemaining || (activeRoute ? activeRoute.distance : 0);
    const remainingDur = turnByTurn.durationRemaining || (activeRoute ? activeRoute.duration : 0);
    const computedEta =
      turnByTurn.etaString && turnByTurn.etaString !== 'Calculating...'
        ? turnByTurn.etaString
        : remainingDur > 0
        ? formatETA(remainingDur)
        : 'Calculating...';

    updateMyLocation(
      location.coordinates,
      location.speed,
      location.heading,
      location.accuracy,
      remainingDist,
      computedEta,
      remainingDur,
      location.isSharingPaused
    );
  }, [
    location.coordinates,
    location.speed,
    location.heading,
    location.accuracy,
    location.isSharingPaused,
    turnByTurn.distanceRemaining,
    turnByTurn.durationRemaining,
    turnByTurn.etaString,
    squad,
    activeRoute,
    updateMyLocation
  ]);

  // Destination Search Selection (Normal Navigation Mode)
  const handleSelectPlace = async (place: Place, modeOverride?: VehicleMode) => {
    setSelectedDestination(place);
    const mode = modeOverride || selectedTransportMode;
    usedFallbackOriginRef.current = !location.coordinates;
    const origin: LatLng = location.coordinates || { lat: 17.385, lng: 78.4867 };
    setIsCalculatingRoutes(true);
    try {
      const calculatedRoutes = await routingProvider.calculateRoutes(
        origin,
        place.coordinates,
        mode
      );
      if (calculatedRoutes && calculatedRoutes.length > 0) {
        setAvailableRoutes(calculatedRoutes);
        setActiveRoute(calculatedRoutes[0]);
      } else {
        setAvailableRoutes([]);
        setActiveRoute(null);
      }
    } catch (err) {
      console.warn('Route calculation error:', err);
      setAvailableRoutes([]);
      setActiveRoute(null);
    } finally {
      setIsCalculatingRoutes(false);
    }
  };

  const handleChangeTransportMode = (mode: VehicleMode) => {
    setSelectedTransportMode(mode);
    if (selectedDestination) {
      handleSelectPlace(selectedDestination, mode);
    }
  };

  const handleOpenShortCreateSquad = () => {
    setShortHostName(user?.name || '');
    setShortGroupName(selectedDestination ? `${selectedDestination.name} Trip` : 'Squad Trip');
    setShortSquadError(null);
    setIsShortCreateSquadOpen(true);
  };

  const handleShortCreateSquadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shortHostName.trim()) {
      setShortSquadError('Enter host name');
      return;
    }
    if (!shortGroupName.trim()) {
      setShortSquadError('Enter squad name');
      return;
    }
    if (!selectedDestination || !activeRoute) {
      setShortSquadError('No route selected');
      return;
    }

    setIsSubmittingShortSquad(true);
    setShortSquadError(null);
    try {
      updateProfileName(shortHostName.trim());
      await createSquad(
        shortGroupName.trim(),
        selectedDestination.name,
        selectedDestination.coordinates,
        selectedTransportMode,
        activeRoute,
        shortHostName.trim()
      );
      setIsShortCreateSquadOpen(false);
      setSelectedDestination(null);
      setAvailableRoutes([]);
      setIsSquadPanelOpen(true);
    } catch (err: any) {
      console.error('Failed to create squad (Flow B):', err);
      setShortSquadError(err?.message || 'Could not create squad');
    } finally {
      setIsSubmittingShortSquad(false);
    }
  };

  const calculateMeetingPointPreviewRoute = async (targetCoords: LatLng) => {
    const origin: LatLng = location.coordinates || { lat: 17.385, lng: 78.4867 };
    try {
      const routes = await routingProvider.calculateRoutes(origin, targetCoords, squad?.vehicleMode || 'car');
      if (routes && routes.length > 0) {
        setPreviewMeetingRoute(routes[0]);
      }
    } catch (err) {
      console.warn('Failed to calculate preview route to meeting point:', err);
    }
  };

  // Start Navigation
  const handleStartNavigation = () => {
    if (!activeRoute) return;
    setIsNavigating(true);
    setIsSquadPanelOpen(false);
    if (squad && isHost) {
      updateSettings({ navigationStarted: true });
    }
  };

  // Exit Navigation
  const handleExitNavigation = () => {
    setIsNavigating(false);
    if (squad && isHost) {
      updateSettings({ navigationStarted: false });
    }
  };

  // Google Maps-Style Meeting Point Handlers
  const handleStartSelectingMeetingPoint = () => {
    setIsSelectingMeetingPoint(true);
    setSelectedMeetingCoords(null);
    setSelectedMeetingName('');
    setPreviewMeetingRoute(null);
    setIsSquadPanelOpen(false);
  };

  const handleCancelMeetingPoint = () => {
    setIsSelectingMeetingPoint(false);
    setSelectedMeetingCoords(null);
    setSelectedMeetingName('');
    setPreviewMeetingRoute(null);
    setIsSquadPanelOpen(true);
  };

  const handleConfirmMeetingPoint = async () => {
    if (!selectedMeetingCoords) return;
    const finalName = selectedMeetingName.trim() || 'Regroup Point';
    await proposeRegroup(finalName, selectedMeetingCoords);
    setIsSelectingMeetingPoint(false);
    setSelectedMeetingCoords(null);
    setSelectedMeetingName('');
    setPreviewMeetingRoute(null);
    setIsSquadPanelOpen(true);
  };

  const handleMapClick = async (coords: LatLng) => {
    if (isSettingMyLocation) {
      location.setManualLocation(coords);
      setIsSettingMyLocation(false);
      setMapCenterPoint(coords);
      // Recalculate active destination route from new real location if one is selected
      if (selectedDestination) {
        routingProvider
          .calculateRoutes(coords, selectedDestination.coordinates, selectedTransportMode)
          .then((routes) => {
            if (routes.length > 0) {
              setAvailableRoutes(routes);
              setActiveRoute(routes[0]);
            }
          })
          .catch(() => {});
      } else if (squad?.destinationCoordinates) {
        routingProvider
          .calculateRoutes(coords, squad.destinationCoordinates, squad.vehicleMode || 'car')
          .then((routes) => {
            if (routes.length > 0) setActiveRoute(routes[0]);
          })
          .catch(() => {});
      }
      return;
    }
    if (isSelectingMeetingPoint) {
      setSelectedMeetingCoords(coords);
      setSelectedMeetingName('Locating...');
      calculateMeetingPointPreviewRoute(coords);
      try {
        const address = await nominatimPlacesProvider.reverseGeocode(coords);
        const cleanName = address ? address.split(',').slice(0, 3).join(', ') : 'Meeting point';
        setSelectedMeetingName(cleanName);
      } catch {
        setSelectedMeetingName('Meeting point');
      }
    }
  };

  // Locate Member on Map
  const handleLocateMember = (member: SquadMember) => {
    setFocusedMemberId(member.userId);
  };

  // Convoy Simulator Mode (Allows full testing on desktop without driving)
  const toggleConvoySimulator = () => {
    if (isConvoyDemoActive) {
      // Stop simulation
      if (convoyIntervalRef.current) clearInterval(convoyIntervalRef.current);
      location.stopSimulation();
      setIsConvoyDemoActive(false);
    } else {
      if (!activeRoute) {
      alert('Search a destination or create a squad first');
        return;
      }
      setIsConvoyDemoActive(true);
      location.startSimulation(activeRoute.polyline, 65);

      // Also simulate 2 virtual squad companions along the route
      let stepOffset = 0;
      convoyIntervalRef.current = setInterval(() => {
        stepOffset++;
        const poly = activeRoute.polyline;
        const total = poly.length;

        const friend1Idx = Math.min(total - 1, Math.floor(stepOffset * 1.8));
        const friend2Idx = Math.min(total - 1, Math.max(0, Math.floor(stepOffset * 1.1) - 15)); // Falling behind friend

        if (squad && poly.length > 0) {
          // Update virtual friend 1 (Rahul - slightly ahead or on track)
          const rahulCoords = poly[friend1Idx] || poly[0];
          // Update virtual friend 2 (Arjun - trailing behind)
          const arjunCoords = poly[friend2Idx] || poly[0];

          squadDataService.updateMember(squad.squadId, {
            userId: 'virtual_rahul',
            name: 'Rahul (Convoy)',
            profileImage: 'https://api.dicebear.com/7.x/bottts/svg?seed=rahul',
            color: '#00F0FF',
            latitude: rahulCoords.lat,
            longitude: rahulCoords.lng,
            speed: 68,
            heading: 45,
            accuracy: 5,
            lastUpdated: Date.now(),
            eta: '5:42 PM',
            etaSeconds: 1800,
            distanceRemaining: Math.max(0, activeRoute.distance - friend1Idx * 80),
            status: 'active',
            online: true,
            vehicleMode: squad.vehicleMode
          });

          squadDataService.updateMember(squad.squadId, {
            userId: 'virtual_arjun',
            name: 'Arjun (Convoy)',
            profileImage: 'https://api.dicebear.com/7.x/bottts/svg?seed=arjun',
            color: '#FF3D71',
            latitude: arjunCoords.lat,
            longitude: arjunCoords.lng,
            speed: 42,
            heading: 45,
            accuracy: 8,
            lastUpdated: Date.now(),
            eta: '6:15 PM',
            etaSeconds: 3800,
            distanceRemaining: Math.max(0, activeRoute.distance - friend2Idx * 80),
            status: 'behind',
            online: true,
            vehicleMode: squad.vehicleMode
          });
        }
      }, 1000);
    }
  };

  // Transfer itinerary only when user explicitly clicked "Start This Trip"
  useEffect(() => {
    if (!pendingTrip) return;
    setSelectedTransportMode(pendingTrip.vehicleMode);
    setSelectedDestination({
      id: `itin-dest-${pendingTrip.itineraryId}`,
      name: pendingTrip.destinationName,
      category: 'attraction',
      coordinates: pendingTrip.destinationCoords,
      address: pendingTrip.destinationName
    });
    setActiveRoute(pendingTrip.route);
    setAvailableRoutes([pendingTrip.route]);
    setMapCenterPoint(pendingTrip.originCoords);
  }, [pendingTrip]);

  // Clean up simulator on unmount
  useEffect(() => {
    return () => {
      if (convoyIntervalRef.current) clearInterval(convoyIntervalRef.current);
    };
  }, []);

  const openSuggestions = suggestions.filter((s) => s.status === 'open');

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}>
      {/* Fullscreen Map */}
      <MapView
        userLocation={location.coordinates}
        userHeading={location.heading}
        userSpeed={location.speed}
        route={activeRoute}
        squadMembers={enrichedMembers}
        destination={
          squad?.destinationCoordinates ||
          (selectedDestination ? selectedDestination.coordinates : null)
        }
        destinationName={squad?.destination || selectedDestination?.name}
        regroupPoint={activeRegroupPoint}
        previewPoint={selectedMeetingCoords}
        previewPointName={selectedMeetingName}
        previewRoute={previewMeetingRoute}
        centerPoint={mapCenterPoint}
        focusedMemberId={focusedMemberId}
        currentUserId={user?.id || ''}
        onMemberClick={handleLocateMember}
        onMapClick={handleMapClick}
        isNavigating={isNavigating}
      />

      {/* Top Turn-by-Turn HUD (When Navigating) */}
      {isNavigating && (
        <TurnByTurnHUD
          currentStep={turnByTurn.currentStep}
          nextStep={turnByTurn.nextStep}
          distanceToNextStep={turnByTurn.distanceToNextStep}
          distanceRemaining={turnByTurn.distanceRemaining}
          durationRemaining={turnByTurn.durationRemaining}
          etaString={turnByTurn.etaString}
          currentSpeed={location.speed}
          isOffRoute={turnByTurn.isOffRoute}
          voiceMuted={turnByTurn.voiceMuted}
          onToggleVoice={turnByTurn.toggleVoiceMute}
          onExitNavigation={handleExitNavigation}
          squadMemberCount={squad ? members.length : undefined}
          isSquadOpen={isSquadPanelOpen}
          onToggleSquad={() => {
            setIsSquadPanelOpen((prev) => !prev);
          }}
          onToggleChat={squad ? () => setIsChatOpen((prev) => !prev) : undefined}
          isChatOpen={isChatOpen}
          hasUnreadMessages={messages.length > 0}
        />
      )}

      {/* Session Ended Alert Banner */}
      {sessionEndedNotice && (
        <div
          className="surface-card animate-slide-down"
          style={{
            position: 'absolute',
            top: '16px',
            left: '16px',
            right: '16px',
            maxWidth: '440px',
            margin: '0 auto',
            zIndex: 99,
            padding: '10px 14px',
            backgroundColor: 'var(--status-alert)',
            borderColor: 'var(--status-alert)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            boxShadow: 'var(--shadow-lg)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={16} strokeWidth={1.5} color="#ffffff" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '13px', fontWeight: 500 }}>{sessionEndedNotice}</span>
          </div>
          <button
            type="button"
            onClick={clearSessionEndedNotice}
            style={{
              background: 'rgba(255, 255, 255, 0.16)',
              borderRadius: 'var(--radius-xs)',
              color: '#ffffff',
              padding: '4px 10px',
              fontSize: '12px',
              fontWeight: 500
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* GPS Status & Set Pin Pill (shown when GPS is denied, missing, coarse IP fix, manual, or picking) */}
      {!isSelectingMeetingPoint &&
        (isSettingMyLocation ||
          location.permissionDenied ||
          !location.coordinates ||
          location.accuracy > 1500 ||
          location.isManualOverride) && (
          <div
            className="surface-card"
            style={{
              position: 'absolute',
              right: '12px',
              top: isNavigating ? '108px' : '112px',
              zIndex: 42,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 10px',
              backgroundColor: 'var(--bg-primary)',
              borderColor: isSettingMyLocation
                ? 'var(--border-active)'
                : location.permissionDenied
                ? 'rgba(229, 72, 77, 0.45)'
                : 'var(--border-medium)',
              fontSize: '12px',
              color: 'var(--text-secondary)',
              boxShadow: 'var(--shadow-md)'
            }}
          >
            <span>
              {isSettingMyLocation
                ? 'Tap map for your location'
                : location.isManualOverride
                ? 'Pin set manually'
                : location.permissionDenied
                ? 'GPS denied'
                : !location.coordinates
                ? 'Locating...'
                : `Approx ±${Math.round(location.accuracy / 1000)} km`}
            </span>

            {!isSettingMyLocation && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setIsSettingMyLocation(true)}
                style={{ height: '24px', padding: '0 8px', fontSize: '11px' }}
              >
                Set pin
              </button>
            )}

            {isSettingMyLocation && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setIsSettingMyLocation(false)}
                style={{ height: '24px', padding: '0 6px', fontSize: '11px' }}
              >
                Cancel
              </button>
            )}

            {location.isManualOverride && !isSettingMyLocation && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => location.clearManualLocation()}
                style={{ height: '24px', padding: '0 6px', fontSize: '11px', color: 'var(--accent-cyan)' }}
              >
                Use GPS
              </button>
            )}

            {!location.isManualOverride && !isSettingMyLocation && location.permissionDenied && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => location.startTracking()}
                style={{ height: '24px', padding: '0 6px', fontSize: '11px', color: 'var(--accent-cyan)' }}
              >
                Retry
              </button>
            )}
          </div>
        )}

      {/* Squad Drawer Toggle */}
      {!isSelectingMeetingPoint && (
        <button
          type="button"
          onClick={() => {
            if (squad) {
              setIsSquadPanelOpen((prev) => !prev);
            } else {
              setIsCreateSquadOpen(true);
            }
          }}
          className="surface-card"
          style={{
            position: 'absolute',
            left: '12px',
            top: isNavigating ? '108px' : '112px',
            zIndex: 40,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            height: '32px',
            padding: '0 10px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: isSquadPanelOpen && squad ? 'var(--bg-elevated)' : 'var(--bg-primary)',
            borderColor: isSquadPanelOpen && squad ? 'var(--border-strong)' : 'var(--border-medium)',
            boxShadow: 'var(--shadow-md)',
            color: 'var(--text-primary)',
            fontSize: '12px',
            fontWeight: 500,
            whiteSpace: 'nowrap'
          }}
          title="Squad"
          aria-label="Squad"
        >
          <Menu size={15} strokeWidth={1.5} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
          <span>Squad</span>
          {squad && (
            <span className="font-mono" style={{ color: 'var(--accent-cyan)', fontSize: '12px' }}>
              {members.length}
            </span>
          )}
        </button>
      )}

      {/* Top Search Bar & Header (When NOT Navigating and NOT selecting meeting point) */}
      {!isNavigating && !isSelectingMeetingPoint && (
        <div
          style={{
            position: 'absolute',
            top: '16px',
            left: '12px',
            right: '12px',
            zIndex: 'var(--z-controls)',
            maxWidth: '560px',
            margin: '0 auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            boxSizing: 'border-box'
          }}
        >
          {/* Top Bar with Home Button, Search, and Squad Indicator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
            <button
              className="btn-icon"
              onClick={onGoHome}
              title="Home"
              aria-label="Home"
              style={{ flexShrink: 0, width: '40px', height: '40px', backgroundColor: 'var(--bg-primary)' }}
            >
              <Home size={16} strokeWidth={1.5} />
            </button>

            <div style={{ flex: 1, minWidth: 0 }}>
              <PlaceSearchBox
                userLocation={location.coordinates}
                onSelectPlace={handleSelectPlace}
                onSuggestToSquad={squad ? (place) => suggestPlace(place) : undefined}
                isSquadActive={Boolean(squad)}
                placeholder={squad ? 'Search stops' : 'Search destination'}
              />
            </div>

            {squad && (
              <button
                className="btn-icon"
                onClick={() => setIsChatOpen(true)}
                title="Chat"
                aria-label="Chat"
                style={{
                  flexShrink: 0,
                  width: '40px',
                  height: '40px',
                  position: 'relative',
                  backgroundColor: 'var(--bg-primary)'
                }}
              >
                <MessageSquare size={16} strokeWidth={1.5} />
                {messages.length > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '8px',
                      right: '8px',
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--status-live)'
                    }}
                  />
                )}
              </button>
            )}

            {onOpenAccount && (
              <button
                type="button"
                className="btn-icon"
                onClick={onOpenAccount}
                title="Account"
                aria-label="Account"
                style={{
                  flexShrink: 0,
                  width: '40px',
                  height: '40px',
                  padding: '4px',
                  backgroundColor: 'var(--bg-primary)'
                }}
              >
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    borderRadius: '6px',
                    backgroundColor: 'var(--bg-elevated)',
                    overflow: 'hidden'
                  }}
                >
                  <img
                    src={user?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${user?.id || 'pilot'}`}
                    alt=""
                    style={{ width: '100%', height: '100%' }}
                  />
                </div>
              </button>
            )}
          </div>

          {/* Active Route Summary Bar if route selected */}
          {activeRoute && !squad && (
            <div
              className="surface-card animate-slide-down"
              style={{
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                backgroundColor: 'var(--bg-primary)',
                border: '1px solid var(--border-medium)',
                boxShadow: 'var(--shadow-lg)'
              }}
            >
              {/* Mode Selector */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
                  Mode
                </span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {[
                    { id: 'car' as VehicleMode, label: 'Car', icon: Car },
                    { id: 'motorcycle' as VehicleMode, label: 'Bike', icon: Bike },
                    { id: 'bicycle' as VehicleMode, label: 'Cycle', icon: Bike },
                    { id: 'walking' as VehicleMode, label: 'Walk', icon: Footprints }
                  ].map((mode) => {
                    const Icon = mode.icon;
                    const isSelected = selectedTransportMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => handleChangeTransportMode(mode.id)}
                        disabled={isCalculatingRoutes}
                        style={{
                          height: '28px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '0 10px',
                          borderRadius: 'var(--radius-xs)',
                          fontSize: '12px',
                          fontWeight: 500,
                          backgroundColor: isSelected ? 'var(--text-primary)' : 'var(--bg-elevated)',
                          color: isSelected ? 'var(--text-inverse)' : 'var(--text-secondary)',
                          border: `1px solid ${isSelected ? 'var(--text-primary)' : 'var(--border-subtle)'}`
                        }}
                      >
                        <Icon size={12} strokeWidth={1.5} />
                        <span>{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Routes */}
              {availableRoutes.length > 1 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '160px', overflowY: 'auto' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500, marginBottom: '4px' }}>
                    Routes
                  </div>
                  {availableRoutes.map((r, idx) => {
                    const isSelected = activeRoute?.id === r.id || activeRoute?.name === r.name;
                    return (
                      <div
                        key={r.id || idx}
                        onClick={() => setActiveRoute(r)}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 'var(--radius-sm)',
                          backgroundColor: isSelected ? 'var(--bg-elevated)' : 'transparent',
                          border: `1px solid ${isSelected ? 'var(--border-active)' : 'var(--border-subtle)'}`,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between'
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>
                            {r.name || `Route ${idx + 1}`}
                          </div>
                          <div className="font-mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                            {Math.round(r.distance / 1000)} km · {Math.round(r.duration / 60)} min
                          </div>
                        </div>
                        {isSelected && (
                          <span style={{ fontSize: '12px', color: 'var(--accent-cyan)', fontWeight: 500 }}>
                            Selected
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)' }}>
                    {activeRoute.name}
                  </div>
                  <div className="font-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    {Math.round(activeRoute.distance / 1000)} km · {Math.round(activeRoute.duration / 60)} min
                  </div>
                </div>
              )}

              {/* Actions */}
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'flex-end', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={handleOpenShortCreateSquad}
                  className="btn-secondary"
                  style={{ height: '36px', fontSize: '13px', padding: '0 12px' }}
                >
                  <Users size={15} strokeWidth={1.5} />
                  <span>Squad</span>
                </button>
                <button
                  type="button"
                  onClick={handleStartNavigation}
                  className="btn-primary"
                  style={{ height: '36px', fontSize: '13px', padding: '0 14px' }}
                >
                  <Navigation size={15} strokeWidth={1.5} />
                  <span>Start</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoute(null);
                    setSelectedDestination(null);
                    setAvailableRoutes([]);
                  }}
                  className="btn-ghost"
                  title="Clear"
                  aria-label="Clear"
                  style={{ width: '36px', height: '36px', padding: 0 }}
                >
                  <X size={16} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Alert Banners (Falling Behind, Arrival, Place Voting) */}
      <div
        style={{
          position: 'absolute',
          top: isNavigating ? '154px' : '158px',
          left: '16px',
          right: '16px',
          zIndex: 'var(--z-hud)',
          maxWidth: '520px',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          pointerEvents: 'none'
        }}
      >
        {/* Falling Behind Alert */}
        {fallingBehindAlert && (
          <div
            className="surface-card animate-slide-down"
            style={{
              padding: '10px 14px',
              backgroundColor: 'var(--status-alert)',
              borderColor: 'var(--status-alert)',
              color: '#ffffff',
              fontWeight: 500,
              fontSize: '13px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <AlertTriangle size={16} strokeWidth={1.5} color="#ffffff" />
            <span>{fallingBehindAlert}</span>
          </div>
        )}

        {/* Arrival Notification */}
        {arrivalNotification && (
          <div
            className="surface-card animate-slide-down"
            style={{
              padding: '10px 14px',
              backgroundColor: 'var(--status-live)',
              borderColor: 'var(--status-live)',
              color: '#0e1013',
              fontWeight: 500,
              fontSize: '13px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <span>{arrivalNotification}</span>
          </div>
        )}

        {/* Open Place Suggestions Voting */}
        {openSuggestions.map((sug) => (
          <PlaceVotingBanner
            key={sug.id}
            suggestion={sug}
            currentUserId={user?.id || ''}
            totalMembers={members.length}
            onVote={(id, vote) => votePlace(id, vote)}
          />
        ))}
      </div>

      {/* SQUAD CONVOY COLLAPSIBLE POPUP WINDOW (MOBILE BOTTOM SHEET & DESKTOP FLOATING DRAWER) */}
      {squad && isSquadPanelOpen && (
        <>
          {/* Mobile Backdrop */}
          {isMobile && (
            <div
              className="animate-fade-in"
              onClick={() => setIsSquadPanelOpen(false)}
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(0, 0, 0, 0.55)',
                backdropFilter: 'blur(3px)',
                WebkitBackdropFilter: 'blur(3px)',
                zIndex: 92
              }}
            />
          )}

          {/* Collapsible Popup / Drawer Panel */}
          <div
            className={`surface-card ${isMobile ? 'animate-slide-up' : 'animate-modal-in'}`}
            style={{
              position: isMobile ? 'fixed' : 'absolute',
              top: isMobile ? 'auto' : (isNavigating ? '116px' : '72px'),
              bottom: isMobile ? 'calc(64px + env(safe-area-inset-bottom, 0px))' : '24px',
              left: isMobile ? '8px' : '16px',
              right: isMobile ? '8px' : 'auto',
              width: isMobile ? 'auto' : '360px',
              maxWidth: isMobile ? 'none' : 'calc(100vw - 32px)',
              maxHeight: isMobile ? 'calc(84vh - 64px)' : 'none',
              zIndex: isMobile ? 93 : 50,
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              borderRadius: 'var(--radius-lg)',
              boxShadow: 'var(--shadow-lg)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}
          >
            <SquadPanel
              squad={squad}
              members={enrichedMembers}
              squadProgress={squadProgress}
              currentUserId={user?.id || ''}
              isHost={isHost}
              isSharingPaused={location.isSharingPaused}
              onToggleSharing={location.togglePauseSharing}
              onLocateMember={handleLocateMember}
              onProposeRegroup={handleStartSelectingMeetingPoint}
              onOpenSettings={() => setIsHostSettingsOpen(true)}
              onOpenChat={() => setIsChatOpen(true)}
              hasUnreadMessages={messages.length > 0}
              onClose={() => setIsSquadPanelOpen(false)}
              onStartNavigation={handleStartNavigation}
              canStartNavigation={Boolean(!isNavigating && activeRoute)}
            />
          </div>
        </>
      )}

      {/* "LET'S MEET HERE" (GOOGLE MAPS STYLE SELECTION OVERLAYS) */}
      {isSelectingMeetingPoint && (
        <>
          {/* Top Instruction & Place Search Banner */}
          <div
            className="surface-card animate-slide-down"
            style={{
              position: 'absolute',
              top: '16px',
              left: '12px',
              right: '12px',
              maxWidth: '520px',
              margin: '0 auto',
              zIndex: 'var(--z-modal)',
              padding: '12px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              backgroundColor: 'var(--bg-primary)',
              border: '1px solid var(--border-medium)',
              boxShadow: 'var(--shadow-lg)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MapPin size={16} strokeWidth={1.5} color="var(--status-warning)" />
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)' }}>
                    Meeting point
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Search or tap map
                  </div>
                </div>
              </div>
              <button
                className="btn-secondary"
                onClick={handleCancelMeetingPoint}
                style={{ height: '32px', padding: '0 12px', fontSize: '12px', flexShrink: 0 }}
              >
                Cancel
              </button>
            </div>

            <div style={{ width: '100%' }}>
              <PlaceSearchBox
                userLocation={location.coordinates}
                onSelectPlace={(place) => {
                  setSelectedMeetingCoords(place.coordinates);
                  setSelectedMeetingName(place.name || place.address || 'Meeting point');
                  setMapCenterPoint(place.coordinates);
                  calculateMeetingPointPreviewRoute(place.coordinates);
                }}
                placeholder="Search place"
                showCategories={true}
                isSquadActive={false}
              />
            </div>
          </div>

          {/* Bottom Confirmation Card */}
          {selectedMeetingCoords && (
            <div
              className="surface-card animate-slide-up"
              style={{
                position: 'absolute',
                bottom: '24px',
                left: '12px',
                right: '12px',
                maxWidth: '420px',
                margin: '0 auto',
                zIndex: 'var(--z-modal)',
                padding: '16px',
                backgroundColor: 'var(--bg-primary)',
                border: '1px solid var(--border-medium)',
                boxShadow: 'var(--shadow-lg)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <MapPin size={18} strokeWidth={1.5} color="var(--status-warning)" style={{ marginTop: '2px', flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                    {selectedMeetingName || 'Meeting point'}
                  </div>
                  <div className="font-mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {selectedMeetingCoords.lat.toFixed(5)}, {selectedMeetingCoords.lng.toFixed(5)}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  className="btn-secondary"
                  onClick={handleCancelMeetingPoint}
                  style={{ flex: 1, height: '36px', fontSize: '13px', padding: '0 10px' }}
                >
                  Cancel
                </button>
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setSelectedMeetingCoords(null);
                    setSelectedMeetingName('');
                    setPreviewMeetingRoute(null);
                  }}
                  style={{ flex: 1, height: '36px', fontSize: '13px', padding: '0 10px' }}
                >
                  Reset
                </button>
                <button
                  className="btn-primary"
                  onClick={handleConfirmMeetingPoint}
                  style={{ flex: 1.5, height: '36px', fontSize: '13px', padding: '0 12px' }}
                >
                  Confirm
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Centered Compact Start Navigation Button */}
      {!isNavigating && activeRoute && (
        <div
          style={{
            position: isMobile ? 'fixed' : 'absolute',
            bottom: isMobile
              ? 'calc(68px + env(safe-area-inset-bottom, 0px))'
              : '24px',
            left: isMobile ? '16px' : 'auto',
            right: isMobile ? '16px' : '24px',
            maxWidth: isMobile ? '400px' : 'none',
            margin: isMobile ? '0 auto' : '0',
            zIndex: 85,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            pointerEvents: 'none'
          }}
        >
          <button
            onClick={handleStartNavigation}
            className="btn-primary"
            style={{
              pointerEvents: 'auto',
              width: isMobile ? '100%' : 'auto',
              height: '40px',
              padding: '0 20px',
              fontSize: '14px',
              borderRadius: 'var(--radius-sm)',
              fontWeight: 500,
              boxShadow: 'var(--shadow-lg)'
            }}
          >
            <Navigation size={15} strokeWidth={1.5} />
            <span>Start</span>
          </button>
        </div>
      )}

      {/* Optional Trip Stops Strip — shown ONLY when launched from Itinerary "Start This Trip" */}
      {pendingTrip && pendingTrip.stops.length > 0 && !isNavigating && (
        <div
          className="surface-card animate-slide-down"
          style={{
            position: 'absolute',
            bottom: '84px',
            left: '16px',
            maxWidth: '340px',
            zIndex: 84,
            padding: '10px 12px',
            backgroundColor: 'var(--bg-primary)',
            borderColor: 'var(--border-medium)',
            boxShadow: 'var(--shadow-lg)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)' }}>
              {pendingTrip.title} · {pendingTrip.stops.length} stops
            </span>
            {onClearPendingTrip && (
              <button
                type="button"
                className="btn-ghost"
                onClick={onClearPendingTrip}
                style={{ width: '24px', height: '24px', padding: 0 }}
                aria-label="Dismiss trip stops"
              >
                <X size={13} strokeWidth={1.5} />
              </button>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '110px', overflowY: 'auto' }}>
            {pendingTrip.stops.map((s, idx) => (
              <div key={`${s.name}-${idx}`} style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {idx + 1}. {s.name}
                </span>
                {s.arrivalTime && <span className="font-mono" style={{ color: 'var(--text-muted)', flexShrink: 0 }}>{s.arrivalTime}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Convoy Simulator Toggle (Desktop testing only) */}
      {!isMobile && (
        <div
          style={{
            position: 'absolute',
            bottom: activeRoute && !isNavigating ? '72px' : '24px',
            right: '16px',
            zIndex: 85,
            pointerEvents: 'auto'
          }}
        >
          <button
            onClick={toggleConvoySimulator}
            className="btn-secondary"
            title="Demo convoy"
            style={{
              height: '32px',
              fontSize: '12px',
              padding: '0 12px',
              backgroundColor: isConvoyDemoActive ? 'var(--accent-primary-dim)' : 'var(--bg-primary)',
              borderColor: isConvoyDemoActive ? 'var(--border-active)' : 'var(--border-medium)',
              color: isConvoyDemoActive ? 'var(--accent-cyan)' : 'var(--text-secondary)',
              boxShadow: 'var(--shadow-md)'
            }}
          >
            {isConvoyDemoActive ? <Pause size={13} strokeWidth={1.5} /> : <Play size={13} strokeWidth={1.5} />}
            <span>{isConvoyDemoActive ? 'Stop demo' : 'Demo'}</span>
          </button>
        </div>
      )}

      {/* CREATE SQUAD WIZARD MODAL (FLOW A: HOME PAGE FULL 5-STEP WIZARD) */}
      <CreateSquadWizard
        isOpen={isCreateSquadOpen}
        onClose={() => setIsCreateSquadOpen(false)}
        userLocation={location.coordinates}
        onCreateSquad={createSquad}
        onStartNavigation={handleStartNavigation}
      />

      {/* Flow B — Short Create Squad Modal */}
      {isShortCreateSquadOpen && selectedDestination && activeRoute && (
        <div className="modal-overlay" onClick={() => setIsShortCreateSquadOpen(false)}>
          <div
            className="surface-card animate-modal-in"
            style={{
              width: '100%',
              maxWidth: '380px',
              padding: '24px',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              boxShadow: 'var(--shadow-lg)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
              <div style={{ minWidth: 0 }}>
                <h3 style={{ fontSize: '18px', fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>New squad</h3>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedDestination.name} · {Math.round(activeRoute.distance / 1000)} km
                </p>
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setIsShortCreateSquadOpen(false)}
                style={{ width: '32px', height: '32px', padding: 0 }}
                aria-label="Close"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleShortCreateSquadSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  Host name
                </label>
                <input
                  type="text"
                  className="input-base"
                  value={shortHostName}
                  onChange={(e) => {
                    setShortHostName(e.target.value);
                    if (shortSquadError) setShortSquadError(null);
                  }}
                  placeholder="Your name"
                  autoFocus
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  Squad name
                </label>
                <input
                  type="text"
                  className="input-base"
                  value={shortGroupName}
                  onChange={(e) => {
                    setShortGroupName(e.target.value);
                    if (shortSquadError) setShortSquadError(null);
                  }}
                  placeholder="Weekend run"
                />
              </div>

              {shortSquadError && (
                <div style={{ fontSize: '12px', color: 'var(--status-alert)' }}>
                  {shortSquadError}
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={() => setIsShortCreateSquadOpen(false)}
                  className="btn-secondary"
                  style={{ flex: 1, height: '40px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingShortSquad}
                  className="btn-primary"
                  style={{ flex: 1.5, height: '40px' }}
                >
                  {isSubmittingShortSquad ? 'Creating' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SQUAD CHAT DRAWER */}
      <SquadChatDrawer
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        messages={messages}
        currentUserId={user?.id || ''}
        onSendMessage={sendChat}
      />

      {/* REGROUP ("LET'S MEET HERE") MODAL */}
      <RegroupModal
        isOpen={isRegroupOpen}
        onClose={() => setIsRegroupOpen(false)}
        activeRegroupPoint={activeRegroupPoint}
        totalMembers={members.length}
        currentUserId={user?.id || ''}
        userLocation={location.coordinates}
        onPropose={proposeRegroup}
        onVote={voteRegroup}
      />

      {/* HOST SETTINGS MODAL */}
      {squad && (
        <HostSettingsModal
          isOpen={isHostSettingsOpen}
          onClose={() => setIsHostSettingsOpen(false)}
          squad={squad}
          members={members}
          currentUserId={user?.id || ''}
          onRenameSquad={renameSquad}
          onRemoveMember={removeMember}
          onEndSquad={async () => {
            await endSquad();
            setIsHostSettingsOpen(false);
            setIsSquadPanelOpen(false);
            setActiveRoute(null);
            setIsNavigating(false);
            setSelectedDestination(null);
          }}
        />
      )}
    </div>
  );
};

const AppContent: React.FC = () => {
  const [currentView, setCurrentView] = useState<AppView>('home');
  const [targetSquadId, setTargetSquadId] = useState<string | null>(null);
  const [targetItineraryCode, setTargetItineraryCode] = useState<string | null>(null);
  const [pendingTrip, setPendingTrip] = useState<NavigationTripHandoff | null>(null);
  const [openCreateOnCockpit, setOpenCreateOnCockpit] = useState(false);
  const [autoStartNavOnCockpit, setAutoStartNavOnCockpit] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [openSquadPanelTrigger, setOpenSquadPanelTrigger] = useState(0);

  const { squad } = useSquad();

  // Check URL on load for invite links (?join=SQ-1234) or shared itineraries (?itinerary=IT-1234)
  useEffect(() => {
    const sharedItinerary = parseItineraryShareCode(window.location.href);
    if (sharedItinerary) {
      setTargetItineraryCode(sharedItinerary);
      setCurrentView('itinerary');
      return;
    }
    const detected = parseSquadId(window.location.href);
    if (detected) {
      setTargetSquadId(detected);
      setCurrentView('join');
    }
  }, []);

  const handleOpenMap = () => {
    setOpenCreateOnCockpit(false);
    setAutoStartNavOnCockpit(false);
    setCurrentView('map');
  };

  const handleOpenItinerary = () => {
    setCurrentView('itinerary');
  };

  const handleStartItineraryTrip = (handoff: NavigationTripHandoff) => {
    setPendingTrip(handoff);
    setOpenCreateOnCockpit(false);
    setAutoStartNavOnCockpit(false);
    setCurrentView('map');
  };

  const handleCreateSquad = () => {
    setOpenCreateOnCockpit(true);
    setAutoStartNavOnCockpit(false);
    setCurrentView('map');
  };

  const handleJoinSquadId = (id: string) => {
    setTargetSquadId(id);
    setCurrentView('join');
  };

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
      {/* Persistent Global Header on Home, Join & Itinerary pages */}
      {currentView !== 'map' && (
        <GlobalHeader
          currentView={currentView}
          onNavigate={(view) => {
            if (view === 'map') handleOpenMap();
            else if (view === 'itinerary') handleOpenItinerary();
            else setCurrentView('home');
          }}
          onOpenAccount={() => setIsAccountModalOpen(true)}
        />
      )}

      {/* Main Content Area */}
      <main style={{ flex: 1, minHeight: 0, position: 'relative', display: 'flex', flexDirection: 'column' }}>
        {currentView === 'home' && (
          <HomePage
            onOpenMap={handleOpenMap}
            onOpenItinerary={handleOpenItinerary}
            onStartNavigating={handleOpenMap}
            onCreateSquad={handleCreateSquad}
            onJoinSquad={handleJoinSquadId}
            onOpenAccount={() => setIsAccountModalOpen(true)}
          />
        )}

        {currentView === 'itinerary' && (
          <ItineraryPage
            onStartTrip={handleStartItineraryTrip}
            initialShareCode={targetItineraryCode}
          />
        )}

        {currentView === 'join' && targetSquadId && (
          <JoinSquadPage
            squadId={targetSquadId}
            onJoinSuccess={() => {
              setAutoStartNavOnCockpit(false);
              setCurrentView('map');
            }}
            onCancel={() => {
              setCurrentView('home');
            }}
            onRequestLocation={async () => {
              if ('geolocation' in navigator) {
                return new Promise((resolve) => {
                  navigator.geolocation.getCurrentPosition(
                    () => resolve(true),
                    () => resolve(false)
                  );
                });
              }
              return false;
            }}
          />
        )}

        {currentView === 'map' && (
          <NavigationCockpit
            onGoHome={() => setCurrentView('home')}
            openCreateSquadOnMount={openCreateOnCockpit}
            autoStartNavigationOnMount={autoStartNavOnCockpit}
            onOpenAccount={() => setIsAccountModalOpen(true)}
            openSquadPanelTrigger={openSquadPanelTrigger}
            pendingTrip={pendingTrip}
            onClearPendingTrip={() => setPendingTrip(null)}
          />
        )}
      </main>

      {/* Touch-Friendly Bottom Navigation for Mobile */}
      <MobileBottomNav
        currentView={currentView}
        onNavigate={(view) => {
          if (view === 'map') handleOpenMap();
          else if (view === 'itinerary') handleOpenItinerary();
          else setCurrentView('home');
        }}
        onOpenAccount={() => setIsAccountModalOpen(true)}
        onOpenSquadAction={() => {
          if (squad) {
            handleOpenMap();
            setOpenSquadPanelTrigger((prev) => prev + 1);
          } else {
            handleCreateSquad();
          }
        }}
      />

      {/* User Account / Profile Modal */}
      <UserAccountModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
      />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <SquadProvider userCoords={null}>
        <AppContent />
      </SquadProvider>
    </AuthProvider>
  );
}
