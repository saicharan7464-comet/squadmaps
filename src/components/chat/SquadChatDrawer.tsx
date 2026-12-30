import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage, QuickActionType } from '../../types/chat';
import { Send, X, Clock, Coffee, Fuel, AlertTriangle, CheckCircle, Navigation } from 'lucide-react';

interface SquadChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  messages: ChatMessage[];
  currentUserId: string;
  onSendMessage: (text: string, quickAction?: QuickActionType) => void;
}

const QUICK_ACTIONS: { id: QuickActionType; label: string; icon: any }[] = [
  { id: 'wait_for_me', label: 'Wait', icon: Clock },
  { id: 'stopping', label: 'Stopping', icon: AlertTriangle },
  { id: 'fuel_stop', label: 'Fuel', icon: Fuel },
  { id: 'food_stop', label: 'Food', icon: Coffee },
  { id: 'reached', label: 'Arrived', icon: CheckCircle },
  { id: 'meet_here', label: 'Meet here', icon: Navigation }
];

export const SquadChatDrawer: React.FC<SquadChatDrawerProps> = ({
  isOpen,
  onClose,
  messages,
  currentUserId,
  onSendMessage
}) => {
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  if (!isOpen) return null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    onSendMessage(inputText.trim());
    setInputText('');
  };

  return (
    <div
      className="modal-overlay"
      style={{
        justifyContent: 'flex-end',
        alignItems: 'stretch',
        padding: 0,
        zIndex: 'var(--z-bottom-sheet)'
      }}
      onClick={onClose}
    >
      <div
        className="animate-modal-in"
        style={{
          width: '100%',
          maxWidth: '380px',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'var(--bg-primary)',
          borderLeft: '1px solid var(--border-medium)',
          boxShadow: 'var(--shadow-lg)'
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Chat"
      >
        {/* Header */}
        <div
          style={{
            height: '56px',
            padding: '0 16px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>
              Chat
            </h3>
            <span className="status-beacon-live" />
          </div>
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

        {/* Quick Actions */}
        <div
          style={{
            padding: '10px 16px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            gap: '6px',
            overflowX: 'auto',
            scrollbarWidth: 'none'
          }}
        >
          {QUICK_ACTIONS.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.id}
                type="button"
                onClick={() => onSendMessage(qa.label, qa.id)}
                className="btn-secondary"
                style={{
                  height: '28px',
                  padding: '0 10px',
                  fontSize: '12px',
                  gap: '5px',
                  whiteSpace: 'nowrap',
                  borderRadius: 'var(--radius-xs)'
                }}
              >
                <Icon size={12} strokeWidth={1.5} color="var(--text-secondary)" />
                <span>{qa.label}</span>
              </button>
            );
          })}
        </div>

        {/* Messages */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            backgroundColor: 'var(--bg-canvas)'
          }}
        >
          {messages.length === 0 ? (
            <div style={{ margin: 'auto', color: 'var(--text-muted)', fontSize: '13px' }}>
              No messages
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.senderId === currentUserId;
              const isAlert = msg.type === 'alert' || msg.type === 'quick_action';
              const time = new Date(msg.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

              return (
                <div
                  key={msg.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignSelf: isMe ? 'flex-end' : 'flex-start',
                    maxWidth: '82%'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      marginBottom: '4px',
                      alignSelf: isMe ? 'flex-end' : 'flex-start'
                    }}
                  >
                    {!isMe && (
                      <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)' }}>
                        {msg.senderName || 'Rider'}
                      </span>
                    )}
                    <span className="font-mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {time}
                    </span>
                  </div>

                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: isMe ? 'var(--accent-primary)' : 'var(--bg-surface)',
                      color: isMe ? '#ffffff' : 'var(--text-primary)',
                      border: isAlert && !isMe ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                      fontSize: '13px',
                      fontWeight: isAlert ? 500 : 400,
                      wordBreak: 'break-word'
                    }}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={handleSend}
          style={{
            padding: '12px 16px',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            gap: '8px',
            backgroundColor: 'var(--bg-primary)'
          }}
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Message"
            className="input-base"
            style={{ flex: 1, height: '38px' }}
          />
          <button
            type="submit"
            disabled={!inputText.trim()}
            className="btn-primary"
            aria-label="Send"
            style={{ width: '38px', height: '38px', padding: 0, flexShrink: 0 }}
          >
            <Send size={15} strokeWidth={1.5} />
          </button>
        </form>
      </div>
    </div>
  );
};
