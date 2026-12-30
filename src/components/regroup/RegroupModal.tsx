import React, { useState } from 'react';
import { LatLng } from '../../types/navigation';
import { RegroupPoint } from '../../types/squad';
import { X, ThumbsUp, ThumbsDown } from 'lucide-react';

interface RegroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeRegroupPoint: RegroupPoint | null;
  totalMembers: number;
  currentUserId: string;
  userLocation: LatLng | null;
  onPropose: (name: string, coords: LatLng) => void;
  onVote: (accept: boolean) => void;
}

export const RegroupModal: React.FC<RegroupModalProps> = ({
  isOpen,
  onClose,
  activeRegroupPoint,
  totalMembers,
  currentUserId,
  userLocation,
  onPropose,
  onVote
}) => {
  const [pointName, setPointName] = useState('');

  if (!isOpen) return null;

  const handlePropose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pointName.trim() || !userLocation) return;
    onPropose(pointName.trim(), userLocation);
    setPointName('');
  };

  const userVote = activeRegroupPoint?.votes?.[currentUserId];
  const yesVotes = activeRegroupPoint
    ? Object.values(activeRegroupPoint.votes).filter(Boolean).length
    : 0;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="surface-card animate-modal-in"
        style={{
          width: '100%',
          maxWidth: '380px',
          padding: '24px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-medium)',
          boxShadow: 'var(--shadow-lg)'
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="regroup-modal-title"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h3 id="regroup-modal-title" style={{ fontSize: '18px', fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>
            Regroup
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost"
            aria-label="Close"
            style={{ width: '32px', height: '32px', padding: 0 }}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {activeRegroupPoint && activeRegroupPoint.status === 'proposed' && (
          <div
            style={{
              padding: '16px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'var(--bg-primary)',
              marginBottom: '20px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', color: 'var(--status-warning)' }}>Proposal</span>
              <span className="font-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                {yesVotes}/{totalMembers}
              </span>
            </div>
            <div style={{ fontSize: '15px', fontWeight: 500, color: 'var(--text-primary)', marginTop: '6px' }}>
              {activeRegroupPoint.name}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {activeRegroupPoint.suggestedByName}
            </div>

            <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onVote(true)}
                style={{
                  flex: 1,
                  height: '34px',
                  fontSize: '13px',
                  borderColor: userVote === true ? 'rgba(76, 195, 138, 0.45)' : 'var(--border-subtle)',
                  color: userVote === true ? 'var(--status-live)' : 'var(--text-primary)',
                  backgroundColor: userVote === true ? 'var(--status-live-dim)' : 'var(--bg-elevated)'
                }}
              >
                <ThumbsUp size={14} strokeWidth={1.5} />
                <span>Yes</span>
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => onVote(false)}
                style={{
                  flex: 1,
                  height: '34px',
                  fontSize: '13px',
                  backgroundColor: userVote === false ? 'var(--status-alert-dim)' : 'var(--bg-elevated)',
                  borderColor: userVote === false ? 'rgba(229, 72, 77, 0.45)' : 'var(--border-subtle)',
                  color: userVote === false ? 'var(--status-alert)' : 'var(--text-secondary)'
                }}
              >
                <ThumbsDown size={14} strokeWidth={1.5} />
                <span>No</span>
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handlePropose} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            New stop at current location
          </label>
          <input
            type="text"
            value={pointName}
            onChange={(e) => setPointName(e.target.value)}
            placeholder="Place name"
            className="input-base"
          />
          <button
            type="submit"
            disabled={!pointName.trim() || !userLocation}
            className="btn-primary"
            style={{ width: '100%', height: '40px' }}
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
};
