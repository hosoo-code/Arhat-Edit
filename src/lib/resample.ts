/**
 * High-quality down-scaling for canvas.
 *
 * A single drawImage() from a big picture to a small cell skips most source pixels and looks
 * soft / jagged. Halving step by step (each step averages 2x2 pixels) keeps the detail, so the
 * final draw is at most a 2x reduction. Results are cached per image + size, so redrawing the
 * live preview stays fast.
 */
type Src = CanvasImageSource;

const cache = new WeakMap<object, Map<string, HTMLCanvasElement>>();

const dims = (el: Src): { w: number; h: number } => {
  const a = el as unknown as { naturalWidth?: number; naturalHeight?: number; videoWidth?: number; videoHeight?: number; width: number; height: number };
  return { w: a.naturalWidth || a.videoWidth || a.width, h: a.naturalHeight || a.videoHeight || a.height };
};

/** Returns a source that is at most ~2x larger than `targetW` x `targetH` device pixels (or the original if already close). */
export function prepareSource(el: Src, targetW: number, targetH: number): Src {
  const { w: sw, h: sh } = dims(el);
  const tw = Math.max(1, Math.round(targetW));
  const th = Math.max(1, Math.round(targetH));
  if (!sw || !sh || sw <= tw * 2 || sh <= th * 2) return el; // upscaling or small reduction: draw directly

  const key = `${tw}x${th}`;
  let perImage = cache.get(el as object);
  if (!perImage) cache.set(el as object, (perImage = new Map()));
  const hit = perImage.get(key);
  if (hit) return hit;

  let cur: Src = el;
  let cw = sw, ch = sh;
  let out: HTMLCanvasElement | null = null;
  while (cw > tw * 2 || ch > th * 2) {
    const nw = Math.max(tw, Math.round(cw / 2));
    const nh = Math.max(th, Math.round(ch / 2));
    const c = document.createElement("canvas");
    c.width = nw;
    c.height = nh;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(cur, 0, 0, nw, nh);
    out = c;
    cur = c;
    cw = nw;
    ch = nh;
  }
  if (out) {
    // keep the cache small: at most 4 sizes per image
    if (perImage.size >= 4) perImage.delete(perImage.keys().next().value as string);
    perImage.set(key, out);
  }
  return out ?? el;
}
