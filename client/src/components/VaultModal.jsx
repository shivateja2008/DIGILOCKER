import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  Unlock,
  KeyRound,
  Eye,
  EyeOff,
  AlertTriangle,
  X,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../utils/api';
import { calculatePasswordStrength } from '../utils/helpers';

export default function VaultModal() {
  const { isModalOpen, setIsModalOpen, unlockVault } = useVault();
  const { user, updateUser } = useAuth();
  const { t } = useLanguage();

  const [mode, setMode] = useState(user?.hasVaultSetup ? 'unlock' : 'setup'); // unlock | setup | forgot
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Forgot password states
  const [forgotStep, setForgotStep] = useState(1); // 1: send otp, 2: enter otp + account pwd + new vault pwd
  const [otpCode, setOtpCode] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [attemptsRemaining, setAttemptsRemaining] = useState(null);

  useEffect(() => {
    if (isModalOpen) {
      setMode(user?.hasVaultSetup ? 'unlock' : 'setup');
      setPassword('');
      setConfirmPassword('');
      setError('');
      setAttemptsRemaining(null);
      setForgotStep(1);
      setOtpCode('');
      setAccountPassword('');
      setDevOtp('');
    }
  }, [isModalOpen, user?.hasVaultSetup]);

  if (!isModalOpen) return null;

  const handleUnlock = async (e) => {
    e.preventDefault();
    if (!password) {
      setError('Please enter your vault password.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await api.post('/api/vault/unlock', { vaultPassword: password });
      unlockVault(res.vaultToken, res.expiresInMinutes || 10);
      setPassword('');
    } catch (err) {
      if (err.data?.requiresSetup) {
        setMode('setup');
        setError('Vault password not set yet. Please set it up now.');
      } else {
        setError(err.message || 'Incorrect vault password.');
        if (err.data?.attemptsRemaining !== undefined) {
          setAttemptsRemaining(err.data.attemptsRemaining);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSetup = async (e) => {
    e.preventDefault();
    if (password.length < 8) {
      setError('Vault password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await api.post('/api/vault/setup', { vaultPassword: password });
      updateUser({ hasVaultSetup: true });
      unlockVault(res.vaultToken, res.expiresInMinutes || 10);
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err.message || 'Failed to setup vault password.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequestOtp = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/api/vault/reset-request');
      setForgotStep(2);
      if (res.devOtp) setDevOtp(res.devOtp);
    } catch (err) {
      setError(err.message || 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotConfirm = async (e) => {
    e.preventDefault();
    if (!otpCode || !accountPassword || !password) {
      setError('All fields are required.');
      return;
    }
    if (password.length < 8) {
      setError('New vault password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await api.post('/api/vault/reset-confirm', {
        otpCode,
        accountPassword,
        newVaultPassword: password
      });
      setMode('unlock');
      setError('');
      alert('Vault password reset successfully! You can now unlock.');
    } catch (err) {
      setError(err.message || 'Failed to reset vault password.');
    } finally {
      setLoading(false);
    }
  };

  const strength = calculatePasswordStrength(password);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="px-6 py-5 border-b border-lightBorder dark:border-darkBorder flex items-center justify-between bg-gradient-to-r from-brandBlue/10 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brandBlue/20 text-brandBlue flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                {mode === 'setup'
                  ? 'Set Up Vault Password'
                  : mode === 'forgot'
                  ? 'Reset Vault Password'
                  : 'Unlock Protected Vault'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Server-side AES-256 protected storage
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsModalOpen(false)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {attemptsRemaining !== null && attemptsRemaining < 5 && (
            <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 text-xs">
              ⚠️ Warning: {attemptsRemaining} attempt(s) remaining before a 15-minute lockout.
            </div>
          )}

          {/* MODE 1: UNLOCK */}
          {mode === 'unlock' && (
            <form onSubmit={handleUnlock} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Vault Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your 8+ character vault password"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white placeholder-slate-400 text-sm focus:ring-2 focus:ring-brandBlue outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError('');
                  }}
                  className="text-brandBlue hover:underline font-medium"
                >
                  Forgot Vault Password?
                </button>
                <span className="text-slate-400">Auto-locks after 10 min</span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl font-semibold text-sm bg-brandBlue hover:bg-brandBlueHover text-white shadow-lg shadow-brandBlue/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
                <span>Unlock Vault</span>
              </button>
            </form>
          )}

          {/* MODE 2: FIRST TIME SETUP */}
          {mode === 'setup' && (
            <form onSubmit={handleSetup} className="space-y-4">
              <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-brandBlue text-xs">
                Create a distinct password for your Protected Certificates folder. This password is never stored in plain text.
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Create Vault Password (Min 8 chars)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter vault password"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white placeholder-slate-400 text-sm focus:ring-2 focus:ring-brandBlue outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Password Strength Meter */}
                {password && (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Strength:</span>
                      <span className="font-semibold text-slate-300">{strength.label}</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${strength.color} transition-all duration-300`}
                        style={{ width: `${strength.score}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Confirm Vault Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter vault password"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white placeholder-slate-400 text-sm focus:ring-2 focus:ring-brandBlue outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl font-semibold text-sm bg-brandBlue hover:bg-brandBlueHover text-white shadow-lg shadow-brandBlue/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>Set Password & Unlock</span>
              </button>
            </form>
          )}

          {/* MODE 3: FORGOT VAULT PASSWORD */}
          {mode === 'forgot' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 text-xs">
                Resetting your vault requires OTP verification sent to your registered contact plus your account login password.
              </div>

              {forgotStep === 1 ? (
                <div className="text-center py-2 space-y-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    We will send a 6-digit verification code to: <br />
                    <span className="font-semibold text-slate-900 dark:text-slate-200">
                      {user?.email || user?.phone}
                    </span>
                  </p>
                  <button
                    onClick={handleForgotRequestOtp}
                    disabled={loading}
                    className="w-full py-2.5 px-4 rounded-xl font-semibold text-sm bg-brandBlue hover:bg-brandBlueHover text-white transition-all flex items-center justify-center gap-2"
                  >
                    {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : null}
                    <span>Send Verification Code</span>
                  </button>
                  <button
                    onClick={() => setMode('unlock')}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:underline"
                  >
                    Back to Unlock
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotConfirm} className="space-y-3">
                  {devOtp && (
                    <div className="p-2 bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 dark:text-emerald-400 rounded-lg text-xs font-mono text-center">
                      Dev Mode OTP: <b>{devOtp}</b>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Enter 6-Digit OTP
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="e.g. 123456"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-center font-mono text-lg tracking-widest text-slate-900 dark:text-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Current Account Login Password
                    </label>
                    <input
                      type="password"
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                      placeholder="Account password"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-sm text-slate-900 dark:text-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      New Vault Password (Min 8 chars)
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="New vault password"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-sm text-slate-900 dark:text-white outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 rounded-xl font-semibold text-sm bg-brandBlue hover:bg-brandBlueHover text-white transition-all"
                  >
                    {loading ? 'Resetting...' : 'Confirm Reset & Set New Password'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
