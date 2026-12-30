import React from 'react';
import { Home, Navigation, Users, User, Compass } from 'lucide-react';
import { useSquad } from '../../features/squad/SquadContext';

interface MobileBottomNavProps {
  currentView: 'home' | 'map' | 'join' | 'itinerary';
  onNavigate: (view: 'home' | 'map' | 'itinerary') => void;
  onOpenAccount: () => void;
  onOpenSquadAction: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentView,
  onNavigate,
  onOpenAccount,
  onOpenSquadAction
}) => {
  const { squad, members } = useSquad();

  const itemStyle = (active: boolean): React.CSSProperties => ({
    flex: 1,
    height: '48px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '4px',
    background: 'none',
    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
    fontSize: '11px',
    fontWeight: 500,
    border: 'none',
    padding: 0
  });

  return (
    <nav
      className="mobile-bottom-nav"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        height: 'calc(56px + env(safe-area-inset-bottom, 0px))',
        backgroundColor: 'var(--bg-primary)',
        borderTop: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-around',
        zIndex: 90,
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        boxSizing: 'border-box'
      }}
    >
      <button type="button" onClick={() => onNavigate('home')} style={itemStyle(currentView === 'home')}>
        <Home size={18} strokeWidth={1.5} />
        <span>Home</span>
      </button>

      <button type="button" onClick={() => onNavigate('map')} style={itemStyle(currentView === 'map')}>
        <Navigation size={18} strokeWidth={1.5} />
        <span>Map</span>
      </button>

      <button type="button" onClick={() => onNavigate('itinerary')} style={itemStyle(currentView === 'itinerary')}>
        <Compass size={18} strokeWidth={1.5} />
        <span>Itinerary</span>
      </button>

      <button type="button" onClick={onOpenSquadAction} style={itemStyle(Boolean(squad))}>
        <div style={{ position: 'relative', display: 'flex' }}>
          <Users size={18} strokeWidth={1.5} />
          {squad && (
            <span
              className="status-beacon-live"
              style={{ position: 'absolute', top: '-2px', right: '-6px' }}
            />
          )}
        </div>
        <span>{squad ? `Squad ${members.length}` : 'Squad'}</span>
      </button>

      <button type="button" onClick={onOpenAccount} style={itemStyle(false)}>
        <User size={18} strokeWidth={1.5} />
        <span>Account</span>
      </button>
    </nav>
  );
};
