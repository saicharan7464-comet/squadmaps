import React, { useState } from 'react';
import { Squad, SquadMember, SquadProgress } from '../../types/squad';
import { SquadMemberCard } from './SquadMemberCard';
import { getInviteUrl } from '../../utils/inviteUrl';
import {
  Share2,
  Copy,
  Check,
  Flag,
  MapPin,
  Eye,
  EyeOff,
  Settings,
  MessageSquare,
  X,
  Navigation
} from 'lucide-react';

interface SquadPanelProps {
  squad: Squad;
  members: SquadMember[];
  squadProgress: SquadProgress;
  currentUserId: string;
  isHost: boolean;
  isSharingPaused: boolean;
  onToggleSharing: () => void;
  onLocateMember: (member: SquadMember) => void;
  onProposeRegroup: () => void;
  onOpenSettings?: () => void;
  onOpenChat?: () => void;
  onClose?: () => void;
  onStartNavigation?: () => void;
  canStartNavigation?: boolean;
  hasUnreadMessages?: boolean;
}

export const SquadPanel: React.FC<SquadPanelProps> = ({
  squad,
  members,
  squadProgress,
  currentUserId,
  isHost,
  isSharingPaused,
  onToggleSharing,
  onLocateMember,
  onProposeRegroup,
  onOpenSettings,
  onOpenChat,
  onClose,
  onStartNavigation,
  canStartNavigation = false,
  hasUnreadMessages = false
}) => {
  const [copied, setCopied] = useState(false);

  const inviteUrl = getInviteUrl(squad.squadId);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsAppShare = () => {
    const text = encodeURIComponent(`Join ${squad.name || squad.destination} on SquadMaps: ${inviteUrl}`);
    window.open(`https://wa.me/?text=${text}`, '_blank');
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflowY: 'auto',
        gap: '16px',
        padding: '16px',
        boxSizing: 'border-box'
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="font-mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {squad.squadId}
            </span>
            <span style={{ color: 'var(--border-strong)' }}>·</span>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {squad.hostName}
            </span>
          </div>
          <h2
            style={{
              fontSize: '18px',
              fontWeight: 500,
              color: 'var(--text-primary)',
              margin: '4px 0 2px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {squad.name || squad.destination}
          </h2>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: 'var(--text-secondary)',
              fontSize: '13px'
            }}
          >
            <Flag size={13} strokeWidth={1.5} color="var(--text-muted)" />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {squad.destination}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
          {onOpenChat && (
            <button
              type="button"
              className="btn-ghost"
              onClick={onOpenChat}
              title="Chat"
              aria-label="Chat"
              style={{ width: '32px', height: '32px', padding: 0, position: 'relative' }}
            >
              <MessageSquare size={16} strokeWidth={1.5} />
              {hasUnreadMessages && (
                <span
                  style={{
                    position: 'absolute',
                    top: '6px',
                    right: '6px',
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--status-live)'
                  }}
                />
              )}
            </button>
          )}

          {isHost && onOpenSettings && (
            <button
              type="button"
              className="btn-ghost"
              onClick={onOpenSettings}
              title="Settings"
              aria-label="Settings"
              style={{ width: '32px', height: '32px', padding: 0 }}
            >
              <Settings size={16} strokeWidth={1.5} />
            </button>
          )}

          {onClose && (
            <button
              type="button"
              className="btn-ghost"
              onClick={onClose}
              title="Close"
              aria-label="Close"
              style={{ width: '32px', height: '32px', padding: 0 }}
            >
              <X size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* Start Navigation */}
      {canStartNavigation && onStartNavigation && (
        <button
          type="button"
          onClick={onStartNavigation}
          className="btn-primary"
          style={{ width: '100%', height: '40px', fontSize: '14px' }}
        >
          <Navigation size={15} strokeWidth={1.5} />
          <span>Start</span>
        </button>
      )}

      {/* Progress Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '8px',
          padding: '12px',
          borderRadius: 'var(--radius-sm)',
          backgroundColor: 'var(--bg-primary)',
          border: '1px solid var(--border-subtle)'
        }}
      >
        <div>
          <div className="font-mono" style={{ fontSize: '18px', fontWeight: 500, color: 'var(--text-primary)' }}>
            {squadProgress.totalMembers}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Total</div>
        </div>
        <div>
          <div className="font-mono" style={{ fontSize: '18px', fontWeight: 500, color: 'var(--status-live)' }}>
            {squadProgress.arrivedCount}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Arrived</div>
        </div>
        <div>
          <div className="font-mono" style={{ fontSize: '18px', fontWeight: 500, color: 'var(--accent-cyan)' }}>
            {squadProgress.enRouteCount}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Active</div>
        </div>
        <div>
          <div
            className="font-mono"
            style={{
              fontSize: '18px',
              fontWeight: 500,
              color: squadProgress.behindCount > 0 ? 'var(--status-alert)' : 'var(--text-muted)'
            }}
          >
            {squadProgress.behindCount}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Behind</div>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
        <button type="button" className="btn-secondary" onClick={handleCopyLink} style={{ height: '36px', fontSize: '13px', padding: '0 10px' }}>
          {copied ? <Check size={14} strokeWidth={1.5} color="var(--status-live)" /> : <Copy size={14} strokeWidth={1.5} />}
          <span>{copied ? 'Copied' : 'Copy link'}</span>
        </button>

        <button type="button" className="btn-secondary" onClick={handleWhatsAppShare} style={{ height: '36px', fontSize: '13px', padding: '0 10px' }}>
          <Share2 size={14} strokeWidth={1.5} />
          <span>Share</span>
        </button>

        <button type="button" className="btn-secondary" onClick={onProposeRegroup} style={{ height: '36px', fontSize: '13px', padding: '0 10px' }}>
          <MapPin size={14} strokeWidth={1.5} color="var(--status-warning)" />
          <span>Meet here</span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={onToggleSharing}
          style={{
            height: '36px',
            fontSize: '13px',
            padding: '0 10px',
            color: isSharingPaused ? 'var(--status-warning)' : 'var(--text-primary)'
          }}
        >
          {isSharingPaused ? <EyeOff size={14} strokeWidth={1.5} /> : <Eye size={14} strokeWidth={1.5} />}
          <span>{isSharingPaused ? 'Resume GPS' : 'Pause GPS'}</span>
        </button>
      </div>

      {/* Members */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-muted)' }}>
            Members
          </span>
          <span className="font-mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {members.length}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {members.map((member) => (
            <SquadMemberCard
              key={member.userId}
              member={member}
              isCurrentUser={member.userId === currentUserId}
              onLocate={onLocateMember}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
