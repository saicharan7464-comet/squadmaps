import React from 'react';
import { PlaceSuggestion } from '../../types/places';
import { ThumbsUp, ThumbsDown, MapPin, X } from 'lucide-react';

interface PlaceVotingBannerProps {
  suggestion: PlaceSuggestion;
  currentUserId: string;
  totalMembers: number;
  onVote: (suggestionId: string, vote: boolean) => void;
  onClose?: () => void;
}

export const PlaceVotingBanner: React.FC<PlaceVotingBannerProps> = ({
  suggestion,
  currentUserId,
  totalMembers,
  onVote,
  onClose
}) => {
  const userVote = suggestion.votes?.[currentUserId];
  const yesVotes = Object.values(suggestion.votes || {}).filter(Boolean).length;

  return (
    <div
      className="surface-card animate-slide-down"
      style={{
        padding: '12px 16px',
        backgroundColor: 'var(--bg-primary)',
        border: '1px solid var(--border-medium)',
        boxShadow: 'var(--shadow-lg)',
        pointerEvents: 'auto'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <MapPin size={15} strokeWidth={1.5} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {suggestion.createdByName} · Stop
            </div>
            <div
              style={{
                fontSize: '14px',
                fontWeight: 500,
                color: 'var(--text-primary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {suggestion.place.name}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <span className="font-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {yesVotes}/{totalMembers}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost"
              style={{ width: '28px', height: '28px', padding: 0 }}
              aria-label="Dismiss"
            >
              <X size={14} strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => onVote(suggestion.id, true)}
          style={{
            flex: 1,
            height: '32px',
            fontSize: '13px',
            backgroundColor: userVote === true ? 'var(--status-live-dim)' : 'var(--bg-elevated)',
            borderColor: userVote === true ? 'rgba(76, 195, 138, 0.4)' : 'var(--border-subtle)',
            color: userVote === true ? 'var(--status-live)' : 'var(--text-primary)'
          }}
        >
          <ThumbsUp size={14} strokeWidth={1.5} />
          <span>Yes</span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={() => onVote(suggestion.id, false)}
          style={{
            flex: 1,
            height: '32px',
            fontSize: '13px',
            backgroundColor: userVote === false ? 'var(--status-alert-dim)' : 'var(--bg-elevated)',
            borderColor: userVote === false ? 'rgba(229, 72, 77, 0.4)' : 'var(--border-subtle)',
            color: userVote === false ? 'var(--status-alert)' : 'var(--text-secondary)'
          }}
        >
          <ThumbsDown size={14} strokeWidth={1.5} />
          <span>No</span>
        </button>
      </div>
    </div>
  );
};
