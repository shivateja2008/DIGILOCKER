import React, { useState, useRef, useEffect } from 'react';
import {
  ShieldAlert,
  Eraser,
  Undo2,
  Trash2,
  Download,
  Save,
  X,
  Type,
  Check,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { api } from '../utils/api';

export default function RedactEditorModal({ isOpen, onClose, document: doc, onSaved }) {
  const canvasRef = useRef(null);
  const [imageSrc, setImageSrc] = useState(null);
  const [boxes, setBoxes] = useState([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const [currentBox, setCurrentBox] = useState(null);
  const [watermarkText, setWatermarkText] = useState('Shared with TCS for internship only');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.25);
  const [loading, setLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Load image blob from document
  useEffect(() => {
    if (!isOpen || !doc) return;
    setBoxes([]);
    setCurrentBox(null);
    setSaveSuccess(false);

    let objectUrl = null;
    const loadDocImage = async () => {
      try {
        const blob = await api.get(`/api/docs/${doc._id}/file`);
        objectUrl = URL.createObjectURL(blob);
        setImageSrc(objectUrl);
      } catch (err) {
        console.error('Failed to load image for redaction:', err);
      }
    };

    loadDocImage();

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isOpen, doc]);

  // Redraw canvas whenever image, boxes, or watermark changes
  useEffect(() => {
    if (!imageSrc || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const img = new Image();

    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;

      // 1. Draw base image
      ctx.drawImage(img, 0, 0);

      // 2. Burn Redaction Black Boxes
      ctx.fillStyle = '#000000';
      boxes.forEach(b => {
        ctx.fillRect(b.x, b.y, b.w, b.h);
      });

      // 3. Draw active rectangle if drawing
      if (currentBox) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.strokeStyle = '#2f6bff';
        ctx.lineWidth = 2;
        ctx.fillRect(currentBox.x, currentBox.y, currentBox.w, currentBox.h);
        ctx.strokeRect(currentBox.x, currentBox.y, currentBox.w, currentBox.h);
      }

      // 4. Burn Tiled Diagonal Watermark
      if (watermarkText.trim()) {
        ctx.save();
        ctx.fillStyle = `rgba(180, 20, 20, ${watermarkOpacity})`;
        const fontSize = Math.max(22, Math.floor(canvas.width / 32));
        ctx.font = `bold ${fontSize}px sans-serif`;

        const stepX = fontSize * 14;
        const stepY = fontSize * 7;

        for (let x = -canvas.width; x < canvas.width * 2; x += stepX) {
          for (let y = -canvas.height; y < canvas.height * 2; y += stepY) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(-Math.PI / 6); // 30 degrees diagonal
            ctx.fillText(watermarkText, 0, 0);
            ctx.restore();
          }
        }
        ctx.restore();
      }
    };

    img.src = imageSrc;
  }, [imageSrc, boxes, currentBox, watermarkText, watermarkOpacity]);

  if (!isOpen || !doc) return null;

  // Mouse canvas drawing coordinates helper
  const getCanvasCoords = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const handleMouseDown = (e) => {
    const coords = getCanvasCoords(e);
    setIsDrawing(true);
    setStartPos(coords);
    setCurrentBox({ x: coords.x, y: coords.y, w: 0, h: 0 });
  };

  const handleMouseMove = (e) => {
    if (!isDrawing) return;
    const coords = getCanvasCoords(e);
    const x = Math.min(startPos.x, coords.x);
    const y = Math.min(startPos.y, coords.y);
    const w = Math.abs(coords.x - startPos.x);
    const h = Math.abs(coords.y - startPos.y);

    setCurrentBox({ x, y, w, h });
  };

  const handleMouseUp = () => {
    if (!isDrawing || !currentBox) return;
    if (currentBox.w > 5 && currentBox.h > 5) {
      setBoxes(prev => [...prev, currentBox]);
    }
    setIsDrawing(false);
    setCurrentBox(null);
  };

  const undoLastBox = () => {
    setBoxes(prev => prev.slice(0, -1));
  };

  const clearAllBoxes = () => {
    setBoxes([]);
  };

  const downloadRedactedImage = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    const link = window.document.createElement('a');
    const baseName = (doc.originalName || doc.title || 'document').replace(/\.[^/.]+$/, "");
    link.download = `REDACTED_${baseName}.jpg`;
    link.href = dataUrl;
    link.click();
  };

  const saveToLocker = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setLoading(true);
    try {
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => {
          if (b) resolve(b);
          else reject(new Error('Failed to render redacted image'));
        }, 'image/jpeg', 0.95);
      });

      const formData = new FormData();
      const safeOrig = doc.originalName || `${doc.title || 'document'}.jpg`;
      const newTitle = `[Redacted] ${doc.title}`;
      formData.append('files', blob, `redacted_${safeOrig.replace(/\.[^/.]+$/, '')}.jpg`);
      formData.append('categoryId', doc.categoryId);
      formData.append('title', newTitle);

      await api.upload('/api/docs', formData);
      setSaveSuccess(true);
      if (onSaved) onSaved();
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err) {
      alert(`Failed to save redacted image: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 lg:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-5xl h-[92vh] bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Top Control Bar */}
        <div className="px-5 py-3 border-b border-lightBorder dark:border-darkBorder flex items-center justify-between bg-slate-100/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <span>Redact & Watermark Studio</span>
                <span className="text-[11px] font-normal text-slate-400 truncate max-w-xs">
                  ({doc.title})
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Drag boxes over sensitive text & add verified usage watermarks
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={undoLastBox}
              disabled={boxes.length === 0}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors flex items-center gap-1.5"
              title="Undo last redaction box"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>

            <button
              onClick={clearAllBoxes}
              disabled={boxes.length === 0}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors flex items-center gap-1.5"
              title="Clear all redaction boxes"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>

            <button
              onClick={downloadRedactedImage}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>

            <button
              onClick={saveToLocker}
              disabled={loading || saveSuccess}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover shadow-md shadow-brandBlue/30 transition-all flex items-center gap-1.5"
            >
              {loading ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : saveSuccess ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saveSuccess ? 'Saved to Locker!' : 'Burn & Save Copy'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Center Canvas Workspace */}
        <div className="flex-1 bg-slate-950 flex items-center justify-center p-4 overflow-auto relative">
          <canvas
            ref={canvasRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            className="max-w-full max-h-[62vh] object-contain shadow-2xl border border-slate-800 rounded cursor-crosshair"
          />
        </div>

        {/* Bottom Configuration Toolbar */}
        <div className="p-4 border-t border-lightBorder dark:border-darkBorder bg-lightCard dark:bg-darkCard grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-brandBlue" />
              <span>Diagonal Security Watermark Text</span>
            </label>
            <input
              type="text"
              value={watermarkText}
              onChange={(e) => setWatermarkText(e.target.value)}
              placeholder="e.g. Shared with TCS for campus recruitment only"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
            />
          </div>

          <div className="flex items-center gap-4">
            <div className="flex-1">
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Watermark Opacity</span>
                <span>{Math.round(watermarkOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.05"
                max="0.8"
                step="0.05"
                value={watermarkOpacity}
                onChange={(e) => setWatermarkOpacity(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-brandBlue"
              />
            </div>
            <div className="text-right text-xs text-slate-400">
              <span className="font-semibold text-slate-200">{boxes.length}</span> Redaction Boxes
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
