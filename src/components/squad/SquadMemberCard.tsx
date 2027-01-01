import React from 'react';
import { SquadMember } from '../../types/squad';
import { formatDistance, formatSpeed, formatLastSeen } from '../../utils/format';
import { Locate } from 'lucide-react';

interface SquadMemberCardProps {
  member: SquadMember;
  isCurrentUser: boolean;
  onLocate: (member: SquadMember) => void;
}

export const SquadMemberCard: React.FC<SquadMemberCardProps> = ({
  member,
  isCurrentUser,
  onLocate
}) => {
  const isOffline = !member.online || member.status === 'offline';
  const isArrived = member.status === 'arrived';
  const isBehind = member.status === 'behind';
  const isPaused = member.locationSharingPaused;

  const statusColor = isArrived
    ? 'var(--status-live)'
    : isPaused
    ? 'var(--status-warning)'
    : isOffline
    ? 'var(--text-muted)'
    : isBehind
    ? 'var(--status-alert)'
    : 'var(--status-live)';

  const statusLabel = isArrived
    ? 'Arrived'
    : isPaused
    ? 'Paused'
    : isOffline
    ? formatLastSeen(member.lastUpdated)
    : isBehind
    ? 'Behind'
    : 'Live';

  return (
    <div
      style={{
        padding: '8px 10px',
        borderRadius: 'var(--radius-sm)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        backgroundColor: isCurrentUser ? 'var(--bg-elevated)' : 'var(--bg-primary)',
        border: '1px solid var(--border-subtle)'
      }}
    >
      {/* Identity */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
        <div style={{ position: 'relative', width: '32px', height: '32px', flexShrink: 0 }}>
          <img
            src={member.profileImage}
            alt={member.name}
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '8px',
              objectFit: 'cover',
              background: 'var(--bg-elevated)'
            }}
          />
          <span
            style={{
              position: 'absolute',
              bottom: '-1px',
              right: '-1px',
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: statusColor,
              border: '1.5px solid var(--bg-primary)'
            }}
          />
        </div>

        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span
              style={{
                fontWeight: 500,
                fontSize: '13px',
                color: 'var(--text-primary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {member.name}
            </span>
            {isCurrentUser && (
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>You</span>
            )}
            {member.isHost && (
              <span style={{ fontSize: '11px', color: 'var(--accent-cyan)' }}>Host</span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', fontSize: '12px', color: statusColor }}>
            <span>{statusLabel}</span>
            {!isCurrentUser && member.distanceFromUser !== undefined && (
              <span className="font-mono" style={{ color: 'var(--accent-cyan)' }}>
                · {formatDistance(member.distanceFromUser)} away
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Metrics & Locate */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
        <div className="font-mono" style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)' }}>
            {member.eta || '--:--'}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {formatSpeed(member.speed)}
          </div>
        </div>

        <button
          type="button"
          className="btn-ghost"
          onClick={() => onLocate(member)}
          title={`Locate ${member.name}`}
          aria-label={`Locate ${member.name}`}
          style={{ width: '32px', height: '32px', padding: 0 }}
        >
          <Locate size={15} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
};
