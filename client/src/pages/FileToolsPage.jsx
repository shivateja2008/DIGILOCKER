import React, { useState, useRef, useEffect } from 'react';
import {
  Wrench,
  FileImage,
  FileText,
  Minimize2,
  RefreshCw,
  Download,
  Save,
  Check,
  Upload,
  ArrowRight,
  Layers,
  Sparkles,
  MoveUp,
  MoveDown,
  Trash2,
  Lock
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { api } from '../utils/api';
import { useVault } from '../context/VaultContext';
import { formatBytes } from '../utils/helpers';

export default function FileToolsPage() {
  const { isUnlocked, requestUnlock } = useVault();

  const [activeTab, setActiveTab] = useState('img2pdf'); // img2pdf | pdf2img | format | compress
  const [categories, setCategories] = useState([]);
  const [saveCategory, setSaveCategory] = useState('');
  const [savingToLocker, setSavingToLocker] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');

  // 1. Tool: Images to PDF
  const [imgPdfFiles, setImgPdfFiles] = useState([]); // Array of { file, previewUrl }
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [generatedPdfBlob, setGeneratedPdfBlob] = useState(null);

  // 2. Tool: PDF to Images
  const [pdfSourceFile, setPdfSourceFile] = useState(null);
  const [extractedImages, setExtractedImages] = useState([]);
  const [isExtractingPdf, setIsExtractingPdf] = useState(false);

  // 3. Tool: Format Convert (JPG <-> PNG)
  const [convertSourceFile, setConvertSourceFile] = useState(null);
  const [targetFormat, setTargetFormat] = useState('png'); // png | jpeg | webp
  const [convertedResult, setConvertedResult] = useState(null); // { blob, dataUrl, name }

  // 4. Tool: Compress Image
  const [compressSourceFile, setCompressSourceFile] = useState(null);
  const [targetSizeKB, setTargetSizeKB] = useState(200); // 200 KB default
  const [compressedResult, setCompressedResult] = useState(null); // { blob, dataUrl, originalSize, newSize }

  useEffect(() => {
    const fetchCats = async () => {
      try {
        const res = await api.get('/api/categories');
        setCategories(res.categories || []);
        if (res.categories?.length > 0) {
          setSaveCategory(res.categories[0]._id);
        }
      } catch (err) {
        console.error(err);
      }
    };
    fetchCats();
  }, []);

  // --- TOOL 1: Images to PDF ---
  const handleImgPdfAdd = (e) => {
    if (!e.target.files) return;
    const newItems = Array.from(e.target.files).map(file => ({
      file,
      previewUrl: URL.createObjectURL(file)
    }));
    setImgPdfFiles(prev => [...prev, ...newItems]);
    setGeneratedPdfBlob(null);
  };

  const moveImg = (index, dir) => {
    setImgPdfFiles(prev => {
      const copy = [...prev];
      const target = index + dir;
      if (target < 0 || target >= copy.length) return prev;
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const removeImg = (index) => {
    setImgPdfFiles(prev => prev.filter((_, i) => i !== index));
  };

  const generateMergedPdf = async () => {
    if (imgPdfFiles.length === 0) return;
    setIsGeneratingPdf(true);

    try {
      const doc = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4'
      });

      for (let i = 0; i < imgPdfFiles.length; i++) {
        const item = imgPdfFiles[i];
        if (i > 0) doc.addPage('a4', 'p');

        const imgData = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target.result);
          reader.onerror = () => reject(new Error('Failed to read image file'));
          reader.readAsDataURL(item.file);
        });

        const imgDims = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
          img.onerror = () => reject(new Error('Failed to decode image'));
          img.src = imgData;
        });

        // Compute aspect ratio fitting A4 (210 x 297 mm with 10mm margins)
        const maxWidth = 190;
        const maxHeight = 277;
        const ratio = Math.min(maxWidth / imgDims.w, maxHeight / imgDims.h);
        const renderW = imgDims.w * ratio;
        const renderH = imgDims.h * ratio;
        const offsetX = 10 + (maxWidth - renderW) / 2;
        const offsetY = 10 + (maxHeight - renderH) / 2;
        const format = item.file.type === 'image/png' ? 'PNG' : 'JPEG';

        doc.addImage(imgData, format, offsetX, offsetY, renderW, renderH, undefined, 'FAST');
      }

      const blob = doc.output('blob');
      setGeneratedPdfBlob(blob);
    } catch (err) {
      alert(`Failed to generate PDF: ${err.message}`);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // --- TOOL 3: Format Conversion ---
  const handleConvertFormat = async () => {
    if (!convertSourceFile) return;

    const img = new Image();
    img.src = URL.createObjectURL(convertSourceFile);
    await new Promise(r => { img.onload = r; });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);

    const mime = `image/${targetFormat}`;
    canvas.toBlob((blob) => {
      const baseName = convertSourceFile.name.replace(/\.[^/.]+$/, "");
      setConvertedResult({
        blob,
        dataUrl: URL.createObjectURL(blob),
        name: `${baseName}.${targetFormat}`
      });
    }, mime, 0.95);
  };

  // --- TOOL 4: Compress Image ---
  const handleCompressImage = async () => {
    if (!compressSourceFile) return;

    const img = new Image();
    img.src = URL.createObjectURL(compressSourceFile);
    await new Promise(r => { img.onload = r; });

    const canvas = document.createElement('canvas');
    let width = img.naturalWidth;
    let height = img.naturalHeight;

    // Scale down dimensions if huge
    const maxDim = 1920;
    if (width > maxDim || height > maxDim) {
      if (width > height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);

    // Iteratively adjust quality until under target size
    let quality = 0.85;
    const targetBytes = targetSizeKB * 1024;

    const testCompress = (q) => new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', q));

    let blob = await testCompress(quality);
    while (blob.size > targetBytes && quality > 0.15) {
      quality -= 0.12;
      blob = await testCompress(quality);
    }

    setCompressedResult({
      blob,
      dataUrl: URL.createObjectURL(blob),
      originalSize: compressSourceFile.size,
      newSize: blob.size,
      name: `compressed_${compressSourceFile.name.replace(/\.[^/.]+$/, "")}.jpg`
    });
  };

  // Common Save to Locker helper
  const handleSaveResultToLocker = async (blob, filename, bypassVaultCheck = false) => {
    if (!saveCategory) {
      alert('Please select a folder');
      return;
    }

    const cat = categories.find(c => c._id === saveCategory);
    const hasVaultSession = isUnlocked || !!sessionStorage.getItem('sdl_vault_token');
    if (cat?.isProtected && !bypassVaultCheck && !hasVaultSession) {
      requestUnlock(() => handleSaveResultToLocker(blob, filename, true));
      return;
    }

    setSavingToLocker(true);
    setSaveSuccessMsg('');

    try {
      const formData = new FormData();
      formData.append('files', blob, filename);
      formData.append('categoryId', saveCategory);
      formData.append('title', filename);

      await api.upload('/api/docs', formData);
      setSaveSuccessMsg(`Saved "${filename}" to ${cat?.name || 'Locker'}!`);
      setTimeout(() => setSaveSuccessMsg(''), 3000);
    } catch (err) {
      alert(`Error saving to locker: ${err.message}`);
    } finally {
      setSavingToLocker(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span>File Tools & Converter Studio</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Client-side PDF compilation, format conversion, and size compression for university portals.
        </p>
      </div>

      {saveSuccessMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2 animate-in fade-in">
          <Check className="w-4 h-4" />
          <span>{saveSuccessMsg}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-lightBorder dark:border-darkBorder pb-2">
        <button
          onClick={() => setActiveTab('img2pdf')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
            activeTab === 'img2pdf'
              ? 'bg-brandBlue text-white shadow-md shadow-brandBlue/20'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Images to PDF</span>
        </button>

        <button
          onClick={() => setActiveTab('format')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
            activeTab === 'format'
              ? 'bg-brandBlue text-white shadow-md shadow-brandBlue/20'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <FileImage className="w-3.5 h-3.5" />
          <span>JPG ⟷ PNG Convert</span>
        </button>

        <button
          onClick={() => setActiveTab('compress')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
            activeTab === 'compress'
              ? 'bg-brandBlue text-white shadow-md shadow-brandBlue/20'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>Image Compressor (&lt; 200 KB)</span>
        </button>
      </div>

      {/* TAB 1: IMAGES TO PDF */}
      {activeTab === 'img2pdf' && (
        <div className="p-6 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Merge Images into a Clean PDF
              </h3>
              <p className="text-xs text-slate-400">
                Select certificates or marksheet pages, reorder them, and merge into one single PDF.
              </p>
            </div>

            <label className="px-4 py-2 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white cursor-pointer shadow-md shadow-brandBlue/30 transition-all flex items-center gap-2 self-start sm:self-auto">
              <Upload className="w-3.5 h-3.5" />
              <span>Select Images</span>
              <input
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={handleImgPdfAdd}
              />
            </label>
          </div>

          {/* Selected Images List with Reordering */}
          {imgPdfFiles.length > 0 ? (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-400">
                Selected Pages ({imgPdfFiles.length}) • Drag or use arrows to reorder
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {imgPdfFiles.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={item.previewUrl}
                        alt="preview"
                        className="w-12 h-12 object-cover rounded-lg border border-slate-700"
                      />
                      <div className="truncate">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                          Page {idx + 1}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {item.file.name}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => moveImg(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 text-slate-400 hover:text-brandBlue disabled:opacity-30"
                        title="Move Page Up"
                      >
                        <MoveUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => moveImg(idx, 1)}
                        disabled={idx === imgPdfFiles.length - 1}
                        className="p-1 text-slate-400 hover:text-brandBlue disabled:opacity-30"
                        title="Move Page Down"
                      >
                        <MoveDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => removeImg(idx)}
                        className="p-1 text-slate-400 hover:text-rose-500"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-lightBorder dark:border-darkBorder flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <span className="text-xs text-slate-400">Save to Folder:</span>
                  <select
                    value={saveCategory}
                    onChange={(e) => setSaveCategory(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-xs text-slate-300 outline-none"
                  >
                    {categories.map(c => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    onClick={generateMergedPdf}
                    disabled={isGeneratingPdf}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white shadow-md shadow-brandBlue/30 transition-all flex items-center gap-2 disabled:opacity-50"
                  >
                    {isGeneratingPdf ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
                    <span>Compile PDF</span>
                  </button>

                  {generatedPdfBlob && (
                    <>
                      <button
                        onClick={() => {
                          const url = URL.createObjectURL(generatedPdfBlob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `compiled_document_${Date.now()}.pdf`;
                          a.click();
                        }}
                        className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-slate-300 dark:hover:bg-slate-700 flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>

                      <button
                        onClick={() => handleSaveResultToLocker(generatedPdfBlob, `merged_document_${Date.now()}.pdf`)}
                        disabled={savingToLocker}
                        className="px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingToLocker ? 'Saving...' : 'Save to Locker'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-slate-400 text-xs">
              No images selected. Click "Select Images" to begin.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FORMAT CONVERSION */}
      {activeTab === 'format' && (
        <div className="p-6 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder space-y-5">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Convert Image Format (JPG ⟷ PNG ⟷ WEBP)
            </h3>
            <p className="text-xs text-slate-400">
              Convert transparent PNG signatures to JPG or convert JPG IDs to lossless PNG.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                Select Source Image
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    setConvertSourceFile(e.target.files[0]);
                    setConvertedResult(null);
                  }
                }}
                className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-brandBlue file:text-white hover:file:bg-brandBlueHover cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                Convert Target Format
              </label>
              <select
                value={targetFormat}
                onChange={(e) => setTargetFormat(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-xs text-slate-900 dark:text-white outline-none"
              >
                <option value="png">PNG (Lossless & Transparency)</option>
                <option value="jpeg">JPG / JPEG (Standard)</option>
                <option value="webp">WEBP (Modern Web)</option>
              </select>
            </div>
          </div>

          {convertSourceFile && (
            <div className="pt-2 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Source: <b>{convertSourceFile.name}</b> ({formatBytes(convertSourceFile.size)})
              </span>
              <button
                onClick={handleConvertFormat}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white shadow-md flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Convert to {targetFormat.toUpperCase()}</span>
              </button>
            </div>
          )}

          {convertedResult && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={convertedResult.dataUrl}
                  alt="Converted"
                  className="w-12 h-12 object-cover rounded-lg border border-emerald-500/30"
                />
                <div>
                  <h4 className="font-bold text-xs text-emerald-400">Conversion Complete!</h4>
                  <p className="text-[11px] text-slate-400">
                    {convertedResult.name} • {formatBytes(convertedResult.blob.size)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={convertedResult.dataUrl}
                  download={convertedResult.name}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 text-white hover:bg-slate-700 flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  onClick={() => handleSaveResultToLocker(convertedResult.blob, convertedResult.name)}
                  disabled={savingToLocker}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save to Locker</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: IMAGE COMPRESSOR */}
      {activeTab === 'compress' && (
        <div className="p-6 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder space-y-5">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Government & Exam Portal Image Compressor
            </h3>
            <p className="text-xs text-slate-400">
              UPSC, GATE, and campus portals require photos/signatures under 200 KB or 50 KB.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">
                Select Photo or Signature
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    setCompressSourceFile(e.target.files[0]);
                    setCompressedResult(null);
                  }
                }}
                className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-brandBlue file:text-white hover:file:bg-brandBlueHover cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1 flex justify-between">
                <span>Target Size Limit</span>
                <span className="font-bold text-brandBlue">Under {targetSizeKB} KB</span>
              </label>
              <div className="flex gap-2">
                {[50, 100, 200, 500].map(kb => (
                  <button
                    key={kb}
                    onClick={() => setTargetSizeKB(kb)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      targetSizeKB === kb
                        ? 'bg-brandBlue text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    &lt; {kb} KB
                  </button>
                ))}
              </div>
            </div>
          </div>

          {compressSourceFile && (
            <div className="pt-2 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Original Size: <b className="text-rose-400">{formatBytes(compressSourceFile.size)}</b>
              </span>
              <button
                onClick={handleCompressImage}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white shadow-md flex items-center gap-1.5"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Compress Image Now</span>
              </button>
            </div>
          )}

          {compressedResult && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={compressedResult.dataUrl}
                  alt="Compressed"
                  className="w-12 h-12 object-cover rounded-lg border border-emerald-500/30"
                />
                <div>
                  <h4 className="font-bold text-xs text-emerald-400">Compression Successful!</h4>
                  <p className="text-[11px] text-slate-400">
                    Reduced from {formatBytes(compressedResult.originalSize)} ➔ <b className="text-emerald-400">{formatBytes(compressedResult.newSize)}</b>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={compressedResult.dataUrl}
                  download={compressedResult.name}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 text-white hover:bg-slate-700 flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  onClick={() => handleSaveResultToLocker(compressedResult.blob, compressedResult.name)}
                  disabled={savingToLocker}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save to Locker</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
