import React from 'react';
import {
  Menu,
  Sun,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Lock,
  Unlock,
  Upload,
  Globe
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useVault } from '../context/VaultContext';

export default function Header({ onMenuClick, onUploadClick, title }) {
  const { isDark, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const { isUnlocked, formattedTime, lockVault, requestUnlock } = useVault();

  return (
    <header className="sticky top-0 z-30 h-16 bg-lightCard/80 dark:bg-darkCard/80 backdrop-blur-md border-b border-lightBorder dark:border-darkBorder px-4 lg:px-8 flex items-center justify-between transition-colors">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
          title="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
            {title || t('dashboard')}
          </h2>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {/* Vault Status & Quick Action Button */}
        {isUnlocked ? (
          <button
            onClick={lockVault}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 hover:bg-emerald-500/20 transition-all shadow-sm"
            title="Click to lock vault immediately"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Vault Unlocked</span>
            <span className="font-mono bg-emerald-500/20 px-1.5 py-0.5 rounded text-[11px]">
              {formattedTime}
            </span>
            <Lock className="w-3 h-3 text-slate-400" />
          </button>
        ) : (
          <button
            onClick={() => requestUnlock()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
            title="Unlock Protected Vault"
          >
            <Lock className="w-3.5 h-3.5 text-amber-500" />
            <span className="hidden sm:inline">{t('unlockVault')}</span>
          </button>
        )}

        {/* Language Selector */}
        <div className="relative flex items-center">
          <Globe className="w-4 h-4 absolute left-2.5 text-slate-400 pointer-events-none" />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="pl-8 pr-2.5 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-none focus:ring-2 focus:ring-brandBlue outline-none cursor-pointer appearance-none"
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="te">తెలుగు</option>
          </select>
        </div>

        {/* Theme Toggle (Light / Dark) */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
        </button>

        {/* Upload Button */}
        {onUploadClick && (
          <button
            onClick={onUploadClick}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover transition-all shadow-md shadow-brandBlue/20"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('uploadFile')}</span>
          </button>
        )}
      </div>
    </header>
  );
}
