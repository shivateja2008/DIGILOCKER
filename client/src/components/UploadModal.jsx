import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  File,
  X,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Layers,
  Calendar,
  UserCheck,
  RefreshCw
} from 'lucide-react';
import { api } from '../utils/api';
import { useVault } from '../context/VaultContext';
import { formatBytes } from '../utils/helpers';

export default function UploadModal({ isOpen, onClose, defaultCategoryId = null, suggestedTitle = '', onUploadSuccess }) {
  const { isUnlocked, requestUnlock } = useVault();
  const fileInputRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [existingDocs, setExistingDocs] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(defaultCategoryId || '');
  const [expiryDate, setExpiryDate] = useState('');
  const [files, setFiles] = useState([]); // { file, status, progress, error }
  const [isUploading, setIsUploading] = useState(false);
  const [generalError, setGeneralError] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setFiles([]);
      setIsUploading(false);
      setGeneralError('');
      setExpiryDate('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    // Modal opened: reset files and stale errors
    setFiles([]);
    setIsUploading(false);
    setGeneralError('');
    setExpiryDate('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    const fetchCategoriesAndDocs = async () => {
      try {
        const [catRes, docsRes] = await Promise.all([
          api.get('/api/categories'),
          api.get('/api/docs?trash=false')
        ]);
        const list = catRes.categories || [];
        setCategories(list);
        setExistingDocs(docsRes.documents || []);
        if (defaultCategoryId && list.some(c => c._id === defaultCategoryId)) {
          setSelectedCategory(defaultCategoryId);
        } else if (!selectedCategory || !list.some(c => c._id === selectedCategory)) {
          const defaultCat = list.find(c => !c.isProtected) || list[0];
          if (defaultCat) {
            setSelectedCategory(defaultCat._id);
          }
        }
      } catch (err) {
        console.error('Failed to load categories/documents:', err);
        setGeneralError(err.message || 'Failed to load folders. Please try again.');
      }
    };

    fetchCategoriesAndDocs();
  }, [isOpen, defaultCategoryId]);

  // Synchronize category if defaultCategoryId updates while open
  useEffect(() => {
    if (isOpen && defaultCategoryId) {
      setSelectedCategory(defaultCategoryId);
    }
  }, [isOpen, defaultCategoryId]);

  if (!isOpen) return null;

  const MAX_FILE_BYTES = 50 * 1024 * 1024;

  const handleFileSelect = (selectedFileList) => {
    if (!selectedFileList || selectedFileList.length === 0) return;
    const incoming = Array.from(selectedFileList);
    setGeneralError('');

    setFiles(prev => {
      const existingKeys = new Set(prev.map(f => `${f.name}-${f.size}`));

      const newFiles = incoming
        .filter(file => !existingKeys.has(`${file.name}-${file.size}`))
        .map((file, incomingIdx) => {
          let baseTitle = (incomingIdx === 0 && suggestedTitle ? suggestedTitle : '').trim();
          if (!baseTitle) {
            baseTitle = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, ' ').trim() || file.name;
            if (baseTitle === baseTitle.toLowerCase()) {
              baseTitle = baseTitle.charAt(0).toUpperCase() + baseTitle.slice(1);
            }
          }

          let initialError = null;
          let initialStatus = 'pending';
          if (file.size === 0) {
            initialStatus = 'error';
            initialError = 'File is empty (0 bytes) and cannot be uploaded.';
          } else if (file.size > MAX_FILE_BYTES) {
            initialStatus = 'error';
            initialError = `File exceeds the 50 MB maximum limit (${formatBytes(file.size)}).`;
          }

          return {
            file,
            name: file.name,
            title: baseTitle,
            size: file.size,
            status: initialStatus, // pending | uploading | success | error
            progress: 0,
            error: initialError
          };
        });

      return [...prev, ...newFiles];
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const updateFileTitle = (index, newTitle) => {
    setFiles(prev => prev.map((f, i) => i === index ? { ...f, title: newTitle } : f));
  };

  const cleanBaseName = (name) => {
    if (!name) return '';
    return name.trim().replace(/\.[a-zA-Z0-9]{1,6}$/, '').trim().toLowerCase();
  };

  const getCollision = (rawTitle, currentIndex) => {
    if (!rawTitle || !rawTitle.trim()) return null;
    const cleanRaw = rawTitle.trim().toLowerCase();
    const cleanBase = cleanBaseName(rawTitle);

    // 1. Check against existing docs across all categories/folders
    const matchDoc = existingDocs.find(d => {
      const docRaw = (d.title || '').trim().toLowerCase();
      const docBase = cleanBaseName(d.title);
      return docRaw === cleanRaw || (cleanBase && docBase === cleanBase);
    });

    if (matchDoc) {
      return {
        type: 'existing',
        message: `A document named "${matchDoc.title}" already exists in the "${matchDoc.categoryName}" folder. Duplicate document names are not allowed across folders.`
      };
    }

    // 2. Check against other files in the current upload queue
    const queueMatch = files.find((f, idx) => {
      if (idx === currentIndex) return false;
      const otherRaw = (f.title || '').trim().toLowerCase();
      const otherBase = cleanBaseName(f.title);
      return otherRaw === cleanRaw || (cleanBase && otherBase === cleanBase);
    });

    if (queueMatch) {
      return {
        type: 'queue',
        message: 'Another file in this upload list has the same name. Please make every file name unique.'
      };
    }

    return null;
  };

  const removeFile = (index) => {
    setFiles(prev => {
      const updated = prev.filter((_, i) => i !== index);
      if (updated.length === 0 && fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return updated;
    });
  };

  const handleUploadAll = async (bypassVaultCheck = false) => {
    if (isUploading) return;
    if (files.length === 0) {
      setGeneralError('Please select at least one document to upload.');
      return;
    }
    if (!selectedCategory) {
      setGeneralError('Please choose a category.');
      return;
    }

    // Check for empty titles, oversized files, or duplicate titles before starting
    for (let i = 0; i < files.length; i++) {
      if (files[i].status === 'success') continue;
      if (files[i].file.size === 0 || files[i].file.size > MAX_FILE_BYTES) {
        setGeneralError(files[i].error || `File "${files[i].name}" is invalid.`);
        return;
      }
      if (!files[i].title || !files[i].title.trim()) {
        setGeneralError(`Please enter a document name/title for "${files[i].name}".`);
        return;
      }
      const collision = getCollision(files[i].title, i);
      if (collision) {
        setGeneralError(collision.message);
        return;
      }
    }

    const cat = categories.find(c => c._id === selectedCategory);
    const hasVaultSession = isUnlocked || !!sessionStorage.getItem('sdl_vault_token');
    if (cat?.isProtected && !bypassVaultCheck && !hasVaultSession) {
      requestUnlock(() => {
        handleUploadAll(true);
      });
      return;
    }

    setIsUploading(true);
    setGeneralError('');

    let hadErrors = false;
    let uploadedAny = false;
    for (let i = 0; i < files.length; i++) {
      const item = files[i];
      if (item.status === 'success') continue;

      setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'uploading', progress: 30, error: null } : f));

      try {
        const finalTitle = item.title.trim();

        // Normal upload for <= 10 MB
        if (item.file.size <= 10 * 1024 * 1024) {
          const formData = new FormData();
          formData.append('files', item.file);
          formData.append('categoryId', selectedCategory);
          formData.append('title', finalTitle);
          if (expiryDate) formData.append('expiryDate', expiryDate);

          await api.upload('/api/docs', formData);
        } else {
          // Chunked upload for > 10 MB
          const chunkSize = 5 * 1024 * 1024; // 5 MB chunks
          const totalChunks = Math.ceil(item.file.size / chunkSize);

          const initRes = await api.post('/api/docs/upload/init', {
            title: finalTitle,
            filename: item.file.name,
            originalName: item.file.name,
            mimeType: item.file.type || 'application/octet-stream',
            totalSize: item.file.size,
            totalChunks,
            categoryId: selectedCategory,
            expiryDate: expiryDate || undefined
          });

          const uploadId = initRes.uploadId;

          for (let c = 0; c < totalChunks; c++) {
            const start = c * chunkSize;
            const end = Math.min(item.file.size, start + chunkSize);
            const chunkBlob = item.file.slice(start, end);

            const chunkData = new FormData();
            chunkData.append('chunk', chunkBlob, `chunk_${c}`);
            chunkData.append('chunkIndex', c);

            await api.upload(`/api/docs/upload/${uploadId}/chunk`, chunkData);

            const pct = Math.round(((c + 1) / totalChunks) * 90);
            setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, progress: pct } : f));
          }

          await api.post(`/api/docs/upload/${uploadId}/complete`);
        }

        uploadedAny = true;
        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'success', progress: 100, error: null } : f));
      } catch (err) {
        hadErrors = true;
        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'error', progress: 0, error: err.message || 'Upload failed' } : f));
      }
    }

    if (uploadedAny) {
      try {
        const docsRes = await api.get('/api/docs?trash=false');
        setExistingDocs(docsRes.documents || []);
      } catch {}
    }

    setIsUploading(false);
    if (!hadErrors && onUploadSuccess) {
      onUploadSuccess();
    }
  };

  const allDone = files.length > 0 && files.every(f => f.status === 'success');
  const hasCollisions = files.some((f, idx) => f.status !== 'success' && !!getCollision(f.title, idx));
  const hasInvalidSize = files.some(f => f.status !== 'success' && (f.file.size === 0 || f.file.size > MAX_FILE_BYTES));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-lightBorder dark:border-darkBorder flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brandBlue/20 text-brandBlue flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Upload Student Documents
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                PDF, JPG, PNG, DOCX, ZIP, MP4 (Max 50 MB)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {generalError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{generalError}</span>
            </div>
          )}

          {/* Category Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Select Category Folder *
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue font-medium"
            >
              {categories.map(cat => (
                <option key={cat._id} value={cat._id}>
                  {cat.isProtected ? '🔒 ' : '📁 '} {cat.name}
                </option>
              ))}
            </select>
          </div>

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleFileSelect(e.target.files);
              }
              e.target.value = '';
            }}
          />

          {/* Drag & Drop Area */}
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files) handleFileSelect(e.dataTransfer.files);
            }}
            className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-brandBlue rounded-2xl p-5 text-center cursor-pointer transition-colors bg-slate-50/50 dark:bg-slate-900/30"
          >
            <Upload className="w-7 h-7 text-brandBlue mx-auto mb-1.5 opacity-80" />
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Click to choose file(s) or drag and drop here
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              PDF, JPG, PNG, DOCX, ZIP (Up to 50 MB each)
            </p>
          </div>

          {/* File Queue List with Clear Titles */}
          {files.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                <span>Selected Documents ({files.length})</span>
                <span className="text-[11px] text-brandBlue font-medium">Verify or edit document names below</span>
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {files.map((item, idx) => {
                  const collision = getCollision(item.title, idx);

                  return (
                      <div
                        key={idx}
                        className={`p-3 rounded-xl bg-slate-100 dark:bg-slate-900/80 border flex flex-col gap-1.5 transition-colors ${
                          collision ? 'border-rose-500/60 bg-rose-500/5' : 'border-lightBorder dark:border-darkBorder'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                            <File className="w-3.5 h-3.5 text-brandBlue flex-shrink-0" />
                            <span>Document Name / Title:</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-slate-400">
                              {formatBytes(item.size)}
                            </span>
                            {(item.status === 'pending' || item.status === 'error') && (
                              <button
                                onClick={() => removeFile(idx)}
                                className="p-1 text-slate-400 hover:text-rose-500 rounded"
                                title="Remove from queue"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {item.status === 'success' && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            )}
                            {item.status === 'error' && (
                              <span className="text-rose-500 text-[10px] font-semibold">Failed</span>
                            )}
                          </div>
                        </div>

                        <input
                          type="text"
                          value={item.title || ''}
                          disabled={item.status === 'success' || item.status === 'uploading'}
                          onChange={(e) => updateFileTitle(idx, e.target.value)}
                          placeholder="e.g. 10th Marksheet, Aadhar Card, Resume"
                          className={`w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border text-slate-900 dark:text-white text-xs outline-none font-medium shadow-sm transition-colors disabled:opacity-60 ${
                            collision || item.status === 'error'
                              ? 'border-rose-500 focus:ring-1 focus:ring-rose-500'
                              : 'border-lightBorder dark:border-darkBorder focus:ring-1 focus:ring-brandBlue'
                          }`}
                        />

                        {collision && (
                          <p className="text-[11px] text-rose-500 font-medium flex items-center gap-1 mt-0.5">
                            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>{collision.message}</span>
                          </p>
                        )}

                        {item.status === 'error' && item.error && (
                          <p className="text-[11px] text-rose-500 font-medium flex items-center gap-1 mt-0.5">
                            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>{item.error}</span>
                          </p>
                        )}

                        {item.status === 'uploading' && (
                          <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden mt-1">
                            <div
                              className="h-full bg-brandBlue transition-all duration-200"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Optional Document Expiry Date */}
          <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/50 border border-lightBorder dark:border-darkBorder/60">
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1 flex items-center justify-between">
              <span>Document Expiry Date (Optional)</span>
              <span className="text-[10px] text-slate-400 font-normal">Leave blank if valid indefinitely</span>
            </label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-1 focus:ring-brandBlue font-medium"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-lightBorder dark:border-darkBorder flex justify-end gap-2 bg-slate-50/50 dark:bg-slate-900/50">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            {allDone ? 'Close' : 'Cancel'}
          </button>
          {!allDone && (
            <button
              onClick={() => handleUploadAll(false)}
              disabled={isUploading || files.length === 0 || hasCollisions || hasInvalidSize}
              title={hasCollisions ? "Resolve duplicate names before uploading" : undefined}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white shadow-md shadow-brandBlue/30 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isUploading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{isUploading ? 'Uploading...' : `Upload ${files.filter(f => f.status !== 'success').length} File(s)`}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
