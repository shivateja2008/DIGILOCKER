import { api } from './api';

const API_BASE = import.meta.env.VITE_API_URL || '';

/**
 * Returns an authenticated direct URL for streaming/downloading a document.
 * Appends JWT token and vaultToken in query parameters for native <img>, <iframe>,
 * and standard <a> download tags.
 */
export function getDocumentFileUrl(docId, isDownload = false) {
  if (!docId) return '';
  const token = localStorage.getItem('sdl_token');
  const vaultToken = sessionStorage.getItem('sdl_vault_token');

  let url = `${API_BASE}/api/docs/${docId}/file?download=${isDownload ? 'true' : 'false'}`;
  if (token) {
    url += `&token=${encodeURIComponent(token)}`;
  }
  if (vaultToken) {
    url += `&vaultToken=${encodeURIComponent(vaultToken)}`;
  }
  return url;
}

/**
 * Downloads a document securely using Blob and an anchor trigger.
 * Prevents 401 Unauthorized errors and guarantees the correct filename.
 */
export async function downloadDocument(doc) {
  if (!doc || !doc._id) return;
  const fileName = doc.originalName || doc.title || 'document';

  try {
    const res = await api.get(`/api/docs/${doc._id}/file?download=true`);
    let blob;

    if (res instanceof Blob) {
      blob = res;
    } else {
      // If api.get returned JSON or fallback, fetch directly with headers
      const token = localStorage.getItem('sdl_token');
      const vaultToken = sessionStorage.getItem('sdl_vault_token');
      const headers = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (vaultToken) headers['x-vault-token'] = vaultToken;

      const directRes = await fetch(`${API_BASE}/api/docs/${doc._id}/file?download=true`, { headers });
      if (!directRes.ok) throw new Error(`Download failed (${directRes.status})`);
      blob = await directRes.blob();
    }

    const objectUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => window.URL.revokeObjectURL(objectUrl), 2000);
    return true;
  } catch (err) {
    console.error('[DownloadDocument] Blob download failed, attempting URL fallback:', err);
    // Fallback: trigger authenticated URL
    const fallbackUrl = getDocumentFileUrl(doc._id, true);
    const link = document.createElement('a');
    link.href = fallbackUrl;
    link.download = fileName;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  }
}

/**
 * Fetches document blob for in-browser preview with full authentication and error tracking.
 */
export async function fetchDocumentBlob(docId) {
  const token = localStorage.getItem('sdl_token');
  const vaultToken = sessionStorage.getItem('sdl_vault_token');
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (vaultToken) headers['x-vault-token'] = vaultToken;

  const res = await fetch(`${API_BASE}/api/docs/${docId}/file`, { headers });
  if (!res.ok) {
    let errMessage = `Error ${res.status}: Failed to load file preview`;
    try {
      const errJson = await res.json();
      if (errJson.message) errMessage = errJson.message;
    } catch {}
    throw new Error(errMessage);
  }

  const blob = await res.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  return {
    blob,
    objectUrl,
    contentType: res.headers.get('content-type') || blob.type || 'application/octet-stream'
  };
}

/**
 * Detects whether the current browser and network context supports the Web Share API.
 * The Web Share API requires:
 * 1. A secure context (HTTPS or localhost).
 * 2. An operating system and browser that implements the native share broker (Android, iOS Safari, macOS Safari, Windows 10/11 Edge/Chrome).
 * Note: Desktop Linux (Chrome/Firefox) and Windows Firefox do not implement the OS-level Web Share broker.
 */
export function getWebShareCapabilities() {
  const isSecure = typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false;
  const hasShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const hasCanShare = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';

  let canShareFiles = false;
  if (hasShare && hasCanShare) {
    try {
      const testFile = new File(['test'], 'test.txt', { type: 'text/plain' });
      canShareFiles = Boolean(navigator.canShare({ files: [testFile] }));
    } catch {
      canShareFiles = false;
    }
  }

  const isMobile = typeof navigator !== 'undefined' &&
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');

  return {
    isSecure,
    hasShare,
    hasCanShare,
    canShareFiles,
    isMobile,
    isSupported: Boolean(isSecure && hasShare),
    isFileShareSupported: Boolean(isSecure && hasShare && canShareFiles),
    reason: !isSecure
      ? 'insecure_context'
      : !hasShare
      ? 'browser_unsupported'
      : !canShareFiles
      ? 'files_unsupported'
      : 'supported'
  };
}

/**
 * Shares actual file without generating a public link.
 * 1. Uses the device's native Web Share API on mobile (Android/iOS) and supported OS.
 *    Accepts preloadedFile to execute synchronously within the user click gesture, preventing NotAllowedError.
 * 2. Gracefully falls back to downloading the file directly and notifying the user.
 */
export async function shareFileNative(doc, preloadedFileOrBlob = null) {
  const caps = getWebShareCapabilities();

  // If Web Share API is available in this browser/context
  if (caps.isSupported) {
    try {
      let file = null;

      if (preloadedFileOrBlob instanceof File) {
        file = preloadedFileOrBlob;
      } else if (preloadedFileOrBlob instanceof Blob) {
        const fileName = doc.originalName || doc.title || 'document';
        file = new File([preloadedFileOrBlob], fileName, { type: doc.mimeType || preloadedFileOrBlob.type || 'application/octet-stream' });
      } else if (preloadedFileOrBlob?.file instanceof File) {
        file = preloadedFileOrBlob.file;
      } else {
        const fetched = await fetchDocumentBlob(doc._id);
        const fileName = doc.originalName || doc.title || 'document';
        file = new File([fetched.blob], fileName, { type: doc.mimeType || fetched.blob.type || 'application/octet-stream' });
      }

      // Try native file sharing first if supported by the browser engine
      if (caps.canShareFiles && file) {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: doc.title,
            text: `Document: ${doc.title} (${doc.categoryName || 'Student Digital Locker'})`,
            files: [file]
          });
          return {
            success: true,
            method: 'native_files',
            message: 'Device share sheet opened successfully!'
          };
        }
      }

      // Fallback to text sharing via Web Share if files aren't supported
      await navigator.share({
        title: doc.title,
        text: `Student Document: ${doc.title} (${doc.originalName || 'file'})`
      });
      return {
        success: true,
        method: 'native_text',
        message: 'Document details shared via device share sheet!'
      };
    } catch (err) {
      if (err.name === 'AbortError') {
        return { success: false, aborted: true };
      }
      console.warn('Native share failed or unsupported on this device/browser:', err);
      // Fall through to graceful download fallback
    }
  }

  // Graceful fallback for browsers/servers without Web Share API (e.g. desktop Linux, Firefox, or HTTP):
  await downloadDocument(doc);
  let copiedImage = false;
  const isImage = (doc.mimeType || '').startsWith('image/');
  if (isImage && typeof navigator !== 'undefined' && navigator.clipboard && window.ClipboardItem) {
    try {
      await copyImageToClipboard(doc);
      copiedImage = true;
    } catch {
      // ignore clipboard permission error
    }
  }

  return {
    success: true,
    method: 'fallback_download',
    copiedImage,
    isDesktopFallback: true,
    reason: caps.reason,
    message: caps.reason === 'insecure_context'
      ? 'Web Share API requires a secure connection (HTTPS or localhost). Document was downloaded directly to your device.'
      : 'Device share sheet is not supported on this browser/OS. Document was downloaded directly to your device.'
  };
}

/**
 * Copies image data directly to the user's system clipboard (without link),
 * allowing them to paste (Ctrl+V) directly into WhatsApp, Slack, Gmail, etc.
 */
export async function copyImageToClipboard(doc) {
  if (!navigator.clipboard || !window.ClipboardItem) {
    throw new Error('Clipboard image copy not supported on this browser.');
  }

  const { blob } = await fetchDocumentBlob(doc._id);
  let pngBlob = blob;

  // Most browsers only support image/png in ClipboardItem
  if (blob.type !== 'image/png') {
    pngBlob = await convertBlobToPng(blob);
  }

  await navigator.clipboard.write([
    new ClipboardItem({ 'image/png': pngBlob })
  ]);
  return true;
}

function convertBlobToPng(sourceBlob) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(sourceBlob);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to convert image to PNG'));
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image for conversion'));
    };
    img.src = url;
  });
}
