export const MAX_BILL_IMAGE_BYTES = 195 * 1024; // Strictly under 200 KB (204,800 bytes)

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export async function compressImageToUnder200Kb(
  file: File | Blob,
  maxBytes = MAX_BILL_IMAGE_BYTES
): Promise<{ dataUrl: string; bytes: number; kb: number }> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    throw new Error('Image compression requires a browser canvas environment.');
  }

  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Could not initialize 2D canvas context.');
  }

  let scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height, 1));
  let quality = 0.82;
  let dataUrl = '';
  let bytes = Infinity;

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const w = Math.max(160, Math.round(bitmap.width * scale));
    const h = Math.max(160, Math.round(bitmap.height * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);

    dataUrl = canvas.toDataURL('image/jpeg', quality);
    bytes = estimateDataUrlBytes(dataUrl);
    if (bytes <= maxBytes) {
      break;
    }
    if (quality > 0.42) {
      quality = Number((quality - 0.14).toFixed(2));
    } else {
      scale *= 0.75;
    }
  }

  bitmap.close();

  if (bytes > maxBytes) {
    throw new Error('Could not compress bill photo under 200 KB. Please choose a smaller image.');
  }

  return {
    dataUrl,
    bytes,
    kb: Math.max(1, Math.round(bytes / 1024)),
  };
}
