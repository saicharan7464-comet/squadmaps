import React, { useEffect, useRef, useState } from 'react';
import { LatLng, Route } from '../../types/navigation';
import { SquadMember, RegroupPoint } from '../../types/squad';
import { Place } from '../../types/places';
import { formatDistance, formatSpeed } from '../../utils/format';
import { haversineDistance } from '../../utils/geo';
import { Navigation, Compass, Layers, Plus, Minus } from 'lucide-react';
import L from 'leaflet';

interface MapViewProps {
  userLocation: LatLng | null;
  userHeading: number;
  userSpeed: number;
  route: Route | null;
  squadMembers: SquadMember[];
  destination: LatLng | null;
  destinationName?: string;
  regroupPoint?: RegroupPoint | null;
  previewPoint?: LatLng | null;
  previewPointName?: string;
  previewRoute?: Route | null;
  centerPoint?: LatLng | null;
  suggestedPlaces?: Place[];
  focusedMemberId?: string | null;
  currentUserId?: string;
  onMemberClick?: (member: SquadMember) => void;
  onMapClick?: (coords: LatLng) => void;
  isNavigating?: boolean;
}

export const MapView: React.FC<MapViewProps> = ({
  userLocation,
  userHeading,
  route,
  squadMembers,
  destination,
  destinationName,
  regroupPoint,
  previewPoint,
  previewPointName,
  previewRoute,
  centerPoint,
  suggestedPlaces = [],
  focusedMemberId,
  currentUserId,
  onMemberClick,
  onMapClick,
  isNavigating = false
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const previewRoutePolylineRef = useRef<L.FeatureGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const memberMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const distanceLinesRef = useRef<L.FeatureGroup | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const regroupMarkerRef = useRef<L.Marker | null>(null);
  const previewMarkerRef = useRef<L.Marker | null>(null);
  const placeMarkersRef = useRef<L.Marker[]>([]);
  const onMapClickRef = useRef(onMapClick);
  useEffect(() => {
    onMapClickRef.current = onMapClick;
  });

  const [mapLayer, setMapLayer] = useState<'dark' | 'streets' | 'satellite'>('dark');
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  const getTileConfig = (layer: 'dark' | 'streets' | 'satellite') => {
    if (layer === 'satellite') {
      return {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        options: {
          maxZoom: 19,
          className: '',
          attribution: 'Esri World Imagery'
        }
      };
    }
    return {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      options: {
        maxZoom: 19,
        subdomains: 'abc',
        className: layer === 'dark' ? 'dark-tile-layer' : '',
        attribution: '&copy; OpenStreetMap'
      }
    };
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const defaultCenter: [number, number] = userLocation
      ? [userLocation.lat, userLocation.lng]
      : [17.385, 78.4867];

    const map = L.map(mapContainerRef.current, {
      center: defaultCenter,
      zoom: 14,
      zoomControl: false,
      attributionControl: false
    });

    const { url, options } = getTileConfig(mapLayer);
    tileLayerRef.current = L.tileLayer(url, options).addTo(map);
    distanceLinesRef.current = L.featureGroup().addTo(map);
    mapInstanceRef.current = map;

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onMapClickRef.current) {
        onMapClickRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current || !tileLayerRef.current) return;
    mapInstanceRef.current.removeLayer(tileLayerRef.current);
    const { url, options } = getTileConfig(mapLayer);
    tileLayerRef.current = L.tileLayer(url, options).addTo(mapInstanceRef.current);
  }, [mapLayer]);

  // User Marker (hidden when the user is already shown as a squad member avatar to avoid duplicate overlapping pins)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !userLocation) return;

    const alreadyShownInSquad = Boolean(
      currentUserId && squadMembers.some((m) => m.userId === currentUserId)
    );
    if (alreadyShownInSquad) {
      if (userMarkerRef.current) {
        map.removeLayer(userMarkerRef.current);
        userMarkerRef.current = null;
      }
      if (isNavigating) {
        map.panTo([userLocation.lat, userLocation.lng], { animate: true, duration: 0.5 });
      }
      return;
    }

    const userIconHtml = `
      <div style="position: relative; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center;">
        <div style="position: absolute; width: 32px; height: 32px; border-radius: 50%; background: rgba(59, 130, 246, 0.22);"></div>
        <div style="position: relative; width: 18px; height: 18px; border-radius: 50%; background: #3b82f6; border: 2px solid #edeff2; display: flex; align-items: center; justify-content: center; transform: rotate(${userHeading}deg);">
          <div style="width: 0; height: 0; border-left: 3px solid transparent; border-right: 3px solid transparent; border-bottom: 5px solid #edeff2;"></div>
        </div>
      </div>
    `;

    const customIcon = L.divIcon({
      html: userIconHtml,
      className: 'user-pulse-marker',
      iconSize: [36, 36],
      iconAnchor: [18, 18]
    });

    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng([userLocation.lat, userLocation.lng]);
      userMarkerRef.current.setIcon(customIcon);
    } else {
      userMarkerRef.current = L.marker([userLocation.lat, userLocation.lng], {
        icon: customIcon,
        zIndexOffset: 1000
      }).addTo(map);
    }

    if (isNavigating) {
      map.panTo([userLocation.lat, userLocation.lng], { animate: true, duration: 0.5 });
    }
  }, [userLocation, userHeading, isNavigating, squadMembers, currentUserId]);

  // Squad Member Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const currentMemberIds = new Set(squadMembers.map((m) => m.userId));

    memberMarkersRef.current.forEach((marker, id) => {
      if (!currentMemberIds.has(id)) {
        map.removeLayer(marker);
        memberMarkersRef.current.delete(id);
      }
    });

    // Clear & redraw dashed distance lines between viewing user and other squad members
    const linesGroup = distanceLinesRef.current;
    if (linesGroup) {
      linesGroup.clearLayers();
    }

    const viewerCoord: LatLng | null =
      userLocation ||
      (() => {
        const self = currentUserId ? squadMembers.find((m) => m.userId === currentUserId) : undefined;
        return self && (self.latitude !== 0 || self.longitude !== 0)
          ? { lat: self.latitude, lng: self.longitude }
          : null;
      })();

    squadMembers.forEach((member) => {
      const isSelf = Boolean(currentUserId && member.userId === currentUserId);
      const isBehind = member.status === 'behind';
      const isArrived = member.status === 'arrived';
      const isOffline = !member.online || member.status === 'offline';
      const isPaused = member.locationSharingPaused;

      const markerColor = isOffline
        ? '#7b8290'
        : isBehind
        ? '#e5484d'
        : isArrived
        ? '#4cc38a'
        : member.color || '#3b82f6';

      const computedDist =
        !isSelf && viewerCoord && (member.latitude !== 0 || member.longitude !== 0)
          ? member.distanceFromUser !== undefined
            ? member.distanceFromUser
            : Math.round(haversineDistance(viewerCoord, { lat: member.latitude, lng: member.longitude }))
          : undefined;

      // Draw connecting distance line + midpoint badge to every other active member
      if (linesGroup && !isSelf && viewerCoord && (member.latitude !== 0 || member.longitude !== 0) && computedDist !== undefined && computedDist > 10) {
        const line = L.polyline(
          [
            [viewerCoord.lat, viewerCoord.lng],
            [member.latitude, member.longitude]
          ],
          {
            color: isBehind ? '#e5484d' : '#60a5fa',
            weight: 2,
            opacity: 0.75,
            dashArray: '6, 8',
            interactive: false
          }
        );
        line.addTo(linesGroup);

        const midLat = (viewerCoord.lat + member.latitude) / 2;
        const midLng = (viewerCoord.lng + member.longitude) / 2;
        const midIcon = L.divIcon({
          html: `<div style="background:rgba(14,16,19,0.94);border:1px solid ${isBehind ? 'rgba(229,72,77,0.55)' : 'rgba(96,165,250,0.55)'};color:#edeff2;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:500;padding:2px 7px;border-radius:6px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.5);">${formatDistance(computedDist)}</div>`,
          className: 'squad-distance-label',
          iconSize: [72, 22],
          iconAnchor: [36, 11]
        });
        L.marker([midLat, midLng], { icon: midIcon, interactive: false, zIndexOffset: 750 }).addTo(linesGroup);
      }

      const firstName = isSelf ? 'You' : member.name.split(' ')[0];
      const statusTag = isPaused
        ? 'Paused'
        : isOffline
        ? 'Offline'
        : isArrived
        ? 'Arrived'
        : !isSelf && computedDist !== undefined
        ? `${formatDistance(computedDist)} · ${formatSpeed(member.speed)}`
        : formatSpeed(member.speed);

      const memberIconHtml = `
        <div style="position: relative; display: flex; flex-direction: column; align-items: center; cursor: pointer;">
          <div style="background: rgba(20, 23, 28, 0.94); border: 1px solid rgba(237,239,242,0.16); color: #edeff2; font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 500; padding: 2px 7px; border-radius: 6px; white-space: nowrap; margin-bottom: 4px; box-shadow: 0 2px 8px rgba(0,0,0,0.45);">
            ${firstName} · ${statusTag}
          </div>
          <div style="position: relative; width: 28px; height: 28px; border-radius: 50%; border: 2px solid ${markerColor}; overflow: hidden; background: #191d23;">
            <img src="${member.profileImage}" alt="${member.name}" style="width: 100%; height: 100%; object-fit: cover;" />
          </div>
        </div>
      `;

      const memberIcon = L.divIcon({
        html: memberIconHtml,
        className: 'squad-member-marker',
        iconSize: [160, 52],
        iconAnchor: [80, 40]
      });

      const existingMarker = memberMarkersRef.current.get(member.userId);
      if (existingMarker) {
        existingMarker.setLatLng([member.latitude, member.longitude]);
        existingMarker.setIcon(memberIcon);
      } else {
        const marker = L.marker([member.latitude, member.longitude], {
          icon: memberIcon,
          zIndexOffset: isSelf ? 900 : 800
        }).addTo(map);

        marker.on('click', () => {
          if (onMemberClick) onMemberClick(member);
        });

        memberMarkersRef.current.set(member.userId, marker);
      }
    });
  }, [squadMembers, userLocation, currentUserId, onMemberClick]);

  useEffect(() => {
    if (!focusedMemberId || !mapInstanceRef.current) return;
    const target = squadMembers.find((m) => m.userId === focusedMemberId);
    if (target) {
      mapInstanceRef.current.flyTo([target.latitude, target.longitude], 16, { animate: true, duration: 0.9 });
    }
  }, [focusedMemberId, squadMembers]);

  useEffect(() => {
    if (!centerPoint || !mapInstanceRef.current) return;
    mapInstanceRef.current.flyTo([centerPoint.lat, centerPoint.lng], 16, { animate: true, duration: 0.8 });
  }, [centerPoint]);

  // Canonical Route Polyline
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (routePolylineRef.current) {
      map.removeLayer(routePolylineRef.current);
      routePolylineRef.current = null;
    }

    if (route && route.polyline && route.polyline.length > 0) {
      const latLngs: [number, number][] = route.polyline.map((p) => [p.lat, p.lng]);

      const casing = L.polyline(latLngs, {
        color: '#1e3a8a',
        weight: 8,
        opacity: 0.45,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(map);

      const mainLine = L.polyline(latLngs, {
        color: '#3b82f6',
        weight: 4,
        opacity: 0.98,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(map);

      const group = L.featureGroup([casing, mainLine]).addTo(map);
      routePolylineRef.current = group as any;

      if (!isNavigating && route.bounds) {
        map.fitBounds(
          [
            [route.bounds.south, route.bounds.west],
            [route.bounds.north, route.bounds.east]
          ],
          { padding: [56, 56], animate: true }
        );
      }
    }
  }, [route, isNavigating]);

  // Preview Route Polyline
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (previewRoutePolylineRef.current) {
      map.removeLayer(previewRoutePolylineRef.current);
      previewRoutePolylineRef.current = null;
    }

    if (previewRoute && previewRoute.polyline && previewRoute.polyline.length > 0) {
      const latLngs: [number, number][] = previewRoute.polyline.map((p) => [p.lat, p.lng]);

      const mainLine = L.polyline(latLngs, {
        color: '#e5a93b',
        weight: 4,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
        dashArray: '6, 8'
      }).addTo(map);

      const group = L.featureGroup([mainLine]).addTo(map);
      previewRoutePolylineRef.current = group;

      if (previewRoute.bounds) {
        map.fitBounds(
          [
            [previewRoute.bounds.south, previewRoute.bounds.west],
            [previewRoute.bounds.north, previewRoute.bounds.east]
          ],
          { padding: [64, 64], animate: true }
        );
      }
    }
  }, [previewRoute]);

  // Destination Marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (destMarkerRef.current) {
      map.removeLayer(destMarkerRef.current);
      destMarkerRef.current = null;
    }

    if (destination) {
      const destHtml = `
        <div style="position: relative; display: flex; flex-direction: column; align-items: center;">
          <div style="background: rgba(20, 23, 28, 0.94); border: 1px solid rgba(237,239,242,0.16); color: #edeff2; font-size: 11px; font-weight: 500; padding: 2px 8px; border-radius: 6px; white-space: nowrap; margin-bottom: 4px;">
            ${destinationName || 'Destination'}
          </div>
          <div style="width: 14px; height: 14px; border-radius: 50%; background: #edeff2; border: 3px solid #0e1013; box-shadow: 0 2px 6px rgba(0,0,0,0.5);"></div>
        </div>
      `;

      const destIcon = L.divIcon({
        html: destHtml,
        className: 'destination-marker',
        iconSize: [140, 40],
        iconAnchor: [70, 32]
      });

      destMarkerRef.current = L.marker([destination.lat, destination.lng], {
        icon: destIcon,
        zIndexOffset: 950
      }).addTo(map);
    }
  }, [destination, destinationName]);

  // Regroup Marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (regroupMarkerRef.current) {
      map.removeLayer(regroupMarkerRef.current);
      regroupMarkerRef.current = null;
    }

    if (regroupPoint) {
      const regroupHtml = `
        <div style="position: relative; display: flex; flex-direction: column; align-items: center;">
          <div style="background: #e5a93b; color: #0e1013; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 6px; white-space: nowrap; margin-bottom: 4px;">
            ${regroupPoint.name}
          </div>
          <div style="width: 14px; height: 14px; border-radius: 50%; background: #e5a93b; border: 2px solid #edeff2;"></div>
        </div>
      `;

      const regroupIcon = L.divIcon({
        html: regroupHtml,
        className: 'regroup-marker',
        iconSize: [140, 40],
        iconAnchor: [70, 32]
      });

      regroupMarkerRef.current = L.marker([regroupPoint.coordinates.lat, regroupPoint.coordinates.lng], {
        icon: regroupIcon,
        zIndexOffset: 900
      }).addTo(map);
    }
  }, [regroupPoint]);

  // Preview Meeting Point Marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (previewMarkerRef.current) {
      map.removeLayer(previewMarkerRef.current);
      previewMarkerRef.current = null;
    }

    if (previewPoint) {
      const previewHtml = `
        <div style="position: relative; display: flex; flex-direction: column; align-items: center; cursor: pointer;">
          <div style="background: #e5a93b; color: #0e1013; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 6px; white-space: nowrap; margin-bottom: 4px;">
            ${previewPointName || 'Meeting point'}
          </div>
          <div style="width: 16px; height: 16px; border-radius: 50%; background: #e5a93b; border: 2.5px solid #edeff2;"></div>
        </div>
      `;

      const previewIcon = L.divIcon({
        html: previewHtml,
        className: 'preview-meeting-marker',
        iconSize: [160, 44],
        iconAnchor: [80, 36]
      });

      previewMarkerRef.current = L.marker([previewPoint.lat, previewPoint.lng], {
        icon: previewIcon,
        zIndexOffset: 1200
      }).addTo(map);
    }
  }, [previewPoint, previewPointName]);

  // Suggested Places Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    placeMarkersRef.current.forEach((m) => map.removeLayer(m));
    placeMarkersRef.current = [];

    suggestedPlaces.forEach((place) => {
      const placeHtml = `
        <div style="background: rgba(25, 29, 35, 0.94); border: 1px solid rgba(237,239,242,0.16); color: #edeff2; font-size: 11px; font-weight: 500; padding: 2px 8px; border-radius: 6px; white-space: nowrap;">
          ${place.name.substring(0, 18)}
        </div>
      `;

      const icon = L.divIcon({
        html: placeHtml,
        className: 'poi-marker',
        iconSize: [120, 24],
        iconAnchor: [60, 12]
      });

      const marker = L.marker([place.coordinates.lat, place.coordinates.lng], {
        icon,
        zIndexOffset: 600
      }).addTo(map);

      placeMarkersRef.current.push(marker);
    });
  }, [suggestedPlaces]);

  const handleRecenter = () => {
    if (mapInstanceRef.current && userLocation) {
      mapInstanceRef.current.flyTo([userLocation.lat, userLocation.lng], 16, { animate: true, duration: 0.6 });
    }
  };

  const handleFitRoute = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (routePolylineRef.current) {
      map.fitBounds(routePolylineRef.current.getBounds(), { padding: [56, 56], maxZoom: 16 });
    } else if (userLocation) {
      map.flyTo([userLocation.lat, userLocation.lng], 15);
    }
  };

  const toggleLayer = () => {
    setMapLayer((prev) => {
      if (prev === 'dark') return 'streets';
      if (prev === 'streets') return 'satellite';
      return 'dark';
    });
  };

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}>
      <div ref={mapContainerRef} className="map-container" />

      {/* Map Controls */}
      <div
        style={{
          position: 'absolute',
          right: '16px',
          bottom: isNavigating ? '112px' : (route ? '120px' : '80px'),
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          zIndex: 'var(--z-controls)'
        }}
      >
        <button
          type="button"
          className="btn-icon"
          onClick={handleRecenter}
          title="Recenter"
          aria-label="Recenter"
          style={{ width: '36px', height: '36px' }}
        >
          <Navigation size={16} strokeWidth={1.5} />
        </button>

        {route && (
          <button
            type="button"
            className="btn-icon"
            onClick={handleFitRoute}
            title="Fit route"
            aria-label="Fit route"
            style={{ width: '36px', height: '36px' }}
          >
            <Compass size={16} strokeWidth={1.5} />
          </button>
        )}

        <button
          type="button"
          className="btn-icon"
          onClick={toggleLayer}
          title={`Layer: ${mapLayer}`}
          aria-label="Toggle layer"
          style={{ width: '36px', height: '36px', flexDirection: 'column', gap: '0', fontSize: '9px' }}
        >
          <Layers size={14} strokeWidth={1.5} />
          <span style={{ lineHeight: 1, marginTop: '2px', color: 'var(--text-muted)' }}>
            {mapLayer === 'satellite' ? 'Sat' : mapLayer === 'streets' ? 'Map' : 'Dark'}
          </span>
        </button>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: 'var(--bg-surface)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-subtle)',
            overflow: 'hidden'
          }}
        >
          <button
            type="button"
            onClick={() => mapInstanceRef.current?.zoomIn()}
            title="Zoom in"
            aria-label="Zoom in"
            style={{ width: '36px', height: '36px', background: 'transparent', color: 'var(--text-secondary)', borderRadius: 0 }}
          >
            <Plus size={16} strokeWidth={1.5} />
          </button>
          <div style={{ height: '1px', backgroundColor: 'var(--border-subtle)' }} />
          <button
            type="button"
            onClick={() => mapInstanceRef.current?.zoomOut()}
            title="Zoom out"
            aria-label="Zoom out"
            style={{ width: '36px', height: '36px', background: 'transparent', color: 'var(--text-secondary)', borderRadius: 0 }}
          >
            <Minus size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );
};
