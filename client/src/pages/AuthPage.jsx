import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Shield,
  Mail,
  Phone,
  Lock,
  User,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Eye,
  EyeOff,
  X,
  FileText,
  Cloud,
  Check,
  ShieldCheck,
  Sparkles,
  Share2,
  HardDrive,
  FileCheck,
  CheckCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { calculatePasswordStrength } from '../utils/helpers';
import { signInWithGoogle, isSupabaseConfigured, supabase } from '../utils/supabaseClient';

function GoogleIcon({ className = "w-4 h-4" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
        fill="#EA4335"
      />
    </svg>
  );
}

export default function AuthPage({ initialOpen = false }) {
  const { login } = useAuth();
  const location = useLocation();

  // Authentication Modal State
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(
    initialOpen || Boolean(location?.state?.from)
  );

  const [isSignup, setIsSignup] = useState(false);
  const [loginMethod, setLoginMethod] = useState('password'); // 'password' | 'otp'

  // Form Fields
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // OTP Verification Step
  const [isOtpStep, setIsOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpTarget, setOtpTarget] = useState('');
  const [otpType, setOtpType] = useState('signup');
  const [devOtp, setDevOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);

  // Forgot Password
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);

  // Cooldown timer ticker
  useEffect(() => {
    let timer = null;
    if (cooldown > 0) {
      timer = setInterval(() => setCooldown(c => c - 1), 1000);
    }
    return () => { if (timer) clearInterval(timer); };
  }, [cooldown]);

  // Close auth modal on Escape key
  useEffect(() => {
    if (!isAuthModalOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsAuthModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAuthModalOpen]);

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError('Please enter your full name');
    if (!identifier.trim()) return setError('Please enter your email address');
    if (password.length < 6) return setError('Please enter a password with at least 6 characters');

    // Optional phone validation if filled
    if (phone.trim()) {
      const cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone.length < 10) {
        return setError('Please enter a valid 10-digit mobile number, or leave it blank');
      }
    }

    setLoading(true);
    setError('');
    setSuccessMsg('');

    try {
      const res = await api.post('/api/signup', {
        name: name.trim(),
        email: identifier.trim(),
        password,
        phone: phone.trim() || undefined
      });

      setOtpTarget(res.target);
      setOtpType('signup');
      if (res.devOtp) setDevOtp(res.devOtp);
      setIsOtpStep(true);
      setCooldown(30);
      setSuccessMsg(`Verification OTP sent to your email: ${res.target}`);
    } catch (err) {
      setError(err.message || 'Signup failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otpCode || otpCode.length < 6) return setError('Please enter 6-digit OTP code');

    setLoading(true);
    setError('');

    try {
      if (otpType === 'signup') {
        const res = await api.post('/api/verify-otp', {
          target: otpTarget,
          code: otpCode
        });
        login(res.token, res.user);
      } else if (otpType === 'login') {
        const res = await api.post('/api/login-otp/verify', {
          target: otpTarget,
          code: otpCode
        });
        login(res.token, res.user);
      } else if (otpType === 'forgot_password') {
        await api.post('/api/reset-password', {
          target: otpTarget,
          code: otpCode,
          newPassword
        });
        setIsOtpStep(false);
        setIsForgotPassword(false);
        setIsSignup(false);
        setOtpCode('');
        setDevOtp('');
        setPassword('');
        setNewPassword('');
        setSuccessMsg('Password reset successfully! Please log in with your new password.');
      }
    } catch (err) {
      setError(err.message || 'OTP verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim()) return setError('Please enter your email or phone');

    setLoading(true);
    setError('');

    try {
      if (loginMethod === 'password') {
        if (!password) {
          setLoading(false);
          return setError('Please enter your password');
        }

        const isStaticHost = typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

        // On fullstack/local environment, authenticate via the primary Express backend API (/api/login)
        if (!isStaticHost) {
          try {
            const res = await api.post('/api/login', {
              identifier: identifier.trim(),
              password
            });

            if (res && res.token && res.user) {
              login(res.token, res.user);
              return;
            }
          } catch (apiErr) {
            // If backend returned a clear user error (e.g. Incorrect password, Account not found)
            // or if Supabase is not configured, report the backend error immediately
            if (!isSupabaseConfigured || !supabase || !identifier.includes('@')) {
              throw apiErr;
            }

            // Fallback for Supabase accounts if Supabase is validly configured
            try {
              const { data, error: signInError } = await supabase.auth.signInWithPassword({
                email: identifier.trim(),
                password
              });

              if (!signInError && data?.session && data?.user) {
                const authUser = data.user;
                const userObj = {
                  id: authUser.id,
                  supabaseId: authUser.id,
                  email: authUser.email,
                  name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || authUser.email?.split('@')[0] || 'Student',
                  avatar: authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || '',
                  plan: 'free',
                  createdAt: authUser.created_at || new Date().toISOString(),
                  lastLoginAt: authUser.last_sign_in_at || new Date().toISOString(),
                  settings: {
                    theme: 'system',
                    language: 'en',
                    vaultAutoLockMinutes: 10,
                    expiryAlertNotifications: true
                  }
                };
                login(data.session.access_token, userObj);
                return;
              }
            } catch {
              // Ignore fallback error and throw backend error
            }

            throw apiErr;
          }
        } else {
          // GitHub Pages static mode (no local Express server)
          if (!isSupabaseConfigured || !supabase) {
            throw new Error(
              'Supabase authentication is not configured yet. Please configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in client/.env.'
            );
          }

          const email = identifier.trim();
          if (!email.includes('@')) {
            setLoading(false);
            return setError('Please enter a valid email address for Supabase password login.');
          }

          const { data, error: signInError } = await supabase.auth.signInWithPassword({
            email,
            password
          });

          if (signInError) {
            if (
              signInError.message?.toLowerCase().includes('invalid api key') ||
              signInError.message?.toLowerCase().includes('invalid_api_key')
            ) {
              throw new Error('Invalid Supabase API key. Please verify your Supabase API credentials in client/.env.');
            }
            if (signInError.message?.toLowerCase().includes('invalid login credentials')) {
              throw new Error('Invalid email or password. Please check your credentials and try again.');
            }
            if (signInError.message?.toLowerCase().includes('email not confirmed')) {
              throw new Error('Please verify your email address before logging in.');
            }
            if (signInError.message?.toLowerCase().includes('network') || signInError.message?.toLowerCase().includes('fetch')) {
              throw new Error('Network error connecting to Supabase. Please check your internet connection.');
            }
            throw new Error(signInError.message || 'Login failed. Please check your credentials.');
          }

          if (data?.session && data?.user) {
            const authUser = data.user;
            const userObj = {
              id: authUser.id,
              supabaseId: authUser.id,
              email: authUser.email,
              name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || authUser.email?.split('@')[0] || 'Student',
              avatar: authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || '',
              plan: 'free',
              createdAt: authUser.created_at || new Date().toISOString(),
              lastLoginAt: authUser.last_sign_in_at || new Date().toISOString(),
              settings: {
                theme: 'system',
                language: 'en',
                vaultAutoLockMinutes: 10,
                expiryAlertNotifications: true
              }
            };
            login(data.session.access_token, userObj);
          }
        }
      } else {
        // Login with OTP
        const res = await api.post('/api/login-otp', { identifier: identifier.trim() });
        setOtpTarget(res.target);
        setOtpType('login');
        if (res.devOtp) setDevOtp(res.devOtp);
        setIsOtpStep(true);
        setCooldown(30);
        setSuccessMsg(`Login OTP sent to ${res.target}`);
      }
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordRequest = async (e) => {
    e.preventDefault();
    if (!identifier.trim()) return setError('Please enter your registered email or phone');
    if (newPassword.length < 6) return setError('New password must be at least 6 characters');

    setLoading(true);
    setError('');

    try {
      const res = await api.post('/api/forgot-password', { identifier: identifier.trim() });
      setOtpTarget(res.target);
      setOtpType('forgot_password');
      if (res.devOtp) setDevOtp(res.devOtp);
      setIsOtpStep(true);
      setCooldown(30);
      setSuccessMsg(`Password reset OTP sent to ${res.target}`);
    } catch (err) {
      setError(err.message || 'Failed to request reset OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/api/resend-otp', {
        target: otpTarget,
        type: otpType
      });
      if (res.devOtp) setDevOtp(res.devOtp);
      setCooldown(30);
      setSuccessMsg('New OTP sent successfully!');
    } catch (err) {
      setError(err.message || 'Failed to resend OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setError('');
    setSuccessMsg('');

    try {
      if (!isSupabaseConfigured) {
        throw new Error(
          'Google Sign-In requires a complete Supabase publishable/anon key in client/.env. You can log in using Email/Password or OTP.'
        );
      }
      await signInWithGoogle();
    } catch (err) {
      setError(err.message || 'Google authentication failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const switchAuthTab = (signupMode) => {
    setIsSignup(signupMode);
    setIsOtpStep(false);
    setIsForgotPassword(false);
    setError('');
    setSuccessMsg('');
    setDevOtp('');
    setOtpCode('');
  };

  const strength = calculatePasswordStrength(password || newPassword);

  const openAuthModal = (signupMode = false) => {
    setIsSignup(signupMode);
    setIsOtpStep(false);
    setIsForgotPassword(false);
    setError('');
    setSuccessMsg('');
    setIsAuthModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-lightBg dark:bg-darkBg text-slate-900 dark:text-slate-100 flex flex-col relative overflow-x-hidden selection:bg-brandBlue selection:text-white">
      {/* Background Decorative Ambient Glows */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[480px] bg-gradient-to-b from-brandBlue/15 via-blue-500/5 to-transparent blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-[650px] left-1/2 -translate-x-1/2 w-[900px] h-[550px] bg-gradient-to-tr from-indigo-500/10 via-brandBlue/10 to-transparent blur-3xl pointer-events-none -z-10" />
      
      {/* Subtle Dot Grid */}
      <div 
        className="absolute inset-0 pointer-events-none -z-10 opacity-30 dark:opacity-20 text-slate-400 dark:text-blue-500"
        style={{
          backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(ellipse 75% 65% at 50% 15%, black 40%, transparent 100%)'
        }}
      />

      {/* ================= HEADER ================= */}
      {/* Extremely simple header: LEFT has logo/icon + title, RIGHT is completely empty */}
      <header className="w-full max-w-7xl mx-auto px-6 sm:px-8 py-6 sm:py-8 flex items-center justify-between">
        {/* LEFT: [Shield/Lock Icon] Student Digital Locker */}
        <div className="flex items-center gap-3 select-none">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-brandBlue to-blue-400 flex items-center justify-center text-white shadow-lg shadow-brandBlue/30">
            <Shield className="w-5 h-5" strokeWidth={2.2} />
          </div>
          <span className="font-bold text-[19px] sm:text-[21px] text-slate-900 dark:text-white tracking-tight">
            Student Digital Locker
          </span>
        </div>

        {/* RIGHT: Completely Empty */}
        <div className="hidden sm:block" aria-hidden="true" />
      </header>

      {/* ================= HERO SECTION ================= */}
      <main className="flex-1 flex flex-col items-center justify-start text-center px-4 sm:px-6 pt-6 sm:pt-10 pb-20 max-w-5xl mx-auto w-full">
        {/* Small Rounded Badge */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brandBlue/10 dark:bg-brandBlue/20 border border-brandBlue/30 shadow-sm backdrop-blur-md mb-6 sm:mb-8">
          <span className="w-2 h-2 rounded-full bg-brandBlue animate-pulse" />
          <span className="text-[12px] sm:text-[13px] font-semibold uppercase tracking-wider text-brandBlue">
            SECURE • SIMPLE • DIGITAL
          </span>
        </div>

        {/* Main Heading */}
        <h1 className="text-4xl sm:text-5xl md:text-[62px] font-extrabold tracking-tight leading-[1.1] text-slate-900 dark:text-white max-w-4xl mx-auto">
          Your Documents.<br />
          Your Identity.<br />
          Your{' '}
          <span className="bg-gradient-to-r from-brandBlue via-blue-500 to-indigo-400 bg-clip-text text-transparent">
            Digital Locker.
          </span>
        </h1>

        {/* Description */}
        <p className="mt-6 text-slate-600 dark:text-slate-400 text-lg sm:text-[19px] max-w-[650px] mx-auto leading-relaxed">
          Securely store, organize and access your important student documents from one simple digital platform.
        </p>

        {/* ================= ONLY ONE BUTTON ================= */}
        {/* GET STARTED → centered directly below description */}
        <div className="mt-8 sm:mt-10 flex justify-center">
          <button
            type="button"
            onClick={() => openAuthModal(false)}
            className="group inline-flex items-center justify-center gap-2.5 px-8 py-3.5 sm:px-9 sm:py-4 rounded-2xl bg-brandBlue hover:bg-brandBlueHover text-white font-semibold text-base sm:text-lg shadow-xl shadow-brandBlue/30 hover:shadow-2xl hover:shadow-brandBlue/40 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 cursor-pointer"
          >
            <span>GET STARTED</span>
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform duration-200" />
          </button>
        </div>

        {/* ================= HERO PRODUCT VISUAL ================= */}
        {/* Clean, Modern SaaS Dashboard Card for Student Digital Locker */}
        <div className="mt-12 sm:mt-16 w-full max-w-2xl mx-auto relative">
          {/* Subtle Ambient Backlight */}
          <div className="absolute inset-0 bg-gradient-to-tr from-brandBlue/15 via-blue-600/10 to-transparent blur-2xl rounded-3xl -z-10 scale-95" />

          {/* Surrounding Floating Elements */}
          {/* Top Left: Shield */}
          <div className="hidden sm:flex absolute -top-4 -left-6 z-20 items-center gap-2 px-3.5 py-2 rounded-xl bg-lightCard/95 dark:bg-darkCard/95 backdrop-blur-md border border-lightBorder dark:border-darkBorder shadow-lg animate-float">
            <ShieldCheck className="w-4 h-4 text-brandBlue" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">AES-256 Vault</span>
          </div>

          {/* Top Right: Verified Check */}
          <div className="hidden sm:flex absolute -top-4 -right-6 z-20 items-center gap-2 px-3.5 py-2 rounded-xl bg-lightCard/95 dark:bg-darkCard/95 backdrop-blur-md border border-lightBorder dark:border-darkBorder shadow-lg animate-float-slow">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">100% Verified</span>
          </div>

          {/* Bottom Left: Cloud */}
          <div className="hidden sm:flex absolute -bottom-4 -left-6 z-20 items-center gap-2 px-3.5 py-2 rounded-xl bg-lightCard/95 dark:bg-darkCard/95 backdrop-blur-md border border-lightBorder dark:border-darkBorder shadow-lg animate-float-slow">
            <Cloud className="w-4 h-4 text-brandBlue" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">Secure Cloud</span>
          </div>

          {/* Bottom Right: Lock */}
          <div className="hidden sm:flex absolute -bottom-4 -right-6 z-20 items-center gap-2 px-3.5 py-2 rounded-xl bg-lightCard/95 dark:bg-darkCard/95 backdrop-blur-md border border-lightBorder dark:border-darkBorder shadow-lg animate-float">
            <Lock className="w-4 h-4 text-indigo-400" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">Zero-Knowledge</span>
          </div>

          {/* Main Digital Locker Product Visual Card */}
          <div className="bg-lightCard dark:bg-darkCard rounded-3xl border border-lightBorder dark:border-darkBorder shadow-2xl p-6 sm:p-8 text-left transition-transform hover:shadow-brandBlue/10">
            {/* Visual Card Header */}
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-lightBorder dark:border-darkBorder">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-brandBlue/15 text-brandBlue flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Student Digital Locker
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Personal Secure Academic Vault</p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-semibold text-emerald-500">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Vault Active</span>
              </div>
            </div>

            {/* Document Rows: Matching the requested product representation */}
            <div className="space-y-3">
              {/* Row 1: Marksheet */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-lightBorder dark:border-darkBorder hover:border-brandBlue/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-brandBlue/15 text-brandBlue flex items-center justify-center">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">Marksheet</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Semester VI Grade Card • PDF</p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-500 text-xs font-semibold">
                  <Check className="w-3.5 h-3.5" />
                  <span>Secure</span>
                </div>
              </div>

              {/* Row 2: ID Card */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-lightBorder dark:border-darkBorder hover:border-brandBlue/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-500 dark:text-indigo-400 flex items-center justify-center">
                    <FileCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">ID Card</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">University Student Pass • Smart Credential</p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-brandBlue/15 text-brandBlue text-xs font-semibold">
                  <Check className="w-3.5 h-3.5" />
                  <span>Verified</span>
                </div>
              </div>

              {/* Row 3: Certificate */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-lightBorder dark:border-darkBorder hover:border-brandBlue/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-purple-500/15 text-purple-500 dark:text-purple-400 flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">Certificate</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Degree & Specializations • Digitally Signed</p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-500 text-xs font-semibold">
                  <Check className="w-3.5 h-3.5" />
                  <span>Secure</span>
                </div>
              </div>

              {/* Row 4: Other Documents */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-lightBorder dark:border-darkBorder hover:border-brandBlue/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-500 dark:text-amber-400 flex items-center justify-center">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">Other Documents</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Government ID, Internships & Resume</p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Encrypted</span>
                </div>
              </div>
            </div>

            {/* Bottom Bar: Secure Cloud & Protected badge */}
            <div className="mt-5 pt-4 border-t border-lightBorder dark:border-darkBorder flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                <Cloud className="w-4 h-4 text-brandBlue" />
                <span className="font-medium">Secure Cloud: 8.4 GB of 10 GB protected</span>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Lock className="w-3.5 h-3.5 text-brandBlue" />
                <span>Protected</span>
              </div>
            </div>
          </div>
        </div>

        {/* ================= FEATURE SECTION ================= */}
        {/* 4 Feature Cards: Desktop = 4 in a row, Tablet = 2x2, Mobile = 1 column */}
        <section className="mt-20 sm:mt-24 w-full">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* CARD 1: 🔒 Secure Documents */}
            <div className="p-6 sm:p-7 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder shadow-sm hover:shadow-xl hover:shadow-brandBlue/10 hover:border-brandBlue/40 hover:-translate-y-1 transition-all duration-300 text-left flex flex-col">
              <div className="w-12 h-12 rounded-2xl bg-brandBlue/15 text-brandBlue flex items-center justify-center mb-5">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="text-[18px] sm:text-[19px] font-bold text-slate-900 dark:text-white mb-2">
                Secure Documents
              </h3>
              <p className="text-sm sm:text-[15px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Keep important documents protected and organized.
              </p>
            </div>

            {/* CARD 2: ☁ Easy Access */}
            <div className="p-6 sm:p-7 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder shadow-sm hover:shadow-xl hover:shadow-brandBlue/10 hover:border-brandBlue/40 hover:-translate-y-1 transition-all duration-300 text-left flex flex-col">
              <div className="w-12 h-12 rounded-2xl bg-blue-500/15 text-blue-500 dark:text-blue-400 flex items-center justify-center mb-5">
                <Cloud className="w-6 h-6" />
              </div>
              <h3 className="text-[18px] sm:text-[19px] font-bold text-slate-900 dark:text-white mb-2">
                Easy Access
              </h3>
              <p className="text-sm sm:text-[15px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Access your documents whenever you need them.
              </p>
            </div>

            {/* CARD 3: 🪪 Digital Identity */}
            <div className="p-6 sm:p-7 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder shadow-sm hover:shadow-xl hover:shadow-brandBlue/10 hover:border-brandBlue/40 hover:-translate-y-1 transition-all duration-300 text-left flex flex-col">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-400 flex items-center justify-center mb-5">
                <FileCheck className="w-6 h-6" />
              </div>
              <h3 className="text-[18px] sm:text-[19px] font-bold text-slate-900 dark:text-white mb-2">
                Digital Identity
              </h3>
              <p className="text-sm sm:text-[15px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Manage your essential digital identity information.
              </p>
            </div>

            {/* CARD 4: ✓ Simple & Secure */}
            <div className="p-6 sm:p-7 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder shadow-sm hover:shadow-xl hover:shadow-brandBlue/10 hover:border-brandBlue/40 hover:-translate-y-1 transition-all duration-300 text-left flex flex-col">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mb-5">
                <CheckCircle className="w-6 h-6" />
              </div>
              <h3 className="text-[18px] sm:text-[19px] font-bold text-slate-900 dark:text-white mb-2">
                Simple & Secure
              </h3>
              <p className="text-sm sm:text-[15px] text-slate-500 dark:text-slate-400 leading-relaxed">
                A simple experience designed for students.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* ================= FOOTER ================= */}
      {/* Clean, Trustworthy, NO Buttons, NO Extra Links */}
      <footer className="w-full border-t border-lightBorder dark:border-darkBorder py-8 px-6 text-center">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Student Digital Locker • AES-256 Bit Encryption • Privacy First • Designed for Students
        </p>
      </footer>

      {/* ================= AUTHENTICATION MODAL ================= */}
      {/* Opens when user clicks [ GET STARTED → ] */}
      {isAuthModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/70 backdrop-blur-md animate-fade-in"
          onClick={() => setIsAuthModalOpen(false)}
        >
          <div
            className="relative w-full max-w-md bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-3xl shadow-2xl p-6 sm:p-8 animate-scale-in max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Close Button */}
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(false)}
              className="absolute top-5 right-5 p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Brand Header */}
            <div className="mb-5 text-center">
              <div className="inline-flex p-3 rounded-2xl bg-gradient-to-tr from-brandBlue to-blue-400 text-white shadow-lg shadow-brandBlue/30 mb-3">
                <Shield className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Student Digital Locker
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {isSignup ? 'Create your personal digital locker' : 'Sign in to access your secure credentials'}
              </p>
            </div>

            {/* Alerts */}
            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* STEP 2: OTP VERIFICATION */}
            {isOtpStep ? (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="text-center space-y-1">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {otpType === 'signup' ? 'Verify Email to Create Account' : 'Enter Verification Code'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    We sent a 6-digit verification code to your {otpTarget.includes('@') ? 'email' : 'mobile number'}: <br />
                    <span className="font-semibold text-brandBlue inline-flex items-center gap-1.5 justify-center mt-1">
                      {otpTarget.includes('@') ? (
                        <Mail className="w-3.5 h-3.5 inline text-brandBlue" />
                      ) : (
                        <Phone className="w-3.5 h-3.5 inline text-brandBlue" />
                      )}
                      {otpTarget}
                    </span>
                  </p>
                </div>

                {/* Dev Mode Banner with 1-click fill */}
                {devOtp && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-center">
                    <span className="text-[11px] text-emerald-500 block mb-1 font-semibold">
                      ⚡ Dev Mode OTP Active
                    </span>
                    <span className="font-mono text-xl font-bold tracking-widest text-emerald-500">
                      {devOtp}
                    </span>
                    <button
                      type="button"
                      onClick={() => setOtpCode(devOtp)}
                      className="mt-2 text-xs font-semibold text-emerald-500 underline block mx-auto hover:opacity-80"
                    >
                      Click to Auto-Fill OTP
                    </button>
                  </div>
                )}

                <div>
                  <input
                    type="text"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="• • • • • •"
                    className="w-full py-3 px-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-center font-mono text-2xl tracking-[0.5em] text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue"
                    autoFocus
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length < 6}
                  className="w-full py-3 px-4 rounded-xl font-bold text-sm bg-brandBlue hover:bg-brandBlueHover text-white shadow-lg shadow-brandBlue/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>{otpType === 'signup' ? 'Verify OTP & Create Account' : 'Verify & Continue'}</span>
                </button>

                <div className="flex items-center justify-between text-xs pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsOtpStep(false);
                      setError('');
                      setSuccessMsg('');
                      setDevOtp('');
                      setOtpCode('');
                    }}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={cooldown > 0 || loading}
                    className="text-brandBlue font-semibold hover:underline disabled:text-slate-400"
                  >
                    {cooldown > 0 ? `Resend OTP (${cooldown}s)` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            ) : isForgotPassword ? (
              /* FORGOT PASSWORD FORM */
              <form onSubmit={handleForgotPasswordRequest} className="space-y-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Reset Password
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Enter your registered email or phone to receive a reset code.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Registered Email or Phone (+91)
                  </label>
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter email or mobile number"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    New Password (Min 6 chars)
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl font-bold text-sm bg-brandBlue hover:bg-brandBlueHover text-white shadow-lg shadow-brandBlue/30 transition-all flex items-center justify-center gap-2"
                >
                  {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  <span>Send Reset OTP</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsForgotPassword(false);
                    setError('');
                    setSuccessMsg('');
                  }}
                  className="w-full text-center text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                >
                  Back to Login
                </button>
              </form>
            ) : (
              /* LOGIN OR SIGNUP FORM */
              <div className="space-y-4">
                {/* Top Switcher: Login vs Sign Up */}
                <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-lightBorder dark:border-darkBorder text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => switchAuthTab(false)}
                    className={`py-2 rounded-lg transition-all ${
                      !isSignup
                        ? 'bg-white dark:bg-darkCard text-brandBlue shadow-sm font-bold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchAuthTab(true)}
                    className={`py-2 rounded-lg transition-all ${
                      isSignup
                        ? 'bg-white dark:bg-darkCard text-brandBlue shadow-sm font-bold'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Sign Up
                  </button>
                </div>

                {/* SIGNUP FORM */}
                {isSignup ? (
                  <form onSubmit={handleSignupSubmit} className="space-y-3">
                    <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-brandBlue text-xs flex items-center gap-2">
                      <Mail className="w-4 h-4 flex-shrink-0" />
                      <span>
                        Sign up with your email and password. An OTP will be sent to your email to verify your locker.
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Enter full name"
                          className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Email Address <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                        <input
                          type="email"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="Enter email address"
                          className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Password <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter password"
                          className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Mobile Number
                        </label>
                        <span className="text-[10px] text-slate-400 italic font-medium">Optional</span>
                      </div>
                      <div className="relative">
                        <Phone className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Enter mobile number"
                          className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue"
                        />
                      </div>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                        No OTP required for mobile. Used only for emergency locker notifications.
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 rounded-xl font-bold text-sm bg-brandBlue hover:bg-brandBlueHover text-white shadow-lg shadow-brandBlue/30 transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
                    >
                      {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                      <span>Sign Up & Send Email OTP</span>
                    </button>
                  </form>
                ) : (
                  /* LOGIN FORM */
                  <form onSubmit={handleLoginSubmit} className="space-y-3">
                    {/* Login Method Toggle */}
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400 font-semibold">Login with</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setLoginMethod('password')}
                          className={`hover:underline ${loginMethod === 'password' ? 'text-brandBlue font-bold' : 'text-slate-500 dark:text-slate-400'}`}
                        >
                          Password
                        </button>
                        <span className="text-slate-300 dark:text-slate-700">•</span>
                        <button
                          type="button"
                          onClick={() => setLoginMethod('otp')}
                          className={`hover:underline ${loginMethod === 'otp' ? 'text-brandBlue font-bold' : 'text-slate-500 dark:text-slate-400'}`}
                        >
                          OTP Code
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Email Address or Phone Number
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                        <input
                          type="text"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="Enter email or mobile number"
                          className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue"
                        />
                      </div>
                    </div>

                    {loginMethod === 'password' && (
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setIsForgotPassword(true);
                              setError('');
                              setSuccessMsg('');
                            }}
                            className="text-[11px] text-brandBlue hover:underline"
                          >
                            Forgot Password?
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter password"
                            className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 rounded-xl font-bold text-sm bg-brandBlue hover:bg-brandBlueHover text-white shadow-lg shadow-brandBlue/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                      <span>{loginMethod === 'password' ? 'Log In' : 'Send Login OTP'}</span>
                    </button>
                  </form>
                )}

                {/* Social / OAuth Divider */}
                <div className="relative my-3">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-lightBorder dark:border-darkBorder" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-lightCard dark:bg-darkCard px-2 text-slate-500 dark:text-slate-400 font-medium">
                      Or continue with
                    </span>
                  </div>
                </div>

                {/* Continue with Google */}
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading || loading}
                  className="w-full py-2.5 px-4 rounded-xl border border-lightBorder dark:border-darkBorder bg-slate-50 hover:bg-slate-100 dark:bg-slate-900/60 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-sm transition-all flex items-center justify-center gap-2.5 shadow-sm hover:shadow active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  {googleLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin text-slate-400" />
                  ) : (
                    <GoogleIcon className="w-4 h-4 flex-shrink-0" />
                  )}
                  <span>Continue with Google</span>
                </button>

                {/* Toggle Login / Sign Up Prompt */}
                <div className="text-center pt-2">
                  {isSignup ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => switchAuthTab(false)}
                        className="font-semibold text-brandBlue hover:underline"
                      >
                        Log In
                      </button>
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Don't have an account?{' '}
                      <button
                        type="button"
                        onClick={() => switchAuthTab(true)}
                        className="font-semibold text-brandBlue hover:underline"
                      >
                        Sign Up
                      </button>
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
