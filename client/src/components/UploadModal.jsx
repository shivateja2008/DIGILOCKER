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

export default function UploadModal({ isOpen, onClose, defaultCategoryId = null, onUploadSuccess }) {
  const { isUnlocked, requestUnlock } = useVault();
  const fileInputRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(defaultCategoryId || '');
  const [expiryDate, setExpiryDate] = useState('');
  const [nameOnDocument, setNameOnDocument] = useState('');
  const [files, setFiles] = useState([]); // { file, status, progress, error }
  const [isUploading, setIsUploading] = useState(false);
  const [generalError, setGeneralError] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    const fetchCategories = async () => {
      try {
        const res = await api.get('/api/categories');
        setCategories(res.categories || []);
        if (!selectedCategory && res.categories?.length > 0) {
          setSelectedCategory(defaultCategoryId || res.categories[0]._id);
        }
      } catch (err) {
        console.error('Failed to load categories:', err);
      }
    };

    fetchCategories();
  }, [isOpen, defaultCategoryId]);

  if (!isOpen) return null;

  const handleFileSelect = (selectedFileList) => {
    const newFiles = Array.from(selectedFileList).map(file => ({
      file,
      name: file.name,
      size: file.size,
      status: 'pending', // pending | uploading | success | error
      progress: 0,
      error: null
    }));

    setFiles(prev => [...prev, ...newFiles]);
  };

  const removeFile = (index) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleUploadAll = async () => {
    if (files.length === 0) {
      setGeneralError('Please select at least one document to upload.');
      return;
    }
    if (!selectedCategory) {
      setGeneralError('Please choose a category.');
      return;
    }

    const cat = categories.find(c => c._id === selectedCategory);
    if (cat?.isProtected && !isUnlocked) {
      requestUnlock(() => {
        handleUploadAll();
      });
      return;
    }

    setIsUploading(true);
    setGeneralError('');

    for (let i = 0; i < files.length; i++) {
      const item = files[i];
      if (item.status === 'success') continue;

      setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'uploading', progress: 30 } : f));

      try {
        // Normal upload for <= 10 MB
        if (item.file.size <= 10 * 1024 * 1024) {
          const formData = new FormData();
          formData.append('files', item.file);
          formData.append('categoryId', selectedCategory);
          if (expiryDate) formData.append('expiryDate', expiryDate);
          if (nameOnDocument) formData.append('nameOnDocument', nameOnDocument);

          await api.upload('/api/docs', formData);
        } else {
          // Chunked upload for > 10 MB
          const chunkSize = 5 * 1024 * 1024; // 5 MB chunks
          const totalChunks = Math.ceil(item.file.size / chunkSize);

          const initRes = await api.post('/api/docs/upload/init', {
            filename: item.file.name,
            totalSize: item.file.size,
            totalChunks,
            categoryId: selectedCategory,
            expiryDate: expiryDate || undefined,
            nameOnDocument: nameOnDocument || undefined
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

        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'success', progress: 100 } : f));
      } catch (err) {
        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'error', error: err.message } : f));
      }
    }

    setIsUploading(false);
    if (onUploadSuccess) onUploadSuccess();
  };

  const allDone = files.length > 0 && files.every(f => f.status === 'success');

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

          {/* Form Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Category Folder
              </label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
              >
                {categories.map(cat => (
                  <option key={cat._id} value={cat._id}>
                    {cat.isProtected ? '🔒 ' : '📁 '} {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Expiry Date (Optional)
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 flex items-center justify-between">
              <span>Name on Document (For Mismatch Check)</span>
              <span className="text-[10px] text-brandBlue">Prevents placement rejections</span>
            </label>
            <input
              type="text"
              value={nameOnDocument}
              onChange={(e) => setNameOnDocument(e.target.value)}
              placeholder="e.g. Rahul Kumar (Leave blank if exact account name)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
            />
          </div>

          {/* Drag & Drop Area */}
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files) handleFileSelect(e.dataTransfer.files);
            }}
            className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-brandBlue rounded-2xl p-6 text-center cursor-pointer transition-colors bg-slate-50/50 dark:bg-slate-900/30"
          >
            <Upload className="w-8 h-8 text-brandBlue mx-auto mb-2 opacity-80" />
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Click to select or drag and drop documents
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Supports bulk upload & resumable chunking for files over 10 MB
            </p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => e.target.files && handleFileSelect(e.target.files)}
            />
          </div>

          {/* File Queue List */}
          {files.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-400">
                Selected Files ({files.length})
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {files.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-lightBorder dark:border-darkBorder flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <File className="w-4 h-4 text-brandBlue flex-shrink-0" />
                      <div className="truncate flex-1">
                        <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {item.name}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {formatBytes(item.size)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {item.status === 'uploading' && (
                        <div className="w-16 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-brandBlue transition-all"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      )}
                      {item.status === 'success' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      )}
                      {item.status === 'error' && (
                        <span className="text-rose-500 text-[10px] truncate max-w-[80px]">
                          Failed
                        </span>
                      )}
                      {item.status === 'pending' && (
                        <button
                          onClick={() => removeFile(idx)}
                          className="p-1 text-slate-400 hover:text-rose-500"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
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
              onClick={handleUploadAll}
              disabled={isUploading || files.length === 0}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white shadow-md shadow-brandBlue/30 transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {isUploading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{isUploading ? 'Uploading...' : `Upload ${files.length} File(s)`}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
