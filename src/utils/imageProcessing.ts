export interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export type QuadCorners = [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL

export interface ScannerFilterOptions {
  straightenDeg?: number;
  rotate90?: 0 | 90 | 180 | 270;
  flipH?: boolean;
  flipV?: boolean;
  brightness?: number; // -100..100
  contrast?: number; // -100..100
  shadowRemoval?: number; // 0..100
  denoise?: boolean;
  bwMode?: boolean;
  bwThresholdOffset?: number; // -30..30
  sharpen?: number; // 0..100
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

export async function fileToCanvas(file: File, maxDim = 2400): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(url);
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: 'image/png' | 'image/jpeg' | 'image/webp' = 'image/png',
  quality = 0.92,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to export image canvas.'));
          return;
        }
        resolve(blob);
      },
      mime,
      quality,
    );
  });
}

/**
 * Automatic document edge/quadrilateral detector using downsampled Sobel gradient energy.
 * Returns normalized 0..1 coordinates [TL, TR, BR, BL].
 */
export function detectDocumentCorners(sourceCanvas: HTMLCanvasElement): QuadCorners {
  const targetMax = 240;
  const scale = Math.min(1, targetMax / Math.max(sourceCanvas.width, sourceCanvas.height, 1));
  const w = Math.max(24, Math.round(sourceCanvas.width * scale));
  const h = Math.max(24, Math.round(sourceCanvas.height * scale));

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d')!;
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const p = i * 4;
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  // Sobel magnitude
  const mag = new Float32Array(w * h);
  let sumMag = 0;
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idx = y * w + x;
      const gx =
        -gray[idx - w - 1] +
        gray[idx - w + 1] -
        2 * gray[idx - 1] +
        2 * gray[idx + 1] -
        gray[idx + w - 1] +
        gray[idx + w + 1];
      const gy =
        -gray[idx - w - 1] -
        2 * gray[idx - w] -
        gray[idx - w + 1] +
        gray[idx + w - 1] +
        2 * gray[idx + w] +
        gray[idx + w + 1];
      const m = Math.hypot(gx, gy);
      mag[idx] = m;
      sumMag += m;
    }
  }

  const avgMag = sumMag / Math.max(1, w * h);
  const threshold = Math.max(38, avgMag * 2.1);

  // Search extreme outer boundary points inside inner 96% frame
  const padX = Math.max(2, Math.floor(w * 0.02));
  const padY = Math.max(2, Math.floor(h * 0.02));

  let tl = { x: padX, y: padY, score: Infinity };
  let tr = { x: w - padX, y: padY, score: Infinity };
  let br = { x: w - padX, y: h - padY, score: Infinity };
  let bl = { x: padX, y: h - padY, score: Infinity };

  let hits = 0;
  for (let y = padY; y < h - padY; y += 1) {
    for (let x = padX; x < w - padX; x += 1) {
      if (mag[y * w + x] < threshold) continue;
      hits += 1;
      const dTL = x + y;
      const dTR = w - 1 - x + y;
      const dBR = w - 1 - x + (h - 1 - y);
      const dBL = x + (h - 1 - y);

      if (dTL < tl.score) tl = { x, y, score: dTL };
      if (dTR < tr.score) tr = { x, y, score: dTR };
      if (dBR < br.score) br = { x, y, score: dBR };
      if (dBL < bl.score) bl = { x, y, score: dBL };
    }
  }

  // Fallback to a clean 6% inset if image has very little contrast or bounds collapse
  const boxW = Math.min(tr.x, br.x) - Math.max(tl.x, bl.x);
  const boxH = Math.min(bl.y, br.y) - Math.max(tl.y, tr.y);
  if (hits < 20 || boxW < w * 0.25 || boxH < h * 0.25) {
    return [
      { x: 0.06, y: 0.06 },
      { x: 0.94, y: 0.06 },
      { x: 0.94, y: 0.94 },
      { x: 0.06, y: 0.94 },
    ];
  }

  return [
    { x: tl.x / w, y: tl.y / h },
    { x: tr.x / w, y: tr.y / h },
    { x: br.x / w, y: br.y / h },
    { x: bl.x / w, y: bl.y / h },
  ];
}

function solveLinear8(A: number[][], b: number[]): number[] {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const div = Math.abs(M[col][col]) < 1e-9 ? 1e-9 : M[col][col];
    for (let c = col; c <= n; c += 1) M[col][c] /= div;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c += 1) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }
  return M.map((row) => row[n]);
}

/**
 * True projective homography perspective warp from arbitrary 4 corners -> flat rectangle.
 */
export function warpPerspective(
  sourceCanvas: HTMLCanvasElement,
  corners: QuadCorners,
): HTMLCanvasElement {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const srcPts = corners.map((p) => ({ x: p.x * sw, y: p.y * sh }));

  const widthTop = Math.hypot(srcPts[1].x - srcPts[0].x, srcPts[1].y - srcPts[0].y);
  const widthBottom = Math.hypot(srcPts[2].x - srcPts[3].x, srcPts[2].y - srcPts[3].y);
  const heightLeft = Math.hypot(srcPts[3].x - srcPts[0].x, srcPts[3].y - srcPts[0].y);
  const heightRight = Math.hypot(srcPts[2].x - srcPts[1].x, srcPts[2].y - srcPts[1].y);

  const dstW = Math.max(80, Math.min(2400, Math.round(Math.max(widthTop, widthBottom))));
  const dstH = Math.max(80, Math.min(2400, Math.round(Math.max(heightLeft, heightRight))));

  const dstPts = [
    { x: 0, y: 0 },
    { x: dstW - 1, y: 0 },
    { x: dstW - 1, y: dstH - 1 },
    { x: 0, y: dstH - 1 },
  ];

  // Solve homography H mapping destination (u,v) -> source (x,y)
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const u = dstPts[i].x;
    const v = dstPts[i].y;
    const x = srcPts[i].x;
    const y = srcPts[i].y;
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }
  const [h0, h1, h2, h3, h4, h5, h6, h7] = solveLinear8(A, b);

  const srcCtx = sourceCanvas.getContext('2d')!;
  const srcImg = srcCtx.getImageData(0, 0, sw, sh).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = dstW;
  outCanvas.height = dstH;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(dstW, dstH);
  const out = outImg.data;

  for (let v = 0; v < dstH; v += 1) {
    for (let u = 0; u < dstW; u += 1) {
      const denom = h6 * u + h7 * v + 1;
      const sx = (h0 * u + h1 * v + h2) / denom;
      const sy = (h3 * u + h4 * v + h5) / denom;

      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(sx)));
      const y0 = Math.max(0, Math.min(sh - 1, Math.floor(sy)));
      const x1 = Math.min(sw - 1, x0 + 1);
      const y1 = Math.min(sh - 1, y0 + 1);
      const dx = Math.max(0, Math.min(1, sx - x0));
      const dy = Math.max(0, Math.min(1, sy - y0));

      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;
      const dstIdx = (v * dstW + u) * 4;

      for (let c = 0; c < 3; c += 1) {
        const top = srcImg[i00 + c] * (1 - dx) + srcImg[i10 + c] * dx;
        const bot = srcImg[i01 + c] * (1 - dx) + srcImg[i11 + c] * dx;
        out[dstIdx + c] = Math.round(top * (1 - dy) + bot * dy);
      }
      out[dstIdx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

function boxBlurGray(gray: Uint8ClampedArray, w: number, h: number, radius: number): Float32Array {
  const horiz = new Float32Array(w * h);
  const out = new Float32Array(w * h);

  for (let y = 0; y < h; y += 1) {
    let sum = 0;
    const rowOffset = y * w;
    for (let x = -radius; x <= radius; x += 1) {
      sum += gray[rowOffset + Math.max(0, Math.min(w - 1, x))];
    }
    const win = radius * 2 + 1;
    for (let x = 0; x < w; x += 1) {
      horiz[rowOffset + x] = sum / win;
      const removeX = Math.max(0, x - radius);
      const addX = Math.min(w - 1, x + radius + 1);
      sum += gray[rowOffset + addX] - gray[rowOffset + removeX];
    }
  }

  for (let x = 0; x < w; x += 1) {
    let sum = 0;
    for (let y = -radius; y <= radius; y += 1) {
      sum += horiz[Math.max(0, Math.min(h - 1, y)) * w + x];
    }
    const win = radius * 2 + 1;
    for (let y = 0; y < h; y += 1) {
      out[y * w + x] = sum / win;
      const removeY = Math.max(0, y - radius);
      const addY = Math.min(h - 1, y + radius + 1);
      sum += horiz[addY * w + x] - horiz[removeY * w + x];
    }
  }
  return out;
}

export function applyTransformAndFilters(
  sourceCanvas: HTMLCanvasElement,
  opts: ScannerFilterOptions,
): HTMLCanvasElement {
  const rotate90 = opts.rotate90 ?? 0;
  const straightenDeg = opts.straightenDeg ?? 0;
  const flipH = Boolean(opts.flipH);
  const flipV = Boolean(opts.flipV);

  const swapDims = rotate90 === 90 || rotate90 === 270;
  const baseW = swapDims ? sourceCanvas.height : sourceCanvas.width;
  const baseH = swapDims ? sourceCanvas.width : sourceCanvas.height;

  const canvas = document.createElement('canvas');
  canvas.width = baseW;
  canvas.height = baseH;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, baseW, baseH);

  ctx.save();
  ctx.translate(baseW / 2, baseH / 2);
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.rotate(((rotate90 + straightenDeg) * Math.PI) / 180);
  if (Math.abs(straightenDeg) > 0.1) {
    // Slight zoom to avoid empty corners when deskewing
    const rad = (Math.abs(straightenDeg) * Math.PI) / 180;
    const zoom = 1 + Math.sin(rad) * 0.35;
    ctx.scale(zoom, zoom);
  }
  ctx.drawImage(
    sourceCanvas,
    -sourceCanvas.width / 2,
    -sourceCanvas.height / 2,
  );
  ctx.restore();

  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // 1. Optional 3x3 median denoise
  if (opts.denoise) {
    const copy = new Uint8ClampedArray(d);
    const windowR = new Uint8Array(9);
    const windowG = new Uint8Array(9);
    const windowB = new Uint8Array(9);
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        let k = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const p = ((y + dy) * w + (x + dx)) * 4;
            windowR[k] = copy[p];
            windowG[k] = copy[p + 1];
            windowB[k] = copy[p + 2];
            k += 1;
          }
        }
        windowR.sort();
        windowG.sort();
        windowB.sort();
        const outP = (y * w + x) * 4;
        d[outP] = windowR[4];
        d[outP + 1] = windowG[4];
        d[outP + 2] = windowB[4];
      }
    }
  }

  // 2. Shadow removal / local background normalization
  const shadowPct = Math.max(0, Math.min(100, opts.shadowRemoval ?? 0));
  if (shadowPct > 0 || opts.bwMode) {
    const lum = new Uint8ClampedArray(w * h);
    for (let i = 0; i < w * h; i += 1) {
      const p = i * 4;
      lum[i] = Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]);
    }
    const radius = Math.max(12, Math.min(36, Math.round(Math.min(w, h) * 0.035)));
    const localBg = boxBlurGray(lum, w, h, radius);

    if (shadowPct > 0) {
      const strength = shadowPct / 100;
      for (let i = 0; i < w * h; i += 1) {
        const p = i * 4;
        const bg = Math.max(40, localBg[i]);
        const gain = 1 + strength * (245 / bg - 1);
        d[p] = Math.min(255, Math.max(0, Math.round(d[p] * gain)));
        d[p + 1] = Math.min(255, Math.max(0, Math.round(d[p + 1] * gain)));
        d[p + 2] = Math.min(255, Math.max(0, Math.round(d[p + 2] * gain)));
      }
    }

    if (opts.bwMode) {
      const offset = opts.bwThresholdOffset ?? 0;
      for (let i = 0; i < w * h; i += 1) {
        const p = i * 4;
        const g = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
        const thresh = localBg[i] * 0.86 + offset;
        const val = g < thresh ? 12 : 255;
        d[p] = val;
        d[p + 1] = val;
        d[p + 2] = val;
      }
    }
  }

  // 3. Brightness & Contrast
  const bright = ((opts.brightness ?? 0) / 100) * 110;
  const cVal = Math.max(-99, Math.min(99, opts.contrast ?? 0));
  const cFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));

  if (Math.abs(bright) > 0.5 || Math.abs(cVal) > 0.5) {
    for (let i = 0; i < d.length; i += 4) {
      for (let c = 0; c < 3; c += 1) {
        const v = cFactor * (d[i + c] + bright - 128) + 128;
        d[i + c] = Math.min(255, Math.max(0, Math.round(v)));
      }
    }
  }

  // 4. Optional sharpen convolution
  const sharpen = Math.max(0, Math.min(100, opts.sharpen ?? 0));
  if (sharpen > 0) {
    const amount = (sharpen / 100) * 0.9;
    const copy = new Uint8ClampedArray(d);
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const p = (y * w + x) * 4;
        const pTop = ((y - 1) * w + x) * 4;
        const pBot = ((y + 1) * w + x) * 4;
        const pLeft = (y * w + x - 1) * 4;
        const pRight = (y * w + x + 1) * 4;
        for (let c = 0; c < 3; c += 1) {
          const lap =
            4 * copy[p + c] -
            copy[pTop + c] -
            copy[pBot + c] -
            copy[pLeft + c] -
            copy[pRight + c];
          d[p + c] = Math.min(255, Math.max(0, Math.round(copy[p + c] + amount * lap)));
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export function cropAndResizeCanvas(
  sourceCanvas: HTMLCanvasElement,
  cropRectNorm: { x: number; y: number; w: number; h: number },
  targetWidth?: number,
  targetHeight?: number,
): HTMLCanvasElement {
  const sx = Math.max(0, Math.round(cropRectNorm.x * sourceCanvas.width));
  const sy = Math.max(0, Math.round(cropRectNorm.y * sourceCanvas.height));
  const sw = Math.max(
    1,
    Math.min(sourceCanvas.width - sx, Math.round(cropRectNorm.w * sourceCanvas.width)),
  );
  const sh = Math.max(
    1,
    Math.min(sourceCanvas.height - sy, Math.round(cropRectNorm.h * sourceCanvas.height)),
  );

  const dw = targetWidth && targetWidth > 0 ? Math.round(targetWidth) : sw;
  const dh = targetHeight && targetHeight > 0 ? Math.round(targetHeight) : sh;

  const out = document.createElement('canvas');
  out.width = dw;
  out.height = dh;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, dw, dh);
  return out;
}

/**
 * Corner-sampled color-distance chroma matting for uniform/studio photo backgrounds.
 */
export function removeUniformBackground(
  sourceCanvas: HTMLCanvasElement,
  opts: { tolerance: number; feather: number; replacementColor: string | null },
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(sourceCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Sample corners to estimate dominant backdrop color
  const sampleCoords = [
    [2, 2],
    [w - 3, 2],
    [2, h - 3],
    [w - 3, h - 3],
    [Math.floor(w / 2), 2],
  ];
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  for (const [sx, sy] of sampleCoords) {
    const idx = (Math.max(0, sy) * w + Math.max(0, sx)) * 4;
    rSum += d[idx];
    gSum += d[idx + 1];
    bSum += d[idx + 2];
  }
  const bgR = rSum / sampleCoords.length;
  const bgG = gSum / sampleCoords.length;
  const bgB = bSum / sampleCoords.length;

  const tol = Math.max(10, Math.min(180, opts.tolerance));
  const soft = Math.max(4, opts.feather);

  for (let i = 0; i < d.length; i += 4) {
    const dist = Math.hypot(d[i] - bgR, d[i + 1] - bgG, d[i + 2] - bgB);
    if (dist <= tol) {
      d[i + 3] = 0;
    } else if (dist < tol + soft) {
      const alpha = Math.round(((dist - tol) / soft) * 255);
      d[i + 3] = Math.min(d[i + 3], alpha);
    }
  }
  ctx.putImageData(imgData, 0, 0);

  if (opts.replacementColor) {
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = w;
    bgCanvas.height = h;
    const bgCtx = bgCanvas.getContext('2d')!;
    bgCtx.fillStyle = opts.replacementColor;
    bgCtx.fillRect(0, 0, w, h);
    bgCtx.drawImage(out, 0, 0);
    return bgCanvas;
  }

  return out;
}

/**
 * Strips paper texture/background from signature photos, leaving crisp dark ink.
 */
export function cleanSignatureCanvas(
  sourceCanvas: HTMLCanvasElement,
  opts: { sensitivity: number; transparent: boolean; targetSize?: { w: number; h: number } },
): HTMLCanvasElement {
  const work = opts.targetSize
    ? cropAndResizeCanvas(
        sourceCanvas,
        { x: 0, y: 0, w: 1, h: 1 },
        opts.targetSize.w,
        opts.targetSize.h,
      )
    : (() => {
        const c = document.createElement('canvas');
        c.width = sourceCanvas.width;
        c.height = sourceCanvas.height;
        c.getContext('2d')!.drawImage(sourceCanvas, 0, 0);
        return c;
      })();

  const ctx = work.getContext('2d')!;
  const imgData = ctx.getImageData(0, 0, work.width, work.height);
  const d = imgData.data;

  // Higher sensitivity -> retains lighter ink strokes
  const cutoff = 120 + opts.sensitivity * 1.1;

  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (lum > cutoff) {
      if (opts.transparent) {
        d[i + 3] = 0;
      } else {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = 255;
      }
    } else {
      // Darken ink cleanly
      const darkness = Math.max(0, Math.min(255, Math.round((lum / cutoff) * 75)));
      d[i] = darkness;
      d[i + 1] = darkness;
      d[i + 2] = Math.min(255, darkness + 20);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return work;
}

export async function compressCanvasToTargetKb(
  canvas: HTMLCanvasElement,
  mime: 'image/jpeg' | 'image/webp',
  targetKb: number,
  initialQuality = 0.92,
): Promise<{ blob: Blob; quality: number }> {
  let blob = await canvasToBlob(canvas, mime, initialQuality);
  if (blob.size <= targetKb * 1024) {
    return { blob, quality: initialQuality };
  }

  let low = 0.15;
  let high = initialQuality;
  let bestBlob = blob;
  let bestQuality = initialQuality;

  for (let step = 0; step < 7; step += 1) {
    const mid = (low + high) / 2;
    const candidate = await canvasToBlob(canvas, mime, mid);
    if (candidate.size <= targetKb * 1024) {
      bestBlob = candidate;
      bestQuality = mid;
      low = mid;
    } else {
      high = mid;
      if (candidate.size < bestBlob.size) {
        bestBlob = candidate;
        bestQuality = mid;
      }
    }
  }
  return { blob: bestBlob, quality: bestQuality };
}

export function addWatermarkToCanvas(
  sourceCanvas: HTMLCanvasElement,
  opts: {
    text: string;
    opacity: number;
    fontSize: number;
    color: string;
    mode: 'center' | 'bottom-right' | 'tiled';
    angleDeg?: number;
  },
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(sourceCanvas, 0, 0);

  if (!opts.text.trim()) return out;

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opts.opacity));
  ctx.fillStyle = opts.color;
  ctx.font = `700 ${Math.max(12, opts.fontSize)}px "Hind Siliguri", "Plus Jakarta Sans", sans-serif`;

  if (opts.mode === 'bottom-right') {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(opts.text, out.width - 24, out.height - 24);
  } else if (opts.mode === 'center') {
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate(((opts.angleDeg ?? -30) * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.text, 0, 0);
  } else {
    const stepX = Math.max(180, opts.fontSize * 7);
    const stepY = Math.max(140, opts.fontSize * 5);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < out.height + stepY; y += stepY) {
      for (let x = 0; x < out.width + stepX; x += stepX) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(((opts.angleDeg ?? -30) * Math.PI) / 180);
        ctx.fillText(opts.text, 0, 0);
        ctx.restore();
      }
    }
  }
  ctx.restore();
  return out;
}

export function renderPassportSheet(
  photoCanvas: HTMLCanvasElement,
  count: 4 | 6 | 8,
): HTMLCanvasElement {
  // 150 DPI A4 sheet
  const sheet = document.createElement('canvas');
  sheet.width = 1240;
  sheet.height = 1754;
  const ctx = sheet.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheet.width, sheet.height);

  const cols = count === 4 ? 2 : count === 6 ? 3 : 4;
  const rows = Math.ceil(count / cols);
  const photoW = 240; // ~40mm at 150 DPI
  const photoH = Math.round(photoW * (photoCanvas.height / Math.max(1, photoCanvas.width)));
  const gap = 34;

  const totalW = cols * photoW + (cols - 1) * gap;
  const startX = Math.round((sheet.width - totalW) / 2);
  const startY = 120;

  let drawn = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (drawn >= count) break;
      const x = startX + c * (photoW + gap);
      const y = startY + r * (photoH + gap);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 1, y - 1, photoW + 2, photoH + 2);
      ctx.drawImage(photoCanvas, x, y, photoW, photoH);
      drawn += 1;
    }
  }

  return sheet;
}

export function renderPhotoCollage(
  canvases: HTMLCanvasElement[],
  opts: { layout: '2-col' | '3-col' | '2x2'; gap: number; bgColor: string },
): HTMLCanvasElement {
  const cols = opts.layout === '3-col' ? 3 : 2;
  const cellW = 540;
  const cellH = 420;
  const gap = opts.gap;
  const rows = Math.max(1, Math.ceil(canvases.length / cols));

  const out = document.createElement('canvas');
  out.width = cols * cellW + (cols + 1) * gap;
  out.height = rows * cellH + (rows + 1) * gap;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = opts.bgColor;
  ctx.fillRect(0, 0, out.width, out.height);

  canvases.forEach((c, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = gap + col * (cellW + gap);
    const y = gap + row * (cellH + gap);

    // Cover-fit draw inside cell
    const scale = Math.max(cellW / c.width, cellH / c.height);
    const dw = c.width * scale;
    const dh = c.height * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cellW, cellH);
    ctx.clip();
    ctx.drawImage(c, x + (cellW - dw) / 2, y + (cellH - dh) / 2, dw, dh);
    ctx.restore();
  });

  return out;
}

export function renderStyledTextCardCanvas(
  text: string,
  opts: {
    bgColor: string;
    textColor: string;
    fontSize: number;
    align: 'left' | 'center' | 'right';
    padding: number;
    width: number;
  },
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const fontFamily = '"Hind Siliguri", "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif';
  ctx.font = `500 ${opts.fontSize}px ${fontFamily}`;

  const maxW = opts.width - opts.padding * 2;
  const lines: string[] = [];
  for (const para of text.replace(/\r\n/g, '\n').split('\n')) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/(\s+)/);
    let line = '';
    for (const w of words) {
      if (ctx.measureText(line + w).width <= maxW) {
        line += w;
      } else {
        if (line.trim()) lines.push(line.trimEnd());
        line = w.trimStart();
      }
    }
    if (line) lines.push(line.trimEnd());
  }

  const lineH = Math.round(opts.fontSize * 1.6);
  const height = Math.max(320, opts.padding * 2 + Math.max(1, lines.length) * lineH);
  canvas.width = opts.width;
  canvas.height = height;

  const c2 = canvas.getContext('2d')!;
  c2.fillStyle = opts.bgColor;
  c2.fillRect(0, 0, canvas.width, canvas.height);

  c2.fillStyle = opts.textColor;
  c2.font = `500 ${opts.fontSize}px ${fontFamily}`;
  c2.textAlign = opts.align;
  const xPos =
    opts.align === 'center'
      ? canvas.width / 2
      : opts.align === 'right'
        ? canvas.width - opts.padding
        : opts.padding;

  let yPos = opts.padding + opts.fontSize;
  for (const ln of lines) {
    if (ln) c2.fillText(ln, xPos, yPos);
    yPos += lineH;
  }
  return canvas;
}
