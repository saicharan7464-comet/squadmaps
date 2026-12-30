import React, { useState, useEffect } from 'react';
import { Squad } from '../types/squad';
import { LatLng } from '../types/navigation';
import { squadDataService } from '../services/squad/squadDataService';
import { formatDistance, formatDuration } from '../utils/format';
import { useAuth } from '../features/auth/AuthContext';
import { useSquad } from '../features/squad/SquadContext';
import { Flag, ShieldCheck, AlertCircle } from 'lucide-react';

interface JoinSquadPageProps {
  squadId: string;
  onJoinSuccess: (squad: Squad) => void;
  onCancel: () => void;
  onRequestLocation: () => Promise<boolean>;
}

export const JoinSquadPage: React.FC<JoinSquadPageProps> = ({
  squadId,
  onJoinSuccess,
  onCancel
}) => {
  const { user, loginAsGuest, updateProfileName } = useAuth();
  const { joinSquad } = useSquad();
  const [squad, setSquad] = useState<Squad | null>(null);
  const [memberCount, setMemberCount] = useState<number>(1);
  const [memberName, setMemberName] = useState<string>('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  useEffect(() => {
    const fetchSquadDetails = async () => {
      setIsLoading(true);
      try {
        const found = await squadDataService.getSquad(squadId);
        if (!found) {
          setError(`Squad ${squadId} not found`);
        } else if (found.status === 'ended') {
          setError('Session ended');
        } else {
          setSquad(found);
          const members = await squadDataService.getMembers(squadId);
          setMemberCount(members.length || 1);
        }
      } catch {
        setError('Could not load squad');
      } finally {
        setIsLoading(false);
      }
    };

    fetchSquadDetails();
  }, [squadId]);

  const handleJoinClick = () => {
    if (!memberName.trim()) {
      setNameError('Enter your name');
      return;
    }
    setNameError(null);
    setShowPermissionDialog(true);
  };

  const handleConfirmJoinWithLocation = async () => {
    if (!memberName.trim()) {
      setNameError('Enter your name');
      return;
    }
    const finalName = memberName.trim();
    setIsJoining(true);
    let coords: LatLng | undefined;
    try {
      if ('geolocation' in navigator) {
        coords = await new Promise<LatLng | undefined>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
            () => resolve(undefined),
            { timeout: 5000, maximumAge: 60000 }
          );
        });
      }
      let currentUser = user;
      if (!currentUser) {
        currentUser = await loginAsGuest(finalName);
      } else {
        updateProfileName(finalName);
      }
      if (squad) {
        const joined = await joinSquad(squad.squadId, coords, finalName);
        if (joined) {
          onJoinSuccess(squad);
        } else {
          setError('Could not join');
        }
      }
    } catch (err) {
      console.warn('Location permission or join error:', err);
      if (squad) {
        try {
          const fallbackName = memberName.trim() || user?.name || 'Member';
          if (!user) await loginAsGuest(fallbackName);
          else updateProfileName(fallbackName);
          const joined = await joinSquad(squad.squadId, undefined, fallbackName);
          if (joined) {
            onJoinSuccess(squad);
          } else {
            setError('Could not join');
          }
        } catch {
          setError('Could not join');
        }
      }
    } finally {
      setIsJoining(false);
    }
  };

  if (isLoading) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '12px',
          backgroundColor: 'var(--bg-canvas)'
        }}
      >
        <div
          className="animate-spin"
          style={{
            width: '28px',
            height: '28px',
            borderRadius: '50%',
            border: '2px solid var(--border-medium)',
            borderTopColor: 'var(--text-primary)'
          }}
        />
        <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Loading</span>
      </div>
    );
  }

  if (error || !squad) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'var(--bg-canvas)',
          padding: '24px'
        }}
      >
        <div
          className="surface-card"
          style={{
            maxWidth: '380px',
            width: '100%',
            padding: '28px 24px',
            textAlign: 'center'
          }}
        >
          <AlertCircle size={24} strokeWidth={1.5} color="var(--status-alert)" style={{ marginBottom: '12px' }} />
          <h2 style={{ fontSize: '18px', fontWeight: 500, color: 'var(--text-primary)', marginBottom: '6px' }}>
            Unavailable
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px' }}>
            {error || 'Invalid invite link'}
          </p>
          <button onClick={onCancel} className="btn-primary" style={{ width: '100%', height: '40px' }}>
            Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="page-scroll-container mobile-no-overflow"
      style={{
        width: '100%',
        height: '100%',
        overflowY: 'auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'var(--bg-canvas)',
        padding: '24px 16px calc(80px + env(safe-area-inset-bottom, 16px))',
        boxSizing: 'border-box'
      }}
    >
      <div
        className="surface-card animate-modal-in"
        style={{
          maxWidth: '440px',
          width: '100%',
          padding: '24px',
          border: '1px solid var(--border-medium)',
          boxShadow: 'var(--shadow-lg)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Invite</span>
          <span className="font-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {squad.squadId}
          </span>
        </div>

        <h1 style={{ fontSize: '22px', fontWeight: 500, color: 'var(--text-primary)', lineHeight: 1.2, margin: 0 }}>
          {squad.name || squad.destination}
        </h1>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px', marginBottom: '20px' }}>
          Host: {squad.hostName}
        </p>

        {/* Trip Summary */}
        <div
          style={{
            padding: '16px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            marginBottom: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <Flag size={16} strokeWidth={1.5} color="var(--text-muted)" style={{ flexShrink: 0 }} />
            <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {squad.destination}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Distance</div>
              <div className="font-mono" style={{ fontSize: '15px', fontWeight: 500, color: 'var(--text-primary)', marginTop: '2px' }}>
                {formatDistance(squad.canonicalRoute.distance)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Duration</div>
              <div className="font-mono" style={{ fontSize: '15px', fontWeight: 500, color: 'var(--text-primary)', marginTop: '2px' }}>
                {formatDuration(squad.canonicalRoute.duration)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Riders</div>
              <div className="font-mono" style={{ fontSize: '15px', fontWeight: 500, color: 'var(--text-primary)', marginTop: '2px' }}>
                {memberCount}
              </div>
            </div>
          </div>
        </div>

        {/* Name Input */}
        <div style={{ marginBottom: '20px' }}>
          <label
            htmlFor="join-member-name"
            style={{
              fontSize: '12px',
              color: nameError ? 'var(--status-alert)' : 'var(--text-secondary)',
              display: 'block',
              marginBottom: '6px'
            }}
          >
            Your name
          </label>
          <input
            id="join-member-name"
            type="text"
            value={memberName}
            onChange={(e) => {
              setMemberName(e.target.value);
              if (nameError) setNameError(null);
            }}
            placeholder="Name"
            className="input-base"
            style={{ borderColor: nameError ? 'var(--status-alert)' : undefined }}
            autoFocus
            autoComplete="nickname"
          />
          {nameError && (
            <p style={{ fontSize: '12px', color: 'var(--status-alert)', marginTop: '6px' }}>
              {nameError}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" onClick={onCancel} className="btn-secondary" style={{ flex: 1, height: '40px' }}>
            Cancel
          </button>
          <button type="button" onClick={handleJoinClick} className="btn-primary" style={{ flex: 2, height: '40px' }}>
            Join
          </button>
        </div>
      </div>

      {/* Location Permission Dialog */}
      {showPermissionDialog && (
        <div className="modal-overlay">
          <div
            className="surface-card animate-modal-in"
            style={{
              maxWidth: '380px',
              width: '100%',
              padding: '24px',
              textAlign: 'center',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              boxShadow: 'var(--shadow-lg)'
            }}
            role="dialog"
            aria-modal="true"
          >
            <ShieldCheck size={24} strokeWidth={1.5} color="var(--text-primary)" style={{ marginBottom: '12px' }} />
            <h3 style={{ fontSize: '16px', fontWeight: 500, color: 'var(--text-primary)', marginBottom: '6px' }}>
              Location access
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '20px' }}>
              Shared only during this session. Pause anytime.
            </p>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setShowPermissionDialog(false)}
                className="btn-secondary"
                style={{ flex: 1, height: '40px' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmJoinWithLocation}
                disabled={isJoining}
                className="btn-primary"
                style={{ flex: 2, height: '40px' }}
              >
                {isJoining ? 'Joining' : 'Allow & join'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
