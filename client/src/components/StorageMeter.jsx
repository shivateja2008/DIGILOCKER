import React from 'react';
import { Database, AlertTriangle, ArrowUpCircle, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function StorageMeter({ storageData, onFreeUpSpaceClick }) {
  const navigate = useNavigate();
  if (!storageData) return null;

  const {
    usedMB,
    maxMB,
    freeMB,
    usedPercentage,
    alertLevel,
    plan
  } = storageData;

  let barColor = 'bg-brandBlue';
  if (alertLevel === 'critical') barColor = 'bg-rose-500';
  else if (alertLevel === 'warning') barColor = 'bg-amber-500';

  return (
    <div className="p-5 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder shadow-sm flex flex-col justify-between">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-brandBlue" />
          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
            Storage Meter
          </h3>
        </div>
        <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
          {plan?.name || 'Free Tier'}
        </span>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1.5 my-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {usedMB} MB used
          </span>
          <span className="text-slate-400">
            {maxMB} MB total ({usedPercentage}%)
          </span>
        </div>
        <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full ${barColor} transition-all duration-500 rounded-full`}
            style={{ width: `${Math.min(100, usedPercentage)}%` }}
          />
        </div>
      </div>

      {/* Warning Alert if >= 80% */}
      {alertLevel !== 'normal' && (
        <div className={`p-2.5 rounded-xl my-2 text-xs flex items-center gap-2 ${
          alertLevel === 'critical'
            ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
            : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
        }`}>
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>
            {alertLevel === 'critical'
              ? 'Warning: 95%+ quota reached! Further uploads will be blocked.'
              : 'Attention: 80%+ storage used. Consider upgrading or cleaning up files.'}
          </span>
        </div>
      )}

      {/* Quick Action Buttons */}
      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-lightBorder dark:border-darkBorder/80">
        <button
          onClick={() => navigate('/billing')}
          className="flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover transition-colors flex items-center justify-center gap-1.5 shadow-sm shadow-brandBlue/20"
        >
          <ArrowUpCircle className="w-3.5 h-3.5" />
          <span>Upgrade Plan</span>
        </button>

        {onFreeUpSpaceClick && (
          <button
            onClick={onFreeUpSpaceClick}
            className="py-1.5 px-3 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Free Up Space</span>
          </button>
        )}
      </div>
    </div>
  );
}
