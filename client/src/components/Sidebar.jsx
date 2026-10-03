import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderLock,
  UserCheck,
  Wrench,
  Briefcase,
  Share2,
  History,
  User,
  Settings,
  KeyRound,
  CreditCard,
  LogOut,
  Shield,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useVault } from '../context/VaultContext';
import { useLanguage } from '../context/LanguageContext';

export default function Sidebar({ isOpen, onClose, onLogoutClick }) {
  const { user } = useAuth();
  const { isUnlocked, formattedTime, lockVault } = useVault();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const getInitials = (name) => {
    if (!name) return 'S';
    return name
      .split(' ')
      .map(part => part[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  const navItems = [
    { to: '/', icon: LayoutDashboard, label: t('dashboard') },
    { to: '/documents', icon: FolderLock, label: t('documents') },
    { to: '/personal-info', icon: UserCheck, label: t('personalInfo') },
    { to: '/file-tools', icon: Wrench, label: t('fileTools') },
    { to: '/opportunity-packs', icon: Briefcase, label: t('opportunityPacks') },
    { to: '/share-links', icon: Share2, label: t('shareLinks') },
    { to: '/activity-log', icon: History, label: t('activityLog') },
  ];

  const profileMenuItems = [
    { to: '/profile', icon: User, label: t('profile') },
    { to: '/settings', icon: Settings, label: t('settings') },
    { to: '/passwords', icon: KeyRound, label: t('passwords') },
    { to: '/billing', icon: CreditCard, label: t('billing') },
  ];

  const handleNavClick = () => {
    if (window.innerWidth < 1024 && onClose) {
      onClose();
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 left-0 bottom-0 z-50 w-72 bg-lightCard dark:bg-darkCard border-r border-lightBorder dark:border-darkBorder flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Header / App Brand */}
        <div className="p-5 border-b border-lightBorder dark:border-darkBorder flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brandBlue to-blue-400 flex items-center justify-center text-white shadow-lg shadow-brandBlue/30">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-base leading-tight text-slate-900 dark:text-white">
                Student Locker
              </h1>
              <p className="text-xs text-brandBlue font-medium">Buildion Hackathon #02</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Profile Card Block */}
        <div className="px-4 py-4 mx-3 my-3 rounded-xl bg-lightBg dark:bg-[#070d1e] border border-lightBorder dark:border-darkBorder/80">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white font-bold text-sm shadow-md">
              {user?.avatar ? (
                <img src={user.avatar} alt="Avatar" className="w-full h-full rounded-full object-cover" />
              ) : (
                getInitials(user?.name)
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {user?.name || 'Student'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user?.email || user?.phone || 'student@campus.edu'}
              </p>
              <div className="mt-1 flex items-center gap-1.5">
                <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-brandBlue/15 text-brandBlue">
                  {user?.plan || 'Free'} Plan
                </span>
                {isUnlocked && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    Vault {formattedTime}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Main Navigation */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
          <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Navigation
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={handleNavClick}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-brandBlue text-white shadow-md shadow-brandBlue/25 font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}

          <div className="pt-4 px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Account & Security
          </div>
          {profileMenuItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={handleNavClick}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-brandBlue/15 text-brandBlue font-semibold dark:bg-brandBlue/20'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`
                }
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </div>

        {/* Bottom Logout Button */}
        <div className="p-3 border-t border-lightBorder dark:border-darkBorder">
          <button
            onClick={onLogoutClick}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-500 hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4 flex-shrink-0" />
            <span>{t('logout')}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
