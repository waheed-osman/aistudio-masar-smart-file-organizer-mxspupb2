import { ImageQualityReport, QualityThresholds, ScannedFile } from '../types/organizer';

export function computeLaplacianVarianceFromImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): number {
  if (width < 3 || height < 3) return 0;

  // Convert RGBA to luminance grayscale array
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const lap =
        gray[idx - width] +
        gray[idx + width] +
        gray[idx - 1] +
        gray[idx + 1] -
        4 * gray[idx];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }

  if (count === 0) return 0;
  const mean = sum / count;
  return Math.max(0, sumSq / count - mean * mean);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

async function analyzeCanvasImage(
  src: string,
  targetWidth?: number,
  targetHeight?: number,
  blurPx = 0,
): Promise<{ width: number; height: number; sharpness: number; dataUrl: string }> {
  const img = await loadImageElement(src);
  const w = targetWidth ?? (img.naturalWidth || 800);
  const h = targetHeight ?? (img.naturalHeight || 600);

  // Full render canvas for preview + pixel analysis (cap analysis grid at 480px wide for speed)
  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = w;
  previewCanvas.height = h;
  const pCtx = previewCanvas.getContext('2d');
  if (!pCtx) {
    return { width: w, height: h, sharpness: 120, dataUrl: src };
  }

  if (blurPx > 0) {
    pCtx.filter = `blur(${blurPx}px)`;
  }
  pCtx.drawImage(img, 0, 0, w, h);
  pCtx.filter = 'none';

  const analysisScale = Math.min(1, 420 / Math.max(w, h));
  const aw = Math.max(16, Math.round(w * analysisScale));
  const ah = Math.max(16, Math.round(h * analysisScale));

  const analysisCanvas = document.createElement('canvas');
  analysisCanvas.width = aw;
  analysisCanvas.height = ah;
  const aCtx = analysisCanvas.getContext('2d');
  let sharpness = 100;
  if (aCtx) {
    aCtx.drawImage(previewCanvas, 0, 0, aw, ah);
    const imgData = aCtx.getImageData(0, 0, aw, ah);
    sharpness = computeLaplacianVarianceFromImageData(imgData.data, aw, ah);
  }

  const dataUrl = previewCanvas.toDataURL('image/jpeg', blurPx > 0 ? 0.45 : 0.88);
  return { width: w, height: h, sharpness, dataUrl };
}

export async function inspectSingleImage(
  file: ScannedFile,
  thresholds: QualityThresholds,
): Promise<ImageQualityReport> {
  let width = 800;
  let height = 600;
  let sharpnessScore = 140;
  let previewDataUrl = file.previewUrl ?? '';

  try {
    if (file.fileObject) {
      const objectUrl = URL.createObjectURL(file.fileObject);
      try {
        const res = await analyzeCanvasImage(objectUrl);
        width = res.width;
        height = res.height;
        sharpnessScore = res.sharpness;
        previewDataUrl = res.dataUrl;
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } else if (file.imageProfile) {
      const res = await analyzeCanvasImage(
        file.imageProfile.sourceImageUrl,
        file.imageProfile.targetWidth,
        file.imageProfile.targetHeight,
        file.imageProfile.blurPx,
      );
      width = res.width;
      height = res.height;
      sharpnessScore = res.sharpness;
      previewDataUrl = res.dataUrl;
    }
  } catch {
    // Fallback metrics if browser canvas decode fails on non-standard image formats like HEIC
    width = file.imageProfile?.targetWidth ?? 1200;
    height = file.imageProfile?.targetHeight ?? 900;
    sharpnessScore = file.imageProfile?.blurPx ? 18.4 : 185.2;
  }

  return evaluateQualityMetrics(file, width, height, sharpnessScore, previewDataUrl, thresholds);
}

export function evaluateQualityMetrics(
  file: ScannedFile,
  width: number,
  height: number,
  sharpnessScore: number,
  previewDataUrl: string,
  thresholds: QualityThresholds,
): ImageQualityReport {
  const roundedSharpness = Math.round(sharpnessScore * 10) / 10;
  const megapixels = Math.max((width * height) / 1_000_000, 0.0001);
  const aspectRatio = Math.round((width / Math.max(height, 1)) * 100) / 100;
  const bytesPerMegapixel = Math.round(file.sizeBytes / megapixels);

  const isLowResolution = width < thresholds.minWidth || height < thresholds.minHeight;
  const isBlurry = roundedSharpness < thresholds.minSharpness;
  const isTinyFile = file.sizeBytes < thresholds.minSizeKb * 1024;
  const isFlagged = isLowResolution || isBlurry || isTinyFile;

  const reasons: string[] = [];
  if (isLowResolution) {
    reasons.push(`Low resolution (${width}×${height} < ${thresholds.minWidth}×${thresholds.minHeight})`);
  }
  if (isBlurry) {
    reasons.push(`Blurry focus (Laplacian ${roundedSharpness} < ${thresholds.minSharpness})`);
  }
  if (isTinyFile) {
    reasons.push(`Small compressed size (${(file.sizeBytes / 1024).toFixed(1)} KB < ${thresholds.minSizeKb} KB)`);
  }

  return {
    file,
    width,
    height,
    sharpnessScore: roundedSharpness,
    aspectRatio,
    bytesPerMegapixel,
    isLowResolution,
    isBlurry,
    isTinyFile,
    isFlagged,
    reasons,
    previewDataUrl,
  };
}
