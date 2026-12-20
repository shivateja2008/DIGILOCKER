import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Calendar,
  Sparkles
} from 'lucide-react';
import { api } from '../utils/api';
import { calculatePasswordStrength, formatDate } from '../utils/helpers';
import { useAuth } from '../context/AuthContext';
import { useVault } from '../context/VaultContext';

export default function PasswordsPage() {
  const { user } = useAuth();
  const { isUnlocked, unlockVault, requestUnlock } = useVault();

  // Password audit info
  const [passwordInfo, setPasswordInfo] = useState(null);

  // 1. Account Password Change State
  const [currentAccountPwd, setCurrentAccountPwd] = useState('');
  const [newAccountPwd, setNewAccountPwd] = useState('');
  const [confirmAccountPwd, setConfirmAccountPwd] = useState('');
  const [showAccountPwd, setShowAccountPwd] = useState(false);
  const [accountPwdLoading, setAccountPwdLoading] = useState(false);
  const [accountSuccess, setAccountSuccess] = useState('');
  const [accountError, setAccountError] = useState('');

  // 2. Vault Password Change State
  const [currentVaultPwd, setCurrentVaultPwd] = useState('');
  const [newVaultPwd, setNewVaultPwd] = useState('');
  const [confirmVaultPwd, setConfirmVaultPwd] = useState('');
  const [showVaultPwd, setShowVaultPwd] = useState(false);
  const [vaultPwdLoading, setVaultPwdLoading] = useState(false);
  const [vaultSuccess, setVaultSuccess] = useState('');
  const [vaultError, setVaultError] = useState('');

  const fetchPasswordInfo = async () => {
    try {
      const res = await api.get('/api/password/info');
      setPasswordInfo(res.passwordInfo);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchPasswordInfo();
  }, []);

  const handleChangeAccountPassword = async (e) => {
    e.preventDefault();
    if (!currentAccountPwd || !newAccountPwd) {
      setAccountError('All password fields are required.');
      return;
    }
    if (newAccountPwd.length < 6) {
      setAccountError('New password must be at least 6 characters.');
      return;
    }
    if (newAccountPwd !== confirmAccountPwd) {
      setAccountError('New passwords do not match.');
      return;
    }
    if (currentAccountPwd === newAccountPwd) {
      setAccountError('New password cannot be the same as your old password.');
      return;
    }

    setAccountPwdLoading(true);
    setAccountError('');
    setAccountSuccess('');

    try {
      await api.put('/api/password', {
        currentPassword: currentAccountPwd,
        newPassword: newAccountPwd
      });
      setAccountSuccess('Account password changed successfully!');
      setCurrentAccountPwd('');
      setNewAccountPwd('');
      setConfirmAccountPwd('');
      fetchPasswordInfo();
    } catch (err) {
      setAccountError(err.message || 'Failed to change password.');
    } finally {
      setAccountPwdLoading(false);
    }
  };

  const handleChangeVaultPassword = async (e) => {
    e.preventDefault();
    if (!currentVaultPwd || !newVaultPwd) {
      setVaultError('Current and new vault passwords are required.');
      return;
    }
    if (newVaultPwd.length < 8) {
      setVaultError('Vault password must be at least 8 characters.');
      return;
    }
    if (newVaultPwd !== confirmVaultPwd) {
      setVaultError('Vault passwords do not match.');
      return;
    }
    if (currentVaultPwd === newVaultPwd) {
      setVaultError('New vault password cannot be the same as current.');
      return;
    }

    setVaultPwdLoading(true);
    setVaultError('');
    setVaultSuccess('');

    try {
      const res = await api.put('/api/vault/password', {
        currentPassword: currentVaultPwd,
        newPassword: newVaultPwd
      });
      if (isUnlocked && res?.vaultToken) {
        unlockVault(res.vaultToken, res.expiresInMinutes || 10);
      }
      setVaultSuccess('Vault password changed successfully!');
      setCurrentVaultPwd('');
      setNewVaultPwd('');
      setConfirmVaultPwd('');
      fetchPasswordInfo();
    } catch (err) {
      setVaultError(err.message || 'Failed to update vault password.');
    } finally {
      setVaultPwdLoading(false);
    }
  };

  const accountStrength = calculatePasswordStrength(newAccountPwd);
  const vaultStrength = calculatePasswordStrength(newVaultPwd);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span>Password & Security Management</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Separate account login password and Protected Certificates vault password.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Account Login Password */}
        <div className="p-6 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-lightBorder dark:border-darkBorder mb-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-brandBlue" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Account Login Password
                </h3>
              </div>
              <span className="text-[10px] text-slate-400 flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                <span>Changed: {formatDate(passwordInfo?.accountPasswordLastChangedAt)}</span>
              </span>
            </div>

            {accountSuccess && (
              <div className="mb-3 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>{accountSuccess}</span>
              </div>
            )}

            {accountError && (
              <div className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{accountError}</span>
              </div>
            )}

            <form onSubmit={handleChangeAccountPassword} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Current Password
                </label>
                <input
                  type={showAccountPwd ? 'text' : 'password'}
                  value={currentAccountPwd}
                  onChange={(e) => setCurrentAccountPwd(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  New Password (Min 6 chars)
                </label>
                <div className="relative">
                  <input
                    type={showAccountPwd ? 'text' : 'password'}
                    value={newAccountPwd}
                    onChange={(e) => setNewAccountPwd(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAccountPwd(!showAccountPwd)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-200"
                  >
                    {showAccountPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {newAccountPwd && (
                  <div className="mt-1 flex items-center gap-2 text-[10px]">
                    <span className="text-slate-400">Strength:</span>
                    <span className="font-semibold text-slate-300">{accountStrength.label}</span>
                    <div className="flex-1 h-1 bg-slate-700 rounded-full overflow-hidden">
                      <div className={`h-full ${accountStrength.color}`} style={{ width: `${accountStrength.score}%` }} />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Confirm New Password
                </label>
                <input
                  type={showAccountPwd ? 'text' : 'password'}
                  value={confirmAccountPwd}
                  onChange={(e) => setConfirmAccountPwd(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                />
              </div>

              <button
                type="submit"
                disabled={accountPwdLoading}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white shadow-md shadow-brandBlue/30 transition-all flex items-center justify-center gap-1.5"
              >
                {accountPwdLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                <span>Update Account Password</span>
              </button>
            </form>
          </div>
        </div>

        {/* Card 2: Vault Password */}
        <div className="p-6 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-lightBorder dark:border-darkBorder mb-4">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-rose-500" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Protected Vault Password
                </h3>
              </div>
              <span className="text-[10px] text-slate-400 flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                <span>
                  {passwordInfo?.vaultPasswordLastChangedAt
                    ? `Changed: ${formatDate(passwordInfo.vaultPasswordLastChangedAt)}`
                    : 'Not setup yet'}
                </span>
              </span>
            </div>

            {vaultSuccess && (
              <div className="mb-3 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>{vaultSuccess}</span>
              </div>
            )}

            {vaultError && (
              <div className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{vaultError}</span>
              </div>
            )}

            {passwordInfo?.hasVaultPassword ? (
              <form onSubmit={handleChangeVaultPassword} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Current Vault Password
                  </label>
                  <input
                    type={showVaultPwd ? 'text' : 'password'}
                    value={currentVaultPwd}
                    onChange={(e) => setCurrentVaultPwd(e.target.value)}
                    placeholder="Enter current vault password"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    New Vault Password (Min 8 chars)
                  </label>
                  <div className="relative">
                    <input
                      type={showVaultPwd ? 'text' : 'password'}
                      value={newVaultPwd}
                      onChange={(e) => setNewVaultPwd(e.target.value)}
                      placeholder="Enter new 8+ char password"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowVaultPwd(!showVaultPwd)}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-200"
                    >
                      {showVaultPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {newVaultPwd && (
                    <div className="mt-1 flex items-center gap-2 text-[10px]">
                      <span className="text-slate-400">Strength:</span>
                      <span className="font-semibold text-slate-300">{vaultStrength.label}</span>
                      <div className="flex-1 h-1 bg-slate-700 rounded-full overflow-hidden">
                        <div className={`h-full ${vaultStrength.color}`} style={{ width: `${vaultStrength.score}%` }} />
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Confirm New Vault Password
                  </label>
                  <input
                    type={showVaultPwd ? 'text' : 'password'}
                    value={confirmVaultPwd}
                    onChange={(e) => setConfirmVaultPwd(e.target.value)}
                    placeholder="Re-enter new vault password"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                  />
                </div>

                <button
                  type="submit"
                  disabled={vaultPwdLoading}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-600/30 transition-all flex items-center justify-center gap-1.5"
                >
                  {vaultPwdLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>Change Vault Password</span>
                </button>
              </form>
            ) : (
              <div className="text-center py-6 space-y-3">
                <p className="text-xs text-slate-400">
                  You haven't set up a password for your Protected Certificates folder yet.
                </p>
                <button
                  onClick={() => requestUnlock()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
                >
                  Set Up Vault Password Now
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
