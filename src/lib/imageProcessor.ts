import type {
  BoothTemplate,
  CapturedPhoto,
  CreationState,
  FilterPreset,
  ManualAdjustments,
  StickerId,
} from '../types';
import { getFilterById } from '../data/filters';
import { getTemplateById } from '../data/templates';
import { getCaptionFont } from '../types';
import { buildShareUrl, generateQrCanvas } from './sharing';

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Computes a high-speed CSS filter string combining the active preset (scaled by filterIntensity)
 * and manual sliders so live camera previews run smoothly at 60fps.
 */
export function buildCssFilterString(
  filter: FilterPreset,
  adjustments: ManualAdjustments
): string {
  const t = clamp(adjustments.filterIntensity, 0, 100) / 100;

  const baseBrightness = lerp(1, filter.brightness, t);
  const baseContrast = lerp(1, filter.contrast, t);
  const baseSaturate = lerp(1, filter.saturate, t);
  const baseSepia = lerp(0, filter.sepia, t);
  const baseGray = lerp(0, filter.grayscale, t);
  const baseHue = lerp(0, filter.hueRotate, t);
  const baseBlur = lerp(0, filter.blur, t);

  // Manual slider offsets
  const brightness = clamp(
    baseBrightness + adjustments.brightness / 100 + adjustments.exposure / 95 + adjustments.highlights / 220,
    0.25,
    2.4
  );
  const contrast = clamp(baseContrast + adjustments.contrast / 100 + adjustments.sharpen / 450, 0.3, 2.6);
  const saturate = clamp(baseSaturate + adjustments.saturation / 100, 0, 3);
  const sepia = clamp(baseSepia + Math.max(0, adjustments.warmth) / 280, 0, 1);
  const grayscale = clamp(baseGray, 0, 1);
  const hueRotate = baseHue + adjustments.hueRotate + adjustments.tint * 0.45;
  const blur = clamp(baseBlur + adjustments.blur * 0.35, 0, 12);

  return [
    `brightness(${brightness.toFixed(3)})`,
    `contrast(${contrast.toFixed(3)})`,
    `saturate(${saturate.toFixed(3)})`,
    sepia > 0.001 ? `sepia(${sepia.toFixed(3)})` : '',
    grayscale > 0.001 ? `grayscale(${grayscale.toFixed(3)})` : '',
    Math.abs(hueRotate) > 0.1 ? `hue-rotate(${hueRotate.toFixed(1)}deg)` : '',
    blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Generates an inline style overlay object so live camera preview approximates
 * Canvas-baked tint/fade/bloom/vignette/gradient/light-leak effects accurately.
 */
export function buildLiveOverlayStyle(
  filter: FilterPreset,
  adjustments: ManualAdjustments
): {
  tintBg: string | null;
  blendMode: string;
  vignetteStrength: number;
  fadeStrength: number;
  showVhs: boolean;
  grainOpacity: number;
  bloomOpacity: number;
} {
  const t = clamp(adjustments.filterIntensity, 0, 100) / 100;
  let tintBg: string | null = null;
  let blendMode = 'soft-light';

  if (filter.gradient) {
    const stops = filter.gradient.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(', ');
    if (filter.gradient.type === 'linear') {
      tintBg = `linear-gradient(${filter.gradient.angle ?? 135}deg, ${stops})`;
    } else {
      tintBg = `radial-gradient(circle, ${stops})`;
    }
    blendMode = filter.gradient.blendMode;
  } else if (filter.overlays && filter.overlays[0]) {
    tintBg = filter.overlays[0].color;
    blendMode = filter.overlays[0].blendMode;
  }

  const warmthTotal = (filter.warmth ?? 0) * t + adjustments.warmth;
  if (!tintBg && Math.abs(warmthTotal) > 6) {
    tintBg =
      warmthTotal > 0
        ? `rgba(255, 180, 110, ${(Math.min(warmthTotal, 60) / 220).toFixed(3)})`
        : `rgba(110, 165, 255, ${(Math.min(-warmthTotal, 60) / 220).toFixed(3)})`;
    blendMode = 'soft-light';
  }

  const vignetteStrength = clamp(((filter.vignette ?? 0) * t + adjustments.vignette) / 100, 0, 1);
  const fadeStrength = clamp(((filter.fade ?? 0) * t + adjustments.fade) / 100, 0, 1);
  const grainOpacity = clamp(((filter.grain ?? 0) * t + adjustments.grain) / 240, 0, 0.35);
  const bloomOpacity = clamp(((filter.bloom ?? 0) * t + adjustments.bloom) / 180, 0, 0.55);

  return {
    tintBg,
    blendMode,
    vignetteStrength,
    fadeStrength,
    showVhs: Boolean(filter.vhs && t > 0.25),
    grainOpacity,
    bloomOpacity,
  };
}

/**
 * Loads an image from a dataURL or URL into an HTMLImageElement.
 */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Draws an image with CSS `object-cover` math into a target rect on a Canvas.
 */
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource & { width: number; height: number },
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mirror = false
) {
  const iw = img.width || 1;
  const ih = img.height || 1;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;

  ctx.save();
  if (mirror) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}

/**
 * Renders a rounded rectangle path onto ctx.
 */
function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Applies the COMPLETE filter pipeline permanently to an offscreen Canvas:
 * 1. Base CSS filter pass (brightness, contrast, saturate, sepia, grayscale, hue-rotate, blur)
 * 2. Pixel-level warmth, tint, shadows lift, highlights, fade (matte), and mild clarity/sharpen
 * 3. Gradient & solid color blend overlays
 * 4. Soft bloom / dream glow pass
 * 5. Light leaks (warm, pink, cool, golden)
 * 6. VHS scanlines & subtle chromatic tint bands
 * 7. Vignette corner falloff
 * 8. Film grain noise
 */
export function renderFilteredPhotoCanvas(
  img: HTMLImageElement,
  width: number,
  height: number,
  filter: FilterPreset,
  adjustments: ManualAdjustments,
  mirror = false
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  const t = clamp(adjustments.filterIntensity, 0, 100) / 100;

  // 1. Base CSS filter pass
  ctx.save();
  ctx.filter = buildCssFilterString(filter, adjustments);
  drawCover(ctx, img, 0, 0, width, height, mirror);
  ctx.restore();

  // 2. Pixel-level tone shaping (warmth, tint, shadows, highlights, fade)
  const totalWarmth = (filter.warmth ?? 0) * t + adjustments.warmth * 1.2;
  const totalTint = (filter.tint ?? 0) * t + adjustments.tint * 1.2;
  const totalFade = clamp((filter.fade ?? 0) * t + adjustments.fade, 0, 100);
  const shadowLift = adjustments.shadows * 0.9;
  const highlightAdj = adjustments.highlights * 0.7;

  if (
    Math.abs(totalWarmth) > 2 ||
    Math.abs(totalTint) > 2 ||
    totalFade > 2 ||
    Math.abs(shadowLift) > 2 ||
    Math.abs(highlightAdj) > 2
  ) {
    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    const fadeAmt = (totalFade / 100) * 44; // lifted black point
    const rShift = totalWarmth * 0.45 + totalTint * 0.25;
    const gShift = -totalTint * 0.28 + totalWarmth * 0.08;
    const bShift = -totalWarmth * 0.48 + totalTint * 0.22;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      // Warmth & Tint
      r += rShift;
      g += gShift;
      b += bShift;

      // Shadows & Highlights curve
      if (shadowLift !== 0) {
        const sWeight = (1 - luma) * (1 - luma);
        const sDelta = shadowLift * sWeight * 0.9;
        r += sDelta;
        g += sDelta;
        b += sDelta;
      }
      if (highlightAdj !== 0) {
        const hWeight = luma * luma;
        const hDelta = highlightAdj * hWeight * 0.9;
        r += hDelta;
        g += hDelta;
        b += hDelta;
      }

      // Matte / Fade black lift
      if (fadeAmt > 0) {
        const factor = 1 - fadeAmt / 255;
        r = r * factor + fadeAmt;
        g = g * factor + fadeAmt * 0.96;
        b = b * factor + fadeAmt * 1.02;
      }

      d[i] = clamp(r, 0, 255);
      d[i + 1] = clamp(g, 0, 255);
      d[i + 2] = clamp(b, 0, 255);
    }
    ctx.putImageData(imgData, 0, 0);
  }

  // 2b. Mild unsharp/clarity pass when sharpen > 10
  const totalSharpen = clamp((filter.sharpen ?? 0) * t + adjustments.sharpen, 0, 100);
  if (totalSharpen > 12) {
    const blurCanvas = document.createElement('canvas');
    blurCanvas.width = width;
    blurCanvas.height = height;
    const bctx = blurCanvas.getContext('2d');
    if (bctx) {
      bctx.filter = 'blur(1.2px)';
      bctx.drawImage(canvas, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = (totalSharpen / 100) * 0.24;
      ctx.drawImage(canvas, 0, 0);
      ctx.restore();
    }
  }

  // 3. Filter overlays
  if (filter.overlays && t > 0.01) {
    for (const ov of filter.overlays) {
      ctx.save();
      ctx.globalCompositeOperation = ov.blendMode;
      ctx.globalAlpha = ov.opacity * t;
      ctx.fillStyle = ov.color;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  // 4. Filter gradient washes
  if (filter.gradient && t > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = filter.gradient.blendMode;
    ctx.globalAlpha = filter.gradient.opacity * t;
    let grad: CanvasGradient;
    if (filter.gradient.type === 'linear') {
      const rad = ((filter.gradient.angle ?? 135) * Math.PI) / 180;
      const cx = width / 2;
      const cy = height / 2;
      const len = Math.max(width, height) * 0.72;
      grad = ctx.createLinearGradient(
        cx - Math.cos(rad) * len,
        cy - Math.sin(rad) * len,
        cx + Math.cos(rad) * len,
        cy + Math.sin(rad) * len
      );
    } else {
      grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        width * 0.08,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
    }
    for (const stop of filter.gradient.stops) {
      grad.addColorStop(stop.offset, stop.color);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 5. Dreamy bloom / glow
  const totalBloom = clamp((filter.bloom ?? 0) * t + adjustments.bloom, 0, 100);
  if (totalBloom > 3) {
    const glow = document.createElement('canvas');
    glow.width = Math.max(64, Math.round(width / 2));
    glow.height = Math.max(64, Math.round(height / 2));
    const gctx = glow.getContext('2d');
    if (gctx) {
      gctx.filter = `blur(${Math.max(4, Math.round((totalBloom / 100) * 18))}px) brightness(1.12)`;
      gctx.drawImage(canvas, 0, 0, glow.width, glow.height);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = (totalBloom / 100) * 0.42;
      ctx.drawImage(glow, 0, 0, width, height);
      ctx.restore();
    }
  }

  // 6. Light leaks
  if (filter.lightLeak && t > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.42 * t;
    const leak = ctx.createRadialGradient(width * 0.08, height * 0.14, 0, width * 0.12, height * 0.18, width * 0.85);
    if (filter.lightLeak === 'warm') {
      leak.addColorStop(0, 'rgba(255, 168, 86, 0.85)');
      leak.addColorStop(0.5, 'rgba(255, 110, 72, 0.3)');
      leak.addColorStop(1, 'rgba(0,0,0,0)');
    } else if (filter.lightLeak === 'pink') {
      leak.addColorStop(0, 'rgba(255, 148, 200, 0.85)');
      leak.addColorStop(0.5, 'rgba(210, 130, 255, 0.28)');
      leak.addColorStop(1, 'rgba(0,0,0,0)');
    } else if (filter.lightLeak === 'golden') {
      leak.addColorStop(0, 'rgba(255, 224, 130, 0.9)');
      leak.addColorStop(0.55, 'rgba(255, 174, 92, 0.28)');
      leak.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      leak.addColorStop(0, 'rgba(130, 210, 255, 0.72)');
      leak.addColorStop(0.5, 'rgba(215, 148, 255, 0.28)');
      leak.addColorStop(1, 'rgba(0,0,0,0)');
    }
    ctx.fillStyle = leak;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 7. VHS effect (scanlines + subtle RGB edge strip)
  if (filter.vhs && t > 0.15) {
    ctx.save();
    ctx.globalAlpha = 0.14 * t;
    ctx.fillStyle = '#000000';
    for (let y = 0; y < height; y += 4) {
      ctx.fillRect(0, y, width, 1.5);
    }
    // subtle tracking bars
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.22 * t;
    ctx.fillStyle = 'rgba(255, 70, 140, 0.5)';
    ctx.fillRect(0, height * 0.78, width, 3);
    ctx.fillStyle = 'rgba(80, 235, 255, 0.45)';
    ctx.fillRect(0, height * 0.79, width, 2);
    ctx.restore();
  }

  // 8. Vignette
  const totalVignette = clamp((filter.vignette ?? 0) * t + adjustments.vignette, 0, 100);
  if (totalVignette > 2) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.28,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, `rgba(18, 12, 16, ${((totalVignette / 100) * 0.72).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 9. Film Grain
  const totalGrain = clamp((filter.grain ?? 0) * t + adjustments.grain, 0, 100);
  if (totalGrain > 2) {
    const grainCanvas = document.createElement('canvas');
    const gw = Math.max(120, Math.round(width / 2));
    const gh = Math.max(120, Math.round(height / 2));
    grainCanvas.width = gw;
    grainCanvas.height = gh;
    const nctx = grainCanvas.getContext('2d');
    if (nctx) {
      const noiseData = nctx.createImageData(gw, gh);
      const nd = noiseData.data;
      const strength = (totalGrain / 100) * 55;
      for (let i = 0; i < nd.length; i += 4) {
        const v = 128 + (Math.random() - 0.5) * 2 * strength;
        nd[i] = v;
        nd[i + 1] = v;
        nd[i + 2] = v;
        nd[i + 3] = 255;
      }
      nctx.putImageData(noiseData, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = clamp((totalGrain / 100) * 0.65, 0, 0.7);
      ctx.drawImage(grainCanvas, 0, 0, width, height);
      ctx.restore();
    }
  }

  return canvas;
}

/**
 * Draws crisp vector stickers on the composite canvas (cross-platform consistent).
 */
export function drawSticker(
  ctx: CanvasRenderingContext2D,
  sticker: StickerId,
  x: number,
  y: number,
  size: number,
  rotation = 0
) {
  if (sticker === 'none') return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rotation * Math.PI) / 180);

  switch (sticker) {
    case 'sparkle': {
      ctx.fillStyle = '#FFE08A';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = Math.max(1.5, size * 0.04);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? size * 0.55 : size * 0.16;
        const angle = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
        else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'heart': {
      const s = size * 0.45;
      ctx.fillStyle = '#F48FB1';
      ctx.strokeStyle = '#D45A80';
      ctx.lineWidth = Math.max(1.5, size * 0.045);
      ctx.beginPath();
      ctx.moveTo(0, s * 0.65);
      ctx.bezierCurveTo(-s * 1.15, -s * 0.1, -s * 0.85, -s * 1.05, 0, -s * 0.35);
      ctx.bezierCurveTo(s * 0.85, -s * 1.05, s * 1.15, -s * 0.1, 0, s * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'bow': {
      const s = size * 0.42;
      ctx.fillStyle = '#FAD7DE';
      ctx.strokeStyle = '#C95A75';
      ctx.lineWidth = Math.max(2, size * 0.045);
      // Left loop
      ctx.beginPath();
      ctx.ellipse(-s * 0.62, -s * 0.05, s * 0.55, s * 0.35, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Right loop
      ctx.beginPath();
      ctx.ellipse(s * 0.62, -s * 0.05, s * 0.55, s * 0.35, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tails
      ctx.beginPath();
      ctx.moveTo(-s * 0.18, s * 0.18);
      ctx.lineTo(-s * 0.45, s * 0.78);
      ctx.lineTo(-s * 0.12, s * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.18, s * 0.18);
      ctx.lineTo(s * 0.45, s * 0.78);
      ctx.lineTo(s * 0.12, s * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Knot
      ctx.fillStyle = '#E88FA1';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'star': {
      ctx.fillStyle = '#C9B8F5';
      ctx.strokeStyle = '#7F63D4';
      ctx.lineWidth = Math.max(1.5, size * 0.04);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? size * 0.5 : size * 0.22;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'cherry': {
      const s = size * 0.3;
      ctx.strokeStyle = '#4B7B58';
      ctx.lineWidth = Math.max(2, size * 0.045);
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.1);
      ctx.quadraticCurveTo(-s * 0.5, -s * 0.3, -s * 0.65, s * 0.3);
      ctx.moveTo(0, -s * 1.1);
      ctx.quadraticCurveTo(s * 0.5, -s * 0.3, s * 0.65, s * 0.3);
      ctx.stroke();
      ctx.fillStyle = '#DC4C64';
      ctx.beginPath();
      ctx.arc(-s * 0.65, s * 0.55, s * 0.52, 0, Math.PI * 2);
      ctx.arc(s * 0.65, s * 0.55, s * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.arc(-s * 0.8, s * 0.38, s * 0.14, 0, Math.PI * 2);
      ctx.arc(s * 0.5, s * 0.38, s * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'seoul-stamp': {
      const rw = size * 1.45;
      const rh = size * 0.68;
      ctx.fillStyle = '#2A2326';
      roundedRectPath(ctx, -rw / 2, -rh / 2, rw, rh, rh * 0.5);
      ctx.fill();
      ctx.fillStyle = '#FDFBF9';
      ctx.font = `700 ${Math.round(size * 0.23)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SEOUL · KR', 0, 1);
      break;
    }
    case 'love-tag': {
      const rw = size * 1.5;
      const rh = size * 0.64;
      ctx.fillStyle = '#FAD7DE';
      ctx.strokeStyle = '#C95A75';
      ctx.lineWidth = 2;
      roundedRectPath(ctx, -rw / 2, -rh / 2, rw, rh, rh * 0.35);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5B2E3B';
      ctx.font = `700 ${Math.round(size * 0.22)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TOGETHER ♥', 0, 1);
      break;
    }
    case 'cloud': {
      const s = size * 0.34;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#B8D4EE';
      ctx.lineWidth = Math.max(2, size * 0.04);
      ctx.beginPath();
      ctx.arc(-s * 0.55, s * 0.15, s * 0.45, Math.PI * 0.5, Math.PI * 1.5);
      ctx.arc(0, -s * 0.22, s * 0.52, Math.PI * 1.0, Math.PI * 1.9);
      ctx.arc(s * 0.6, s * 0.12, s * 0.42, Math.PI * 1.35, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    default:
      break;
  }

  ctx.restore();
}

/**
 * Draws decorative border patterns for frames (film sprocket holes, dots, pastel gradient, hearts, checker).
 */
function drawFrameBackground(
  ctx: CanvasRenderingContext2D,
  template: BoothTemplate,
  frameColor: string,
  w: number,
  h: number
) {
  if (template.borderPattern === 'pastel-gradient') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, frameColor);
    grad.addColorStop(0.5, '#FAD7DE');
    grad.addColorStop(1, '#FCE0CE');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = frameColor;
    ctx.fillRect(0, 0, w, h);
  }

  if (template.borderPattern === 'dots') {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    for (let y = 24; y < h; y += 38) {
      for (let x = 24; x < w; x += 38) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (template.borderPattern === 'grid-lines') {
    ctx.save();
    ctx.strokeStyle = 'rgba(42, 35, 38, 0.06)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x < w; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  } else if (template.borderPattern === 'checker') {
    ctx.save();
    const s = 22;
    ctx.fillStyle = 'rgba(42, 35, 38, 0.06)';
    for (let x = 0; x < w; x += s * 2) {
      ctx.fillRect(x, 0, s, s);
      ctx.fillRect(x + s, s, s, s);
      ctx.fillRect(x, h - s, s, s);
    }
    ctx.restore();
  } else if (template.borderPattern === 'film-holes') {
    ctx.save();
    ctx.fillStyle = 'rgba(250, 246, 241, 0.88)';
    const holeW = 20;
    const holeH = 28;
    const gap = 58;
    for (let y = 32; y < h - 32; y += gap) {
      roundedRectPath(ctx, 18, y, holeW, holeH, 4);
      ctx.fill();
      roundedRectPath(ctx, w - 18 - holeW, y, holeW, holeH, 4);
      ctx.fill();
    }
    ctx.restore();
  } else if (template.borderPattern === 'hearts') {
    ctx.save();
    ctx.fillStyle = 'rgba(212, 107, 130, 0.2)';
    const drawMiniHeart = (hx: number, hy: number, hs: number) => {
      ctx.beginPath();
      ctx.moveTo(hx, hy + hs * 0.55);
      ctx.bezierCurveTo(hx - hs, hy - hs * 0.1, hx - hs * 0.8, hy - hs * 0.9, hx, hy - hs * 0.25);
      ctx.bezierCurveTo(hx + hs * 0.8, hy - hs * 0.9, hx + hs, hy - hs * 0.1, hx, hy + hs * 0.55);
      ctx.fill();
    };
    drawMiniHeart(34, 34, 10);
    drawMiniHeart(w - 34, 34, 10);
    drawMiniHeart(34, h - 34, 10);
    drawMiniHeart(w - 34, h - 34, 10);
    ctx.restore();
  }
}

interface SlotDef {
  x: number;
  y: number;
  w: number;
  h: number;
  rotate?: number;
}

function getLayoutSpec(template: BoothTemplate): {
  width: number;
  height: number;
  slots: SlotDef[];
  footerY: number;
} {
  switch (template.layout) {
    case 'strip-4':
      return {
        width: 640,
        height: 1860,
        slots: [0, 1, 2, 3].map((i) => ({ x: 46, y: 46 + i * 408, w: 548, h: 382 })),
        footerY: 1712,
      };
    case 'film-reel-4':
      return {
        width: 660,
        height: 1880,
        slots: [0, 1, 2, 3].map((i) => ({ x: 64, y: 48 + i * 412, w: 532, h: 386 })),
        footerY: 1732,
      };
    case 'strip-3':
      return {
        width: 660,
        height: 1520,
        slots: [0, 1, 2].map((i) => ({ x: 48, y: 48 + i * 432, w: 564, h: 404 })),
        footerY: 1384,
      };
    case 'strip-2':
      return {
        width: 680,
        height: 1180,
        slots: [0, 1].map((i) => ({ x: 52, y: 58 + i * 476, w: 576, h: 448 })),
        footerY: 1052,
      };
    case 'grid-4':
    case 'remote-grid-4':
      return {
        width: 1120,
        height: 1260,
        slots: [
          { x: 52, y: 52, w: 496, h: 506 },
          { x: 572, y: 52, w: 496, h: 506 },
          { x: 52, y: 582, w: 496, h: 506 },
          { x: 572, y: 582, w: 496, h: 506 },
        ],
        footerY: 1142,
      };
    case 'remote-split-4':
      return {
        width: 1080,
        height: 1460,
        slots: [
          { x: 48, y: 52, w: 480, h: 600 },
          { x: 552, y: 52, w: 480, h: 600 },
          { x: 48, y: 676, w: 480, h: 600 },
          { x: 552, y: 676, w: 480, h: 600 },
        ],
        footerY: 1336,
      };
    case 'remote-duo-2':
      return {
        width: 1320,
        height: 860,
        slots: [
          { x: 52, y: 56, w: 596, h: 644 },
          { x: 672, y: 56, w: 596, h: 644 },
        ],
        footerY: 750,
      };
    case 'single-polaroid':
      return {
        width: 920,
        height: 1160,
        slots: [{ x: 56, y: 56, w: 808, h: 890 }],
        footerY: 1004,
      };
    case 'polaroid-duo':
      return {
        width: 1320,
        height: 880,
        slots: [
          { x: 96, y: 82, w: 520, h: 596, rotate: -3.2 },
          { x: 704, y: 82, w: 520, h: 596, rotate: 3.2 },
        ],
        footerY: 758,
      };
    case 'single-editorial':
      return {
        width: 920,
        height: 1220,
        slots: [{ x: 40, y: 40, w: 840, h: 1020 }],
        footerY: 1106,
      };
    default:
      return {
        width: 640,
        height: 1860,
        slots: [0, 1, 2, 3].map((i) => ({ x: 46, y: 46 + i * 408, w: 548, h: 382 })),
        footerY: 1712,
      };
  }
}

/**
 * Word-wraps text cleanly to fit within maxWidth on a Canvas 2D context.
 */
function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

/**
 * Draws text with optional custom letter-spacing across all browsers.
 */
function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  align: 'left' | 'center' | 'right',
  letterSpacing: number
) {
  if (!letterSpacing || Math.abs(letterSpacing) < 0.2) {
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    return;
  }
  const chars = Array.from(text);
  const totalW =
    chars.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0) +
    letterSpacing * Math.max(0, chars.length - 1);

  let cursor = x;
  if (align === 'center') cursor = x - totalW / 2;
  else if (align === 'right') cursor = x - totalW;

  ctx.textAlign = 'left';
  for (const ch of chars) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + letterSpacing;
  }
}

/**
 * Composes all captured photos into the selected template frame with:
 * - Permanent Canvas-rendered filter & manual adjustments
 * - Decorative frame patterns & colors
 * - Owner badges for remote booth photos
 * - Dedicated dynamic bottom memory area (NEVER overlaps photos!):
 *     • Thin editorial divider line
 *     • Optional customizable Memory Caption (font, size, color, align, spacing)
 *     • Optional editable Date stamp (font, size)
 *     • Optional REAL scannable QR code (with quiet zone & label) — ONLY for Unlisted links
 * - Vector stickers & SNAPTOGETHER mark
 */
export async function renderCompositeCreation(
  photos: CapturedPhoto[],
  state: CreationState,
  options?: { maxScale?: number; forExport?: boolean }
): Promise<HTMLCanvasElement> {
  const template = getTemplateById(state.templateId);
  const filter = getFilterById(state.filterId);
  const spec = getLayoutSpec(template);
  const scale = options?.maxScale ?? 1;

  // Determine which bottom elements are active
  const memCaption = state.memoryCaption;
  const captionText =
    memCaption && memCaption.enabled
      ? memCaption.text.trim()
      : !memCaption
      ? (state.caption || '').trim()
      : '';
  const hasCaption = Boolean(captionText);

  const dateCfg = state.dateConfig;
  const dateText =
    dateCfg && dateCfg.enabled
      ? dateCfg.text.trim()
      : !dateCfg && state.showDate
      ? (() => {
          const d = new Date();
          return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(
            2,
            '0'
          )}.${d.getFullYear()}`;
        })()
      : '';
  const hasDate = Boolean(dateText);

  const isUnlisted = state.shareSettings?.visibility === 'unlisted';
  const qrCfg = state.qrConfig;
  const shouldDrawQr = Boolean(
    isUnlisted &&
      state.shareSettings?.shareId &&
      qrCfg?.enabled &&
      (options?.forExport ? qrCfg.includeInExport : true)
  );

  const padX = spec.width > 950 ? 64 : 46;
  const innerWidth = spec.width - padX * 2;

  // Pre-measure caption wrapped lines using a tiny helper canvas
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  const captionFontDef = getCaptionFont(memCaption?.font ?? 'fraunces');
  const captionFontSize = memCaption?.fontSize ?? (spec.width > 950 ? 34 : 28);
  const captionLineHeight = Math.round(captionFontSize * 1.32);
  let captionLines: string[] = [];
  if (hasCaption && mctx) {
    mctx.font = `${captionFontDef.weight} ${captionFontSize}px ${captionFontDef.canvasFamily}`;
    captionLines = wrapCanvasText(mctx, captionText, innerWidth);
  }

  const dateFontDef = getCaptionFont(dateCfg?.font ?? 'mono');
  const dateFontSize = dateCfg?.fontSize ?? (spec.width > 950 ? 18 : 16);

  // Dynamically calculate balanced footer height based on enabled elements
  const hasAnyFooterElement = hasCaption || hasDate || shouldDrawQr;
  const dividerTopY = spec.footerY - 34;
  const qrSize = shouldDrawQr ? Math.max(88, Math.min(200, qrCfg.size)) : 0;
  const qrCardPad = 12;
  const qrLabelHeight = shouldDrawQr && qrCfg.showLabel && qrCfg.labelText.trim() ? 28 : 0;

  let footerContentH = 26; // base breathing room
  if (hasAnyFooterElement) {
    footerContentH += 22; // divider + top gap
  }
  if (hasCaption) {
    footerContentH += captionLines.length * captionLineHeight + 14;
  }
  if (hasDate) {
    footerContentH += dateFontSize + 24;
  }
  if (shouldDrawQr) {
    footerContentH += qrSize + qrCardPad * 2 + qrLabelHeight + 28;
  }
  if (state.showBrand) {
    footerContentH += 44;
  } else {
    footerContentH += 22;
  }

  const totalHeight = Math.max(spec.height, dividerTopY + footerContentH);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(spec.width * scale);
  canvas.height = Math.round(totalHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.scale(scale, scale);

  // Background + Pattern spanning full dynamic height
  drawFrameBackground(
    ctx,
    template,
    state.frameColor || template.defaultFrameColor,
    spec.width,
    totalHeight
  );

  // Preload photos
  const loadedImgs = await Promise.all(
    spec.slots.map(async (_, idx) => {
      const photo = photos[idx % Math.max(photos.length, 1)];
      if (!photo) return null;
      try {
        return { img: await loadImage(photo.originalDataUrl), photo };
      } catch {
        return null;
      }
    })
  );

  // Render each photo slot (ALWAYS cleanly above dividerTopY!)
  for (let i = 0; i < spec.slots.length; i++) {
    const slot = spec.slots[i];
    const item = loadedImgs[i];

    ctx.save();
    if (slot.rotate) {
      const cx = slot.x + slot.w / 2;
      const cy = slot.y + slot.h / 2;
      ctx.translate(cx, cy);
      ctx.rotate((slot.rotate * Math.PI) / 180);
      ctx.translate(-cx, -cy);

      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(42, 35, 38, 0.14)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 12;
      roundedRectPath(ctx, slot.x - 16, slot.y - 16, slot.w + 32, slot.h + 76, 6);
      ctx.fill();
      ctx.restore();
    }

    roundedRectPath(ctx, slot.x, slot.y, slot.w, slot.h, state.cornerRadius);
    ctx.clip();

    if (item) {
      const filteredCanvas = renderFilteredPhotoCanvas(
        item.img,
        Math.round(slot.w),
        Math.round(slot.h),
        filter,
        state.adjustments,
        false
      );
      ctx.drawImage(filteredCanvas, slot.x, slot.y, slot.w, slot.h);

      if (item.photo.owner !== 'solo' && item.photo.ownerName && template.mode === 'remote') {
        ctx.save();
        const label = item.photo.ownerName.toUpperCase();
        ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(label).width;
        const pw = tw + 24;
        const ph = 30;
        const px = slot.x + 16;
        const py = slot.y + slot.h - ph - 16;
        ctx.fillStyle = 'rgba(30, 25, 27, 0.56)';
        roundedRectPath(ctx, px, py, pw, ph, 15);
        ctx.fill();
        ctx.fillStyle = '#FDFBF9';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, px + pw / 2, py + ph / 2 + 1);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = 'rgba(42, 35, 38, 0.08)';
      ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
    }

    ctx.restore();

    ctx.save();
    if (slot.rotate) {
      const cx = slot.x + slot.w / 2;
      const cy = slot.y + slot.h / 2;
      ctx.translate(cx, cy);
      ctx.rotate((slot.rotate * Math.PI) / 180);
      ctx.translate(-cx, -cy);
    }
    roundedRectPath(ctx, slot.x, slot.y, slot.w, slot.h, state.cornerRadius);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Dedicated Korean Photobooth Bottom Area (Caption, Date, QR Code, Studio Mark)
  const baseTextColor = state.textColor || template.textColor;
  const cx = spec.width / 2;
  let cursorY = dividerTopY + 14;

  // Delicate divider rule
  if (hasAnyFooterElement) {
    ctx.save();
    ctx.strokeStyle = baseTextColor;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, cursorY);
    ctx.lineTo(spec.width - padX, cursorY);
    ctx.stroke();
    ctx.restore();
    cursorY += 32;
  }

  // Custom Memory Caption
  if (hasCaption) {
    const align = memCaption?.align ?? 'center';
    const anchorX = align === 'left' ? padX : align === 'right' ? spec.width - padX : cx;
    const spacing = memCaption?.letterSpacing ?? 0;

    ctx.save();
    ctx.fillStyle = memCaption?.color || baseTextColor;
    ctx.font = `${captionFontDef.weight} ${captionFontSize}px ${captionFontDef.canvasFamily}`;
    ctx.textBaseline = 'top';

    for (const line of captionLines) {
      drawSpacedText(ctx, line, anchorX, cursorY, align, spacing);
      cursorY += captionLineHeight;
    }
    ctx.restore();
    cursorY += 12;
  }

  // Optional Date
  if (hasDate) {
    const align = memCaption?.align ?? 'center';
    const anchorX = align === 'left' ? padX : align === 'right' ? spec.width - padX : cx;
    ctx.save();
    ctx.fillStyle = baseTextColor;
    ctx.globalAlpha = 0.72;
    ctx.font = `${dateFontDef.weight} ${dateFontSize}px ${dateFontDef.canvasFamily}`;
    ctx.textBaseline = 'top';
    drawSpacedText(ctx, dateText, anchorX, cursorY, align, 1.5);
    ctx.restore();
    cursorY += dateFontSize + 24;
  }

  // Optional REAL Scannable QR Code (ONLY for Unlisted shared links!)
  if (shouldDrawQr) {
    try {
      const shareUrl = buildShareUrl(state.shareSettings.shareId);
      const qrCanvas = await generateQrCanvas(shareUrl, Math.max(256, Math.round(qrSize * 2)));
      const cardW = qrSize + qrCardPad * 2;
      const cardH = qrSize + qrCardPad * 2;
      const qrPos = qrCfg.position ?? 'center';
      let cardX = cx - cardW / 2;
      if (qrPos === 'left') cardX = padX;
      else if (qrPos === 'right') cardX = spec.width - padX - cardW;

      cursorY += 4;

      // Crisp high-contrast white quiet-zone card so phone cameras scan reliably
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(30, 25, 27, 0.1)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      roundedRectPath(ctx, cardX, cursorY, cardW, cardH, 14);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(30, 25, 27, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrCanvas, cardX + qrCardPad, cursorY + qrCardPad, qrSize, qrSize);
      ctx.restore();

      cursorY += cardH + 12;

      if (qrCfg.showLabel && qrCfg.labelText.trim()) {
        ctx.save();
        ctx.fillStyle = baseTextColor;
        ctx.globalAlpha = 0.68;
        ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
        ctx.textBaseline = 'top';
        drawSpacedText(
          ctx,
          qrCfg.labelText.trim().toUpperCase(),
          cardX + cardW / 2,
          cursorY,
          'center',
          1.4
        );
        ctx.restore();
        cursorY += qrLabelHeight;
      }
    } catch (err) {
      console.warn('QR code generation failed:', err);
    }
  }

  // Brand footer watermark
  if (state.showBrand) {
    ctx.save();
    ctx.fillStyle = baseTextColor;
    ctx.globalAlpha = 0.48;
    ctx.font = `700 ${spec.width > 950 ? 13 : 12}px "Plus Jakarta Sans", sans-serif`;
    ctx.textBaseline = 'bottom';
    drawSpacedText(ctx, 'SNAPTOGETHER', cx, totalHeight - 22, 'center', 3);
    ctx.restore();
  }

  // Render placed stickers
  for (const s of state.stickers) {
    drawSticker(
      ctx,
      s.sticker,
      s.x * spec.width,
      s.y * totalHeight,
      Math.max(46, spec.width * 0.095) * s.scale,
      s.rotation
    );
  }

  return canvas;
}

/**
 * Triggers a clean download of a canvas as PNG or JPEG.
 */
export function downloadCanvasImage(
  canvas: HTMLCanvasElement,
  filename: string,
  format: 'png' | 'jpeg' = 'png'
) {
  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const url = canvas.toDataURL(mime, format === 'jpeg' ? 0.94 : undefined);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.${format === 'jpeg' ? 'jpg' : 'png'}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
