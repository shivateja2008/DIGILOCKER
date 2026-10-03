import React, { useState } from 'react';
import {
  Settings,
  Sun,
  Moon,
  Laptop,
  Globe,
  Clock,
  Bell,
  LogOut,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Lock
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const { user, updateUser, logout } = useAuth();

  const [autoLockMinutes, setAutoLockMinutes] = useState(user?.settings?.vaultAutoLockMinutes || 10);
  const [expiryAlerts, setExpiryAlerts] = useState(user?.settings?.expiryAlertNotifications ?? true);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Account Deletion States
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteStep, setDeleteStep] = useState(1); // 1: send otp, 2: enter pwd + otp
  const [accountPassword, setAccountPassword] = useState('');
  const [deleteOtp, setDeleteOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const handleSaveSettings = async (overrides = {}) => {
    try {
      const res = await api.post('/api/profile/settings', {
        theme: overrides.theme || theme,
        language: overrides.language || language,
        vaultAutoLockMinutes: overrides.vaultAutoLockMinutes || autoLockMinutes,
        expiryAlertNotifications: overrides.expiryAlertNotifications !== undefined ? overrides.expiryAlertNotifications : expiryAlerts
      });
      updateUser(res.user);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
    } catch (err) {
      alert(`Error saving settings: ${err.message}`);
    }
  };

  const handleLogoutAll = async () => {
    if (!window.confirm('Are you sure you want to log out of all active devices?')) return;
    try {
      await api.post('/api/logout-all');
      alert('All active sessions invalidated. Please log in again.');
      logout();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  // Account Deletion Flow
  const handleRequestDeleteOtp = async () => {
    setDeleteLoading(true);
    setDeleteError('');
    try {
      const res = await api.post('/api/account/delete-request-otp');
      if (res.devOtp) setDevOtp(res.devOtp);
      setDeleteStep(2);
    } catch (err) {
      setDeleteError(err.message || 'Failed to send OTP');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleConfirmAccountDeletion = async (e) => {
    e.preventDefault();
    if (!accountPassword || !deleteOtp) {
      setDeleteError('Account password and OTP are required.');
      return;
    }

    setDeleteLoading(true);
    setDeleteError('');
    try {
      await api.delete('/api/account', {
        data: {
          password: accountPassword,
          otpCode: deleteOtp
        }
      });
      alert('Your account and all uploaded files have been permanently deleted.');
      logout();
    } catch (err) {
      setDeleteError(err.message || 'Account deletion failed');
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span>Application Settings</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Preferences, theme configuration, security auto-lock timers, and account controls.
        </p>
      </div>

      {savedSuccess && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>Settings saved successfully!</span>
        </div>
      )}

      <div className="space-y-4">
        {/* 1. Theme Configuration */}
        <div className="p-5 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">
              Visual Appearance & Theme
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Blue and Black dark mode palette (#04060d) or Soft Light palette
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'light', icon: Sun, label: 'Light' },
              { id: 'dark', icon: Moon, label: 'Dark' },
              { id: 'system', icon: Laptop, label: 'System' }
            ].map(t => {
              const Icon = t.icon;
              const isSel = theme === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    setTheme(t.id);
                    handleSaveSettings({ theme: t.id });
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    isSel
                      ? 'bg-brandBlue text-white border-brandBlue shadow-md shadow-brandBlue/20'
                      : 'border-lightBorder dark:border-darkBorder text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Language Selection */}
        <div className="p-5 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">
              Language / भाषा / భాష
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select your preferred UI display language
            </p>
          </div>

          <select
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value);
              handleSaveSettings({ language: e.target.value });
            }}
            className="px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue font-semibold"
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="te">తెలుగు (Telugu)</option>
          </select>
        </div>

        {/* 3. Vault Auto-Lock Duration */}
        <div className="p-5 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">
              Vault Auto-Lock Inactivity Timer
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Protected Certificates automatically re-lock after period of inactivity
            </p>
          </div>

          <div className="flex gap-2">
            {[5, 10, 30].map(mins => (
              <button
                key={mins}
                onClick={() => {
                  setAutoLockMinutes(mins);
                  handleSaveSettings({ vaultAutoLockMinutes: mins });
                }}
                className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                  autoLockMinutes === mins
                    ? 'bg-brandBlue text-white border-brandBlue shadow-md shadow-brandBlue/20'
                    : 'border-lightBorder dark:border-darkBorder text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {mins} Minutes
              </button>
            ))}
          </div>
        </div>

        {/* 4. Expiry Notifications Preference */}
        <div className="p-5 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder flex items-center justify-between">
          <div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">
              Document Expiry Alerts
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Show dashboard warnings for IDs and marksheets expiring within 30 days
            </p>
          </div>

          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={expiryAlerts}
              onChange={(e) => {
                setExpiryAlerts(e.target.checked);
                handleSaveSettings({ expiryAlertNotifications: e.target.checked });
              }}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brandBlue"></div>
          </label>
        </div>

        {/* 5. Security & Session Actions */}
        <div className="p-5 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder space-y-3">
          <h4 className="font-bold text-sm text-slate-900 dark:text-white">
            Security & Device Sessions
          </h4>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Log Out of All Devices
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Immediately terminates all active sessions across computers, tablets, and phones.
              </p>
            </div>

            <button
              onClick={handleLogoutAll}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 self-start sm:self-auto"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out Everywhere</span>
            </button>
          </div>
        </div>

        {/* 6. Danger Zone: Delete Account */}
        <div className="p-5 rounded-2xl bg-rose-500/5 border border-rose-500/20 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="font-bold text-sm text-rose-500 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>Delete Account & Purge Data</span>
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Requires account password + OTP verification. Irreversibly deletes all stored documents and files.
              </p>
            </div>

            <button
              onClick={() => {
                setIsDeleteModalOpen(true);
                setDeleteStep(1);
                setDeleteError('');
              }}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition-colors self-start sm:self-auto"
            >
              Delete My Account
            </button>
          </div>
        </div>
      </div>

      {/* Delete Account Verification Modal */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-md bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-rose-500 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              <span>Confirm Account Deletion</span>
            </h3>

            {deleteError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs">
                {deleteError}
              </div>
            )}

            {deleteStep === 1 ? (
              <div className="space-y-4 text-xs">
                <p className="text-slate-300 leading-relaxed">
                  This action cannot be undone. To prevent accidental loss of academic documents, we will dispatch a verification OTP to: <br />
                  <b className="text-white">{user?.email || user?.phone}</b>
                </p>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    onClick={() => setIsDeleteModalOpen(false)}
                    className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleRequestDeleteOtp}
                    disabled={deleteLoading}
                    className="px-4 py-1.5 rounded-xl bg-rose-600 text-white hover:bg-rose-700 font-semibold"
                  >
                    {deleteLoading ? 'Sending...' : 'Send Verification OTP'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmAccountDeletion} className="space-y-3.5">
                {devOtp && (
                  <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-lg text-xs font-mono text-center">
                    Dev Mode OTP: <b>{devOtp}</b>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Enter 6-Digit OTP
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={deleteOtp}
                    onChange={(e) => setDeleteOtp(e.target.value)}
                    placeholder="e.g. 123456"
                    className="w-full py-2 text-center font-mono tracking-widest text-lg rounded-xl bg-slate-900 border border-darkBorder text-white outline-none"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Account Login Password
                  </label>
                  <input
                    type="password"
                    value={accountPassword}
                    onChange={(e) => setAccountPassword(e.target.value)}
                    placeholder="Verify with account password"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-darkBorder text-xs text-white outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsDeleteModalOpen(false)}
                    className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-300 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={deleteLoading}
                    className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs"
                  >
                    {deleteLoading ? 'Deleting Everything...' : 'Permanently Delete Account'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
