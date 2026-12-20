import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  Download,
  AlertTriangle,
  Clock,
  Eye,
  FileText,
  UserCheck
} from 'lucide-react';
import { api } from '../utils/api';
import { formatDate, formatBytes } from '../utils/helpers';

export default function PublicSharePage() {
  const { token } = useParams();

  const [shareInfo, setShareInfo] = useState(null);
  const [password, setPassword] = useState('');
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [fileBlobUrl, setFileBlobUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchShareDetails = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/api/public/share/${token}`);
      setShareInfo(res.share);

      if (res.share.isPasswordProtected) {
        setPasswordRequired(true);
        setLoading(false);
      } else {
        // Fetch file directly
        await loadFile(null);
      }
    } catch (err) {
      setError(err.message || 'Share link has expired or is invalid.');
      setLoading(false);
    }
  };

  const loadFile = async (pwd) => {
    setLoading(true);
    setError('');
    try {
      let endpoint = `/api/public/share/${token}/file`;
      if (pwd) endpoint += `?password=${encodeURIComponent(pwd)}`;

      const blob = await api.get(endpoint);
      const url = URL.createObjectURL(blob);
      setFileBlobUrl(url);
      setPasswordRequired(false);
    } catch (err) {
      setError(err.message || 'Failed to load file. Incorrect password or link expired.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShareDetails();
  }, [token]);

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    if (!password) return;
    loadFile(password);
  };

    const rawUrl = `/api/public/share/${token}/file?download=true${password ? `&password=${encodeURIComponent(password)}` : ''}`;
    const apiBase = import.meta.env.VITE_API_URL || '';
    const downloadUrl = `${apiBase}${rawUrl}`;

    const handleDownloadClick = (e) => {
      if (fileBlobUrl) {
        e.preventDefault();
        const link = document.createElement('a');
        link.href = fileBlobUrl;
        link.download = shareInfo?.originalName || shareInfo?.title || 'document';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    };

    return (
    <div className="min-h-screen bg-[#04060d] text-slate-100 flex flex-col items-center justify-between p-4">
      {/* Top Navbar */}
      <header className="w-full max-w-4xl py-4 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-brandBlue flex items-center justify-center text-white font-bold">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-sm text-white">Student Digital Locker</h1>
            <p className="text-[10px] text-brandBlue">Secure 24-Hour Verified Share</p>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
          <UserCheck className="w-3.5 h-3.5" />
          <span>Verified Student Credential</span>
        </span>
      </header>

      {/* Main Container */}
      <main className="w-full max-w-4xl my-6 flex-1 flex flex-col">
        {error ? (
          <div className="p-8 rounded-3xl bg-[#0a1124] border border-rose-500/30 text-center max-w-md mx-auto my-auto space-y-3">
            <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto" />
            <h3 className="font-bold text-base text-white">Link Unavailable</h3>
            <p className="text-xs text-slate-400">{error}</p>
          </div>
        ) : passwordRequired ? (
          <div className="p-8 rounded-3xl bg-[#0a1124] border border-slate-800 max-w-sm mx-auto my-auto space-y-4 text-center">
            <Lock className="w-10 h-10 text-amber-400 mx-auto" />
            <h3 className="font-bold text-base text-white">Password Protected</h3>
            <p className="text-xs text-slate-400">
              The student has secured this document with an access password.
            </p>

            <form onSubmit={handlePasswordSubmit} className="space-y-3">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter document password"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none text-center"
                autoFocus
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover"
              >
                {loading ? 'Verifying...' : 'Unlock Document'}
              </button>
            </form>
          </div>
        ) : (
          shareInfo && (
            <div className="flex-1 flex flex-col bg-[#0a1124] border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
              {/* Document Meta Header */}
              <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#070d1e]">
                <div>
                  <h2 className="font-bold text-sm text-white truncate max-w-md">
                    {shareInfo.title}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Uploaded by <b>{shareInfo.studentName}</b> • {formatBytes(shareInfo.size)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={downloadUrl}
                    onClick={handleDownloadClick}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover flex items-center gap-1.5 shadow-md"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                </div>
              </div>

              {/* Viewer with security overlay */}
              <div className="flex-1 bg-black flex items-center justify-center p-4 overflow-auto min-h-[500px] relative">
                {fileBlobUrl ? (
                  shareInfo.mimeType?.includes('image') ? (
                    <img
                      src={fileBlobUrl}
                      alt={shareInfo.title}
                      className="max-w-full max-h-[70vh] object-contain rounded shadow-2xl"
                    />
                  ) : shareInfo.mimeType?.includes('pdf') ? (
                    <iframe
                      src={fileBlobUrl}
                      className="w-full h-[70vh] border-none rounded"
                      title="Document Viewer"
                    />
                  ) : (
                    <div className="text-center p-8 text-slate-400">
                      <FileText className="w-12 h-12 mx-auto mb-2 text-brandBlue" />
                      <p className="text-xs mb-3">Preview unavailable in browser for this format.</p>
                      <a
                        href={downloadUrl}
                        onClick={handleDownloadClick}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-brandBlue text-white"
                      >
                        Download Original File
                      </a>
                    </div>
                  )
                ) : (
                  <p className="text-xs text-slate-400">Loading document preview...</p>
                )}
              </div>
            </div>
          )
        )}
      </main>

      {/* Footer */}
      <footer className="text-center text-[11px] text-slate-500 py-2">
        Student Digital Locker • AES-256 Protected • Buildion Beginner Hackathon 2026
      </footer>
    </div>
  );
}
