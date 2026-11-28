import imageCompression from 'browser-image-compression';
import { apiFetch } from './api';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Impossible de lire le fichier image'));
      }
    };
    reader.onerror = () => reject(new Error('Erreur de lecture du fichier image'));
    reader.readAsDataURL(blob);
  });
}

export const imageService = {
  uploadImageToGCS: async (
    file: File,
    onProgress?: (progress: number, stage: 'compressing' | 'uploading' | 'done') => void,
  ): Promise<{ src: string; fileName: string; name: string }> => {
    onProgress?.(20, 'compressing');

    let fileToUpload: File | Blob = file;
    try {
      fileToUpload = await imageCompression(file, {
        maxSizeMB: 0.35,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
        fileType: file.type || 'image/jpeg',
      });
    } catch {
      fileToUpload = file;
    }

    onProgress?.(50, 'uploading');
    const dataUrl = await blobToDataUrl(fileToUpload);

    const res = await apiFetch<{ imageUrl: string; fileName: string }>(
      '/fb-ingestion/upload-image',
      {
        method: 'POST',
        timeoutMs: 45000,
        body: JSON.stringify({
          dataUrl,
          mimeType: fileToUpload.type || file.type || 'image/jpeg',
          fileName: file.name,
        }),
      },
    );

    onProgress?.(100, 'done');

    return {
      src: res.imageUrl,
      fileName: res.fileName,
      name: file.name,
    };
  },
};
