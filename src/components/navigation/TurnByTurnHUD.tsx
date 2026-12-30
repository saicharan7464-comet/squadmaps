import React from 'react';
import { RouteStep } from '../../types/navigation';
import { formatDistance, formatDuration } from '../../utils/format';
import {
  CornerUpLeft,
  CornerUpRight,
  ArrowUp,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  AlertTriangle,
  Users,
  MessageSquare
} from 'lucide-react';

interface TurnByTurnHUDProps {
  currentStep: RouteStep | null;
  nextStep: RouteStep | null;
  distanceToNextStep: number;
  distanceRemaining: number;
  durationRemaining: number;
  etaString: string;
  currentSpeed: number;
  isOffRoute: boolean;
  voiceMuted: boolean;
  onToggleVoice: () => void;
  onExitNavigation: () => void;
  squadMemberCount?: number;
  onToggleSquad?: () => void;
  isSquadOpen?: boolean;
  onToggleChat?: () => void;
  isChatOpen?: boolean;
  hasUnreadMessages?: boolean;
}

export const TurnByTurnHUD: React.FC<TurnByTurnHUDProps> = ({
  currentStep,
  nextStep,
  distanceToNextStep,
  distanceRemaining,
  durationRemaining,
  etaString,
  currentSpeed,
  isOffRoute,
  voiceMuted,
  onToggleVoice,
  onExitNavigation,
  squadMemberCount,
  onToggleSquad,
  isSquadOpen = false,
  onToggleChat,
  isChatOpen = false,
  hasUnreadMessages = false
}) => {
  const renderManeuverIcon = (step: RouteStep | null) => {
    if (!step) return <ArrowUp size={24} strokeWidth={1.75} color="var(--text-primary)" />;
    const type = step.maneuver.type?.toLowerCase() || '';
    const modifier = step.maneuver.modifier?.toLowerCase() || '';

    if (modifier.includes('left')) return <CornerUpLeft size={24} strokeWidth={1.75} color="var(--text-primary)" />;
    if (modifier.includes('right')) return <CornerUpRight size={24} strokeWidth={1.75} color="var(--text-primary)" />;
    if (type.includes('roundabout') || modifier.includes('u-turn')) return <RotateCcw size={24} strokeWidth={1.75} color="var(--text-primary)" />;
    return <ArrowUp size={24} strokeWidth={1.75} color="var(--text-primary)" />;
  };

  return (
    <>
      {/* Top Maneuver Banner */}
      <div
        style={{
          position: 'absolute',
          top: '16px',
          left: '16px',
          right: '16px',
          zIndex: 'var(--z-hud)',
          maxWidth: '520px',
          margin: '0 auto',
          pointerEvents: 'auto'
        }}
      >
        <div
          className="surface-card animate-slide-down"
          style={{
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            backgroundColor: isOffRoute ? 'var(--status-alert)' : 'var(--bg-primary)',
            borderColor: isOffRoute ? 'var(--status-alert)' : 'var(--border-medium)',
            boxShadow: 'var(--shadow-lg)'
          }}
        >
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: isOffRoute ? 'rgba(255,255,255,0.16)' : 'var(--bg-elevated)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            {isOffRoute ? (
              <AlertTriangle size={20} strokeWidth={1.75} color="#ffffff" />
            ) : (
              renderManeuverIcon(currentStep)
            )}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            {isOffRoute ? (
              <>
                <div style={{ fontSize: '14px', fontWeight: 500, color: '#ffffff' }}>Off route</div>
                <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.8)' }}>Rerouting</div>
              </>
            ) : (
              <>
                <div className="font-mono" style={{ fontSize: '12px', fontWeight: 500, color: 'var(--accent-cyan)' }}>
                  {formatDistance(distanceToNextStep)}
                </div>
                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 500,
                    lineHeight: 1.25,
                    color: 'var(--text-primary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {currentStep?.instruction || 'Continue'}
                </div>
                {nextStep && (
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    Then {nextStep.instruction}
                  </div>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            className="btn-icon"
            onClick={onToggleVoice}
            title={voiceMuted ? 'Unmute' : 'Mute'}
            aria-label={voiceMuted ? 'Unmute' : 'Mute'}
            style={{ width: '36px', height: '36px', flexShrink: 0 }}
          >
            {voiceMuted ? (
              <VolumeX size={16} strokeWidth={1.5} color="var(--status-alert)" />
            ) : (
              <Volume2 size={16} strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>

      {/* Speedometer */}
      <div
        style={{
          position: 'absolute',
          left: '16px',
          bottom: '92px',
          zIndex: 'var(--z-hud)',
          pointerEvents: 'auto'
        }}
      >
        <div
          className="surface-card"
          style={{
            padding: '8px 12px',
            textAlign: 'center',
            minWidth: '60px',
            backgroundColor: 'var(--bg-primary)',
            borderColor: currentSpeed > 80 ? 'var(--status-warning)' : 'var(--border-medium)',
            boxShadow: 'var(--shadow-md)'
          }}
        >
          <div
            className="font-mono"
            style={{
              fontSize: '24px',
              fontWeight: 500,
              color: currentSpeed > 80 ? 'var(--status-warning)' : 'var(--text-primary)',
              lineHeight: 1
            }}
          >
            {Math.round(currentSpeed)}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
            km/h
          </div>
        </div>
      </div>

      {/* Bottom Trip Bar */}
      <div
        style={{
          position: 'absolute',
          bottom: '16px',
          left: '16px',
          right: '16px',
          zIndex: 'var(--z-hud)',
          maxWidth: '520px',
          margin: '0 auto',
          pointerEvents: 'auto'
        }}
      >
        <div
          className="surface-card animate-slide-up"
          style={{
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            backgroundColor: 'var(--bg-primary)',
            borderColor: 'var(--border-medium)',
            boxShadow: 'var(--shadow-lg)'
          }}
        >
          <div>
            <div className="font-mono" style={{ fontSize: '20px', fontWeight: 500, color: 'var(--status-live)', lineHeight: 1 }}>
              {formatDuration(durationRemaining)}
            </div>
            <div className="font-mono" style={{ display: 'flex', gap: '8px', marginTop: '4px', fontSize: '12px', color: 'var(--text-secondary)' }}>
              <span>{formatDistance(distanceRemaining)}</span>
              <span style={{ color: 'var(--border-strong)' }}>·</span>
              <span>{etaString || '--:--'}</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {onToggleSquad && (
              <button
                type="button"
                onClick={onToggleSquad}
                className="btn-secondary"
                aria-label="Squad"
                style={{
                  height: '36px',
                  padding: '0 12px',
                  fontSize: '13px',
                  backgroundColor: isSquadOpen ? 'var(--accent-primary-dim)' : 'var(--bg-elevated)',
                  borderColor: isSquadOpen ? 'var(--border-active)' : 'var(--border-subtle)',
                  color: isSquadOpen ? 'var(--accent-cyan)' : 'var(--text-primary)'
                }}
              >
                <Users size={15} strokeWidth={1.5} />
                <span className="font-mono">{squadMemberCount ?? ''}</span>
              </button>
            )}

            {onToggleChat && (
              <button
                type="button"
                onClick={onToggleChat}
                className="btn-secondary"
                aria-label="Chat"
                style={{
                  height: '36px',
                  padding: '0 10px',
                  fontSize: '13px',
                  position: 'relative',
                  backgroundColor: isChatOpen ? 'var(--accent-primary-dim)' : 'var(--bg-elevated)',
                  borderColor: isChatOpen ? 'var(--border-active)' : 'var(--border-subtle)'
                }}
              >
                <MessageSquare size={15} strokeWidth={1.5} />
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

            <button
              type="button"
              onClick={onExitNavigation}
              className="btn-danger"
              aria-label="Exit"
              style={{ height: '36px', padding: '0 12px', fontSize: '13px' }}
            >
              <X size={15} strokeWidth={1.5} />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
