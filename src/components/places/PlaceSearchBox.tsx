import React, { useState, useEffect, useRef } from 'react';
import { Place, PlaceCategory } from '../../types/places';
import { LatLng } from '../../types/navigation';
import { nominatimPlacesProvider } from '../../services/places/nominatimPlacesProvider';
import { Search, X, MapPin, Star, Coffee, Fuel, Zap, Hotel, Utensils, Building } from 'lucide-react';

interface PlaceSearchBoxProps {
  userLocation: LatLng | null;
  onSelectPlace: (place: Place) => void;
  onSuggestToSquad?: (place: Place) => void;
  placeholder?: string;
  isSquadActive?: boolean;
  showCategories?: boolean;
}

const CATEGORIES: { id: PlaceCategory; label: string; icon: any }[] = [
  { id: 'restaurant', label: 'Food', icon: Utensils },
  { id: 'petrol', label: 'Fuel', icon: Fuel },
  { id: 'ev_charging', label: 'EV', icon: Zap },
  { id: 'cafe', label: 'Cafe', icon: Coffee },
  { id: 'hotel', label: 'Hotel', icon: Hotel },
  { id: 'hospital', label: 'Hospital', icon: Building }
];

export const PlaceSearchBox: React.FC<PlaceSearchBoxProps> = ({
  userLocation,
  onSelectPlace,
  onSuggestToSquad,
  placeholder = 'Search',
  isSquadActive = false,
  showCategories = true
}) => {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<PlaceCategory | null>(null);
  const [results, setResults] = useState<Place[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const searchTimeoutRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const performSearch = async (searchTerm: string, cat: PlaceCategory | null) => {
    if (!searchTerm && !cat) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const places = await nominatimPlacesProvider.searchPlaces(
        searchTerm,
        userLocation || undefined,
        cat || undefined
      );
      setResults(places);
      setIsOpen(true);
    } catch (err) {
      console.warn('Search error:', err);
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);

    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      performSearch(val, activeCategory);
    }, 350);
  };

  const handleCategoryClick = (cat: PlaceCategory) => {
    const nextCat = activeCategory === cat ? null : cat;
    setActiveCategory(nextCat);
    performSearch(query, nextCat);
  };

  const handleClear = () => {
    setQuery('');
    setActiveCategory(null);
    setResults([]);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', minWidth: 0, zIndex: 'var(--z-controls)' }}>
      {/* Input */}
      <div
        className="surface-card"
        style={{
          height: '40px',
          display: 'flex',
          alignItems: 'center',
          padding: '0 12px',
          gap: '8px',
          backgroundColor: 'var(--bg-primary)',
          border: '1px solid var(--border-medium)',
          borderRadius: 'var(--radius-sm)',
          width: '100%',
          minWidth: 0,
          boxSizing: 'border-box',
          boxShadow: 'var(--shadow-md)'
        }}
      >
        <Search size={16} strokeWidth={1.5} color="var(--text-muted)" style={{ flexShrink: 0 }} />
        <input
          type="text"
          value={query}
          onChange={handleInputChange}
          onFocus={() => {
            if (results.length > 0) setIsOpen(true);
          }}
          placeholder={placeholder}
          style={{
            flex: 1,
            minWidth: 0,
            width: '100%',
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--text-primary)',
            fontSize: '14px',
            fontFamily: 'inherit',
            userSelect: 'text'
          }}
        />

        {isLoading && (
          <div
            className="animate-spin"
            style={{
              width: '14px',
              height: '14px',
              borderRadius: '50%',
              border: '2px solid var(--border-medium)',
              borderTopColor: 'var(--text-primary)',
              flexShrink: 0
            }}
          />
        )}

        {query && (
          <button
            type="button"
            onClick={handleClear}
            className="btn-ghost"
            style={{ width: '24px', height: '24px', padding: 0, flexShrink: 0 }}
            aria-label="Clear"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        )}
      </div>

      {/* Category Filters */}
      {showCategories && (
        <div
          style={{
            display: 'flex',
            gap: '6px',
            overflowX: 'auto',
            maxWidth: '100%',
            width: '100%',
            minWidth: 0,
            padding: '8px 0 0',
            scrollbarWidth: 'none',
            WebkitOverflowScrolling: 'touch'
          }}
        >
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isSelected = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryClick(cat.id)}
                style={{
                  height: '28px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '0 10px',
                  borderRadius: 'var(--radius-xs)',
                  fontSize: '12px',
                  fontWeight: 500,
                  whiteSpace: 'nowrap',
                  backgroundColor: isSelected ? 'var(--text-primary)' : 'var(--bg-primary)',
                  color: isSelected ? 'var(--text-inverse)' : 'var(--text-secondary)',
                  border: `1px solid ${isSelected ? 'var(--text-primary)' : 'var(--border-subtle)'}`
                }}
              >
                <Icon size={13} strokeWidth={1.5} />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Results */}
      {isOpen && results.length > 0 && (
        <div
          className="surface-card animate-modal-in"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            maxHeight: '320px',
            overflowY: 'auto',
            padding: '4px',
            boxShadow: 'var(--shadow-lg)',
            backgroundColor: 'var(--bg-primary)',
            border: '1px solid var(--border-medium)',
            zIndex: 100
          }}
        >
          {results.map((place) => (
            <div
              key={place.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: 'var(--radius-xs)',
                cursor: 'pointer',
                gap: '8px'
              }}
              className="cockpit-card-interactive"
              onClick={() => {
                onSelectPlace(place);
                setIsOpen(false);
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <MapPin size={15} strokeWidth={1.5} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 500,
                      fontSize: '13px',
                      color: 'var(--text-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {place.name}
                  </div>
                  <div
                    style={{
                      fontSize: '12px',
                      color: 'var(--text-muted)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {place.address}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                {place.rating && (
                  <span
                    className="font-mono"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      fontSize: '11px',
                      color: 'var(--text-secondary)'
                    }}
                  >
                    <Star size={11} strokeWidth={1.5} />
                    {place.rating}
                  </span>
                )}

                {isSquadActive && onSuggestToSquad && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSuggestToSquad(place);
                      setIsOpen(false);
                    }}
                    className="btn-secondary"
                    style={{ height: '26px', fontSize: '11px', padding: '0 8px' }}
                  >
                    Suggest
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {isOpen && !isLoading && results.length === 0 && query.trim().length > 2 && (
        <div
          className="surface-card animate-fade-in"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            padding: '12px',
            textAlign: 'center',
            color: 'var(--text-muted)',
            fontSize: '13px',
            backgroundColor: 'var(--bg-primary)',
            border: '1px solid var(--border-medium)',
            boxShadow: 'var(--shadow-md)'
          }}
        >
          No results
        </div>
      )}
    </div>
  );
};
