import React, { useState, useEffect } from 'react';
import {
  Briefcase,
  Award,
  Globe,
  Home,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Download,
  Share2,
  ExternalLink,
  Lock,
  Unlock,
  Sparkles,
  ArrowRight,
  Package
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '../utils/api';
import { useVault } from '../context/VaultContext';
import UploadModal from '../components/UploadModal';

export default function OpportunityPacksPage() {
  const { isUnlocked } = useVault();

  const [packs, setPacks] = useState([]);
  const [selectedPackId, setSelectedPackId] = useState('internship');
  const [packStatus, setPackStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  // Bundling states
  const [isBundling, setIsBundling] = useState(false);
  const [bundleShareUrl, setBundleShareUrl] = useState('');
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const fetchPacksList = async () => {
    try {
      const res = await api.get('/api/packs');
      setPacks(res.packs || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchPackStatus = async (id) => {
    setLoading(true);
    setBundleShareUrl('');
    try {
      const res = await api.get(`/api/packs/${id}/status`);
      setPackStatus(res.pack);

      if (res.pack?.isComplete) {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 }
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPacksList();
  }, []);

  useEffect(() => {
    if (selectedPackId) {
      fetchPackStatus(selectedPackId);
    }
  }, [selectedPackId, isUnlocked]);

  const handleDownloadZip = () => {
    window.open(`/api/packs/${selectedPackId}/bundle-zip`, '_blank');
  };

  const handleCreateBundleShare = async () => {
    setIsBundling(true);
    try {
      const res = await api.post(`/api/packs/${selectedPackId}/bundle-share`);
      setBundleShareUrl(res.shareUrl);
    } catch (err) {
      alert(`Error creating share link: ${err.message}`);
    } finally {
      setIsBundling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span>Opportunity Packs & Dossier Bundler</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Targeted document checklists for campus placements, scholarships, visas, and higher studies.
        </p>
      </div>

      {/* Goal Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {packs.map((p) => {
          const isSelected = p.id === selectedPackId;
          return (
            <div
              key={p.id}
              onClick={() => setSelectedPackId(p.id)}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? 'bg-brandBlue/10 border-brandBlue shadow-md shadow-brandBlue/10'
                  : 'bg-lightCard dark:bg-darkCard border-lightBorder dark:border-darkBorder hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className={`p-2 rounded-xl text-brandBlue ${isSelected ? 'bg-brandBlue text-white' : 'bg-brandBlue/15'}`}>
                  {p.id === 'internship' && <Briefcase className="w-4 h-4" />}
                  {p.id === 'scholarship' && <Award className="w-4 h-4" />}
                  {p.id === 'passport' && <Globe className="w-4 h-4" />}
                  {p.id === 'hostel' && <Home className="w-4 h-4" />}
                  {p.id === 'higher_studies' && <GraduationCap className="w-4 h-4" />}
                </span>
                <span className="text-[10px] text-slate-400">
                  {p.totalRequired} docs
                </span>
              </div>
              <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate">
                {p.title}
              </h4>
            </div>
          );
        })}
      </div>

      {/* Selected Pack Details */}
      {packStatus && (
        <div className="p-6 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder space-y-6">
          {/* Header Progress Block */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-lightBorder dark:border-darkBorder">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {packStatus.title}
                </h3>
                {packStatus.isComplete && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    <span>100% Ready</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {packStatus.description}
              </p>
            </div>

            {/* Progress Counter & Bar */}
            <div className="w-full md:w-64 space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-700 dark:text-slate-300">
                  {packStatus.readyCount} of {packStatus.totalCount} documents uploaded
                </span>
                <span className="text-brandBlue font-bold">
                  {packStatus.progressPercentage}%
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 rounded-full ${
                    packStatus.isComplete ? 'bg-emerald-500' : 'bg-brandBlue'
                  }`}
                  style={{ width: `${packStatus.progressPercentage}%` }}
                />
              </div>
            </div>
          </div>

          {/* Checklist Items */}
          <div className="space-y-3">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400">
              Required Documents Checklist
            </h4>

            <div className="grid grid-cols-1 gap-2.5">
              {packStatus.checklist.map((item, idx) => {
                const isReady = item.status === 'ready';

                return (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                      isReady
                        ? 'bg-emerald-500/5 dark:bg-emerald-950/20 border-emerald-500/30'
                        : 'bg-slate-50 dark:bg-slate-900/50 border-lightBorder dark:border-darkBorder'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5">
                        {isReady ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                        ) : (
                          <AlertCircle className="w-5 h-5 text-amber-500" />
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <h5 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                            {item.name}
                          </h5>
                          <span className="text-[10px] font-semibold px-2 py-0.2 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                            {item.category}
                          </span>
                        </div>

                        {/* Tip where to get it */}
                        {!isReady && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400/90 mt-1 flex items-center gap-1">
                            <HelpCircle className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>Tip: {item.tip}</span>
                          </p>
                        )}

                        {isReady && item.document && (
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Matched file: <b className="text-slate-200">{item.document.title}</b>
                            {item.document.isProtected && ' (Vault Protected)'}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="self-end sm:self-auto">
                      {isReady ? (
                        <span className="text-xs font-semibold text-emerald-500 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Ready</span>
                        </span>
                      ) : (
                        <button
                          onClick={() => setIsUploadOpen(true)}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover transition-colors flex items-center gap-1 shadow-sm"
                        >
                          <span>Upload</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bundling Actions */}
          <div className="pt-4 border-t border-lightBorder dark:border-darkBorder flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                1-Click Application Bundle:
              </p>
              <p className="text-[11px] text-slate-400">
                Export all ready documents directly to recruiters or college admission desks.
              </p>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={handleDownloadZip}
                disabled={packStatus.readyCount === 0}
                className="flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export ZIP</span>
              </button>

              <button
                onClick={handleCreateBundleShare}
                disabled={isBundling || packStatus.readyCount === 0}
                className="flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white shadow-md shadow-brandBlue/30 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{isBundling ? 'Generating...' : 'Create Share Link'}</span>
              </button>
            </div>
          </div>

          {/* Bundle Share Link Display */}
          {bundleShareUrl && (
            <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-between gap-2">
              <input
                type="text"
                readOnly
                value={bundleShareUrl}
                className="flex-1 bg-transparent text-xs font-mono text-brandBlue outline-none select-all"
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(bundleShareUrl);
                  alert('Share link copied to clipboard!');
                }}
                className="px-3 py-1 rounded-lg text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover"
              >
                Copy
              </button>
            </div>
          )}
        </div>
      )}

      {/* Upload Modal */}
      <UploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onUploadSuccess={() => {
          setIsUploadOpen(false);
          fetchPackStatus(selectedPackId);
        }}
      />
    </div>
  );
}
