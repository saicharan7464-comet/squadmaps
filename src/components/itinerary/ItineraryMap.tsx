import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { LatLng, Route } from '../../types/navigation';
import { DiscoveredPlace, ItineraryStop } from '../../types/itinerary';
import { Compass, Layers, Minus, Navigation, Plus } from 'lucide-react';

interface ItineraryMapProps {
  origin: LatLng | null;
  originName?: string;
  destination: LatLng | null;
  destinationName?: string;
  baseRoute: Route | null;
  activeRoute: Route | null;
  stops: ItineraryStop[];
  discoveredPlaces: DiscoveredPlace[];
  focusedCoords?: LatLng | null;
  pickMode?: 'origin' | 'destination' | 'stop' | null;
  onMapPick?: (coords: LatLng) => void;
  onAddPlace?: (place: DiscoveredPlace) => void;
  userLocation?: LatLng | null;
}

const CATEGORY_COLORS: Record<string, string> = {
  attractions: '#3b82f6',
  nature: '#4cc38a',
  hidden_gems: '#a855f7',
  food: '#f59e0b',
  facilities: '#64748b',
  photography: '#ec4899'
};

const CATEGORY_SHORT: Record<string, string> = {
  attractions: 'AT',
  nature: 'NA',
  hidden_gems: 'HG',
  food: 'FD',
  facilities: 'FC',
  photography: 'PH'
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const ItineraryMap: React.FC<ItineraryMapProps> = ({
  origin,
  originName,
  destination,
  destinationName,
  baseRoute,
  activeRoute,
  stops,
  discoveredPlaces,
  focusedCoords,
  pickMode,
  onMapPick,
  onAddPlace,
  userLocation
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const routeLayerRef = useRef<L.FeatureGroup | null>(null);
  const markersLayerRef = useRef<L.FeatureGroup | null>(null);
  const onMapPickRef = useRef(onMapPick);
  const onAddPlaceRef = useRef(onAddPlace);
  const pickModeRef = useRef(pickMode);

  useEffect(() => {
    onMapPickRef.current = onMapPick;
    onAddPlaceRef.current = onAddPlace;
    pickModeRef.current = pickMode;
  });

  const [mapLayer, setMapLayer] = useState<'dark' | 'streets' | 'satellite'>('dark');
  const [zoomLevel, setZoomLevel] = useState<number>(7);

  const getTileConfig = (layer: 'dark' | 'streets' | 'satellite') => {
    if (layer === 'satellite') {
      return {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        options: { maxZoom: 19, className: '', attribution: 'Esri' }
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

  // Init Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = origin
      ? [origin.lat, origin.lng]
      : userLocation
      ? [userLocation.lat, userLocation.lng]
      : [17.385, 78.4867];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: origin ? 8 : 6,
      zoomControl: false,
      attributionControl: false
    });

    const { url, options } = getTileConfig(mapLayer);
    tileRef.current = L.tileLayer(url, options).addTo(map);
    routeLayerRef.current = L.featureGroup().addTo(map);
    markersLayerRef.current = L.featureGroup().addTo(map);

    map.on('zoomend', () => setZoomLevel(map.getZoom()));
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pickModeRef.current && onMapPickRef.current) {
        onMapPickRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    });

    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch tile layer
  useEffect(() => {
    if (!mapRef.current || !tileRef.current) return;
    mapRef.current.removeLayer(tileRef.current);
    const { url, options } = getTileConfig(mapLayer);
    tileRef.current = L.tileLayer(url, options).addTo(mapRef.current);
  }, [mapLayer]);

  // Draw base & active routes
  useEffect(() => {
    const map = mapRef.current;
    const group = routeLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (baseRoute && baseRoute.polyline.length > 1 && activeRoute && activeRoute.id !== baseRoute.id) {
      L.polyline(
        baseRoute.polyline.map((p) => [p.lat, p.lng] as [number, number]),
        { color: '#64748b', weight: 3, opacity: 0.55, dashArray: '6, 8' }
      ).addTo(group);
    }

    const primaryRoute = activeRoute || baseRoute;
    if (primaryRoute && primaryRoute.polyline.length > 1) {
      const latLngs = primaryRoute.polyline.map((p) => [p.lat, p.lng] as [number, number]);
      L.polyline(latLngs, { color: '#1e3a8a', weight: 8, opacity: 0.45, lineCap: 'round', lineJoin: 'round' }).addTo(group);
      L.polyline(latLngs, { color: '#3b82f6', weight: 4, opacity: 0.98, lineCap: 'round', lineJoin: 'round' }).addTo(group);
      if (primaryRoute.bounds) {
        map.fitBounds(
          [
            [primaryRoute.bounds.south, primaryRoute.bounds.west],
            [primaryRoute.bounds.north, primaryRoute.bounds.east]
          ],
          { padding: [48, 48], animate: true }
        );
      }
    }
  }, [baseRoute, activeRoute]);

  // Draw markers (with lightweight zoom-adaptive clustering for dense discovered POIs)
  useEffect(() => {
    const map = mapRef.current;
    const group = markersLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const stopPlaceIds = new Set(stops.map((s) => s.place.id));

    // Origin marker
    if (origin) {
      const icon = L.divIcon({
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="background:#121519;border:1px solid rgba(76,195,138,0.6);color:#edeff2;font-size:11px;font-weight:500;padding:2px 7px;border-radius:6px;white-space:nowrap;margin-bottom:4px;">Start${originName ? ': ' + escapeHtml(originName.slice(0, 18)) : ''}</div>
          <div style="width:14px;height:14px;border-radius:50%;background:#4cc38a;border:2.5px solid #edeff2;"></div>
        </div>`,
        className: 'itin-origin-marker',
        iconSize: [140, 42],
        iconAnchor: [70, 34]
      });
      L.marker([origin.lat, origin.lng], { icon, zIndexOffset: 900 }).addTo(group);
    }

    // Destination marker
    if (destination) {
      const icon = L.divIcon({
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="background:#121519;border:1px solid rgba(237,239,242,0.45);color:#edeff2;font-size:11px;font-weight:500;padding:2px 7px;border-radius:6px;white-space:nowrap;margin-bottom:4px;">End${destinationName ? ': ' + escapeHtml(destinationName.slice(0, 18)) : ''}</div>
          <div style="width:14px;height:14px;border-radius:50%;background:#edeff2;border:3px solid #0e1013;"></div>
        </div>`,
        className: 'itin-dest-marker',
        iconSize: [140, 42],
        iconAnchor: [70, 34]
      });
      L.marker([destination.lat, destination.lng], { icon, zIndexOffset: 900 }).addTo(group);
    }

    // Selected Stops (numbered markers)
    stops.forEach((stop, idx) => {
      const color = CATEGORY_COLORS[stop.place.categoryGroup] || '#3b82f6';
      const icon = L.divIcon({
        html: `<div style="width:26px;height:26px;border-radius:50%;background:${color};border:2px solid #edeff2;color:#ffffff;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.45);">${idx + 1}</div>`,
        className: 'itin-stop-marker',
        iconSize: [26, 26],
        iconAnchor: [13, 13]
      });
      const marker = L.marker([stop.place.coordinates.lat, stop.place.coordinates.lng], {
        icon,
        zIndexOffset: 800
      });
      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '180px';
      popupEl.innerHTML = `
        <div style="font-size:12px;color:#a1a7b3;">Stop ${idx + 1} · Day ${stop.dayNumber}</div>
        <div style="font-size:14px;font-weight:600;color:#edeff2;margin:2px 0;">${escapeHtml(stop.place.name)}</div>
        <div style="font-size:12px;color:#a1a7b3;">${escapeHtml(stop.place.subCategory)}${stop.arrivalTime ? ` · ${escapeHtml(stop.arrivalTime)}` : ''}</div>
      `;
      marker.bindPopup(popupEl);
      marker.addTo(group);
    });

    // Discovered POIs (clustered at zoom <= 11 to avoid clutter)
    const remaining = discoveredPlaces.filter((p) => !stopPlaceIds.has(p.id));
    const shouldCluster = zoomLevel <= 11 && remaining.length > 18;

    if (shouldCluster) {
      const cellDeg = zoomLevel <= 7 ? 0.35 : zoomLevel <= 9 ? 0.14 : 0.06;
      const buckets = new Map<string, DiscoveredPlace[]>();
      remaining.forEach((p) => {
        const key = `${Math.round(p.coordinates.lat / cellDeg)}_${Math.round(p.coordinates.lng / cellDeg)}`;
        const arr = buckets.get(key) || [];
        arr.push(p);
        buckets.set(key, arr);
      });

      buckets.forEach((items) => {
        if (items.length === 1) {
          addPlaceMarker(items[0], group);
        } else {
          const avgLat = items.reduce((s, p) => s + p.coordinates.lat, 0) / items.length;
          const avgLng = items.reduce((s, p) => s + p.coordinates.lng, 0) / items.length;
          const clusterIcon = L.divIcon({
            html: `<div style="width:28px;height:28px;border-radius:50%;background:rgba(59,130,246,0.9);border:2px solid #edeff2;color:#ffffff;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.45);cursor:pointer;">${items.length}</div>`,
            className: 'itin-cluster-marker',
            iconSize: [28, 28],
            iconAnchor: [14, 14]
          });
          const clusterMarker = L.marker([avgLat, avgLng], { icon: clusterIcon, zIndexOffset: 500 });
          clusterMarker.on('click', () => {
            map.flyTo([avgLat, avgLng], Math.min(14, map.getZoom() + 2), { animate: true, duration: 0.6 });
          });
          clusterMarker.addTo(group);
        }
      });
    } else {
      remaining.slice(0, 120).forEach((p) => addPlaceMarker(p, group));
    }
  }, [origin, originName, destination, destinationName, stops, discoveredPlaces, zoomLevel]);

  const addPlaceMarker = (place: DiscoveredPlace, group: L.FeatureGroup) => {
    const color = CATEGORY_COLORS[place.categoryGroup] || '#64748b';
    const tag = CATEGORY_SHORT[place.categoryGroup] || 'PO';
    const icon = L.divIcon({
      html: `<div style="width:22px;height:22px;border-radius:6px;background:#191d23;border:1.5px solid ${color};color:${color};font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:600;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 6px rgba(0,0,0,0.5);cursor:pointer;">${tag}</div>`,
      className: 'itin-poi-marker',
      iconSize: [22, 22],
      iconAnchor: [11, 11]
    });

    const marker = L.marker([place.coordinates.lat, place.coordinates.lng], { icon, zIndexOffset: 400 });

    const popupEl = document.createElement('div');
    popupEl.style.minWidth = '210px';
    popupEl.style.maxWidth = '260px';
    popupEl.innerHTML = `
      ${place.imageUrl ? `<img src="${escapeHtml(place.imageUrl)}" alt="" style="width:100%;height:96px;object-fit:cover;border-radius:6px;margin-bottom:8px;" />` : ''}
      <div style="font-size:11px;color:#a1a7b3;margin-bottom:2px;">${escapeHtml(place.subCategory)}${place.verified ? ' · Verified OSM' : ' · Community'}</div>
      <div style="font-size:14px;font-weight:600;color:#edeff2;line-height:1.25;">${escapeHtml(place.name)}</div>
      ${place.description ? `<div style="font-size:12px;color:#a1a7b3;margin-top:4px;line-height:1.35;">${escapeHtml(place.description.slice(0, 120))}</div>` : ''}
      <div style="font-size:11px;color:#60a5fa;font-family:'JetBrains Mono',monospace;margin-top:6px;">
        +${place.detourKm} km · +${place.detourMins} min detour${place.detourMeasuredByRouting ? '' : ' (est.)'}
      </div>
    `;

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.textContent = 'Add to itinerary';
    addBtn.style.cssText =
      'margin-top:8px;width:100%;height:30px;border-radius:6px;background:#3b82f6;color:#fff;font-size:12px;font-weight:500;border:none;cursor:pointer;';
    addBtn.onclick = () => {
      onAddPlaceRef.current?.(place);
      marker.closePopup();
    };
    popupEl.appendChild(addBtn);

    marker.bindPopup(popupEl);
    marker.addTo(group);
  };

  // Focus specific coordinate
  useEffect(() => {
    if (!focusedCoords || !mapRef.current) return;
    mapRef.current.flyTo([focusedCoords.lat, focusedCoords.lng], 13, { animate: true, duration: 0.7 });
  }, [focusedCoords]);

  const handleFitRoute = () => {
    const map = mapRef.current;
    if (!map) return;
    const target = activeRoute || baseRoute;
    if (target?.bounds) {
      map.fitBounds(
        [
          [target.bounds.south, target.bounds.west],
          [target.bounds.north, target.bounds.east]
        ],
        { padding: [48, 48], animate: true }
      );
    } else if (origin && destination) {
      map.fitBounds(
        [
          [origin.lat, origin.lng],
          [destination.lat, destination.lng]
        ],
        { padding: [48, 48], animate: true }
      );
    }
  };

  const handleRecenter = () => {
    const target = userLocation || origin;
    if (mapRef.current && target) {
      mapRef.current.flyTo([target.lat, target.lng], 12, { animate: true, duration: 0.6 });
    }
  };

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', minHeight: '360px', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%', cursor: pickMode ? 'crosshair' : 'grab' }} />

      {/* Map pick mode banner */}
      {pickMode && (
        <div
          style={{
            position: 'absolute',
            top: '12px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 500,
            backgroundColor: 'var(--accent-primary)',
            color: '#fff',
            fontSize: '12px',
            fontWeight: 500,
            padding: '6px 12px',
            borderRadius: 'var(--radius-xs)',
            boxShadow: 'var(--shadow-md)'
          }}
        >
          Click map to set {pickMode}
        </div>
      )}

      {/* Legend */}
      <div
        style={{
          position: 'absolute',
          left: '12px',
          bottom: '12px',
          zIndex: 450,
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px',
          maxWidth: 'calc(100% - 76px)',
          backgroundColor: 'rgba(18, 21, 25, 0.9)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-xs)',
          padding: '6px 8px',
          fontSize: '11px',
          color: 'var(--text-secondary)'
        }}
      >
        {[
          { label: 'Attraction', color: CATEGORY_COLORS.attractions },
          { label: 'Nature', color: CATEGORY_COLORS.nature },
          { label: 'Hidden gem', color: CATEGORY_COLORS.hidden_gems },
          { label: 'Food', color: CATEGORY_COLORS.food },
          { label: 'Photo', color: CATEGORY_COLORS.photography },
          { label: 'Facility', color: CATEGORY_COLORS.facilities }
        ].map((item) => (
          <span key={item.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '2px', backgroundColor: item.color }} />
            {item.label}
          </span>
        ))}
      </div>

      {/* Controls */}
      <div
        style={{
          position: 'absolute',
          right: '12px',
          bottom: '12px',
          zIndex: 450,
          display: 'flex',
          flexDirection: 'column',
          gap: '6px'
        }}
      >
        <button type="button" className="btn-icon" onClick={handleRecenter} title="Recenter" aria-label="Recenter" style={{ width: '34px', height: '34px' }}>
          <Navigation size={15} strokeWidth={1.5} />
        </button>
        <button type="button" className="btn-icon" onClick={handleFitRoute} title="Fit route" aria-label="Fit route" style={{ width: '34px', height: '34px' }}>
          <Compass size={15} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          className="btn-icon"
          onClick={() => setMapLayer((p) => (p === 'dark' ? 'streets' : p === 'streets' ? 'satellite' : 'dark'))}
          title={`Layer: ${mapLayer}`}
          aria-label="Toggle layer"
          style={{ width: '34px', height: '34px', flexDirection: 'column', gap: 0, fontSize: '9px' }}
        >
          <Layers size={13} strokeWidth={1.5} />
          <span style={{ color: 'var(--text-muted)', lineHeight: 1, marginTop: '1px' }}>
            {mapLayer === 'satellite' ? 'Sat' : mapLayer === 'streets' ? 'Map' : 'Dark'}
          </span>
        </button>
        <div style={{ display: 'flex', flexDirection: 'column', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
          <button type="button" onClick={() => mapRef.current?.zoomIn()} title="Zoom in" aria-label="Zoom in" style={{ width: '34px', height: '32px', background: 'transparent', color: 'var(--text-secondary)', borderRadius: 0 }}>
            <Plus size={15} strokeWidth={1.5} />
          </button>
          <div style={{ height: '1px', backgroundColor: 'var(--border-subtle)' }} />
          <button type="button" onClick={() => mapRef.current?.zoomOut()} title="Zoom out" aria-label="Zoom out" style={{ width: '34px', height: '32px', background: 'transparent', color: 'var(--text-secondary)', borderRadius: 0 }}>
            <Minus size={15} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );
};
