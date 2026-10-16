import React, { useState, useEffect } from 'react';
import {
  Share2,
  Lock,
  Copy,
  Check,
  Calendar,
  X,
  ShieldCheck,
  RefreshCw,
  ExternalLink,
  QrCode,
  Smartphone,
  Mail,
  Send,
  Download,
  ClipboardCopy,
  Layers,
  Link as LinkIcon,
  FolderDown,
  Info,
  AlertCircle
} from 'lucide-react';
import { api } from '../utils/api';
import {
  downloadDocument,
  shareFileNative,
  copyImageToClipboard,
  getWebShareCapabilities,
  fetchDocumentBlob
} from '../utils/fileHelpers';

export default function ShareModal({ isOpen, onClose, document: doc }) {
  // Mode: 'with_link' | 'without_link'
  const [activeTab, setActiveTab] = useState('with_link');

  // With Link state
  const [expiresInHours, setExpiresInHours] = useState(24);
  const [password, setPassword] = useState('');
  const [maxViews, setMaxViews] = useState('');
  const [linkLoading, setLinkLoading] = useState(false);
  const [shareResult, setShareResult] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQr, setShowQr] = useState(false);

  // Without Link state
  const [nativeShareLoading, setNativeShareLoading] = useState(false);
  const [copyImageLoading, setCopyImageLoading] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [downloadLoading, setDownloadLoading] = useState(false);
  const [directSuccess, setDirectSuccess] = useState('');
  const [preloadedFile, setPreloadedFile] = useState(null);
  const [preloadingFile, setPreloadingFile] = useState(false);
  const [shareCaps, setShareCaps] = useState(() => getWebShareCapabilities());

  const [error, setError] = useState('');

  // Update browser/network capabilities
  useEffect(() => {
    setShareCaps(getWebShareCapabilities());
  }, []);

  // Pre-load document file in background to ensure navigator.share preserves user gesture
  useEffect(() => {
    let isMounted = true;
    if (!isOpen || !doc?._id) {
      setPreloadedFile(null);
      return;
    }

    const preload = async () => {
      try {
        setPreloadingFile(true);
        const { blob } = await fetchDocumentBlob(doc._id);
        if (!isMounted) return;
        const fileName = doc.originalName || doc.title || 'document';
        const file = new File([blob], fileName, { type: doc.mimeType || blob.type || 'application/octet-stream' });
        setPreloadedFile({ file, blob });
      } catch (err) {
        // Vault may be locked or preview restricted; ignore background preload error
        console.debug('[ShareModal] Preload notice:', err.message);
      } finally {
        if (isMounted) setPreloadingFile(false);
      }
    };

    preload();
    return () => {
      isMounted = false;
    };
  }, [isOpen, doc?._id]);

  if (!isOpen || !doc) return null;

  const isImage = doc.mimeType?.includes('image');

  // 1. Generate Read-Only Share Link
  const handleGenerateLink = async (e) => {
    e.preventDefault();
    setLinkLoading(true);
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
      setLinkLoading(false);
    }
  };

  const copyLinkToClipboard = () => {
    if (!shareResult?.shareUrl) return;
    navigator.clipboard.writeText(shareResult.shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // 2. Share Without Link: Native Device Share
  const handleNativeShare = async () => {
    setNativeShareLoading(true);
    setError('');
    setDirectSuccess('');

    try {
      const result = await shareFileNative(doc, preloadedFile);
      if (result.aborted) {
        return; // User dismissed the share sheet
      }

      if (result.method === 'native_files' || result.method === 'native_text') {
        setDirectSuccess('File sent to device share sheet successfully!');
      } else if (result.method === 'fallback_download') {
        setDirectSuccess(
          result.copiedImage
            ? 'Web Share sheet not available on this browser/server. Document downloaded directly to your device and copied to clipboard!'
            : 'Web Share sheet not available on this browser/server. Document downloaded directly to your device downloads folder!'
        );
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message || 'Native device file share not supported on this browser.');
      }
    } finally {
      setNativeShareLoading(false);
    }
  };

  // 3. Share Without Link: Copy Image Data to Clipboard
  const handleCopyImage = async () => {
    setCopyImageLoading(true);
    setError('');
    setDirectSuccess('');

    try {
      await copyImageToClipboard(doc);
      setCopiedImage(true);
      setDirectSuccess('Image copied to clipboard! You can paste (Ctrl+V) directly into WhatsApp, Slack, Teams or Email.');
      setTimeout(() => setCopiedImage(false), 3000);
    } catch (err) {
      setError(err.message || 'Could not copy image to clipboard.');
    } finally {
      setCopyImageLoading(false);
    }
  };

  // 4. Share Without Link: Download & Open Email Draft
  const handleEmailDirect = async () => {
    setDownloadLoading(true);
    setError('');
    try {
      await downloadDocument(doc);
      const subject = encodeURIComponent(`Document: ${doc.title}`);
      const body = encodeURIComponent(
        `Hi,\n\nPlease find attached the document "${doc.title}" downloaded from my Student Digital Locker.\n\nBest regards.`
      );
      window.location.href = `mailto:?subject=${subject}&body=${body}`;
      setDirectSuccess('File downloaded! Please attach the downloaded file to your email client.');
    } catch (err) {
      setError(err.message || 'Failed to prepare email attachment');
    } finally {
      setDownloadLoading(false);
    }
  };

  // 5. Share Without Link: Direct Download for AirDrop / Bluetooth / USB Transfer
  const handleDirectDownload = async () => {
    setDownloadLoading(true);
    setError('');
    try {
      await downloadDocument(doc);
      setDirectSuccess('File exported successfully! You can now send it via AirDrop, Bluetooth, or local transfer.');
    } catch (err) {
      setError(err.message || 'Download failed');
    } finally {
      setDownloadLoading(false);
    }
  };

  const qrCodeUrl = shareResult?.shareUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(shareResult.shareUrl)}`
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-lightBorder dark:border-darkBorder flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-brandBlue/15 text-brandBlue flex items-center justify-center">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Share Document
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                {doc.title || doc.originalName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher: With Link vs Without Link */}
        <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border-b border-lightBorder dark:border-darkBorder">
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => { setActiveTab('with_link'); setError(''); setDirectSuccess(''); }}
              className={`py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'with_link'
                  ? 'bg-white dark:bg-darkCard text-brandBlue shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LinkIcon className="w-3.5 h-3.5" />
              <span>Share with Link</span>
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('without_link'); setError(''); setDirectSuccess(''); }}
              className={`py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'without_link'
                  ? 'bg-white dark:bg-darkCard text-brandBlue shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Share without Link</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs">
              {error}
            </div>
          )}

          {directSuccess && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs flex items-center gap-2">
              <Check className="w-4 h-4 flex-shrink-0" />
              <span>{directSuccess}</span>
            </div>
          )}

          {/* ================= TAB 1: SHARE WITH LINK ================= */}
          {activeTab === 'with_link' && (
            <div>
              {!shareResult ? (
                <form onSubmit={handleGenerateLink} className="space-y-4">
                  <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-brandBlue text-xs flex items-start gap-2.5">
                    <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>
                      Creates a secure, read-only public viewer link with automatic expiry. Original locker credentials remain private.
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Link Expiration Duration
                    </label>
                    <select
                      value={expiresInHours}
                      onChange={(e) => setExpiresInHours(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue font-medium"
                    >
                      <option value={1}>1 Hour (Quick peek)</option>
                      <option value={12}>12 Hours</option>
                      <option value={24}>24 Hours (Standard)</option>
                      <option value={72}>3 Days</option>
                      <option value={168}>7 Days (1 Week)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Access Password (Optional)
                    </label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                      <input
                        type="text"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Leave empty for public link without password"
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Maximum View Count (Optional)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={maxViews}
                      onChange={(e) => setMaxViews(e.target.value)}
                      placeholder="e.g. 1 (Burn after 1 view)"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={linkLoading}
                    className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-brandBlue hover:bg-brandBlueHover text-white shadow-lg shadow-brandBlue/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {linkLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <LinkIcon className="w-4 h-4" />}
                    <span>Generate Secure Share Link</span>
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-center space-y-1">
                    <Check className="w-7 h-7 text-emerald-400 mx-auto" />
                    <h4 className="font-bold text-sm text-emerald-400">Share Link Ready!</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Valid for {expiresInHours} hours. Anyone with this link can view the document safely.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Share Link
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={shareResult.shareUrl}
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-800 dark:text-slate-200 text-xs font-mono select-all outline-none"
                      />
                      <button
                        onClick={copyLinkToClipboard}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold bg-brandBlue hover:bg-brandBlueHover text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedLink ? 'Copied!' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Share Buttons */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <a
                      href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Here is the document "${doc.title}": ${shareResult.shareUrl}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-3 rounded-xl border border-lightBorder dark:border-darkBorder bg-slate-50 dark:bg-slate-900 hover:bg-emerald-500/10 hover:border-emerald-500/40 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5 text-emerald-500" />
                      <span>WhatsApp Link</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowQr(!showQr)}
                      className="py-2 px-3 rounded-xl border border-lightBorder dark:border-darkBorder bg-slate-50 dark:bg-slate-900 hover:bg-blue-500/10 hover:border-blue-500/40 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <QrCode className="w-3.5 h-3.5 text-brandBlue" />
                      <span>{showQr ? 'Hide QR Code' : 'Show QR Code'}</span>
                    </button>
                  </div>

                  {/* QR Code view */}
                  {showQr && (
                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-center space-y-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        Scan with any smartphone camera to open link:
                      </p>
                      <img
                        src={qrCodeUrl}
                        alt="QR Code"
                        className="w-40 h-40 mx-auto rounded-xl p-2 bg-white shadow-sm border border-slate-200 dark:border-slate-800"
                      />
                    </div>
                  )}

                  <div className="pt-2 flex justify-between items-center text-xs">
                    <a
                      href={shareResult.shareUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-brandBlue font-semibold hover:underline flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Test Open Link</span>
                    </a>
                    <button
                      onClick={() => setShareResult(null)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 underline text-[11px]"
                    >
                      Create another link
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= TAB 2: SHARE WITHOUT LINK ================= */}
          {activeTab === 'without_link' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs flex items-start gap-2.5">
                <Smartphone className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>
                  Share the <b>actual document file</b> directly via your device's native apps, WhatsApp, email attachment, or clipboard — <b>without creating any public web link</b>.
                </span>
              </div>

              {/* Action 1: Native Device Share (Web Share API) */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                      <Smartphone className={`w-4 h-4 ${shareCaps.isSupported ? 'text-brandBlue' : 'text-amber-500'}`} />
                      <span>Device Share Sheet (WhatsApp, AirDrop, Bluetooth)</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        shareCaps.isSupported
                          ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                      }`}>
                        {shareCaps.isSupported
                          ? 'Native Sheet Ready'
                          : shareCaps.reason === 'insecure_context'
                          ? 'HTTPS Required'
                          : 'Desktop / Browser Limited'}
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {shareCaps.isSupported
                        ? 'Sends the genuine file directly through your phone/OS native share drawer (WhatsApp, Contacts, Nearby Share).'
                        : shareCaps.reason === 'insecure_context'
                        ? 'Web Share API is disabled by browsers over plain HTTP (requires HTTPS or localhost). Click below to download directly for manual sharing.'
                        : 'Web Share API requires mobile OS (Android / iOS) or macOS/Windows 11. Desktop Linux & Firefox do not support OS share sheets. Click below to download directly.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleNativeShare}
                  disabled={nativeShareLoading}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                    shareCaps.isSupported
                      ? 'bg-brandBlue hover:bg-brandBlueHover text-white shadow-md shadow-brandBlue/30'
                      : 'bg-slate-800 hover:bg-slate-700 text-white shadow-md'
                  }`}
                >
                  {nativeShareLoading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : shareCaps.isSupported ? (
                    <Share2 className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>
                    {shareCaps.isSupported
                      ? 'Open Device Share Sheet'
                      : 'Download & Export Document to Share'}
                  </span>
                </button>
              </div>

              {/* Action 2: Direct WhatsApp Web / Chat Share */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder space-y-2.5">
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Send className="w-4 h-4 text-emerald-500" />
                    <span>Direct WhatsApp Chat</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Opens WhatsApp Web or mobile app with document details ready to send to any contact.
                  </p>
                </div>
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Student Document: ${doc.title} (${doc.originalName || 'file'})`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Open WhatsApp Contact / Chat</span>
                </a>
              </div>

              {/* Action 3: Copy Image to Clipboard (If image) */}
              {isImage && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder space-y-2.5">
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ClipboardCopy className="w-4 h-4 text-purple-500" />
                      <span>Copy Image to Clipboard</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Copies the image data so you can paste (Ctrl+V) directly into WhatsApp Web, Slack, Discord, or an email draft.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyImage}
                    disabled={copyImageLoading}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {copyImageLoading ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : copiedImage ? (
                      <Check className="w-3.5 h-3.5 text-emerald-200" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedImage ? 'Image Copied to Clipboard!' : 'Copy Image Directly'}</span>
                  </button>
                </div>
              )}

              {/* Action 4: Attach via Email (No Link) */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder space-y-2.5">
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Mail className="w-4 h-4 text-emerald-500" />
                    <span>Send as Email Attachment</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Exports the decrypted file and opens a draft in your mail client ready to attach.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleEmailDirect}
                  disabled={downloadLoading}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold border border-lightBorder dark:border-darkBorder hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Download & Draft Email</span>
                </button>
              </div>

              {/* Action 5: Direct Export for USB / Nearby Share */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder space-y-2.5">
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                    <FolderDown className="w-4 h-4 text-amber-500" />
                    <span>Direct File Export (Offline Transfer)</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Saves the genuine file directly to your downloads folder to transfer via USB, cable, or local network.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDirectDownload}
                  disabled={downloadLoading}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold border border-lightBorder dark:border-darkBorder hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-amber-500" />
                  <span>Download File Directly</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
