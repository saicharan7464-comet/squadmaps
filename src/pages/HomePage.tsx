import React, { useState, useEffect } from 'react';
import {
  Navigation,
  Users,
  MapPin,
  Bell,
  ArrowRight,
  QrCode,
  Clipboard,
  Check,
  X,
  Share2
} from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext';
import { useSquad } from '../features/squad/SquadContext';
import { parseSquadId, getInviteUrl } from '../utils/inviteUrl';
import { QRScannerModal } from '../components/common/QRScannerModal';

interface HomePageProps {
  onOpenMap?: () => void;
  onOpenItinerary?: () => void;
  onStartNavigating: () => void;
  onCreateSquad: () => void;
  onJoinSquad: (squadId: string) => void;
  onOpenAccount?: () => void;
}

const FEATURES = [
  { icon: Navigation, title: 'Shared route', desc: 'One path for the whole group' },
  { icon: Users, title: 'Live distance', desc: 'Real-time gap between riders' },
  { icon: Bell, title: 'Gap alerts', desc: 'Notifies when someone falls behind' },
  { icon: MapPin, title: 'Regroup stops', desc: 'Drop a pin and vote in one tap' }
];

export const HomePage: React.FC<HomePageProps> = ({
  onOpenMap,
  onOpenItinerary,
  onStartNavigating,
  onCreateSquad,
  onJoinSquad
}) => {
  const { user, updateProfileName } = useAuth();
  const { squad, members } = useSquad();

  const [inputSquadId, setInputSquadId] = useState('');
  const [joinUserName, setJoinUserName] = useState(user?.name || '');
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (user?.name && !joinUserName) {
      setJoinUserName(user.name);
    }
  }, [user?.name]);

  const handleInputChange = (val: string) => {
    setFeedback(null);
    const parsed = parseSquadId(val);
    if (parsed && (val.includes('http') || val.includes('/') || val.includes('join'))) {
      setInputSquadId(parsed);
      setFeedback({ text: `Code: ${parsed}` });
    } else {
      setInputSquadId(val.toUpperCase());
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        const parsed = parseSquadId(text);
        if (parsed) {
          setInputSquadId(parsed);
          setFeedback({ text: `Code: ${parsed}` });
        } else {
          setInputSquadId(text.trim());
          setFeedback({ text: 'Invalid squad code', isError: true });
        }
      }
    } catch {
      setFeedback({ text: 'Paste code directly', isError: true });
    }
  };

  const handleJoinSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsed = parseSquadId(inputSquadId);
    if (!parsed) {
      setFeedback({ text: 'Enter a valid code', isError: true });
      return;
    }

    if (joinUserName.trim()) {
      updateProfileName(joinUserName.trim());
    }

    setShowJoinModal(false);
    onJoinSquad(parsed);
  };

  const handleScanSuccess = (scannedSquadId: string) => {
    setShowScanner(false);
    setInputSquadId(scannedSquadId);
    if (joinUserName.trim()) {
      updateProfileName(joinUserName.trim());
    }
    setShowJoinModal(false);
    onJoinSquad(scannedSquadId);
  };

  const handleCopyActiveInvite = () => {
    if (!squad) return;
    navigator.clipboard.writeText(getInviteUrl(squad.squadId));
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div
      className="page-scroll-container mobile-no-overflow"
      style={{
        width: '100%',
        height: '100%',
        overflowY: 'auto',
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)'
      }}
    >
      <div
        style={{
          padding: '24px 24px 80px',
          maxWidth: '1120px',
          margin: '0 auto',
          width: '100%',
          boxSizing: 'border-box'
        }}
      >
        {/* Active Squad Banner */}
        {squad && (
          <div
            className="surface-card animate-slide-down"
            style={{
              padding: '16px 20px',
              marginBottom: '24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
              <span className="status-beacon-live" />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '15px', fontWeight: 500, color: 'var(--text-primary)' }}>
                    {squad.name || squad.destination}
                  </span>
                  <span className="font-mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {squad.squadId}
                  </span>
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {squad.destination} · {members.length} {members.length === 1 ? 'rider' : 'riders'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleCopyActiveInvite}
                style={{ height: '36px', fontSize: '13px', padding: '0 12px' }}
              >
                {copiedLink ? <Check size={15} strokeWidth={1.5} color="var(--status-live)" /> : <Share2 size={15} strokeWidth={1.5} />}
                <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={onOpenMap || onStartNavigating}
                style={{ height: '36px', fontSize: '13px', padding: '0 14px' }}
              >
                <span>Resume</span>
                <ArrowRight size={15} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}

        {/* Asymmetric Hero Split */}
        <section
          className="animate-fade-in"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))',
            gap: '48px',
            alignItems: 'center',
            padding: '32px 0 48px'
          }}
        >
          {/* Left: Headline & Actions */}
          <div style={{ maxWidth: '460px' }}>
            <h1
              style={{
                fontSize: 'clamp(36px, 5vw, 56px)',
                fontWeight: 500,
                lineHeight: 1.06,
                letterSpacing: '-0.03em',
                color: 'var(--text-primary)',
                margin: 0
              }}
            >
              One route.
              <br />
              <span style={{ color: 'var(--text-secondary)' }}>Every rider.</span>
            </h1>

            <p
              style={{
                fontSize: '16px',
                lineHeight: 1.5,
                color: 'var(--text-secondary)',
                margin: '16px 0 28px',
                maxWidth: '340px'
              }}
            >
              Group navigation with live gaps and regroup pins.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={onCreateSquad}
                style={{ height: '44px', padding: '0 20px', fontSize: '14px' }}
              >
                <span>Start squad</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowJoinModal(true)}
                style={{ height: '44px', padding: '0 20px', fontSize: '14px' }}
              >
                <span>Join squad</span>
              </button>

              {onOpenItinerary && (
                <button
                  type="button"
                  className="btn-cyan"
                  onClick={onOpenItinerary}
                  style={{ height: '44px', padding: '0 20px', fontSize: '14px' }}
                >
                  <span>Smart Itinerary</span>
                </button>
              )}

              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowScanner(true)}
                style={{ width: '44px', height: '44px' }}
                title="Scan QR"
                aria-label="Scan QR"
              >
                <QrCode size={18} strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {/* Right: Reserved for future user travel stats */}
          <div style={{ minHeight: '280px' }} aria-hidden="true" />
        </section>

        {/* Minimal Feature Strip */}
        <section
          style={{
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: '32px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '24px'
          }}
        >
          {FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <Icon size={16} strokeWidth={1.5} color="var(--text-muted)" />
                <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)' }}>
                  {item.title}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                  {item.desc}
                </div>
              </div>
            );
          })}
        </section>
      </div>

      {/* Join Modal */}
      {showJoinModal && (
        <div className="modal-overlay" onClick={() => setShowJoinModal(false)}>
          <div
            className="surface-card animate-modal-in"
            style={{
              width: '100%',
              maxWidth: '380px',
              padding: '24px',
              position: 'relative',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              boxShadow: 'var(--shadow-lg)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '18px', fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>
                Join squad
              </h2>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                className="btn-ghost"
                style={{ width: '32px', height: '32px', padding: 0 }}
                aria-label="Close"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleJoinSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label
                  htmlFor="join-callsign-input"
                  style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}
                >
                  Name
                </label>
                <input
                  id="join-callsign-input"
                  type="text"
                  className="input-base"
                  value={joinUserName}
                  onChange={(e) => setJoinUserName(e.target.value)}
                  placeholder="Your name"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="join-squad-code-input"
                  style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}
                >
                  Code or link
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    id="join-squad-code-input"
                    type="text"
                    className="input-base font-mono"
                    value={inputSquadId}
                    onChange={(e) => handleInputChange(e.target.value)}
                    placeholder="SQ-92A4"
                    autoFocus
                    required
                  />
                  <button
                    type="button"
                    onClick={handlePasteClipboard}
                    className="btn-secondary"
                    style={{ width: '40px', padding: 0, flexShrink: 0 }}
                    title="Paste"
                    aria-label="Paste"
                  >
                    <Clipboard size={16} strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowScanner(true)}
                    className="btn-secondary"
                    style={{ width: '40px', padding: 0, flexShrink: 0 }}
                    title="Scan QR"
                    aria-label="Scan QR"
                  >
                    <QrCode size={16} strokeWidth={1.5} />
                  </button>
                </div>
              </div>

              {feedback && (
                <div
                  style={{
                    fontSize: '12px',
                    color: feedback.isError ? 'var(--status-alert)' : 'var(--status-live)'
                  }}
                >
                  {feedback.text}
                </div>
              )}

              <button type="submit" className="btn-primary" style={{ width: '100%', height: '40px', marginTop: '4px' }}>
                <span>Join</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </button>
            </form>
          </div>
        </div>
      )}

      <QRScannerModal
        isOpen={showScanner}
        onClose={() => setShowScanner(false)}
        onScanSuccess={handleScanSuccess}
      />
    </div>
  );
};
