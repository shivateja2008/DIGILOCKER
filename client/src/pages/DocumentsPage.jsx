import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Folder,
  FolderLock,
  Plus,
  Search,
  Filter,
  MoreVertical,
  Download,
  Eye,
  Trash2,
  Share2,
  Sparkles,
  Lock,
  Unlock,
  ShieldCheck,
  Pin,
  FolderInput,
  Edit2,
  Trash,
  RotateCcw,
  AlertTriangle,
  Upload,
  Calendar,
  X
} from 'lucide-react';
import { api } from '../utils/api';
import { useVault } from '../context/VaultContext';
import { useLanguage } from '../context/LanguageContext';
import UploadModal from '../components/UploadModal';
import RedactEditorModal from '../components/RedactEditorModal';
import ShareModal from '../components/ShareModal';
import ConfirmModal from '../components/ConfirmModal';
import DocumentPreviewModal from '../components/DocumentPreviewModal';
import { downloadDocument } from '../utils/fileHelpers';
import { formatBytes, formatDate } from '../utils/helpers';

export default function DocumentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategoryParam = searchParams.get('categoryId') || 'all';

  const { isUnlocked, requestUnlock } = useVault();
  const { t } = useLanguage();

  const [categories, setCategories] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('grid'); // grid | list
  const [isTrashView, setIsTrashView] = useState(false);
  const [loading, setLoading] = useState(true);

  // Modals
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [redactDoc, setRedactDoc] = useState(null);
  const [shareDoc, setShareDoc] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [moveDoc, setMoveDoc] = useState(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(null);
  const [renamingDoc, setRenamingDoc] = useState(null);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newHolderName, setNewHolderName] = useState('');
  const [renameError, setRenameError] = useState('');

  // Category Management Modals
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [categoryNameInput, setCategoryNameInput] = useState('');
  const [editingCategory, setEditingCategory] = useState(null);
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState(null);

  const fetchCategories = async () => {
    try {
      const res = await api.get('/api/categories');
      setCategories(res.categories || []);
    } catch (err) {
      console.error('Failed to fetch categories:', err);
    }
  };

  const fetchDocuments = async () => {
    setLoading(true);
    try {
      let endpoint = `/api/docs?trash=${isTrashView ? 'true' : 'false'}`;
      if (activeCategoryParam !== 'all' && !isTrashView) {
        endpoint += `&categoryId=${activeCategoryParam}`;
      }
      if (searchQuery.trim()) {
        endpoint += `&search=${encodeURIComponent(searchQuery.trim())}`;
      }

      const res = await api.get(endpoint);
      setDocuments(res.documents || []);
    } catch (err) {
      console.error('Failed to fetch documents:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, [isUnlocked]);

  useEffect(() => {
    fetchDocuments();
  }, [activeCategoryParam, searchQuery, isTrashView, isUnlocked]);

  // Document Actions
  const handleRenameDocument = async (e) => {
    e.preventDefault();
    if (!renamingDoc || !newDocTitle.trim()) return;
    setRenameError('');
    try {
      await api.put(`/api/docs/${renamingDoc._id}`, {
        title: newDocTitle.trim(),
        nameOnDocument: newHolderName.trim()
      });
      setRenamingDoc(null);
      fetchDocuments();
    } catch (err) {
      setRenameError(err.message || 'Error renaming document');
    }
  };

  const handlePin = async (docId, currentPin) => {
    try {
      await api.put(`/api/docs/${docId}`, { isPinned: !currentPin });
      fetchDocuments();
    } catch (err) {
      alert(`Error pinning document: ${err.message}`);
    }
  };

  const handleMoveCategory = async (docId, targetCatId) => {
    try {
      await api.put(`/api/docs/${docId}`, { categoryId: targetCatId });
      setMoveDoc(null);
      fetchDocuments();
      fetchCategories();
    } catch (err) {
      alert(`Error moving document: ${err.message}`);
    }
  };

  const handleDelete = async (docId) => {
    try {
      if (isTrashView) {
        await api.delete(`/api/docs/${docId}`);
      } else {
        await api.put(`/api/docs/${docId}/trash`);
      }
      setConfirmDeleteDoc(null);
      fetchDocuments();
      fetchCategories();
    } catch (err) {
      alert(`Error deleting document: ${err.message}`);
    }
  };

  const handleRestore = async (docId) => {
    try {
      await api.put(`/api/docs/${docId}/restore`);
      fetchDocuments();
      fetchCategories();
    } catch (err) {
      alert(`Error restoring document: ${err.message}`);
    }
  };

  // Category Actions
  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!categoryNameInput.trim()) return;

    try {
      if (editingCategory) {
        await api.put(`/api/categories/${editingCategory._id}`, { name: categoryNameInput.trim() });
      } else {
        await api.post('/api/categories', { name: categoryNameInput.trim() });
      }
      setIsCategoryModalOpen(false);
      setCategoryNameInput('');
      setEditingCategory(null);
      fetchCategories();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleDeleteCategory = async (moveToOther = true) => {
    if (!deleteCategoryTarget) return;
    try {
      await api.delete(`/api/categories/${deleteCategoryTarget._id}?moveToOther=${moveToOther}`);
      setDeleteCategoryTarget(null);
      setSearchParams({});
      fetchCategories();
      fetchDocuments();
    } catch (err) {
      alert(`Error deleting category: ${err.message}`);
    }
  };

  const handleToggleFolderLock = async (category, bypassVaultCheck = false) => {
    const hasVaultSession = isUnlocked || !!sessionStorage.getItem('sdl_vault_token');
    if (!bypassVaultCheck && !hasVaultSession) {
      requestUnlock(() => handleToggleFolderLock(category, true));
      return;
    }

    try {
      const willLock = !category.isProtected;
      await api.put(`/api/categories/${category._id}/lock`, { isProtected: willLock });
      fetchCategories();
      fetchDocuments();
    } catch (err) {
      alert(`Error updating folder security: ${err.message}`);
    }
  };

  const currentCategoryObj = categories.find(c => c._id === activeCategoryParam);

  return (
    <div className="space-y-6">
      {/* Top Header / Actions Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>{isTrashView ? 'Trash Bin' : activeCategoryParam === 'all' ? 'All Documents' : currentCategoryObj?.name}</span>
            {currentCategoryObj?.isProtected && (
              <span className="p-1 rounded-md bg-rose-500/10 text-rose-500">
                <Lock className="w-4 h-4" />
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isTrashView ? 'Items in trash count toward storage until permanently emptied' : 'Store, organize, redact, and securely share your academic files'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Search Box */}
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents..."
              className="pl-9 pr-4 py-2 rounded-xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-brandBlue w-full sm:w-56"
            />
          </div>

          {/* New Folder Button */}
          <button
            onClick={() => {
              setEditingCategory(null);
              setCategoryNameInput('');
              setIsCategoryModalOpen(true);
            }}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Folder</span>
          </button>

          {/* Upload Button */}
          <button
            onClick={() => setIsUploadOpen(true)}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white shadow-md shadow-brandBlue/30 transition-all flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload</span>
          </button>
        </div>
      </div>

      {/* Categories Pills Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <button
          onClick={() => {
            setIsTrashView(false);
            setSearchParams({});
          }}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 ${
            activeCategoryParam === 'all' && !isTrashView
              ? 'bg-brandBlue text-white shadow-md shadow-brandBlue/20'
              : 'bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <span>All Documents</span>
        </button>

        {categories.map((cat) => {
          const isActive = activeCategoryParam === cat._id && !isTrashView;
          return (
            <button
              key={cat._id}
              onClick={() => {
                setIsTrashView(false);
                if (cat.isProtected && !isUnlocked) {
                  requestUnlock(() => setSearchParams({ categoryId: cat._id }));
                } else {
                  setSearchParams({ categoryId: cat._id });
                }
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                isActive
                  ? 'bg-brandBlue text-white shadow-md shadow-brandBlue/20'
                  : 'bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {cat.isProtected ? (
                isUnlocked ? <Unlock className="w-3.5 h-3.5 text-emerald-400" /> : <Lock className="w-3.5 h-3.5 text-rose-400" />
              ) : (
                <Folder className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>{cat.name}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-400'}`}>
                {cat.fileCount || 0}
              </span>
            </button>
          );
        })}

        {/* Trash Bin Pill */}
        <button
          onClick={() => {
            setIsTrashView(true);
            setSearchParams({});
          }}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 ${
            isTrashView
              ? 'bg-rose-600 text-white shadow-md shadow-rose-600/20'
              : 'bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Trash2 className="w-3.5 h-3.5 text-rose-500" />
          <span>Trash</span>
        </button>
      </div>

      {/* Active Folder Actions (Lock switch, Rename, Delete if custom folder) */}
      {currentCategoryObj && !isTrashView && (
        <div className="p-3 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder flex items-center justify-between text-xs">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Folder: {currentCategoryObj.name}
            </span>
            {currentCategoryObj.isProtected ? (
              <span className="text-emerald-500 font-medium flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Protected by Vault</span>
              </span>
            ) : (
              <span className="text-slate-400">Standard Folder</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!currentCategoryObj.isDefault && (
              <>
                <button
                  onClick={() => handleToggleFolderLock(currentCategoryObj)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors flex items-center gap-1 ${
                    currentCategoryObj.isProtected
                      ? 'bg-rose-500/10 text-rose-500 hover:bg-rose-500/20'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Lock className="w-3 h-3" />
                  <span>{currentCategoryObj.isProtected ? 'Unlock Protection' : 'Lock with Vault'}</span>
                </button>
                <button
                  onClick={() => {
                    setEditingCategory(currentCategoryObj);
                    setCategoryNameInput(currentCategoryObj.name);
                    setIsCategoryModalOpen(true);
                  }}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Rename Folder"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setDeleteCategoryTarget(currentCategoryObj)}
                  className="p-1 rounded-lg text-rose-400 hover:text-rose-500 hover:bg-rose-500/10"
                  title="Delete Folder"
                >
                  <Trash className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Documents Grid / Empty State */}
      {documents.length === 0 ? (
        <div className="p-12 rounded-3xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder text-center">
          <Folder className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-40" />
          <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">
            {isTrashView ? 'Trash Bin is Empty' : 'No documents in this folder'}
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
            {isTrashView
              ? 'Files deleted from your locker will appear here for 30 days.'
              : 'Upload your ID, marksheets, certificates, or project files to keep them safe and organized.'}
          </p>
          {!isTrashView && (
            <button
              onClick={() => setIsUploadOpen(true)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover"
            >
              Upload Document Now
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => {
            const isLocked = doc.isLocked;
            const isExpiringSoon = doc.expiryDate && (new Date(doc.expiryDate).getTime() - Date.now() < 30 * 24 * 60 * 60 * 1000);
            const isExpired = doc.expiryDate && new Date(doc.expiryDate).getTime() < Date.now();

            return (
              <div
                key={doc._id}
                className={`p-4 rounded-2xl bg-lightCard dark:bg-darkCard border transition-all flex flex-col justify-between ${
                  doc.isPinned
                    ? 'border-brandBlue/60 shadow-sm'
                    : 'border-lightBorder dark:border-darkBorder hover:border-brandBlue/30'
                }`}
              >
                <div>
                  {/* Top Badges */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {doc.categoryName}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {doc.isPinned && (
                        <span className="p-1 text-brandBlue" title="Pinned to top">
                          <Pin className="w-3.5 h-3.5 fill-brandBlue" />
                        </span>
                      )}
                      {doc.isProtected && (
                        <span className={`p-1 rounded-md ${isLocked ? 'text-rose-500 bg-rose-500/10' : 'text-emerald-500 bg-emerald-500/10'}`}>
                          {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate mb-1" title={doc.title}>
                    {doc.title}
                  </h3>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-2">
                    <span>{formatBytes(doc.size)} • {doc.fileGroup}</span>
                    <span>{formatDate(doc.createdAt)}</span>
                  </div>

                  {/* Expiry Alert Pill */}
                  {doc.expiryDate && (
                    <div className="mb-2">
                      {isExpired ? (
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-500">
                          Expired on {formatDate(doc.expiryDate)}
                        </span>
                      ) : isExpiringSoon ? (
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-500">
                          Expires: {formatDate(doc.expiryDate)}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">
                          Valid until {formatDate(doc.expiryDate)}
                        </span>
                      )}
                    </div>
                  )}

                </div>

                {/* Card Actions Footer */}
                <div className="pt-3 mt-2 border-t border-lightBorder dark:border-darkBorder/60">
                  {isLocked ? (
                    <button
                      onClick={() => requestUnlock()}
                      className="w-full py-1.5 rounded-xl text-xs font-semibold bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 flex items-center justify-center gap-1.5"
                    >
                      <Lock className="w-3 h-3" />
                      <span>Unlock Vault to Access</span>
                    </button>
                  ) : isTrashView ? (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => handleRestore(doc._id)}
                        className="flex-1 py-1.5 px-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                      <button
                        onClick={() => setConfirmDeleteDoc(doc)}
                        className="py-1.5 px-3 rounded-xl text-xs font-semibold bg-rose-600/10 text-rose-500 hover:bg-rose-600 hover:text-white transition-colors"
                      >
                        Delete Forever
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-slate-400">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="p-1.5 rounded-lg hover:text-brandBlue hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Preview Document"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => downloadDocument(doc)}
                          className="p-1.5 rounded-lg hover:text-emerald-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Download Document"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setShareDoc(doc)}
                          className="p-1.5 rounded-lg hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Create 24h Share Link"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        {doc.mimeType?.includes('image') && (
                          <button
                            onClick={() => setRedactDoc(doc)}
                            className="p-1.5 rounded-lg hover:text-purple-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Redact & Watermark"
                          >
                            <Sparkles className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setRenamingDoc(doc);
                            setNewDocTitle(doc.title);
                            setNewHolderName(doc.nameOnDocument || '');
                            setRenameError('');
                          }}
                          className="p-1.5 rounded-lg hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Rename Document"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setMoveDoc(doc)}
                          className="p-1.5 rounded-lg hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Move to another folder"
                        >
                          <FolderInput className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handlePin(doc._id, doc.isPinned)}
                          className="p-1.5 rounded-lg hover:text-brandBlue hover:bg-slate-100 dark:hover:bg-slate-800"
                          title={doc.isPinned ? "Unpin" : "Pin to top"}
                        >
                          <Pin className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setConfirmDeleteDoc(doc)}
                          className="p-1.5 rounded-lg hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Move to Trash"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* IN-BROWSER PREVIEW MODAL */}
      {previewDoc && (
        <DocumentPreviewModal
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onShare={(d) => setShareDoc(d)}
          onUnlockVault={() => requestUnlock()}
        />
      )}

      {/* MOVE FOLDER MODAL */}
      {moveDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-sm bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl p-6 shadow-2xl">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-2">
              Move "{moveDoc.title}" to Folder
            </h3>
            <p className="text-xs text-slate-400 mb-4">Select target destination folder:</p>

            <div className="space-y-1.5 max-h-56 overflow-y-auto mb-4">
              {categories.map((c) => (
                <button
                  key={c._id}
                  disabled={c._id === moveDoc.categoryId}
                  onClick={() => handleMoveCategory(moveDoc._id, c._id)}
                  className={`w-full p-2.5 rounded-xl text-xs font-semibold text-left flex items-center justify-between ${
                    c._id === moveDoc.categoryId
                      ? 'bg-slate-200 dark:bg-slate-800/40 text-slate-500 cursor-not-allowed'
                      : 'hover:bg-brandBlue/10 hover:text-brandBlue text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {c.isProtected ? <Lock className="w-3.5 h-3.5 text-rose-500" /> : <Folder className="w-3.5 h-3.5 text-brandBlue" />}
                    <span>{c.name}</span>
                  </span>
                  {c._id === moveDoc.categoryId && (
                    <span className="text-[10px] text-slate-500">Current</span>
                  )}
                </button>
              ))}
            </div>

            <button
              onClick={() => setMoveDoc(null)}
              className="w-full py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* CREATE / RENAME CATEGORY MODAL */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-sm bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl p-6 shadow-2xl">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-1">
              {editingCategory ? 'Rename Category' : 'Create Custom Category'}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              e.g. "Semester 3 Marksheets", "Internship 2026", "Hostel Receipts"
            </p>

            <form onSubmit={handleSaveCategory} className="space-y-4">
              <input
                type="text"
                value={categoryNameInput}
                onChange={(e) => setCategoryNameInput(e.target.value)}
                placeholder="Folder Name"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                autoFocus
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover"
                >
                  Save Folder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CATEGORY WITH MOVE CONFIRMATION */}
      {deleteCategoryTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl p-6 shadow-2xl">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-2 flex items-center gap-2 text-rose-500">
              <AlertTriangle className="w-5 h-5" />
              <span>Delete Category "{deleteCategoryTarget.name}"?</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mb-4 leading-relaxed">
              This folder contains documents. What would you like to do with the documents inside?
            </p>

            <div className="space-y-2">
              <button
                onClick={() => handleDeleteCategory(true)}
                className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover text-left flex justify-between items-center"
              >
                <span>Move all documents to "Other" folder</span>
                <span>(Recommended)</span>
              </button>
              <button
                onClick={() => handleDeleteCategory(false)}
                className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold bg-rose-600/10 text-rose-500 hover:bg-rose-600 hover:text-white text-left transition-colors"
              >
                Move folder documents to Trash Bin
              </button>
              <button
                onClick={() => setDeleteCategoryTarget(null)}
                className="w-full py-2 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 text-center"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE DOCUMENT CONFIRM */}
      {confirmDeleteDoc && (
        <ConfirmModal
          isOpen={!!confirmDeleteDoc}
          title={isTrashView ? "Permanently Delete Document?" : "Move to Trash?"}
          message={`Are you sure you want to ${isTrashView ? 'permanently delete' : 'trash'} "${confirmDeleteDoc.title}"?`}
          confirmText={isTrashView ? "Delete Permanently" : "Move to Trash"}
          confirmVariant="danger"
          onConfirm={() => handleDelete(confirmDeleteDoc._id)}
          onCancel={() => setConfirmDeleteDoc(null)}
        />
      )}

      {/* Upload Modal */}
      <UploadModal
        isOpen={isUploadOpen}
        defaultCategoryId={activeCategoryParam !== 'all' ? activeCategoryParam : null}
        onClose={() => setIsUploadOpen(false)}
        onUploadSuccess={() => {
          setIsUploadOpen(false);
          fetchDocuments();
          fetchCategories();
        }}
      />

      {/* Redact & Watermark Modal */}
      {redactDoc && (
        <RedactEditorModal
          isOpen={!!redactDoc}
          document={redactDoc}
          onClose={() => setRedactDoc(null)}
          onSaved={() => {
            fetchDocuments();
            fetchCategories();
          }}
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

      {/* Rename Document Modal */}
      {renamingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl p-6 shadow-2xl">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-1 flex items-center gap-2">
              <Edit2 className="w-4 h-4 text-brandBlue" />
              <span>Rename Document</span>
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Update the display name or holder info for this file:
            </p>

            {renameError && (
              <div className="p-2.5 mb-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{renameError}</span>
              </div>
            )}

            <form onSubmit={handleRenameDocument} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Document Title / Display Name *
                </label>
                <input
                  type="text"
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder="e.g. 10th Marksheet, Aadhar Card, Resume"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue font-medium"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Name Printed on Document (Optional)
                </label>
                <input
                  type="text"
                  value={newHolderName}
                  onChange={(e) => setNewHolderName(e.target.value)}
                  placeholder="Used for Health Score name-mismatch check"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue font-medium"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-lightBorder dark:border-darkBorder/60">
                <button
                  type="button"
                  onClick={() => setRenamingDoc(null)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newDocTitle.trim()}
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
