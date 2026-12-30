import React, { useState } from 'react';
import { DiscoveredPlace } from '../../types/itinerary';
import { getDetourTierLabel } from '../../services/itinerary/itineraryRoutingService';
import { Check, Clock, ExternalLink, Info, MapPin, Plus, ShieldCheck } from 'lucide-react';

interface ItineraryPlaceCardProps {
  place: DiscoveredPlace;
  isAdded: boolean;
  onAdd: (place: DiscoveredPlace) => void;
  onFocus: (place: DiscoveredPlace) => void;
  onLoadDetails?: (place: DiscoveredPlace) => Promise<void>;
}

const TIER_STYLE: Record<string, { color: string; bg: string }> = {
  quick_stop: { color: '#4cc38a', bg: 'rgba(76, 195, 138, 0.14)' },
  worth_detour: { color: '#60a5fa', bg: 'rgba(96, 165, 250, 0.14)' },
  major_detour: { color: '#e5a93b', bg: 'rgba(229, 169, 59, 0.14)' },
  optional: { color: '#a1a7b3', bg: 'rgba(161, 167, 179, 0.12)' }
};

export const ItineraryPlaceCard: React.FC<ItineraryPlaceCardProps> = ({
  place,
  isAdded,
  onAdd,
  onFocus,
  onLoadDetails
}) => {
  const [loadingInfo, setLoadingInfo] = useState(false);
  const tier = TIER_STYLE[place.detourTier] || TIER_STYLE.optional;

  const handleLoadDetails = async () => {
    if (!onLoadDetails || loadingInfo) return;
    setLoadingInfo(true);
    try {
      await onLoadDetails(place);
    } finally {
      setLoadingInfo(false);
    }
  };

  return (
    <div
      className="surface-card"
      style={{
        padding: '12px',
        backgroundColor: 'var(--bg-primary)',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px'
      }}
    >
      {place.imageUrl && (
        <img
          src={place.imageUrl}
          alt={place.name}
          style={{ width: '100%', height: '120px', objectFit: 'cover', borderRadius: 'var(--radius-xs)' }}
          loading="lazy"
        />
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{place.subCategory}</span>
            {place.isHiddenGem && (
              <span className="badge" style={{ fontSize: '10px', backgroundColor: 'rgba(168, 85, 247, 0.16)', color: '#c084fc' }}>
                Hidden gem
              </span>
            )}
            <span
              className="badge"
              style={{ fontSize: '10px', backgroundColor: tier.bg, color: tier.color }}
            >
              {getDetourTierLabel(place.detourTier)}
            </span>
          </div>

          <div
            style={{
              fontSize: '14px',
              fontWeight: 500,
              color: 'var(--text-primary)',
              marginTop: '4px',
              cursor: 'pointer'
            }}
            onClick={() => onFocus(place)}
          >
            {place.name}
          </div>

          {place.address && (
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {place.address}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onAdd(place)}
          disabled={isAdded}
          className={isAdded ? 'btn-secondary' : 'btn-cyan'}
          style={{ height: '30px', padding: '0 10px', fontSize: '12px', flexShrink: 0 }}
        >
          {isAdded ? <Check size={13} strokeWidth={1.5} color="var(--status-live)" /> : <Plus size={13} strokeWidth={1.5} />}
          <span>{isAdded ? 'Added' : 'Add'}</span>
        </button>
      </div>

      {place.description && (
        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.45, margin: 0 }}>
          {place.description}
        </p>
      )}

      {/* Real metrics row */}
      <div className="font-mono" style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '11px', color: 'var(--text-secondary)' }}>
        <span>Route +{place.detourKm} km</span>
        <span>+{place.detourMins} min{place.detourMeasuredByRouting ? '' : ' est.'}</span>
        <span>Off route {place.distanceFromRouteKm} km</span>
        {place.suggestedDurationMins > 0 && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
            <Clock size={11} strokeWidth={1.5} /> {place.suggestedDurationMins} min visit
          </span>
        )}
      </div>

      {/* Extra real OSM metadata if present */}
      {(place.openingHours || place.entryFee || place.bestTimeNote || place.cuisine) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '11px', color: 'var(--text-muted)' }}>
          {place.openingHours && <span>Hours: {place.openingHours}</span>}
          {place.entryFee && <span>Fee: {place.entryFee}</span>}
          {place.cuisine && <span>Cuisine: {place.cuisine}</span>}
          {place.bestTimeNote && !place.openingHours && <span>{place.bestTimeNote}</span>}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--border-subtle)', fontSize: '11px' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: place.verified ? 'var(--status-live)' : 'var(--status-warning)' }}>
          <ShieldCheck size={12} strokeWidth={1.5} />
          {place.verified ? 'Verified OSM' : 'Community (unverified)'}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onFocus(place)}
            style={{ padding: '2px 6px', fontSize: '11px', gap: '4px' }}
          >
            <MapPin size={11} strokeWidth={1.5} /> Map
          </button>
          {place.wikipedia && !place.description && onLoadDetails && (
            <button
              type="button"
              className="btn-ghost"
              onClick={handleLoadDetails}
              disabled={loadingInfo}
              style={{ padding: '2px 6px', fontSize: '11px', gap: '4px', color: 'var(--accent-cyan)' }}
            >
              <Info size={11} strokeWidth={1.5} /> {loadingInfo ? 'Loading' : 'Info'}
            </button>
          )}
          {place.website && (
            <a
              href={place.website}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '3px', textDecoration: 'none' }}
            >
              Site <ExternalLink size={11} strokeWidth={1.5} />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
