import { preloadImage } from './imageCache';

const IMGBB_API_KEY = '17524c13e2cca244c03f6ad0db42e5e0';

export interface UploadImageOptions {
  maxDimension?: number;
  quality?: number;
}

/**
 * Resizes and compresses large images client-side before uploading to ImgBB
 * so uploaded banners/avatars stay fast on mobile networks (typically < 150 KB).
 */
async function compressImageIfBeneficial(
  file: File,
  maxDimension: number,
  quality: number
): Promise<Blob | File> {
  if (typeof document === 'undefined' || !file.type.startsWith('image/')) {
    return file;
  }
  // Never strip animation from GIFs or already tiny WebP/SVG files
  if (
    file.type === 'image/gif' ||
    file.type === 'image/svg+xml' ||
    file.size <= 90 * 1024
  ) {
    return file;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h) {
        resolve(file);
        return;
      }

      const scale = Math.min(1, maxDimension / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outMime = 'image/webp';
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size > 0 && blob.size < file.size) {
            resolve(blob);
          } else {
            resolve(file);
          }
        },
        outMime,
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export async function uploadImageOptimized(
  file: File,
  options: UploadImageOptions = {}
): Promise<string> {
  const maxDimension = options.maxDimension ?? 1440;
  const quality = options.quality ?? 0.84;
  const payload = await compressImageIfBeneficial(file, maxDimension, quality);

  let lastErr: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const formData = new FormData();
      formData.append('image', payload);
      const resp = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
        method: 'POST',
        body: formData,
      });
      const data = await resp.json();
      if (data?.success && data?.data?.url) {
        const uploadedUrl = data.data.url as string;
        void preloadImage(uploadedUrl);
        return uploadedUrl;
      }
      throw new Error(data?.error?.message || 'Image upload failed');
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('Image upload failed');
    }
  }

  throw lastErr || new Error('Image upload failed');
}
