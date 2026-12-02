const MAX_SOURCE_FILE_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_DIMENSION = 760;
const DEFAULT_MAX_DATA_URL_CHARS = 240000;
export const MAX_FIRESTORE_IMAGE_URL_CHARS = 450000;

export function isSupportedImageFile(file: File): boolean {
  return /^image\/(png|jpe?g|webp)$/i.test(file.type);
}

export function isValidFirestoreImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_FIRESTORE_IMAGE_URL_CHARS) return false;
  if (/^data:image\/(png|jpe?g|webp);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  if (trimmed.startsWith('/')) {
    return trimmed.length <= 500 && !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && trimmed.length <= 500;
  } catch {
    return false;
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image.'));
    img.src = src;
  });
}

function encodeCanvasBestEffort(canvas: HTMLCanvasElement, quality: number): string {
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
  } catch {
    // Fallback to JPEG below
  }
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses a PNG, JPEG, or WebP file in-browser via HTML5 Canvas so it can be
 * stored directly inside Cloud Firestore documents well below the 1 MiB limit.
 */
export async function compressImageFileToDataUrl(
  file: File,
  options?: { maxDimension?: number; maxChars?: number }
): Promise<string> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Only PNG, JPEG, or WebP images are supported.');
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new Error('Source image file must be 10 MB or smaller.');
  }

  const maxDim = options?.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const maxChars = options?.maxChars ?? DEFAULT_MAX_DATA_URL_CHARS;

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const srcWidth = Math.max(1, img.naturalWidth || img.width || 1);
  const srcHeight = Math.max(1, img.naturalHeight || img.height || 1);

  const dimensionSteps = [maxDim, Math.min(maxDim, 540), Math.min(maxDim, 380)];
  const qualitySteps = [0.82, 0.68, 0.54, 0.42];

  for (const dimCap of dimensionSteps) {
    const scale = Math.min(1, dimCap / Math.max(srcWidth, srcHeight));
    const targetWidth = Math.max(1, Math.round(srcWidth * scale));
    const targetHeight = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas image processing is unavailable.');
    }
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    for (const quality of qualitySteps) {
      const encoded = encodeCanvasBestEffort(canvas, quality);
      if (encoded.length <= maxChars) {
        return encoded;
      }
    }
  }

  if (rawDataUrl.length <= maxChars) {
    return rawDataUrl;
  }

  throw new Error('Image could not be compressed cleanly within Firestore size limits. Try a smaller photo.');
}
