import React, { useState } from 'react';
import {
  User,
  Mail,
  Phone,
  Calendar,
  Clock,
  Shield,
  Save,
  CheckCircle2,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { formatDate } from '../utils/helpers';

export default function ProfilePage() {
  const { user, updateUser } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Contact Change with OTP
  const [isChangingContact, setIsChangingContact] = useState(false);
  const [contactType, setContactType] = useState('email'); // email | phone
  const [newContactValue, setNewContactValue] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [contactStep, setContactStep] = useState(1); // 1: input, 2: otp
  const [contactLoading, setContactLoading] = useState(false);

  const handleUpdateBasic = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');

    try {
      const res = await api.put('/api/profile', {
        name: name.trim(),
        avatar: avatar.trim()
      });
      updateUser(res.user);
      setStatusMsg('Profile updated successfully!');
      setTimeout(() => setStatusMsg(''), 2500);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleSendContactOtp = async (e) => {
    e.preventDefault();
    if (!newContactValue.trim()) return;

    setContactLoading(true);
    setErrorMsg('');

    try {
      const res = await api.post('/api/profile/contact-otp', {
        newContact: newContactValue.trim(),
        type: contactType
      });
      if (res.devOtp) setDevOtp(res.devOtp);
      setContactStep(2);
      setStatusMsg(`Verification code sent to ${newContactValue}`);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to send OTP');
    } finally {
      setContactLoading(false);
    }
  };

  const handleVerifyContactChange = async (e) => {
    e.preventDefault();
    if (!otpCode) return;

    setContactLoading(true);
    setErrorMsg('');

    try {
      const res = await api.post('/api/profile/contact-verify', {
        target: newContactValue.trim(),
        code: otpCode
      });
      updateUser(res.user);
      setIsChangingContact(false);
      setContactStep(1);
      setNewContactValue('');
      setOtpCode('');
      setStatusMsg('Contact details updated successfully!');
      setTimeout(() => setStatusMsg(''), 2500);
    } catch (err) {
      setErrorMsg(err.message || 'Verification failed');
    } finally {
      setContactLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span>Student Profile & Contact Verification</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage your verified student identity and official communications.
        </p>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Avatar & Overview */}
        <div className="p-6 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder text-center flex flex-col items-center">
          <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-brandBlue to-indigo-600 flex items-center justify-center text-white text-3xl font-extrabold shadow-xl shadow-brandBlue/20 mb-4 overflow-hidden">
            {avatar ? (
              <img src={avatar} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              (user?.name || 'S').substring(0, 2).toUpperCase()
            )}
          </div>

          <h3 className="font-bold text-base text-slate-900 dark:text-white">
            {user?.name}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {user?.email || user?.phone}
          </p>

          <span className="mt-3 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-brandBlue/15 text-brandBlue">
            {user?.plan || 'Free'} Tier
          </span>

          <div className="w-full mt-6 pt-4 border-t border-lightBorder dark:border-darkBorder/60 space-y-2 text-left text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-500" />
              <span>Joined: <b>{formatDate(user?.createdAt)}</b></span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" />
              <span>Last Login: <b>{formatDate(user?.lastLoginAt)}</b></span>
            </div>
          </div>
        </div>

        {/* Right Column: Edit Forms */}
        <div className="md:col-span-2 space-y-6">
          {/* Form 1: Name and Avatar */}
          <div className="p-6 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder space-y-4">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">
              Basic Student Information
            </h4>

            <form onSubmit={handleUpdateBasic} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Full Legal Name (as on Degree / Aadhaar)
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Avatar Image URL (Optional)
                </label>
                <input
                  type="url"
                  value={avatar}
                  onChange={(e) => setAvatar(e.target.value)}
                  placeholder="https://example.com/photo.jpg"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="py-2 px-4 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white shadow-md shadow-brandBlue/30 transition-all flex items-center gap-1.5"
              >
                {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Changes</span>
              </button>
            </form>
          </div>

          {/* Form 2: Verified Email & Phone Management with OTP */}
          <div className="p-6 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  Verified Contact Channels
                </h4>
                <p className="text-xs text-slate-400">
                  Used for login, OTP verifications, and expiry alerts
                </p>
              </div>

              {!isChangingContact && (
                <button
                  onClick={() => setIsChangingContact(true)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-brandBlue hover:bg-brandBlue/10 transition-colors"
                >
                  Change Email / Phone
                </button>
              )}
            </div>

            {!isChangingContact ? (
              <div className="space-y-2">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-brandBlue" />
                    <span>Email: <b>{user?.email || 'Not connected'}</b></span>
                  </div>
                  {user?.email && <span className="text-[10px] font-bold text-emerald-400">Verified</span>}
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-emerald-400" />
                    <span>Phone: <b>{user?.phone || 'Not connected'}</b></span>
                  </div>
                  {user?.phone && <span className="text-[10px] font-bold text-emerald-400">Verified</span>}
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-lightBorder dark:border-darkBorder space-y-3">
                {contactStep === 1 ? (
                  <form onSubmit={handleSendContactOtp} className="space-y-3">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setContactType('email')}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${
                          contactType === 'email' ? 'bg-brandBlue text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                        }`}
                      >
                        New Email
                      </button>
                      <button
                        type="button"
                        onClick={() => setContactType('phone')}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${
                          contactType === 'phone' ? 'bg-brandBlue text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                        }`}
                      >
                        New Phone (+91)
                      </button>
                    </div>

                    <input
                      type={contactType === 'email' ? 'email' : 'tel'}
                      value={newContactValue}
                      onChange={(e) => setNewContactValue(e.target.value)}
                      placeholder={contactType === 'email' ? 'new.student@campus.edu' : '9876543210'}
                      className="w-full px-3 py-2 rounded-xl bg-lightCard dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue"
                    />

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsChangingContact(false)}
                        className="px-3 py-1.5 rounded-xl text-xs text-slate-400"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={contactLoading}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover"
                      >
                        {contactLoading ? 'Sending...' : 'Send Verification OTP'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyContactChange} className="space-y-3">
                    {devOtp && (
                      <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-lg text-xs font-mono text-center">
                        Dev Mode OTP: <b>{devOtp}</b>
                      </div>
                    )}

                    <input
                      type="text"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      className="w-full py-2 text-center font-mono tracking-widest text-lg rounded-xl bg-lightCard dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white outline-none"
                    />

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setContactStep(1)}
                        className="px-3 py-1.5 rounded-xl text-xs text-slate-400"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={contactLoading}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover"
                      >
                        {contactLoading ? 'Verifying...' : 'Verify & Update'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
