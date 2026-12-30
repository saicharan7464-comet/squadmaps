import React from 'react';
import { useAuth } from '../../features/auth/AuthContext';
import { useSquad } from '../../features/squad/SquadContext';
import { Home, Navigation, MessageSquare, Compass } from 'lucide-react';

interface GlobalHeaderProps {
  currentView: 'home' | 'map' | 'join' | 'itinerary';
  onNavigate: (view: 'home' | 'map' | 'itinerary') => void;
  onOpenAccount: () => void;
  onOpenChat?: () => void;
}

export const GlobalHeader: React.FC<GlobalHeaderProps> = ({
  currentView,
  onNavigate,
  onOpenAccount,
  onOpenChat
}) => {
  const { user } = useAuth();
  const { squad, members, messages } = useSquad();

  return (
    <header
      style={{
        height: '56px',
        padding: '0 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: 'var(--bg-primary)',
        borderBottom: '1px solid var(--border-subtle)',
        position: 'relative',
        zIndex: 50,
        flexShrink: 0
      }}
    >
      {/* Brand */}
      <button
        type="button"
        onClick={() => onNavigate('home')}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          background: 'transparent',
          padding: 0,
          color: 'var(--text-primary)'
        }}
        title="SquadMaps"
      >
        <svg width="24" height="24" viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <rect width="100" height="100" rx="22" fill="#22272f" />
          <polygon points="50,20 74,76 50,62 26,76" fill="#3b82f6" />
        </svg>
        <span
          style={{
            fontSize: '16px',
            fontWeight: 600,
            letterSpacing: '-0.01em',
            color: 'var(--text-primary)'
          }}
        >
          SquadMaps
        </span>
      </button>

      {/* Center Nav (Desktop) */}
      <nav
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '4px'
        }}
        className="hide-mobile"
      >
        <button
          type="button"
          onClick={() => onNavigate('home')}
          style={{
            height: '32px',
            padding: '0 12px',
            fontSize: '14px',
            fontWeight: 500,
            borderRadius: 'var(--radius-sm)',
            backgroundColor: currentView === 'home' ? 'var(--bg-elevated)' : 'transparent',
            border: currentView === 'home' ? '1px solid var(--border-subtle)' : '1px solid transparent',
            color: currentView === 'home' ? 'var(--text-primary)' : 'var(--text-secondary)',
            gap: '8px'
          }}
        >
          <Home size={16} strokeWidth={1.5} />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('map')}
          style={{
            height: '32px',
            padding: '0 12px',
            fontSize: '14px',
            fontWeight: 500,
            borderRadius: 'var(--radius-sm)',
            backgroundColor: currentView === 'map' ? 'var(--bg-elevated)' : 'transparent',
            border: currentView === 'map' ? '1px solid var(--border-subtle)' : '1px solid transparent',
            color: currentView === 'map' ? 'var(--text-primary)' : 'var(--text-secondary)',
            gap: '8px'
          }}
        >
          <Navigation size={16} strokeWidth={1.5} />
          <span>Map</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('itinerary')}
          style={{
            height: '32px',
            padding: '0 12px',
            fontSize: '14px',
            fontWeight: 500,
            borderRadius: 'var(--radius-sm)',
            backgroundColor: currentView === 'itinerary' ? 'var(--bg-elevated)' : 'transparent',
            border: currentView === 'itinerary' ? '1px solid var(--border-subtle)' : '1px solid transparent',
            color: currentView === 'itinerary' ? 'var(--text-primary)' : 'var(--text-secondary)',
            gap: '8px'
          }}
        >
          <Compass size={16} strokeWidth={1.5} />
          <span>Itinerary</span>
        </button>

        {squad && (
          <button
            type="button"
            onClick={() => onNavigate('map')}
            style={{
              height: '32px',
              padding: '0 12px',
              marginLeft: '4px',
              fontSize: '13px',
              fontWeight: 500,
              borderRadius: 'var(--radius-sm)',
              color: 'var(--text-primary)',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              gap: '8px'
            }}
          >
            <span className="status-beacon-live" />
            <span className="font-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              {members.length} live
            </span>
          </button>
        )}
      </nav>

      {/* Right Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {squad && onOpenChat && (
          <button
            type="button"
            onClick={onOpenChat}
            className="btn-icon"
            style={{ width: '36px', height: '36px', position: 'relative' }}
            title="Chat"
            aria-label="Chat"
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

        <button
          type="button"
          onClick={onOpenAccount}
          style={{
            height: '36px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '0 12px 0 6px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'transparent',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
            fontSize: '13px',
            fontWeight: 500
          }}
          title="Account"
          aria-label="Account"
        >
          <div
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '6px',
              backgroundColor: 'var(--bg-elevated)',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <img
              src={user?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${user?.id || 'pilot'}`}
              alt=""
              style={{ width: '100%', height: '100%' }}
            />
          </div>
          <span
            style={{
              maxWidth: '120px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {user?.name || 'Account'}
          </span>
        </button>
      </div>
    </header>
  );
};
