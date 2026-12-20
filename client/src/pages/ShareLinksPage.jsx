import React, { useState, useEffect } from 'react';
import {
  Share2,
  Copy,
  Check,
  Trash2,
  ExternalLink,
  Lock,
  Clock,
  Eye,
  AlertTriangle
} from 'lucide-react';
import { api } from '../utils/api';
import { formatDate, formatBytes } from '../utils/helpers';

export default function ShareLinksPage() {
  const [shares, setShares] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copiedToken, setCopiedToken] = useState(null);

  const fetchShares = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/shares');
      setShares(res.shares || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShares();
  }, []);

  const getShareBaseUrl = () => {
    const basePath = window.location.pathname.startsWith('/DIGILOCKER') ? '/DIGILOCKER' : '';
    return `${window.location.origin}${basePath}`;
  };

  const handleCopy = (token) => {
    const url = `${getShareBaseUrl()}/s/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 1500);
  };

  const handleRevoke = async (token) => {
    if (!window.confirm('Revoke this link immediately? Recipients will no longer be able to access it.')) return;
    try {
      await api.delete(`/api/shares/${token}`);
      fetchShares();
    } catch (err) {
      alert(`Error revoking link: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span>Active Share Links Management</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Monitor read-only links, view counts, and revoke public document access anytime.
        </p>
      </div>

      {shares.length === 0 ? (
        <div className="p-12 rounded-3xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder text-center">
          <Share2 className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-40" />
          <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">
            No active share links
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            When you create a temporary 24-hour share link from your Documents tab, it will be listed here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {shares.map((share) => {
            const isExpired = share.isExpired;
            const isRevoked = share.isRevoked;
            const fullUrl = `${getShareBaseUrl()}/s/${share.token}`;

            return (
              <div
                key={share._id}
                className="p-5 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isRevoked
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        : isExpired
                        ? 'bg-rose-500/10 text-rose-500'
                        : 'bg-emerald-500/10 text-emerald-500'
                    }`}>
                      {isRevoked ? 'Revoked' : isExpired ? 'Expired' : 'Active 24h'}
                    </span>

                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <Eye className="w-3.5 h-3.5" />
                      <span>{share.viewsCount || 0} views</span>
                      {share.isPasswordProtected && <Lock className="w-3.5 h-3.5 text-amber-500" title="Password protected" />}
                    </div>
                  </div>

                  <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate mb-1">
                    {share.title}
                  </h4>
                  <p className="text-[11px] text-slate-400 mb-2">
                    {formatBytes(share.size)} • Created {formatDate(share.createdAt)}
                  </p>

                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder font-mono text-[11px] text-slate-300 truncate">
                    {fullUrl}
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-lightBorder dark:border-darkBorder/60 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleCopy(share.token)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover flex items-center gap-1.5 transition-colors"
                    >
                      {copiedToken === share.token ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedToken === share.token ? 'Copied' : 'Copy Link'}</span>
                    </button>

                    <a
                      href={fullUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Open link in new tab"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>

                  {!isRevoked && (
                    <button
                      onClick={() => handleRevoke(share.token)}
                      className="text-xs text-rose-500 hover:underline font-semibold"
                    >
                      Revoke Access
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
