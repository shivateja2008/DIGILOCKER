import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  Share2,
  RefreshCw,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  ExternalLink,
  FileText,
  Lock,
  FileCode,
  Check
} from 'lucide-react';
import { fetchDocumentBlob, downloadDocument } from '../utils/fileHelpers';

export default function DocumentPreviewModal({
  doc,
  onClose,
  onShare,
  onUnlockVault
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [blobUrl, setBlobUrl] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    let active = true;
    let currentBlobUrl = null;

    if (!doc || !doc._id) return;

    setLoading(true);
    setError('');
    setZoom(1);
    setRotation(0);

    fetchDocumentBlob(doc._id)
      .then(({ objectUrl }) => {
        if (!active) {
          window.URL.revokeObjectURL(objectUrl);
          return;
        }
        currentBlobUrl = objectUrl;
        setBlobUrl(objectUrl);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load document content');
        setLoading(false);
      });

    return () => {
      active = false;
      if (currentBlobUrl) {
        window.URL.revokeObjectURL(currentBlobUrl);
      }
    };
  }, [doc?._id]);

  if (!doc) return null;

  const isImage = doc.mimeType?.includes('image');
  const isPdf = doc.mimeType?.includes('pdf');
  const isVideo = doc.mimeType?.includes('video');
  const isAudio = doc.mimeType?.includes('audio');

  const handleDownload = async () => {
    try {
      setDownloading(true);
      await downloadDocument(doc);
    } catch (err) {
      console.error('Download error:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.25, 3));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 0.25, 0.5));
  const handleRotate = () => setRotation((r) => (r + 90) % 360);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl h-[90vh] bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-lightBorder dark:border-darkBorder flex items-center justify-between bg-white/70 dark:bg-slate-900/70 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0 pr-4">
            <div className="w-8 h-8 rounded-xl bg-brandBlue/15 text-brandBlue flex items-center justify-center flex-shrink-0">
              {doc.isProtected ? (
                <Lock className="w-4 h-4 text-rose-500" />
              ) : (
                <FileText className="w-4 h-4 text-brandBlue" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                {doc.title || doc.originalName}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {doc.categoryName || 'General'} • {doc.size ? `${(doc.size / 1024).toFixed(1)} KB` : 'Document'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Image Manipulation Controls */}
            {isImage && blobUrl && !loading && (
              <div className="hidden sm:flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5 border border-lightBorder dark:border-darkBorder text-slate-600 dark:text-slate-300">
                <button
                  onClick={handleZoomOut}
                  className="p-1.5 hover:text-brandBlue hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-colors"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[10px] font-mono px-1.5 min-w-[36px] text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={handleZoomIn}
                  className="p-1.5 hover:text-brandBlue hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-colors"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleRotate}
                  className="p-1.5 hover:text-brandBlue hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-colors border-l border-lightBorder dark:border-darkBorder/50 ml-0.5"
                  title="Rotate 90°"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Share Button */}
            {onShare && (
              <button
                onClick={() => {
                  onClose();
                  onShare(doc);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-500/10 text-brandBlue hover:bg-blue-500/20 transition-colors flex items-center gap-1.5"
                title="Share with or without link"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Share</span>
              </button>
            )}

            {/* Download Button */}
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover shadow-md shadow-brandBlue/30 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Download file to device"
            >
              {downloading ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Download</span>
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ml-1"
              aria-label="Close Preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 bg-slate-950 flex items-center justify-center p-3 relative overflow-auto">
          {loading ? (
            <div className="text-center p-8 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-brandBlue/20 text-brandBlue flex items-center justify-center mx-auto animate-pulse">
                <RefreshCw className="w-6 h-6 animate-spin" />
              </div>
              <p className="text-xs font-medium text-slate-300">
                Loading secure document preview...
              </p>
            </div>
          ) : error ? (
            <div className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-white mb-1">
                  Preview Unavailable
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed">{error}</p>
              </div>

              {doc.isProtected && onUnlockVault ? (
                <button
                  onClick={() => {
                    onClose();
                    onUnlockVault();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>Unlock Vault to View</span>
                </button>
              ) : (
                <div className="flex gap-2 justify-center pt-2">
                  <button
                    onClick={handleDownload}
                    className="py-2 px-4 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover transition-colors flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download File Directly</span>
                  </button>
                </div>
              )}
            </div>
          ) : isImage ? (
            <div className="w-full h-full flex items-center justify-center overflow-auto">
              <img
                src={blobUrl}
                alt={doc.title}
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transition: 'transform 0.15s ease-out'
                }}
                className="max-w-full max-h-full object-contain rounded-lg shadow-lg select-none"
              />
            </div>
          ) : isPdf ? (
            <iframe
              src={blobUrl}
              className="w-full h-full border-none rounded-xl bg-white"
              title={doc.title || 'PDF Document Preview'}
            />
          ) : isVideo ? (
            <video
              controls
              autoPlay={false}
              src={blobUrl}
              className="max-w-full max-h-full rounded-xl shadow-lg"
            />
          ) : isAudio ? (
            <div className="p-8 bg-slate-900 border border-slate-800 rounded-2xl text-center space-y-4">
              <h4 className="text-sm font-semibold text-white">{doc.title}</h4>
              <audio controls src={blobUrl} className="w-72" />
            </div>
          ) : (
            <div className="max-w-md w-full p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-brandBlue/15 text-brandBlue flex items-center justify-center mx-auto">
                <FileCode className="w-7 h-7" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-white mb-1">{doc.title}</h4>
                <p className="text-xs text-slate-400">
                  {doc.mimeType || 'Document file'} • {(doc.size / 1024).toFixed(1)} KB
                </p>
                <p className="text-xs text-slate-500 mt-2">
                  This file type doesn't have an inline browser renderer. Download it to view on your device.
                </p>
              </div>
              <button
                onClick={handleDownload}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-brandBlue hover:bg-brandBlueHover text-white shadow-lg shadow-brandBlue/30 transition-colors flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Download {doc.originalName || 'File'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
