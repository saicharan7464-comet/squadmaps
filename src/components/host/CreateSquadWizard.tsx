import React, { useState, useEffect, useRef } from 'react';
import { LatLng, Route, VehicleMode } from '../../types/navigation';
import { Place } from '../../types/places';
import { PlaceSearchBox } from '../places/PlaceSearchBox';
import { routingProvider } from '../../services/routing';
import { formatDistance, formatDuration } from '../../utils/format';
import { QRCodeSVG } from 'qrcode.react';
import { getInviteUrl } from '../../utils/inviteUrl';
import {
  Car,
  Bike,
  Footprints,
  Bus,
  Share2,
  Copy,
  Check,
  ArrowRight,
  ArrowLeft,
  X,
  Navigation,
  MapPin
} from 'lucide-react';
import { useAuth } from '../../features/auth/AuthContext';

interface CreateSquadWizardProps {
  isOpen: boolean;
  onClose: () => void;
  userLocation: LatLng | null;
  onCreateSquad: (
    squadName: string,
    destination: string,
    destinationCoordinates: LatLng,
    vehicleMode: VehicleMode,
    selectedRoute: Route,
    hostName?: string
  ) => Promise<string>;
  onStartNavigation?: () => void;
}

const VEHICLE_MODES: { id: VehicleMode; label: string; icon: any }[] = [
  { id: 'car', label: 'Car', icon: Car },
  { id: 'motorcycle', label: 'Bike', icon: Bike },
  { id: 'bicycle', label: 'Cycle', icon: Bike },
  { id: 'walking', label: 'Walk', icon: Footprints },
  { id: 'transit', label: 'Transit', icon: Bus }
];

const STEP_TITLES: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'New squad',
  2: 'Vehicle',
  3: 'Routing',
  4: 'Route',
  5: 'Invite'
};

export const CreateSquadWizard: React.FC<CreateSquadWizardProps> = ({
  isOpen,
  onClose,
  userLocation,
  onCreateSquad,
  onStartNavigation
}) => {
  const { user } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [squadName, setSquadName] = useState('');
  const [hostName, setHostName] = useState(user?.name || '');
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null);
  const [vehicleMode, setVehicleMode] = useState<VehicleMode>('car');
  const [routes, setRoutes] = useState<Route[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [, setIsLoadingRoutes] = useState(false);
  const [createdSquadId, setCreatedSquadId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const prevIsOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      setStep(1);
      setSelectedPlace(null);
      setCreatedSquadId(null);
      setSquadName('');
      setIsSubmitting(false);
      setSubmitError(null);
      if (user?.name) {
        setHostName(user.name);
      }
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (user?.name && !hostName && step === 1) {
      setHostName(user.name);
    }
  }, [user?.name, hostName, step]);

  if (!isOpen) return null;

  const handleSelectPlace = async (place: Place) => {
    setSelectedPlace(place);
    if (!squadName.trim()) {
      setSquadName(place.name);
    }
  };

  const handleVehicleSelect = async (mode: VehicleMode) => {
    setVehicleMode(mode);
    if (!selectedPlace) return;

    setStep(3);
    setIsLoadingRoutes(true);

    const origin: LatLng = userLocation || { lat: 17.385, lng: 78.4867 };
    const buildFallback = (): Route => {
      const dist = Math.round(
        Math.hypot(selectedPlace.coordinates.lat - origin.lat, selectedPlace.coordinates.lng - origin.lng) * 111000
      );
      return {
        id: `route-fallback-${Date.now()}`,
        name: `Direct to ${selectedPlace.name}`,
        distance: dist,
        duration: Math.round(dist / 11),
        summary: 'Direct',
        polyline: [origin, selectedPlace.coordinates],
        steps: [],
        bounds: {
          north: Math.max(origin.lat, selectedPlace.coordinates.lat),
          south: Math.min(origin.lat, selectedPlace.coordinates.lat),
          east: Math.max(origin.lng, selectedPlace.coordinates.lng),
          west: Math.min(origin.lng, selectedPlace.coordinates.lng)
        }
      };
    };

    try {
      let calculatedRoutes = await routingProvider.calculateRoutes(origin, selectedPlace.coordinates, mode);
      if (!calculatedRoutes || calculatedRoutes.length === 0) {
        calculatedRoutes = [buildFallback()];
      }
      setRoutes(calculatedRoutes);
      setSelectedRouteIndex(0);
    } catch {
      setRoutes([buildFallback()]);
      setSelectedRouteIndex(0);
    } finally {
      setIsLoadingRoutes(false);
      setStep(4);
    }
  };

  const handleFinalizeSquad = async () => {
    if (!selectedPlace || routes.length === 0 || isSubmitting) return;
    const chosenRoute = routes[selectedRouteIndex] || routes[0];
    const finalName = squadName.trim() || selectedPlace.name;
    const finalHostName = hostName.trim() || user?.name || 'Host';

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const squadId = await onCreateSquad(
        finalName,
        selectedPlace.name,
        selectedPlace.coordinates,
        vehicleMode,
        chosenRoute,
        finalHostName
      );
      setCreatedSquadId(squadId);
      setStep(5);
    } catch (err: any) {
      setSubmitError(err?.message || 'Could not create squad');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inviteUrl = createdSquadId ? getInviteUrl(createdSquadId) : '';

  const handleCopy = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsApp = () => {
    const text = encodeURIComponent(`Join ${squadName || selectedPlace?.name} on SquadMaps: ${inviteUrl}`);
    window.open(`https://wa.me/?text=${text}`, '_blank');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="surface-card animate-modal-in"
        style={{
          width: '100%',
          maxWidth: '460px',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '24px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-medium)',
          boxShadow: 'var(--shadow-lg)'
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wizard-title"
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
              <span className="font-mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {step}/5
              </span>
              <div style={{ display: 'flex', gap: '4px' }}>
                {[1, 2, 3, 4, 5].map((s) => (
                  <div
                    key={s}
                    style={{
                      width: '16px',
                      height: '2px',
                      borderRadius: '1px',
                      backgroundColor: s <= step ? 'var(--accent-primary)' : 'var(--border-medium)'
                    }}
                  />
                ))}
              </div>
            </div>
            <h2 id="wizard-title" style={{ fontSize: '20px', fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>
              {STEP_TITLES[step]}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost"
            aria-label="Close"
            style={{ width: '32px', height: '32px', padding: 0 }}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {/* Step 1: Details & Destination */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label htmlFor="wizard-host-name" style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                Host name
              </label>
              <input
                id="wizard-host-name"
                type="text"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                placeholder="Your name"
                className="input-base"
                autoComplete="nickname"
              />
            </div>

            <div>
              <label htmlFor="wizard-squad-name" style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                Squad name
              </label>
              <input
                id="wizard-squad-name"
                type="text"
                value={squadName}
                onChange={(e) => setSquadName(e.target.value)}
                placeholder="Weekend run"
                className="input-base"
              />
            </div>

            <div>
              <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                Destination
              </label>

              {!selectedPlace ? (
                <PlaceSearchBox
                  userLocation={userLocation}
                  onSelectPlace={handleSelectPlace}
                  placeholder="Search destination"
                  showCategories={false}
                />
              ) : (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    border: '1px solid var(--border-active)',
                    backgroundColor: 'var(--bg-primary)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                    <MapPin size={15} strokeWidth={1.5} color="var(--accent-cyan)" style={{ flexShrink: 0 }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {selectedPlace.name}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {selectedPlace.address}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPlace(null)}
                    className="btn-secondary"
                    style={{ height: '28px', fontSize: '12px', padding: '0 10px', flexShrink: 0 }}
                  >
                    Change
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!selectedPlace || !hostName.trim()}
              onClick={() => setStep(2)}
              className="btn-primary"
              style={{ width: '100%', height: '40px', marginTop: '4px' }}
            >
              <span>Next</span>
              <ArrowRight size={15} strokeWidth={1.5} />
            </button>
          </div>
        )}

        {/* Step 2: Vehicle */}
        {step === 2 && selectedPlace && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-secondary)' }}>
              <MapPin size={14} strokeWidth={1.5} color="var(--text-muted)" />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selectedPlace.name}</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {VEHICLE_MODES.map((mode) => {
                const Icon = mode.icon;
                const isSelected = vehicleMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => handleVehicleSelect(mode.id)}
                    style={{
                      height: '44px',
                      padding: '0 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderRadius: 'var(--radius-sm)',
                      border: `1px solid ${isSelected ? 'var(--border-active)' : 'var(--border-subtle)'}`,
                      backgroundColor: isSelected ? 'var(--bg-elevated)' : 'var(--bg-primary)',
                      color: 'var(--text-primary)',
                      fontWeight: 500,
                      fontSize: '14px'
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Icon size={16} strokeWidth={1.5} color={isSelected ? 'var(--accent-cyan)' : 'var(--text-secondary)'} />
                      {mode.label}
                    </span>
                    <ArrowRight size={15} strokeWidth={1.5} color="var(--text-muted)" />
                  </button>
                );
              })}
            </div>

            <button type="button" onClick={() => setStep(1)} className="btn-secondary" style={{ width: '100%', height: '38px' }}>
              <ArrowLeft size={15} strokeWidth={1.5} />
              <span>Back</span>
            </button>
          </div>
        )}

        {/* Step 3: Loading */}
        {step === 3 && (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <div
              className="animate-spin"
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                border: '2px solid var(--border-medium)',
                borderTopColor: 'var(--text-primary)',
                margin: '0 auto 12px'
              }}
            />
            <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Finding routes</span>
          </div>
        )}

        {/* Step 4: Route Selection */}
        {step === 4 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {squadName.trim() || selectedPlace?.name}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {hostName.trim() || user?.name || 'Host'} · {selectedPlace?.name}
                </div>
              </div>
              <button type="button" onClick={() => setStep(1)} className="btn-ghost" style={{ fontSize: '12px', padding: '4px 8px' }}>
                Edit
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {routes.map((route, idx) => {
                const isSelected = selectedRouteIndex === idx;
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => setSelectedRouteIndex(idx)}
                    style={{
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderRadius: 'var(--radius-sm)',
                      border: `1px solid ${isSelected ? 'var(--border-active)' : 'var(--border-subtle)'}`,
                      backgroundColor: isSelected ? 'var(--bg-elevated)' : 'var(--bg-primary)',
                      textAlign: 'left'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 500, fontSize: '14px', color: 'var(--text-primary)' }}>{route.name}</div>
                      <div className="font-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {formatDuration(route.duration)} · {formatDistance(route.distance)}
                      </div>
                    </div>
                    {isSelected && <Check size={16} strokeWidth={1.5} color="var(--accent-cyan)" />}
                  </button>
                );
              })}
            </div>

            {submitError && (
              <div style={{ fontSize: '12px', color: 'var(--status-alert)' }}>{submitError}</div>
            )}

            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" disabled={isSubmitting} onClick={() => setStep(2)} className="btn-secondary" style={{ flex: 1, height: '40px' }}>
                <ArrowLeft size={15} strokeWidth={1.5} />
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={isSubmitting || routes.length === 0}
                onClick={handleFinalizeSquad}
                className="btn-primary"
                style={{ flex: 1.5, height: '40px' }}
              >
                {isSubmitting ? 'Creating' : 'Create'}
              </button>
            </div>
          </div>
        )}

        {/* Step 5: Invite */}
        {step === 5 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', textAlign: 'center' }}>
            <div className="font-mono" style={{ fontSize: '16px', fontWeight: 500, color: 'var(--text-primary)' }}>
              {createdSquadId}
            </div>

            <div style={{ background: '#ffffff', padding: '12px', borderRadius: 'var(--radius-sm)' }}>
              <QRCodeSVG value={inviteUrl} size={152} level="M" />
            </div>

            <div
              className="font-mono"
              style={{
                width: '100%',
                padding: '10px 12px',
                fontSize: '11px',
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                wordBreak: 'break-all'
              }}
            >
              {inviteUrl}
            </div>

            <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
              <button type="button" onClick={handleCopy} className="btn-secondary" style={{ flex: 1, height: '38px' }}>
                {copied ? <Check size={15} strokeWidth={1.5} color="var(--status-live)" /> : <Copy size={15} strokeWidth={1.5} />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button type="button" onClick={handleWhatsApp} className="btn-secondary" style={{ flex: 1, height: '38px' }}>
                <Share2 size={15} strokeWidth={1.5} />
                <span>Share</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onStartNavigation?.();
              }}
              className="btn-primary"
              style={{ width: '100%', height: '40px' }}
            >
              <Navigation size={15} strokeWidth={1.5} />
              <span>Start</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
