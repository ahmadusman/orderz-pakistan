// Client-side photo quality check for the photo menu import.
// Warns BEFORE a vision request is spent on a photo that is likely to fail:
// low resolution (short side < 600px) or blur (low variance of the Laplacian
// on a downscaled grayscale copy — a classic sharpness heuristic).

export const MIN_SHORT_SIDE = 600;

export async function checkImageQuality(file) {
  // HEIC on non-Apple browsers and PDFs cannot be decoded to a canvas —
  // skip the check rather than blocking the upload.
  const decodable =
    /^image\/(jpeg|png|webp)$/i.test(file.type) ||
    /\.(jpe?g|png|webp)$/i.test(file.name || '');
  if (!decodable) return { minSide: null, blurry: null, warning: null };

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode failed'));
      el.src = url;
    });
    const minSide = Math.min(img.naturalWidth, img.naturalHeight);

    let blurry = null;
    try {
      const w = 200;
      const h = Math.max(2, Math.round((w * img.naturalHeight) / img.naturalWidth));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      const gray = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        gray[i] = 0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2];
      }
      let sum = 0;
      let sumSq = 0;
      let n = 0;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const v =
            4 * gray[y * w + x] -
            gray[y * w + x - 1] -
            gray[y * w + x + 1] -
            gray[(y - 1) * w + x] -
            gray[(y + 1) * w + x];
          sum += v;
          sumSq += v * v;
          n++;
        }
      }
      const variance = n ? sumSq / n - (sum / n) ** 2 : 0;
      blurry = variance < 60;
    } catch {
      blurry = null;
    }

    const warning =
      blurry === true
        ? 'This photo looks blurry — AI may misread names and prices. Consider retaking it.'
        : minSide < MIN_SHORT_SIDE
          ? 'This photo is low resolution — AI may miss items. Consider retaking it.'
          : null;
    return { minSide, blurry, warning };
  } finally {
    URL.revokeObjectURL(url);
  }
}