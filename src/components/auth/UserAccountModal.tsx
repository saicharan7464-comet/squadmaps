import React, { useState } from 'react';
import { useAuth } from '../../features/auth/AuthContext';
import {
  Eye,
  EyeOff,
  LogOut,
  Edit2,
  Check,
  X,
  RefreshCw,
  ArrowLeft
} from 'lucide-react';

interface UserAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UserAccountModal: React.FC<UserAccountModalProps> = ({ isOpen, onClose }) => {
  const {
    user,
    updateProfileName,
    loginWithEmail,
    registerWithEmail,
    logout
  } = useAuth();

  const [mode, setMode] = useState<'profile' | 'login' | 'signup'>('profile');
  const [editingName, setEditingName] = useState(false);
  const [callsignInput, setCallsignInput] = useState(user?.name || '');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [signupName, setSignupName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSaveCallsign = () => {
    if (callsignInput.trim()) {
      updateProfileName(callsignInput.trim());
      setEditingName(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!email.trim()) {
      setError('Enter email');
      return;
    }
    if (!password) {
      setError('Enter password');
      return;
    }

    setIsLoading(true);
    try {
      await loginWithEmail(email.trim(), password);
      setSuccess('Signed in');
      setPassword('');
      setTimeout(() => {
        setMode('profile');
        setSuccess(null);
      }, 900);
    } catch (err: any) {
      setError(err?.message || 'Invalid credentials');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanName = signupName.trim() || user?.name || '';
    const cleanEmail = email.trim();

    if (!cleanName) {
      setError('Enter name');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Invalid email');
      return;
    }
    if (!password || password.length < 8) {
      setError('Min 8 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords differ');
      return;
    }

    setIsLoading(true);
    try {
      await registerWithEmail(cleanEmail, password, cleanName);
      setSuccess('Account created');
      setPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setMode('profile');
        setSuccess(null);
      }, 900);
    } catch (err: any) {
      setError(err?.message || 'Sign up failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      onClose();
    } catch (err) {
      console.warn('Logout failed:', err);
    }
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 9999 }} onClick={onClose}>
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
        <button
          type="button"
          onClick={onClose}
          className="btn-ghost"
          style={{ position: 'absolute', top: '16px', right: '16px', width: '32px', height: '32px', padding: 0 }}
          aria-label="Close"
        >
          <X size={16} strokeWidth={1.5} />
        </button>

        {/* Profile */}
        {mode === 'profile' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', paddingRight: '32px' }}>
              <img
                src={user?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${user?.id || 'pilot'}`}
                alt={user?.name || 'Member'}
                style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: 'var(--bg-elevated)', flexShrink: 0 }}
              />

              <div style={{ flex: 1, minWidth: 0 }}>
                {editingName ? (
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="input-base"
                      value={callsignInput}
                      onChange={(e) => setCallsignInput(e.target.value)}
                      placeholder="Name"
                      autoFocus
                      maxLength={24}
                      style={{ height: '32px', padding: '0 8px', fontSize: '13px' }}
                    />
                    <button type="button" className="btn-primary" onClick={handleSaveCallsign} style={{ height: '32px', width: '32px', padding: 0 }} aria-label="Save">
                      <Check size={14} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => {
                        setCallsignInput(user?.name || '');
                        setEditingName(false);
                      }}
                      style={{ height: '32px', width: '32px', padding: 0 }}
                      aria-label="Cancel"
                    >
                      <X size={14} strokeWidth={1.5} />
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <h2 style={{ fontSize: '16px', fontWeight: 500, color: 'var(--text-primary)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {user?.name || 'Member'}
                    </h2>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => {
                        setCallsignInput(user?.name || '');
                        setEditingName(true);
                      }}
                      style={{ width: '24px', height: '24px', padding: 0 }}
                      aria-label="Edit name"
                    >
                      <Edit2 size={13} strokeWidth={1.5} />
                    </button>
                  </div>
                )}

                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {user?.isGuest ? 'Guest' : user?.email || 'Member'}
                </div>
              </div>
            </div>

            {user?.isGuest && (
              <div
                style={{
                  padding: '16px',
                  backgroundColor: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)'
                }}
              >
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                  Sign in to sync trips across devices.
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ flex: 1, height: '36px', fontSize: '13px' }}
                    onClick={() => {
                      setMode('signup');
                      setError(null);
                    }}
                  >
                    Sign up
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ flex: 1, height: '36px', fontSize: '13px' }}
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                  >
                    Sign in
                  </button>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                className="btn-ghost"
                onClick={handleLogout}
                style={{ fontSize: '13px', color: 'var(--status-alert)' }}
              >
                <LogOut size={14} strokeWidth={1.5} />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        )}

        {/* Login */}
        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button type="button" className="btn-ghost" onClick={() => setMode('profile')} style={{ width: '28px', height: '28px', padding: 0 }} aria-label="Back">
                <ArrowLeft size={15} strokeWidth={1.5} />
              </button>
              <h2 style={{ fontSize: '16px', fontWeight: 500, margin: 0 }}>Sign in</h2>
            </div>

            {error && <div style={{ fontSize: '12px', color: 'var(--status-alert)' }}>{error}</div>}
            {success && <div style={{ fontSize: '12px', color: 'var(--status-live)' }}>{success}</div>}

            <div>
              <label htmlFor="account-login-email" style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Email</label>
              <input id="account-login-email" name="email" type="email" autoComplete="email" className="input-base" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
            </div>

            <div>
              <label htmlFor="account-login-password" style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="account-login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="input-base"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  style={{ paddingRight: '38px' }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', color: 'var(--text-muted)', padding: 0 }}
                  aria-label="Toggle password"
                >
                  {showPassword ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={isLoading} className="btn-primary" style={{ width: '100%', height: '40px' }}>
              {isLoading ? <RefreshCw size={15} className="animate-spin" /> : 'Sign in'}
            </button>

            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              style={{ fontSize: '12px', alignSelf: 'center' }}
            >
              Sign up instead
            </button>
          </form>
        )}

        {/* Sign Up */}
        {mode === 'signup' && (
          <form onSubmit={handleSignUpSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button type="button" className="btn-ghost" onClick={() => setMode('profile')} style={{ width: '28px', height: '28px', padding: 0 }} aria-label="Back">
                <ArrowLeft size={15} strokeWidth={1.5} />
              </button>
              <h2 style={{ fontSize: '16px', fontWeight: 500, margin: 0 }}>Sign up</h2>
            </div>

            {error && <div style={{ fontSize: '12px', color: 'var(--status-alert)' }}>{error}</div>}
            {success && <div style={{ fontSize: '12px', color: 'var(--status-live)' }}>{success}</div>}

            <div>
              <label htmlFor="account-signup-name" style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Name</label>
              <input id="account-signup-name" name="name" type="text" autoComplete="nickname" className="input-base" value={signupName} onChange={(e) => setSignupName(e.target.value)} placeholder="Your name" required />
            </div>

            <div>
              <label htmlFor="account-signup-email" style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Email</label>
              <input id="account-signup-email" name="email" type="email" autoComplete="email" className="input-base" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
            </div>

            <div>
              <label htmlFor="account-signup-password" style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="account-signup-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="input-base"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  style={{ paddingRight: '38px' }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', color: 'var(--text-muted)', padding: 0 }}
                  aria-label="Toggle password"
                >
                  {showPassword ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="account-signup-confirm-password" style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>Confirm</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="account-signup-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="input-base"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  style={{ paddingRight: '38px' }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', color: 'var(--text-muted)', padding: 0 }}
                  aria-label="Toggle password"
                >
                  {showConfirmPassword ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={isLoading} className="btn-primary" style={{ width: '100%', height: '40px' }}>
              {isLoading ? <RefreshCw size={15} className="animate-spin" /> : 'Create account'}
            </button>

            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              style={{ fontSize: '12px', alignSelf: 'center' }}
            >
              Sign in instead
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
