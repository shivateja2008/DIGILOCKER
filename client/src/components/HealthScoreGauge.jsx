import React from 'react';
import { ShieldCheck, AlertCircle, ArrowUpRight, CheckCircle2 } from 'lucide-react';

export default function HealthScoreGauge({ healthScore, onActionClick }) {
  if (!healthScore) return null;

  const { score, status, statusColor, topActions = [], issues = [] } = healthScore;

  // Calculate SVG circular stroke offset
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  let strokeColorClass = 'text-emerald-500';
  if (score < 60) strokeColorClass = 'text-rose-500';
  else if (score < 80) strokeColorClass = 'text-amber-500';

  return (
    <div className="p-5 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder shadow-sm flex flex-col justify-between">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <span>Document Health Score</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Placement readiness & verification index
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
            score >= 80
              ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
              : score >= 60
              ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
              : 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
          }`}
        >
          {status}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        {/* Circular Ring Gauge */}
        <div className="md:col-span-4 flex flex-col items-center justify-center">
          <div className="relative w-28 h-28 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={radius}
                className="text-slate-200 dark:text-slate-800"
                strokeWidth="9"
                stroke="currentColor"
                fill="transparent"
              />
              <circle
                cx="50"
                cy="50"
                r={radius}
                className={`${strokeColorClass} transition-all duration-1000 ease-out`}
                strokeWidth="9"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                stroke="currentColor"
                fill="transparent"
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {score}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                / 100
              </span>
            </div>
          </div>
        </div>

        {/* Top 3 Actions to Improve Score */}
        <div className="md:col-span-8 space-y-2">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
            Top Priority Actions to Improve Readiness:
          </div>

          {topActions.length === 0 ? (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>Your locker is 100% placement-ready with zero issues!</span>
            </div>
          ) : (
            topActions.map((action, idx) => (
              <div
                key={idx}
                onClick={() => onActionClick && onActionClick(action)}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-lightBorder dark:border-darkBorder hover:border-brandBlue/50 transition-all flex items-center justify-between cursor-pointer group"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-brandBlue/20 text-brandBlue text-[10px] font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {action.title}
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate pl-5">
                    {action.description}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0 pl-2">
                  <span className="text-xs font-bold text-emerald-500">{action.gain}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-brandBlue transition-colors" />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
