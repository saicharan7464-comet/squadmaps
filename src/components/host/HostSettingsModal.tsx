import React, { useState } from 'react';
import { Squad, SquadMember } from '../../types/squad';
import { QRCodeSVG } from 'qrcode.react';
import { getInviteUrl } from '../../utils/inviteUrl';
import { X, UserX, Copy, Check } from 'lucide-react';

interface HostSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  squad: Squad;
  members: SquadMember[];
  currentUserId: string;
  onRenameSquad: (name: string) => void;
  onRemoveMember: (userId: string) => void;
  onEndSquad: () => void | Promise<void>;
}

export const HostSettingsModal: React.FC<HostSettingsModalProps> = ({
  isOpen,
  onClose,
  squad,
  members,
  currentUserId,
  onRenameSquad,
  onRemoveMember,
  onEndSquad
}) => {
  const [squadName, setSquadName] = useState(squad.name);
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [isEnding, setIsEnding] = useState(false);

  const handleEndSquad = async () => {
    setIsEnding(true);
    try {
      await onEndSquad();
      onClose();
    } catch (err) {
      console.error('Failed to end squad session:', err);
    } finally {
      setIsEnding(false);
      setConfirmEnd(false);
    }
  };

  if (!isOpen) return null;

  const inviteUrl = getInviteUrl(squad.squadId);

  const handleRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (squadName.trim() && squadName !== squad.name) {
      onRenameSquad(squadName.trim());
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="surface-card animate-modal-in"
        style={{
          width: '100%',
          maxWidth: '440px',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '24px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-medium)',
          boxShadow: 'var(--shadow-lg)'
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="host-controls-title"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h3 id="host-controls-title" style={{ fontSize: '18px', fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>
            Settings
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

        {/* Rename */}
        <form onSubmit={handleRename} style={{ marginBottom: '20px' }}>
          <label htmlFor="host-squad-name" style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
            Name
          </label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              id="host-squad-name"
              type="text"
              value={squadName}
              onChange={(e) => setSquadName(e.target.value)}
              className="input-base"
              style={{ flex: 1, height: '38px' }}
            />
            <button
              type="submit"
              disabled={squadName === squad.name}
              className="btn-primary"
              style={{ height: '38px', padding: '0 14px', fontSize: '13px', flexShrink: 0 }}
            >
              Save
            </button>
          </div>
        </form>

        {/* Invite QR */}
        <div
          style={{
            padding: '16px',
            marginBottom: '20px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            backgroundColor: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-sm)'
          }}
        >
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
            Invite QR
          </div>
          <div style={{ background: '#ffffff', padding: '12px', borderRadius: 'var(--radius-sm)', display: 'inline-block' }}>
            <QRCodeSVG value={inviteUrl} size={136} level="M" />
          </div>
          <div className="font-mono" style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '12px', wordBreak: 'break-all' }}>
            {inviteUrl}
          </div>
          <button
            type="button"
            onClick={handleCopyLink}
            className="btn-secondary"
            style={{ marginTop: '12px', height: '34px', fontSize: '13px', padding: '0 14px' }}
          >
            {copied ? <Check size={14} strokeWidth={1.5} color="var(--status-live)" /> : <Copy size={14} strokeWidth={1.5} />}
            <span>{copied ? 'Copied' : 'Copy link'}</span>
          </button>
        </div>

        {/* Members */}
        <div style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Members</span>
            <span className="font-mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{members.length}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {members.map((m) => (
              <div
                key={m.userId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <img
                    src={m.profileImage}
                    alt={m.name}
                    style={{ width: '28px', height: '28px', borderRadius: '6px', background: 'var(--bg-elevated)' }}
                  />
                  <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {m.name}
                  </span>
                  {m.isHost && (
                    <span style={{ fontSize: '11px', color: 'var(--accent-cyan)' }}>Host</span>
                  )}
                </div>

                {!m.isHost && m.userId !== currentUserId && (
                  <button
                    type="button"
                    onClick={() => onRemoveMember(m.userId)}
                    title="Remove"
                    className="btn-ghost"
                    style={{ color: 'var(--status-alert)', padding: '4px 8px', fontSize: '12px' }}
                  >
                    <UserX size={14} strokeWidth={1.5} />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* End Session */}
        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
          {!confirmEnd ? (
            <button
              type="button"
              onClick={() => setConfirmEnd(true)}
              className="btn-danger"
              style={{ width: '100%', height: '38px', fontSize: '13px' }}
            >
              End squad
            </button>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', textAlign: 'center' }}>
              <p style={{ fontSize: '13px', color: 'var(--status-alert)', margin: 0 }}>
                End for everyone?
              </p>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setConfirmEnd(false)}
                  disabled={isEnding}
                  className="btn-secondary"
                  style={{ flex: 1, height: '36px' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleEndSquad}
                  disabled={isEnding}
                  style={{
                    flex: 1,
                    height: '36px',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--status-alert)',
                    color: '#ffffff',
                    fontWeight: 500
                  }}
                >
                  {isEnding ? 'Ending' : 'End'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
