import type { Rect } from "../cv/types";

export const uid = (p = "id") => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const ACCEPTED_EXT = /\.(jpe?g|png|webp)$/i;
export const ACCEPT_ATTR = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";

/** Android galleries sometimes hand over files with an empty MIME type, so also check the extension. */
export function isSupportedImage(f: File): boolean {
  if (/^image\/(jpeg|jpg|png|webp)$/i.test(f.type)) return true;
  if (!f.type || f.type === "application/octet-stream") return ACCEPTED_EXT.test(f.name);
  return false;
}

export async function decodeBitmap(blob: Blob): Promise<ImageBitmap> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(blob);
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("Could not decode image"));
      i.src = url;
    });
    return await createImageBitmap(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function imageSize(blob: Blob): Promise<{ width: number; height: number }> {
  const bmp = await decodeBitmap(blob);
  const r = { width: bmp.width, height: bmp.height };
  bmp.close();
  return r;
}

export const clampRect = (r: Rect, W: number, H: number, minSize = 8): Rect => {
  const x0 = Math.max(0, Math.min(W - minSize, Math.round(r.x)));
  const y0 = Math.max(0, Math.min(H - minSize, Math.round(r.y)));
  const x1 = Math.max(x0 + minSize, Math.min(W, Math.round(r.x + r.w)));
  const y1 = Math.max(y0 + minSize, Math.min(H, Math.round(r.y + r.h)));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

/** Grow a rectangle by `pct` percent of its own size on every side. */
export const padRect = (r: Rect, pct: number, W: number, H: number): Rect => {
  const px = (r.w * pct) / 100;
  const py = (r.h * pct) / 100;
  return clampRect({ x: r.x - px, y: r.y - py, w: r.w + 2 * px, h: r.h + 2 * py }, W, H);
};

export interface CropOut {
  blob: Blob;
  hash: string;
  w: number;
  h: number;
}

/** Crops at native resolution (no resampling) and encodes lossless PNG. */
export async function cropBitmap(bmp: ImageBitmap, rect: Rect): Promise<CropOut> {
  const r = clampRect(rect, bmp.width, bmp.height, 2);
  const canvas = document.createElement("canvas");
  canvas.width = r.w;
  canvas.height = r.h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  const hash = dHash(canvas);
  const blob = await new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("PNG encode failed"))), "image/png"),
  );
  canvas.width = canvas.height = 0;
  return { blob, hash, w: r.w, h: r.h };
}

/** Auto-cropped cards all share this proportion (height / width) so every skin looks identical. */
export const CARD_OUT_W = 400;
export const CARD_OUT_H = 648;
export const CARD_RATIO = CARD_OUT_H / CARD_OUT_W;

/**
 * Crops one card from the screenshot WITHOUT changing its pixel density: the output keeps the
 * screenshot's own resolution (no shrink to a fixed 400x648, no up-scaling), as lossless PNG.
 * Only the card proportion is normalised - a few percent off is stretched by that few percent,
 * more than that is trimmed - and the single final down-scale happens when the showcase is exported.
 * Pass outW/outH only if a specific size is really needed.
 */
export async function cropBitmapFixed(bmp: ImageBitmap, rect: Rect, outW?: number, outH?: number): Promise<CropOut> {
  let r = clampRect(rect, bmp.width, bmp.height, 2);
  const target = CARD_RATIO, ratio = r.h / r.w;
  if (ratio > target * 1.06) { const nh = Math.round(r.w * target); r = { ...r, y: r.y + (r.h - nh), h: nh }; }
  else if (ratio < target / 1.06) { const nw = Math.round(r.h / target); r = { ...r, x: r.x + Math.round((r.w - nw) / 2), w: nw }; }
  // native resolution: width stays as cropped, height follows the card ratio (<= 6% stretch)
  const w = outW ?? r.w;
  const h = outH ?? Math.max(1, Math.round(r.w * target));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, w, h);
  const hash = dHash(canvas);
  const blob = await new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("PNG encode failed"))), "image/png"),
  );
  canvas.width = canvas.height = 0;
  return { blob, hash, w, h };
}

/** 64-bit difference hash (9x8 luminance gradient) returned as a 64 char bit string. */
export function dHash(src: CanvasImageSource): string {
  const c = document.createElement("canvas");
  c.width = 9;
  c.height = 8;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, 9, 8);
  const d = ctx.getImageData(0, 0, 9, 8).data;
  const lum = (x: number, y: number) => {
    const i = (y * 9 + x) * 4;
    return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  };
  let bits = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += lum(x, y) > lum(x + 1, y) ? "1" : "0";
  return bits;
}

export function hamming(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return 64;
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
}

export const DUP_DISTANCE = 5;

export const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
export const idle = () => new Promise<void>((r) => setTimeout(r, 0));

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function fmtBytes(n: number): string {
  if (n > 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}
