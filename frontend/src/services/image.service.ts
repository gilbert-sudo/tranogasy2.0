import imageCompression from 'browser-image-compression';
import { Capacitor } from '@capacitor/core';

export interface UploadedImage {
  id: string;
  src: string;
  previewUrl: string;
  status: 'pending' | 'compressing' | 'uploading' | 'done' | 'error';
  progress: number;
  fileName?: string;
  name?: string;
  error?: string;
}

function getImageApiOrigin(): string {
  if (typeof window === 'undefined') return '';
  try {
    if (Capacitor.isNativePlatform()) {
      return (
        process.env.NEXT_PUBLIC_IMAGE_API_ORIGIN ||
        'https://www.tranogasy.mg'
      ).replace(/\/$/, '');
    }
  } catch {
    // Web browser fallback
  }
  return '';
}

let cachedWebpEncodeSupport: boolean | null = null;

function supportsCanvasWebpEncoding(): boolean {
  if (cachedWebpEncodeSupport !== null) return cachedWebpEncodeSupport;
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    cachedWebpEncodeSupport = canvas
      .toDataURL('image/webp')
      .startsWith('data:image/webp');
  } catch {
    cachedWebpEncodeSupport = false;
  }
  return cachedWebpEncodeSupport;
}

function replaceFileExtension(fileName: string, mimeType: string): string {
  const lowerMime = mimeType.toLowerCase();
  const ext = lowerMime.includes('webp')
    ? 'webp'
    : lowerMime.includes('png')
      ? 'png'
      : 'jpg';
  const baseName = fileName.replace(/\.[^/.]+$/, '') || 'image';
  return `${baseName}.${ext}`;
}

export const imageService = {
  /**
   * Compresses an image client-side (WebP when supported by the browser/WebView,
   * otherwise JPEG) and uploads it to Google Cloud Storage with real-time stage progress.
   */
  uploadImageToGCS: async (
    file: File,
    onProgress?: (progress: number, stage: 'compressing' | 'uploading' | 'done') => void
  ): Promise<{ src: string; fileName: string; name: string }> => {
    // 1. Client-side compression (optimizes once before GCS upload so images serve fast unoptimized)
    onProgress?.(20, 'compressing');

    const targetMimeType = supportsCanvasWebpEncoding() ? 'image/webp' : 'image/jpeg';
    const compressionOptions = {
      maxSizeMB: 0.22,
      maxWidthOrHeight: 1600,
      initialQuality: 0.82,
      useWebWorker: true,
      fileType: targetMimeType,
    };

    let fileToUpload: File | Blob = file;
    try {
      const compressed = await imageCompression(file, compressionOptions);
      // Guard against browsers that silently fall back to an inflated PNG blob
      fileToUpload = compressed.size <= file.size || file.size > 350 * 1024 ? compressed : file;
      onProgress?.(45, 'uploading');
    } catch (compressionErr) {
      console.warn('Image compression skipped/fallback to original:', compressionErr);
      fileToUpload = file;
      onProgress?.(45, 'uploading');
    }

    // 2. Upload to Next.js API route connecting to Google Cloud Storage
    const resolvedMimeType = fileToUpload.type || file.type || 'image/jpeg';
    const uploadFileName = replaceFileExtension(file.name || 'image.jpg', resolvedMimeType);
    const formData = new FormData();
    formData.append('file', fileToUpload, uploadFileName);

    onProgress?.(65, 'uploading');

    const uploadUrl = `${getImageApiOrigin()}/api/images/upload`;
    const res = await fetch(uploadUrl, {
      method: 'POST',
      body: formData,
    });

    onProgress?.(90, 'uploading');

    if (!res.ok) {
      const errorData = await res.json().catch(() => null);
      throw new Error(errorData?.error || 'Échec du téléversement vers Google Cloud Storage');
    }

    const data = await res.json();
    onProgress?.(100, 'done');

    return {
      src: data.imageUrl,
      fileName: data.fileName,
      name: file.name,
    };
  },

  /**
   * Deletes an image from Google Cloud Storage by URL or fileName.
   */
  deleteImageFromGCS: async (imageUrl: string, fileName?: string): Promise<boolean> => {
    try {
      const deleteUrl = `${getImageApiOrigin()}/api/images/server-delete`;
      const res = await fetch(deleteUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl, fileName }),
      });
      return res.ok;
    } catch (err) {
      console.error('Failed to delete image from GCS:', err);
      return false;
    }
  },
};
