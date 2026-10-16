import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Folder,
  FolderLock,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Upload,
  Calendar,
  FileText,
  FileImage,
  Video,
  FileArchive,
  ArrowRight,
  Eye,
  Download,
  Share2,
  Sparkles,
  Lock,
  Unlock,
  Trash2,
  RefreshCw
} from 'lucide-react';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useVault } from '../context/VaultContext';
import { useLanguage } from '../context/LanguageContext';
import HealthScoreGauge from '../components/HealthScoreGauge';
import StorageMeter from '../components/StorageMeter';
import UploadModal from '../components/UploadModal';
import RedactEditorModal from '../components/RedactEditorModal';
import ShareModal from '../components/ShareModal';
import DocumentPreviewModal from '../components/DocumentPreviewModal';
import { downloadDocument } from '../utils/fileHelpers';
import { formatBytes, formatDate } from '../utils/helpers';

export default function DashboardPage() {
  const { user } = useAuth();
  const { isUnlocked, requestUnlock } = useVault();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [recentDocs, setRecentDocs] = useState([]);
  const [healthScore, setHealthScore] = useState(null);
  const [storageData, setStorageData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Modals
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [selectedCategoryForUpload, setSelectedCategoryForUpload] = useState(null);
  const [redactDoc, setRedactDoc] = useState(null);
  const [shareDoc, setShareDoc] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [isFreeUpOpen, setIsFreeUpOpen] = useState(false);
  const [largeFiles, setLargeFiles] = useState([]);
  const [duplicates, setDuplicates] = useState([]);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [catRes, docRes, healthRes, storageRes] = await Promise.all([
        api.get('/api/categories'),
        api.get('/api/docs'),
        api.get('/api/health-score'),
        api.get('/api/storage')
      ]);

      setCategories(catRes.categories || []);
      setRecentDocs((docRes.documents || []).slice(0, 6));
      setHealthScore(healthRes.healthScore || null);
      setStorageData(storageRes.storage || null);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [isUnlocked]);

  const handleOpenFreeUpSpace = async () => {
    try {
      const [largeRes, dupRes] = await Promise.all([
        api.get('/api/storage/large-files'),
        api.get('/api/storage/duplicates')
      ]);
      setLargeFiles(largeRes.files || []);
      setDuplicates(dupRes.duplicateGroups || []);
      setIsFreeUpOpen(true);
    } catch (err) {
      alert('Failed to load storage analysis');
    }
  };

  const handleEmptyTrash = async () => {
    try {
      await api.post('/api/storage/empty-trash');
      alert('Trash emptied successfully!');
      loadDashboardData();
      setIsFreeUpOpen(false);
    } catch (err) {
      alert(`Error emptying trash: ${err.message}`);
    }
  };

  const handleDeleteFile = async (docId) => {
    if (!window.confirm('Delete this file?')) return;
    try {
      await api.put(`/api/docs/${docId}/trash`);
      loadDashboardData();
      setIsFreeUpOpen(false);
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleHealthActionClick = (action) => {
    if (action.action === 'upload') {
      setIsUploadOpen(true);
    } else if (action.action === 'cleanup') {
      handleOpenFreeUpSpace();
    } else {
      navigate('/documents');
    }
  };

  const expiringList = healthScore?.expiringDocs || [];
  const expiredList = healthScore?.expiredDocsList || [];

  return (
    <div className="space-y-6">
      {/* Expiry Reminder Banner (Within 30 Days) */}
      {(expiringList.length > 0 || expiredList.length > 0) && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-500 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-amber-500 dark:text-amber-400">
                Document Expiry Alert: {expiredList.length > 0 ? `${expiredList.length} Expired` : ''} {expiringList.length > 0 ? `${expiringList.length} Expiring Soon` : ''}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {expiringList.length > 0 && `"${expiringList[0].title}" expires in ${expiringList[0].daysLeft} day(s). `}
                Renew your credentials to maintain full placement readiness.
              </p>
            </div>
          </div>
          <button
            onClick={() => navigate('/documents')}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-amber-500 text-white hover:bg-amber-600 transition-colors self-start sm:self-auto flex items-center gap-1.5"
          >
            <span>Review Documents</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top 2 Key Widgets: Health Score & Storage Meter */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <HealthScoreGauge
          healthScore={healthScore}
          onActionClick={handleHealthActionClick}
        />
        <StorageMeter
          storageData={storageData}
          onFreeUpSpaceClick={handleOpenFreeUpSpace}
        />
      </div>

      {/* Category Folders Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              {t('categories')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Organized lockers for campus and professional credentials
            </p>
          </div>
          <button
            onClick={() => navigate('/documents')}
            className="text-xs font-semibold text-brandBlue hover:underline flex items-center gap-1"
          >
            <span>{t('viewAll')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {categories.map((cat) => {
            const isProtectedVault = cat.isProtected;
            return (
              <div
                key={cat._id}
                onClick={() => {
                  if (isProtectedVault && !isUnlocked) {
                    requestUnlock(() => navigate(`/documents?categoryId=${cat._id}`));
                  } else {
                    navigate(`/documents?categoryId=${cat._id}`);
                  }
                }}
                className={`p-4 rounded-2xl border transition-all cursor-pointer group flex flex-col justify-between ${
                  isProtectedVault
                    ? isUnlocked
                      ? 'bg-emerald-500/5 dark:bg-emerald-950/20 border-emerald-500/30 hover:border-emerald-500'
                      : 'bg-rose-500/5 dark:bg-rose-950/20 border-rose-500/30 hover:border-rose-500'
                    : 'bg-lightCard dark:bg-darkCard border-lightBorder dark:border-darkBorder hover:border-brandBlue/50 hover:shadow-md'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-transform group-hover:scale-110 ${
                      isProtectedVault
                        ? isUnlocked
                          ? 'bg-emerald-500/20 text-emerald-500'
                          : 'bg-rose-500/20 text-rose-500'
                        : 'bg-brandBlue/15 text-brandBlue'
                    }`}
                  >
                    {isProtectedVault ? (
                      isUnlocked ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />
                    ) : (
                      <Folder className="w-5 h-5" />
                    )}
                  </div>
                  {isProtectedVault && (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isUnlocked ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                    }`}>
                      {isUnlocked ? 'Unlocked' : 'Locked'}
                    </span>
                  )}
                </div>

                <div>
                  <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                    {cat.name}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {cat.fileCount || 0} document(s)
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Documents Section */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Recent Documents
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Quick access to your latest stored files
            </p>
          </div>
          <button
            onClick={() => {
              setSelectedCategoryForUpload(null);
              setIsUploadOpen(true);
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload New</span>
          </button>
        </div>

        {recentDocs.length === 0 ? (
          <div className="p-8 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder text-center">
            <Upload className="w-10 h-10 text-slate-400 mx-auto mb-2 opacity-50" />
            <h4 className="font-semibold text-sm text-slate-700 dark:text-slate-300">
              No documents uploaded yet
            </h4>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Start building your placement portfolio by uploading your ID, marksheets, and certificates.
            </p>
            <button
              onClick={() => setIsUploadOpen(true)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover"
            >
              Upload First Document
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentDocs.map((doc) => {
              const isLocked = doc.isLocked;
              return (
                <div
                  key={doc._id}
                  className="p-4 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder hover:border-brandBlue/40 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                        {doc.categoryName}
                      </span>
                      {doc.isProtected && (
                        <span className={`p-1 rounded-md ${isLocked ? 'text-rose-500 bg-rose-500/10' : 'text-emerald-500 bg-emerald-500/10'}`}>
                          {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        </span>
                      )}
                    </div>

                    <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate mb-1">
                      {doc.title}
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      {formatBytes(doc.size)} • {formatDate(doc.createdAt)}
                    </p>
                  </div>

                  <div className="pt-3 mt-3 border-t border-lightBorder dark:border-darkBorder/60 flex items-center justify-between">
                    {isLocked ? (
                      <button
                        onClick={() => requestUnlock()}
                        className="w-full py-1.5 rounded-lg text-xs font-semibold bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 flex items-center justify-center gap-1.5"
                      >
                        <Lock className="w-3 h-3" />
                        <span>Unlock to Access</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 w-full justify-between">
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-brandBlue hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Preview Document"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {doc.mimeType?.includes('image') && (
                          <button
                            onClick={() => setRedactDoc(doc)}
                            className="p-1.5 rounded-lg text-purple-500 hover:bg-purple-500/10"
                            title="Redact & Watermark"
                          >
                            <Sparkles className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => setShareDoc(doc)}
                          className="p-1.5 rounded-lg text-blue-500 hover:bg-blue-500/10"
                          title="Share Document"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => downloadDocument(doc)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Download Document"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Free Up Space Modal */}
      {isFreeUpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="w-full max-w-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl shadow-2xl p-6 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-lightBorder dark:border-darkBorder mb-4">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-brandBlue" />
                <span>Free Up Space Helper</span>
              </h3>
              <button
                onClick={() => setIsFreeUpOpen(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="space-y-5">
              {/* Trash Quick Empty */}
              <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-900 flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-xs text-slate-800 dark:text-slate-200">
                    Empty Trash Bin
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Permanently delete all files currently sitting in the trash
                  </p>
                </div>
                <button
                  onClick={handleEmptyTrash}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
                >
                  Empty Trash
                </button>
              </div>

              {/* Duplicates by Hash */}
              <div>
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400 mb-2">
                  Duplicate Files ({duplicates.length} sets detected by SHA-256)
                </h4>
                {duplicates.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">No duplicate files found.</p>
                ) : (
                  <div className="space-y-2">
                    {duplicates.map((dup, i) => (
                      <div key={i} className="p-3 rounded-xl bg-slate-900/60 border border-darkBorder">
                        <div className="text-xs font-semibold text-amber-400 mb-1">
                          {dup.count} duplicate copies (Save {formatBytes(dup.potentialSavingsBytes)})
                        </div>
                        {dup.files.map((file) => (
                          <div key={file._id} className="flex justify-between items-center py-1 text-xs">
                            <span className="truncate max-w-sm text-slate-300">{file.title}</span>
                            <button
                              onClick={() => handleDeleteFile(file._id)}
                              className="text-rose-400 hover:underline"
                            >
                              Delete Duplicate
                            </button>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Top Largest Files */}
              <div>
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400 mb-2">
                  Largest Files in Locker
                </h4>
                <div className="space-y-1.5">
                  {largeFiles.slice(0, 5).map((file) => (
                    <div
                      key={file._id}
                      className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 flex items-center justify-between text-xs"
                    >
                      <span className="truncate max-w-sm text-slate-800 dark:text-slate-200">
                        {file.title}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-slate-400">{formatBytes(file.size)}</span>
                        <button
                          onClick={() => handleDeleteFile(file._id)}
                          className="text-rose-500 hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      <UploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        defaultCategoryId={selectedCategoryForUpload}
        onUploadSuccess={() => {
          setIsUploadOpen(false);
          loadDashboardData();
        }}
      />

      {/* Redact & Watermark Modal */}
      {redactDoc && (
        <RedactEditorModal
          isOpen={!!redactDoc}
          document={redactDoc}
          onClose={() => setRedactDoc(null)}
          onSaved={() => loadDashboardData()}
        />
      )}

      {/* Share Modal */}
      {shareDoc && (
        <ShareModal
          isOpen={!!shareDoc}
          document={shareDoc}
          onClose={() => setShareDoc(null)}
        />
      )}

      {/* Document Preview Modal */}
      {previewDoc && (
        <DocumentPreviewModal
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onShare={(d) => setShareDoc(d)}
          onUnlockVault={() => requestUnlock()}
        />
      )}
    </div>
  );
}
