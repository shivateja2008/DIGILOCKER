import React, { useState } from 'react';
import {
  Share2,
  Lock,
  Copy,
  Check,
  Calendar,
  X,
  ShieldCheck,
  RefreshCw,
  ExternalLink
} from 'lucide-react';
import { api } from '../utils/api';

export default function ShareModal({ isOpen, onClose, document: doc }) {
  const [expiresInHours, setExpiresInHours] = useState(24);
  const [password, setPassword] = useState('');
  const [maxViews, setMaxViews] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [shareResult, setShareResult] = useState(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen || !doc) return null;

  const handleGenerateLink = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await api.post(`/api/docs/${doc._id}/share`, {
        expiresInHours: Number(expiresInHours),
        password: password.trim() || undefined,
        maxViews: maxViews ? Number(maxViews) : undefined
      });
      setShareResult(res);
    } catch (err) {
      setError(err.message || 'Failed to generate share link');
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    if (!shareResult?.shareUrl) return;
    navigator.clipboard.writeText(shareResult.shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-lightBorder dark:border-darkBorder flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 text-brandBlue flex items-center justify-center">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Share Document Safely
              </h3>
              <p className="text-xs text-slate-400 truncate max-w-[240px]">{doc.title}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs">
              {error}
            </div>
          )}

          {!shareResult ? (
            <form onSubmit={handleGenerateLink} className="space-y-4">
              <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-brandBlue text-xs">
                Creates an authenticated read-only public viewer link. Original files stay strictly private.
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Link Expiration Duration
                </label>
                <select
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                >
                  <option value={1}>1 Hour (Quick peek)</option>
                  <option value={12}>12 Hours</option>
                  <option value={24}>24 Hours (Standard)</option>
                  <option value={72}>3 Days</option>
                  <option value={168}>7 Days (1 Week)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Access Password (Optional)
                </label>
                <input
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank for no password"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Maximum View Count (Optional)
                </label>
                <input
                  type="number"
                  min={1}
                  value={maxViews}
                  onChange={(e) => setMaxViews(e.target.value)}
                  placeholder="e.g. 1 (One-time view only)"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl font-semibold text-xs bg-brandBlue hover:bg-brandBlueHover text-white shadow-md shadow-brandBlue/30 transition-all flex items-center justify-center gap-2"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                <span>Generate Read-Only Link</span>
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center space-y-1">
                <Check className="w-8 h-8 text-emerald-400 mx-auto" />
                <h4 className="font-bold text-sm text-emerald-400">Share Link Ready!</h4>
                <p className="text-xs text-slate-400">
                  Expires in {expiresInHours} hours. Anyone with this link can view the document.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Public Share Link
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareResult.shareUrl}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-darkBorder text-slate-200 text-xs font-mono select-all outline-none"
                  />
                  <button
                    onClick={copyToClipboard}
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white flex items-center gap-1.5 transition-colors"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="pt-2 flex justify-between items-center text-xs">
                <a
                  href={shareResult.shareUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-brandBlue hover:underline flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Test Open Link</span>
                </a>
                <button
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
