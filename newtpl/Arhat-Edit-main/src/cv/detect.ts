import type { Box, DetectOptions, DetectResult, Img, Rect } from "./types";

/**
 * Collection screenshot -> individual skin cards.
 *
 * Idea: cards are "busy" (lots of edges), the gaps between them are flat.
 *  1. edge map  2. rows without edges split the picture into row bands
 *  3. columns without edges split each band into cells  4. keep cells that look like
 *  the most common card size (drops headers, nav bars, half-cut cards).
 * Three parameter sets are tried and the one that finds the most consistent cards wins.
 */

interface Params {
  name: string;
  /** gradient above this counts as an edge pixel */
  t: number;
  /** a row/column is a gap when its edge fraction is <= f */
  f: number;
  /** multiplier for the minimum gap width */
  gap: number;
}

const SETS: Record<string, Params> = {
  balanced: { name: "balanced", t: 18, f: 0.015, gap: 1 },
  tolerant: { name: "tolerant (noisy background)", t: 30, f: 0.04, gap: 1.4 },
  strict: { name: "strict (thin gaps)", t: 12, f: 0.006, gap: 0.8 },
};

const ORDER: Record<number, string[]> = {
  0: ["strict", "balanced", "tolerant"],
  1: ["balanced", "tolerant", "strict"],
  2: ["tolerant", "balanced", "strict"],
};

const MAX_W = 1600;
const SIZE_TOL = 0.18;

// Separate profiles for the two in-game screenshot layouts.
// Android commonly has denser/stronger separators; iOS commonly has thinner
// separators and slightly different safe-area/header proportions.
const PLATFORM_SETS: Record<"android" | "ios", Record<string, Params>> = {
  android: {
    balanced: { name: "Android · balanced grid", t: 20, f: 0.018, gap: 1.15 },
    tolerant: { name: "Android · dense grid", t: 28, f: 0.032, gap: 1.5 },
    strict: { name: "Android · thin separators", t: 12, f: 0.008, gap: 0.85 },
  },
  ios: {
    balanced: { name: "iOS · balanced grid", t: 20, f: 0.014, gap: 0.9 },
    tolerant: { name: "iOS · soft separators", t: 28, f: 0.028, gap: 1.25 },
    strict: { name: "iOS · thin separators", t: 9, f: 0.006, gap: 0.65 },
  },
};

function edgeMap(img: Img): Uint8Array {
  const { data, width: W, height: H } = img;
  const g = new Uint8Array(W * H);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  const e = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const v = Math.abs(g[i + 1] - g[i - 1]) + Math.abs(g[i + W] - g[i - W]);
      e[i] = v > 255 ? 255 : v;
    }
  }
  return e;
}

/** content segments separated by gaps of at least `minGap` empty entries */
function segments(prof: Float32Array, from: number, to: number, f: number, minGap: number, minLen: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let start = -1;
  let last = -1;
  for (let i = from; i < to; i++) {
    if (prof[i] > f) {
      if (start < 0) start = i;
      last = i;
    } else if (start >= 0 && i - last >= minGap) {
      out.push([start, last + 1]);
      start = -1;
    }
  }
  if (start >= 0) out.push([start, last + 1]);
  return out.filter((s) => s[1] - s[0] >= minLen);
}

interface Cell { x: number; y: number; w: number; h: number; density: number }

function findCells(edges: Uint8Array, W: number, H: number, p: Params): Cell[] {
  const rowGap = Math.max(2, Math.round(H * 0.0025 * p.gap));
  const colGap = Math.max(2, Math.round(W * 0.004 * p.gap));
  const minH = Math.max(20, Math.round(H * 0.03));
  const minW = Math.max(20, Math.round(W * 0.04));

  const rowProf = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    let n = 0;
    for (let x = 0, i = y * W; x < W; x++, i++) if (edges[i] > p.t) n++;
    rowProf[y] = n / W;
  }
  const cells: Cell[] = [];
  for (const [y0, y1] of segments(rowProf, 0, H, p.f, rowGap, minH)) {
    const bandH = y1 - y0;
    const colProf = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let n = 0;
      for (let y = y0; y < y1; y++) if (edges[y * W + x] > p.t) n++;
      colProf[x] = n / bandH;
    }
    for (const [x0, x1] of segments(colProf, 0, W, p.f, colGap, minW)) {
      // tighten vertically inside this cell (cards in a row may differ slightly in height)
      const cw = x1 - x0;
      let top = y0;
      let bottom = y1;
      const rp = new Float32Array(H);
      for (let y = y0; y < y1; y++) {
        let n = 0;
        for (let x = x0; x < x1; x++) if (edges[y * W + x] > p.t) n++;
        rp[y] = n / cw;
      }
      while (top < bottom && rp[top] <= p.f) top++;
      while (bottom > top && rp[bottom - 1] <= p.f) bottom--;
      if (bottom - top < minH) continue;
      let busy = 0;
      for (let y = top; y < bottom; y++) for (let x = x0; x < x1; x++) if (edges[y * W + x] > p.t) busy++;
      cells.push({ x: x0, y: top, w: cw, h: bottom - top, density: busy / (cw * (bottom - top)) });
    }
  }
  return cells;
}

const near = (a: number, b: number) => Math.abs(a - b) <= SIZE_TOL * Math.max(a, b);
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

/** Skin cards are portrait: height / width of a detected cell (ribbon + glow included) is about 1.5-1.8. */
const ASPECT_MIN = 1.3;
const ASPECT_MAX = 2.0;
const aspectOk = (c: { w: number; h: number }) => c.h / c.w >= ASPECT_MIN && c.h / c.w <= ASPECT_MAX;

/**
 * Fallback for screenshots where dotted/texture backgrounds prevent ordinary
 * whitespace segmentation. It detects long, continuous vertical card borders
 * inside each horizontal content band, then pairs similarly-sized intervals.
 */
function findCardsByBorders(edges: Uint8Array, W: number, H: number, p: Params, platform: "android" | "ios"): Box[] {
  const rowProf = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    let n = 0;
    for (let x = 0, i = y * W; x < W; x++, i++) if (edges[i] > p.t) n++;
    rowProf[y] = n / W;
  }

  const bands = segments(rowProf, 0, H, Math.max(0.004, p.f * 0.55), Math.max(2, Math.round(H * 0.002)), Math.max(24, Math.round(H * 0.06)));
  const found: Box[] = [];

  for (const [y0, y1] of bands) {
    const bandH = y1 - y0;
    if (bandH < H * 0.08) continue;
    const profile = new Float32Array(W);
    for (let x = 1; x < W - 1; x++) {
      let count = 0;
      for (let y = y0; y < y1; y++) {
        if (edges[y * W + x] > Math.max(35, p.t + 12)) count++;
      }
      profile[x] = count / bandH;
    }

    // Smooth the border response so a 2-5px frame becomes one boundary.
    const smooth = new Float32Array(W);
    for (let x = 1; x < W - 1; x++) smooth[x] = (profile[x - 1] + profile[x] + profile[x + 1]) / 3;
    const lines = segments(smooth, 1, W - 1, 0.55, 2, 1)
      .map(([a, b]) => Math.round((a + b) / 2));
    if (lines.length < 3) continue;

    const intervals: Array<[number, number]> = [];
    for (let i = 0; i < lines.length - 1; i++) {
      const x0 = lines[i], x1 = lines[i + 1];
      const w = x1 - x0;
      const ratio = bandH / w;
      if (w >= W * 0.035 && ratio >= (platform === "ios" ? 1.2 : 1.25) && ratio <= 2.25) intervals.push([x0, x1]);
    }
    if (!intervals.length) continue;
    const widths = intervals.map(([a, b]) => b - a).sort((a, b) => a - b);
    const medianW = widths[Math.floor(widths.length / 2)];
    for (const [x0, x1] of intervals) {
      const w = x1 - x0;
      if (Math.abs(w - medianW) > medianW * 0.22) continue;
      const insetX = Math.max(0, Math.round(w * 0.006));
      const insetY = Math.max(0, Math.round(bandH * 0.003));
      found.push({ x: x0 + insetX, y: y0 + insetY, w: w - insetX * 2, h: bandH - insetY * 2, score: 0.9 });
    }
  }

  // Reject tiny groups and retain the largest consistent row group.
  if (found.length < 2) return [];
  return found;
}


/** Canny-like edge extraction with non-maximum suppression and hysteresis. */
function cannyEdges(img: Img): Uint8Array {
  const { data, width: W, height: H } = img;
  const gray = new Uint8Array(W * H);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  }
  const mag = new Uint16Array(W * H);
  const gxMap = new Int16Array(W * H);
  const gyMap = new Int16Array(W * H);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const gx = -gray[i - W - 1] + gray[i - W + 1] - 2 * gray[i - 1] + 2 * gray[i + 1] - gray[i + W - 1] + gray[i + W + 1];
      const gy = -gray[i - W - 1] - 2 * gray[i - W] - gray[i - W + 1] + gray[i + W - 1] + 2 * gray[i + W] + gray[i + W + 1];
      gxMap[i] = gx; gyMap[i] = gy; mag[i] = Math.min(65535, Math.abs(gx) + Math.abs(gy));
    }
  }
  const thin = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, ax = Math.abs(gxMap[i]), ay = Math.abs(gyMap[i]);
    let a: number, b: number;
    if (ay <= ax * 0.4142) { a = mag[i - 1]; b = mag[i + 1]; }
    else if (ay >= ax * 2.4142) { a = mag[i - W]; b = mag[i + W]; }
    else if ((gxMap[i] < 0) === (gyMap[i] < 0)) { a = mag[i - W - 1]; b = mag[i + W + 1]; }
    else { a = mag[i - W + 1]; b = mag[i + W - 1]; }
    if (mag[i] >= a && mag[i] >= b && mag[i] >= 200) thin[i] = 2;
    else if (mag[i] >= a && mag[i] >= b && mag[i] >= 75) thin[i] = 1;
  }
  // Hysteresis: retain weak edges connected to a strong edge.
  const queue = new Uint32Array(W * H);
  let head = 0, tail = 0;
  const out = new Uint8Array(W * H);
  for (let i = 0; i < thin.length; i++) if (thin[i] === 2) { out[i] = 1; queue[tail++] = i; }
  while (head < tail) {
    const i = queue[head++], x = i % W, y = Math.floor(i / W);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy, ni = ny * W + nx;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H || out[ni] || thin[ni] !== 1) continue;
      out[ni] = 1; queue[tail++] = ni;
    }
  }
  return out;
}

interface Component { x: number; y: number; w: number; h: number; area: number; density: number }

/** Close tiny breaks in card frames, then label connected edge components. */
function findCardsByComponents(img: Img): Box[] {
  const { width: W, height: H } = img;
  const edge = cannyEdges(img);
  const dilated = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (edge[i] || edge[i - 1] || edge[i + 1] || edge[i - W] || edge[i + W] || edge[i - W - 1] || edge[i - W + 1] || edge[i + W - 1] || edge[i + W + 1]) dilated[i] = 1;
  }
  const closed = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    let all = 1;
    for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (!dilated[(y + dy) * W + x + dx]) { all = 0; break; }
    if (all) closed[y * W + x] = 1;
  }
  const seen = new Uint8Array(W * H);
  const queue = new Uint32Array(W * H);
  const components: Component[] = [];
  for (let start = 0; start < closed.length; start++) {
    if (!closed[start] || seen[start]) continue;
    let head = 0, tail = 0, minX = W, minY = H, maxX = 0, maxY = 0;
    queue[tail++] = start; seen[start] = 1;
    while (head < tail) {
      const i = queue[head++], x = i % W, y = Math.floor(i / W);
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        const ni = ny * W + nx;
        if (closed[ni] && !seen[ni]) { seen[ni] = 1; queue[tail++] = ni; }
      }
    }
    const w = maxX - minX + 1, h = maxY - minY + 1;
    const density = tail / (w * h);
    const ratio = h / w;
    if (w >= W * 0.035 && w <= W * 0.28 && h >= H * 0.07 && h <= H * 0.7 && ratio >= 0.45 && ratio <= 2.4 && density >= 0.045) {
      components.push({ x: minX, y: minY, w, h, area: tail, density });
    }
  }
  if (components.length < 2) return [];
  // Card widths are consistent even when row heights differ (e.g. 5 landscape + 2 portrait cards).
  let best: Component[] = [];
  for (const seed of components) {
    const group = components.filter(c => Math.abs(c.w - seed.w) <= Math.max(c.w, seed.w) * 0.25);
    if (group.length > best.length || (group.length === best.length && group.reduce((s, c) => s + c.area, 0) > best.reduce((s, c) => s + c.area, 0))) best = group;
  }
  if (best.length < 2) return [];
  const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
  const refW = median(best.map(c => c.w));
  const selected = best.filter(c => Math.abs(c.w - refW) <= refW * 0.22);
  const result: Box[] = [];
  for (const c of selected) {
    // Find the actual frame lines near the component's four sides. This removes
    // nearby headings/labels accidentally connected to a card edge.
    const rowScore = (y: number) => { let n = 0; for (let x = c.x; x < c.x + c.w; x++) if (edge[y * W + x]) n++; return n; };
    const colScore = (x: number, top: number, bottom: number) => { let n = 0; for (let y = top; y <= bottom; y++) if (edge[y * W + x]) n++; return n; };
    const topEnd = Math.min(c.y + c.h - 1, c.y + Math.max(4, Math.round(c.h * 0.22)));
    const bottomStart = Math.max(c.y, c.y + c.h - Math.max(4, Math.round(c.h * 0.22)));
    let top = c.y, bottom = c.y + c.h - 1, topScore = -1, bottomScore = -1;
    for (let y = c.y; y <= topEnd; y++) { const s = rowScore(y); if (s > topScore) { topScore = s; top = y; } }
    for (let y = bottomStart; y < c.y + c.h; y++) { const s = rowScore(y); if (s > bottomScore) { bottomScore = s; bottom = y; } }
    const leftEnd = Math.min(c.x + c.w - 1, c.x + Math.max(3, Math.round(c.w * 0.14)));
    const rightStart = Math.max(c.x, c.x + c.w - Math.max(3, Math.round(c.w * 0.14)));
    let left = c.x, right = c.x + c.w - 1, leftScore = -1, rightScore = -1;
    for (let x = c.x; x <= leftEnd; x++) { const s = colScore(x, top, bottom); if (s > leftScore) { leftScore = s; left = x; } }
    for (let x = rightStart; x < c.x + c.w; x++) { const s = colScore(x, top, bottom); if (s > rightScore) { rightScore = s; right = x; } }
    // Keep a few pixels outside the detected border so the frame and name plate remain intact.
    const padX = Math.max(2, Math.round(refW * 0.012));
    const padY = Math.max(2, Math.round(c.h * 0.008));
    const x0 = Math.max(0, left - padX), y0 = Math.max(0, top - padY);
    const x1 = Math.min(W, right + padX + 1), y1 = Math.min(H, bottom + padY + 1);
    if (x1 - x0 >= refW * 0.7 && y1 - y0 >= H * 0.06) result.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, score: c.density });
  }
  // Remove duplicates caused by nested outlines and order left-to-right within each row.
  const unique: Box[] = [];
  for (const b of result.sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (unique.some(o => Math.abs(o.x - b.x) < refW * 0.25 && Math.abs(o.y - b.y) < Math.min(o.h, b.h) * 0.25)) continue;
    unique.push(b);
  }
  unique.sort((a, b) => a.y - b.y || a.x - b.x);
  return unique;
}

function pickCards(cells: Cell[], W: number, H: number, platform: "android" | "ios") {
  const notes: string[] = [];
  const dense = cells.filter((c) => c.density > 0.02);
  if (!dense.length) return { boxes: [] as Box[], notes, total: cells.length };

  // 1. Keep portrait-like cells, including cards touching the screenshot edge.
  // Smaller thresholds support compact grids and high-resolution/long screenshots.
  const minCardWidth = platform === "ios" ? 0.038 : 0.042;
  const minCardHeight = platform === "ios" ? 0.065 : 0.07;
  const minAspect = platform === "ios" ? 1.22 : 1.28;
  const maxAspect = platform === "ios" ? 2.15 : 2.05;
  const shaped = dense.filter((c) => {
    const ratio = c.h / c.w;
    return ratio >= minAspect && ratio <= maxAspect && c.w >= W * minCardWidth && c.h >= H * minCardHeight;
  });
  const usable = shaped;
  const skippedCut = 0;
  const clipped = dense.filter((c) => !aspectOk(c) && c.w >= W * 0.035 && c.h < c.w * ASPECT_MIN && c.h > c.w * 0.3).length;

  if (!usable.length) {
    // a screenshot that is itself one card (already cropped): portrait picture, no grid inside
    if (H / W >= ASPECT_MIN && H / W <= ASPECT_MAX + 0.2 && !shaped.length) {
      return { boxes: [{ x: 0, y: 0, w: W, h: H, score: 1, whole: true } as Box], notes: ["single card picture: whole image used"], total: 1 };
    }
    if (skippedCut) notes.push(`${skippedCut} cut-off card(s) at the screenshot edge were skipped`);
    return { boxes: [] as Box[], notes, total: cells.length };
  }

  // 2. most common card size among those; ties go to the bigger (= more complete) cards
  let bestIdx = 0;
  let bestN = -1;
  usable.forEach((c, i) => {
    const n = usable.filter((o) => near(o.w, c.w) && near(o.h, c.h)).length;
    if (n > bestN || (n === bestN && c.w * c.h > usable[bestIdx].w * usable[bestIdx].h)) { bestN = n; bestIdx = i; }
  });
  const group = usable.filter((o) => near(o.w, usable[bestIdx].w) && near(o.h, usable[bestIdx].h));
  const refW = median(group.map((c) => c.w));
  const refH = median(group.map((c) => c.h));

  const boxes: Box[] = [];
  for (const c of usable) if (near(c.w, refW) && near(c.h, refH)) boxes.push({ x: c.x, y: c.y, w: c.w, h: c.h, score: c.density });
  const skipped = skippedCut + clipped;
  if (skipped) notes.push(`${skipped} cut-off card(s) at the screenshot edge were skipped`);
  boxes.sort((a, b) => (Math.abs(a.y - b.y) > refH * 0.4 ? a.y - b.y : a.x - b.x));
  return { boxes, notes, total: cells.length };
}


/**
 * Keep the COMPLETE skin card. Older versions tried to remove the top ribbon,
 * crown and glow, which also removed useful artwork/logo details on some games.
 * A tiny inset only removes the screenshot's inter-card gutter while preserving
 * the card header, artwork and bottom name plate.
 */
export function refineCard(img: Img, b: Rect): Rect {
  // Detection already includes an outward safety margin. Never inset here:
  // even a small proportional trim can remove skin ribbons, glow or nameplates.
  const x = Math.max(0, Math.floor(b.x));
  const y = Math.max(0, Math.floor(b.y));
  const right = Math.min(img.width, Math.ceil(b.x + b.w));
  const bottom = Math.min(img.height, Math.ceil(b.y + b.h));
  return { x, y, w: Math.max(1, right - x), h: Math.max(1, bottom - y) };
}

/**
 * All cards of one screenshot share the same frame geometry, so a single wrong measurement
 * (e.g. a busy artwork edge mistaken for the frame) must not move one card. Each side's offset
 * from the raw box is replaced by the median offset of all cards.
 */
export function harmonize(raw: Rect[], refined: Rect[]): Rect[] {
  if (raw.length < 3) return refined;
  const med = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
  const dl = med(raw.map((r, i) => refined[i].x - r.x));
  const dt = med(raw.map((r, i) => refined[i].y - r.y));
  const dr = med(raw.map((r, i) => r.x + r.w - (refined[i].x + refined[i].w)));
  const db = med(raw.map((r, i) => r.y + r.h - (refined[i].y + refined[i].h)));
  return raw.map((r) => ({ x: r.x + dl, y: r.y + dt, w: r.w - dl - dr, h: r.h - dt - db }));
}

/** Smooth a one-dimensional activity profile without changing its length. */
function smoothProfile(values: Float32Array, radius: number): Float32Array {
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    let sum = 0, count = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(values.length - 1, i + radius); j++) {
      sum += values[j]; count++;
    }
    out[i] = count ? sum / count : 0;
  }
  return out;
}

/** Join short breaks inside a card row/column, but keep real gutters separate. */
function activitySegments(profile: Float32Array, threshold: number, maxGap: number, minLength: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let start = -1, last = -1;
  for (let i = 0; i < profile.length; i++) {
    if (profile[i] >= threshold) {
      if (start < 0) start = i;
      last = i;
    } else if (start >= 0 && i - last > maxGap) {
      if (last + 1 - start >= minLength) out.push([start, last + 1]);
      start = -1;
    }
  }
  if (start >= 0 && last + 1 - start >= minLength) out.push([start, last + 1]);
  return out;
}

/**
 * Detect complete skin cards by finding rows first, then columns inside each row.
 * Different rows may have different heights (for example, five short cards and
 * two tall cards). Toolbar text is excluded by refining each row to its frame.
 */
function detectAdaptiveGrid(img: Img, edge: Uint8Array, platform: "android" | "ios"): Box[] {
  const { width: W, height: H } = img;
  if (W < 240 || H < 160) return [];

  // The left rail differs between Android and iOS builds. Start after the rail,
  // but do not assume a fixed card width or a fixed number of columns.
  const rail = Math.floor(W * (platform === "ios" ? 0.13 : 0.15));
  const rightLimit = Math.floor(W * 0.985);
  const contentWidth = Math.max(1, rightLimit - rail);
  const rowProfile = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    let count = 0;
    const offset = y * W;
    for (let x = rail; x < rightLimit; x++) count += edge[offset + x];
    rowProfile[y] = count / contentWidth;
  }

  const rowThreshold = platform === "ios" ? 0.0038 : 0.0042;
  const rowBands = activitySegments(
    smoothProfile(rowProfile, Math.max(1, Math.round(H * 0.0015))),
    rowThreshold,
    Math.max(3, Math.round(H * (platform === "ios" ? 0.008 : 0.007))),
    Math.max(20, Math.round(H * 0.045)),
  );

  const boxes: Box[] = [];
  for (const [rowTop, rowBottom] of rowBands) {
    const rowHeight = rowBottom - rowTop;
    // A toolbar may be busy, but its band is generally much shorter than a card row.
    if (rowHeight < H * 0.065 || rowHeight > H * 0.78) continue;
    // Sample most of the card, avoiding only the top/bottom frame and nameplate text.
    const sampleTop = rowTop + Math.floor(rowHeight * 0.18);
    const sampleBottom = rowBottom - Math.floor(rowHeight * 0.12);
    if (sampleBottom <= sampleTop) continue;
    const sampleHeight = sampleBottom - sampleTop;
    const colProfile = new Float32Array(W);
    for (let x = rail; x < rightLimit; x++) {
      let count = 0;
      for (let y = sampleTop; y < sampleBottom; y++) count += edge[y * W + x];
      colProfile[x] = count / sampleHeight;
    }

    const colThreshold = platform === "ios" ? 0.006 : 0.0065;
    let columns = activitySegments(
      smoothProfile(colProfile, Math.max(2, Math.round(W * 0.0025))),
      colThreshold,
      Math.max(5, Math.round(W * 0.006)),
      Math.max(22, Math.round(W * 0.045)),
    ).filter(([x0, x1]) => {
      const width = x1 - x0;
      return x0 >= rail && x1 <= rightLimit && width >= W * 0.055 && width <= W * 0.34;
    });

    // The strongest column runs can be artwork rather than card edges. Keep only
    // candidates whose left and right sides both have sustained frame evidence.
    const horizontalCoverage = (y: number, x0: number, x1: number): number => {
      let count = 0;
      for (let x = x0; x < x1; x++) {
        if (edge[Math.max(0, y - 1) * W + x] || edge[y * W + x] || edge[Math.min(H - 1, y + 1) * W + x]) count++;
      }
      return count / Math.max(1, x1 - x0);
    };
    const verticalCoverage = (x: number, y0: number, y1: number): number => {
      let count = 0;
      for (let y = y0; y < y1; y++) {
        if (edge[y * W + Math.max(0, x - 1)] || edge[y * W + x] || edge[y * W + Math.min(W - 1, x + 1)]) count++;
      }
      return count / Math.max(1, y1 - y0);
    };

    for (const [segmentLeft, segmentRight] of columns) {
      const segmentWidth = segmentRight - segmentLeft;
      const sideSearch = Math.max(4, Math.floor(segmentWidth * 0.16));
      let left = segmentLeft, right = segmentRight - 1;
      let leftScore = -1, rightScore = -1;
      // Search for real frame edges close to each activity boundary.
      for (let x = segmentLeft; x < Math.min(segmentRight, segmentLeft + sideSearch); x++) {
        const score = verticalCoverage(x, sampleTop, sampleBottom);
        if (score > leftScore) { leftScore = score; left = x; }
      }
      for (let x = Math.max(segmentLeft, segmentRight - sideSearch); x < segmentRight; x++) {
        const score = verticalCoverage(x, sampleTop, sampleBottom);
        if (score > rightScore) { rightScore = score; right = x; }
      }
      // Projection runs can stop early when the artwork has a low-detail edge.
      // Look just beyond the run for the actual outer frame, bounded by the next
      // card so adjacent cards can never be merged into one crop.
      const nextColumn = columns.find(([x0]) => x0 > segmentLeft);
      const rightLimitForCard = nextColumn ? nextColumn[0] - Math.max(2, Math.round(segmentWidth * 0.08)) : Math.min(rightLimit - 1, segmentRight + Math.round(segmentWidth * 0.42));
      for (let x = segmentRight; x <= Math.min(rightLimitForCard, segmentRight + Math.round(segmentWidth * 0.42)); x++) {
        const score = verticalCoverage(x, sampleTop, sampleBottom);
        if (score > rightScore) { rightScore = score; right = x; }
      }
      if (leftScore < 0.075 || rightScore < 0.075 || right <= left) continue;

      // Frame highlights can disappear on one side of detailed artwork. For a
      // regular row, infer the outer width from the repeated card pitch while
      // retaining a visible gutter before the next card.
      const starts = columns.map(([x0]) => x0).sort((a, b) => a - b);
      const pitches = starts.slice(1).map((value, i) => value - starts[i]).filter(value => value >= W * 0.07);
      if (pitches.length) {
        const pitch = median(pitches);
        const inferredWidth = Math.round(pitch * (platform === "ios" ? 0.81 : 0.805));
        const next = starts.find(value => value > segmentLeft);
        const safeRight = next ? next - Math.max(2, Math.round(pitch * 0.09)) - 1 : rightLimit - 1;
        if (inferredWidth > right - left + 1 && left + inferredWidth - 1 <= safeRight) {
          right = left + inferredWidth - 1;
        }
      }
      const cardWidth = right - left + 1;
      if (cardWidth < W * 0.05 || cardWidth > W * 0.34) continue;
      const topSearchEnd = Math.min(rowBottom - 1, rowTop + Math.floor(rowHeight * 0.28));
      const bottomSearchStart = Math.max(rowTop, rowBottom - Math.floor(rowHeight * 0.24));
      let top = rowTop, bottom = rowBottom - 1;
      let topScore = -1, bottomScore = -1;
      for (let y = rowTop; y <= topSearchEnd; y++) {
        const score = horizontalCoverage(y, left, right + 1);
        if (score > topScore) { topScore = score; top = y; }
      }
      for (let y = bottomSearchStart; y < rowBottom; y++) {
        const score = horizontalCoverage(y, left, right + 1);
        if (score > bottomScore) { bottomScore = score; bottom = y; }
      }
      if (topScore < 0.16 || bottomScore < 0.14 || bottom <= top) continue;

      const cardHeight = bottom - top + 1;
      const ratio = cardHeight / cardWidth;
      // MLBB card artwork is portrait; allow compact and tall variants without
      // forcing every row to share one size.
      if (ratio < (platform === "ios" ? 1.12 : 1.16) || ratio > 2.75) continue;

      // A small outward safety margin preserves glow, corner ornaments and labels.
      const padX = Math.max(2, Math.round(cardWidth * 0.012));
      const padY = Math.max(2, Math.round(cardHeight * 0.009));
      const x0 = Math.max(0, left - padX);
      const y0 = Math.max(0, top - padY);
      const x1 = Math.min(W, right + padX + 1);
      const y1 = Math.min(H, bottom + padY + 1);
      boxes.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0,
        score: (leftScore + rightScore + topScore + bottomScore) / 4 });
    }
  }

  // Deduplicate nested frame responses, then sort in visual row-major order.
  const unique: Box[] = [];
  for (const box of boxes.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const duplicate = unique.some(other => {
      const ix = Math.max(0, Math.min(other.x + other.w, box.x + box.w) - Math.max(other.x, box.x));
      const iy = Math.max(0, Math.min(other.y + other.h, box.y + box.h) - Math.max(other.y, box.y));
      const overlap = ix * iy / Math.max(1, Math.min(other.w * other.h, box.w * box.h));
      return overlap > 0.72;
    });
    if (!duplicate) unique.push(box);
  }
  // Re-sort by row centers so different-height rows remain correctly ordered.
  unique.sort((a, b) => Math.abs((a.y + a.h / 2) - (b.y + b.h / 2)) > Math.min(a.h, b.h) * 0.45
    ? a.y - b.y : a.x - b.x);
  return unique;
}


/**
 * Flat-line detector. Gutters between cards (dark gap, thin white/gold separator, plain
 * background) are *uniform* along their length, while artwork never is. So we look for rows and
 * columns that are flat across their whole length and cut the picture there. This works for
 * tightly packed grids (1-4px gutters) where edge-projection based detectors see no gap at all.
 */
function findCardsByFlatLines(img: Img, platform: "android" | "ios", TOL = 10): Box[] {
  const { data, width: W, height: H } = img;
  if (W < 240 || H < 160) return [];
  const g = new Uint8Array(W * H);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  const x0c = Math.floor(W * (platform === "ios" ? 0.12 : 0.14));
  const x1c = Math.floor(W * 0.99);

  const rowFlat = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    let n = 0;
    const o = y * W;
    for (let x = x0c; x < x1c - 1; x++) if (Math.abs(g[o + x + 1] - g[o + x]) <= TOL) n++;
    rowFlat[y] = n / (x1c - x0c - 1);
  }
  // row bands = runs of non-flat rows
  const rowSep = (y: number) => rowFlat[y] >= 0.975;
  const bands: Array<[number, number]> = [];
  let s0 = -1;
  for (let y = 0; y <= H; y++) {
    const sep = y === H || rowSep(y);
    if (!sep && s0 < 0) s0 = y;
    else if (sep && s0 >= 0) { if (y - s0 >= H * 0.06) bands.push([s0, y]); s0 = -1; }
  }

  // 1) per band: all content runs between flat columns (even small ones)
  const perBand: Array<{ y0: number; y1: number; segs: Array<[number, number]> }> = [];
  for (const [y0, y1] of bands) {
    const bh = y1 - y0;
    if (bh > H * 0.8) continue;
    const colFlat = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let n = 0;
      for (let y = y0; y < y1 - 1; y++) if (Math.abs(g[(y + 1) * W + x] - g[y * W + x]) <= TOL) n++;
      colFlat[x] = n / (bh - 1);
    }
    const segs: Array<[number, number]> = [];
    let c0 = -1;
    for (let x = 0; x <= W; x++) {
      const sep = x === W || colFlat[x] >= 0.94;
      if (!sep && c0 < 0) c0 = x;
      else if (sep && c0 >= 0) { if (x - c0 >= 2) segs.push([c0, x]); c0 = -1; }
    }
    perBand.push({ y0, y1, segs });
  }

  // 2) the dominant card width: the most common width among segments that already look like cards
  const cand: number[] = [];
  for (const { y0, y1, segs } of perBand) {
    for (const [a, b] of segs) {
      const r = (y1 - y0) / (b - a);
      if (b - a >= W * 0.03 && r >= 1.35 && r <= 2.1) cand.push(b - a);
    }
  }
  if (cand.length < 2) return [];
  let W0 = cand[0], bestN = 0;
  for (const w of cand) {
    const n = cand.filter((v) => Math.abs(v - w) <= 0.1 * Math.max(v, w)).length;
    if (n > bestN) { bestN = n; W0 = w; }
  }
  const W0s = cand.filter((v) => Math.abs(v - W0) <= 0.1 * Math.max(v, W0)).sort((p, q) => p - q);
  W0 = W0s[Math.floor(W0s.length / 2)];

  // 3) glue runs that were split by a false "flat" column inside artwork so each card is one box
  const out: Box[] = [];
  for (const { y0, y1, segs } of perBand) {
    const bh = y1 - y0;
    let i = 0;
    while (i < segs.length) {
      let a = segs[i][0], b = segs[i][1], j = i;
      const fits = () => Math.abs(b - a - W0) <= 0.1 * W0;
      while (!fits() && b - a < W0 && j + 1 < segs.length && segs[j + 1][0] - b <= Math.max(6, W * 0.008) && segs[j + 1][1] - a <= W0 * 1.1) {
        j++; b = segs[j][1];
      }
      if (fits()) {
        const ratio = bh / (b - a);
        if (ratio >= 1.35 && ratio <= 2.1) out.push({ x: a, y: y0, w: b - a, h: bh, score: 0.95 });
        i = j + 1;
      } else i++;
    }
  }
  return dropMisalignedRows(fillRowGaps(keepConsistent(out), W0), W0);
}

/** Real grids keep their columns aligned from row to row; stray boxes in a header/panel don't. */
function dropMisalignedRows(boxes: Box[], W0: number): Box[] {
  const rows: Box[][] = [];
  for (const b of [...boxes].sort((p, q) => p.y - q.y || p.x - q.x)) {
    const row = rows.find((r) => Math.abs(r[0].y - b.y) < r[0].h * 0.3);
    if (row) row.push(b); else rows.push([b]);
  }
  if (rows.length < 2) return boxes;
  const main = rows.reduce((a, r) => (r.length > a.length ? r : a), rows[0]);
  if (main.length < 4) return boxes;
  const tol = W0 * 0.12;
  const kept = rows.filter((r) => r === main || r.filter((b) => main.some((m) => Math.abs(m.x - b.x) <= tol)).length >= r.length * 0.6);
  return kept.flat().sort((a, b) => (Math.abs(a.y + a.h / 2 - (b.y + b.h / 2)) > Math.min(a.h, b.h) * 0.45 ? a.y - b.y : a.x - b.x));
}

/**
 * A card whose artwork is very flat (dark/plain) can be lost by the flat-line scan. Cards sit on a
 * regular pitch, so a hole of exactly k pitches between two neighbours is filled with k-1 cards.
 */
function fillRowGaps(boxes: Box[], W0: number): Box[] {
  if (boxes.length < 3) return boxes;
  const rows: Box[][] = [];
  for (const b of [...boxes].sort((p, q) => p.y - q.y || p.x - q.x)) {
    const row = rows.find((r) => Math.abs(r[0].y - b.y) < r[0].h * 0.3);
    if (row) row.push(b); else rows.push([b]);
  }
  const diffs: number[] = [];
  for (const r of rows) { r.sort((p, q) => p.x - q.x); for (let i = 0; i + 1 < r.length; i++) { const d = r[i + 1].x - r[i].x; if (d < W0 * 1.6) diffs.push(d); } }
  if (diffs.length < 2) return boxes;
  const pitch = [...diffs].sort((p, q) => p - q)[Math.floor(diffs.length / 2)];
  const out: Box[] = [];
  for (const r of rows) {
    for (let i = 0; i < r.length; i++) {
      out.push(r[i]);
      if (i + 1 >= r.length) break;
      const d = r[i + 1].x - r[i].x;
      const k = Math.round(d / pitch);
      if (k >= 2 && k <= 4 && Math.abs(d - k * pitch) <= pitch * 0.08 * k) {
        for (let m = 1; m < k; m++) out.push({ ...r[i], x: Math.round(r[i].x + (d * m) / k), score: 0.6 });
      }
    }
  }
  out.sort((a, b) => (Math.abs(a.y + a.h / 2 - (b.y + b.h / 2)) > Math.min(a.h, b.h) * 0.45 ? a.y - b.y : a.x - b.x));
  return out;
}

/** Keep only boxes that share the dominant card width (cards in one screenshot are the same size). */
function keepConsistent(boxes: Box[]): Box[] {
  if (boxes.length < 2) return boxes.length ? [] : boxes;
  let best: Box[] = [];
  for (const seed of boxes) {
    const grp = boxes.filter((b) => Math.abs(b.w - seed.w) <= 0.12 * Math.max(b.w, seed.w));
    if (grp.length > best.length) best = grp;
  }
  if (best.length < 2) return [];
  // the dominant width must also hold across the whole image: rows of different height are fine
  best.sort((a, b) => (Math.abs(a.y + a.h / 2 - (b.y + b.h / 2)) > Math.min(a.h, b.h) * 0.45 ? a.y - b.y : a.x - b.x));
  return best;
}


/**
 * Blob detector for real in-game screenshots (dark smooth UI, a few cards, cards clipped by the
 * scroll area). Everything that is not smooth background is merged into blobs; a blob that is
 * card-shaped (width about 1/9 of the screen, tall) is a complete card. Half-visible cards at the
 * top or bottom of the list have a flat blob and are skipped. The exact frame is then taken from
 * the card's own bottom/left/right border, so the ribbon and rank gem above/right of the card are
 * left out and the nameplate is never cut off.
 */
function findCardsByBlobs(img: Img): Box[] {
  const { data, width: W, height: H } = img;
  let gapc = 0;
  if (W < 240 || H < 160) return [];
  const g = new Uint8Array(W * H);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  const fg = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const o = y * W + x;
    if (Math.abs(g[o + 1] - g[o - 1]) > 14 || Math.abs(g[o + W] - g[o - W]) > 14) fg[o] = 1;
  }
  // Cut the page chrome away: the tab bar's underline (a long horizontal line near the top) and the
  // left rail's divider (a long vertical line). Otherwise the chrome can fuse with the first card row.
  {
    let lineY = -1, bestRun = 0;
    for (let y = Math.round(H * 0.08); y < Math.round(H * 0.3); y++) {
      let run = 0, mx = 0;
      for (let x = 0; x < W; x++) {
        if (Math.abs(g[(y + 1) * W + x] - g[(y - 1) * W + x]) > 10) { run++; if (run > mx) mx = run; } else if (run && ++gapc > 3) { run = 0; gapc = 0; }
      }
      if (mx > bestRun) { bestRun = mx; lineY = y; }
    }
    if (bestRun >= W * 0.4 && lineY > 0) for (let y = 0; y <= lineY + 2; y++) fg.fill(0, y * W, (y + 1) * W);
    let railX = -1, bestV = 0;
    for (let x = Math.round(W * 0.08); x < Math.round(W * 0.22); x++) {
      let n = 0;
      for (let y = 0; y < H; y++) if (Math.abs(g[y * W + x + 1] - g[y * W + x - 1]) > 10) n++;
      if (n > bestV) { bestV = n; railX = x; }
    }
    if (bestV >= H * 0.8 && railX > 0) for (let y = 0; y < H; y++) fg.fill(0, y * W, y * W + railX + 3);
  }
  // dilate so artwork, ribbon and nameplate text fuse into one blob per card
  const r = Math.max(1, Math.round(W * 0.0018));
  const dil = (src: Uint8Array, horiz: boolean): Uint8Array => {
    const out = new Uint8Array(W * H);
    const n = horiz ? W : H, m = horiz ? H : W;
    for (let k = 0; k < m; k++) {
      let cnt = 0;
      const at = (i: number) => (horiz ? src[k * W + i] : src[i * W + k]);
      for (let i = 0; i < Math.min(n, r); i++) cnt += at(i);
      for (let i = 0; i < n; i++) {
        if (i + r < n) cnt += at(i + r);
        if (i - r - 1 >= 0) cnt -= at(i - r - 1);
        if (cnt > 0) { if (horiz) out[k * W + i] = 1; else out[i * W + k] = 1; }
      }
    }
    return out;
  };
  const mask = dil(dil(fg, true), false);
  const label = new Int32Array(W * H);
  const stack = new Int32Array(W * H);
  const comps: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  let id = 0;
  for (let s0 = 0; s0 < W * H; s0++) {
    if (!mask[s0] || label[s0]) continue;
    id++;
    let sp = 0; stack[sp++] = s0; label[s0] = id;
    const c = { x0: W, y0: H, x1: 0, y1: 0 };
    while (sp) {
      const o = stack[--sp];
      const x = o % W, y = (o - x) / W;
      if (fg[o]) { if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y; }
      if (x > 0 && mask[o - 1] && !label[o - 1]) { label[o - 1] = id; stack[sp++] = o - 1; }
      if (x < W - 1 && mask[o + 1] && !label[o + 1]) { label[o + 1] = id; stack[sp++] = o + 1; }
      if (y > 0 && mask[o - W] && !label[o - W]) { label[o - W] = id; stack[sp++] = o - W; }
      if (y < H - 1 && mask[o + W] && !label[o + W]) { label[o + W] = id; stack[sp++] = o + W; }
    }
    comps.push(c);
  }
  if (false) console.error(JSON.stringify(comps.filter((c) => c.x1 - c.x0 > 40).map((c) => [c.x0, c.y0, c.x1 - c.x0, c.y1 - c.y0]).map((a) => a.map((v) => Math.round(v / 0.6667)))));
  const cand = comps.filter((c) => {
    const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1;
    return w >= W * 0.06 && w <= W * 0.2 && h / w >= 1.35 && h / w <= 2.3;
  });
  if (!cand.length) return [];
  // the dominant blob width = card width (+ ribbon); drop anything else (e.g. a big icon)
  const ws = cand.map((c) => c.x1 - c.x0 + 1).sort((p, q) => p - q);
  const mw = ws[Math.floor(ws.length / 2)];
  const boxes: Box[] = [];
  for (const c of cand) {
    const bw = c.x1 - c.x0 + 1;
    if (Math.abs(bw - mw) > 0.2 * mw) continue;
    // right border = right-most foreground in the last rows (nameplate), left = blob left
    let right = c.x0;
    for (let y = Math.max(c.y0, c.y1 - 10); y <= c.y1 - 3; y++)
      for (let x = c.x1; x > right; x--) if (fg[y * W + x]) { right = x; break; }
    const x0 = c.x0, w = right - x0 + 1, bottom = c.y1 - 1;
    if (w < W * 0.05) continue;
    // top edge: card height = 1.62 x width, snapped to the strongest horizontal edge nearby
    let top = Math.round(bottom - 1.62 * w), bestE = -1, bestY = top;
    for (let y = Math.max(1, top - 4); y <= Math.min(H - 2, top + 4); y++) {
      let e = 0;
      for (let x = x0 + 8; x < x0 + w - 8; x++) e += Math.abs(g[(y + 1) * W + x] - g[(y - 1) * W + x]);
      if (e > bestE) { bestE = e; bestY = y; }
    }
    top = bestY;
    // right border: the sharpest vertical line near the measured right side (ignores the drop shadow)
    let rx = x0 + w - 1, bestV = -1;
    const yA = top + Math.round((bottom - top) * 0.2), yB = bottom - Math.round((bottom - top) * 0.1);
    for (let x = Math.max(x0 + 10, x0 + w - 16); x <= Math.min(W - 2, x0 + w + 2); x++) {
      let e = 0;
      for (let y = yA; y < yB; y++) if (Math.abs(g[y * W + x + 1] - g[y * W + x - 1]) > 20) e++;
      if (e > bestV) { bestV = e; rx = x; }
    }
    const w2 = bestV > (yB - yA) * 0.4 ? rx - x0 + 2 : w;
    boxes.push({ x: x0, y: top, w: w2, h: bottom - top + 1, score: 0.95 });
  }
  let res = boxes;
  if (res.length >= 2) {
    const sw = res.map((b) => b.w).sort((p, q) => p - q);
    const medW = sw[Math.floor(sw.length / 2)];
    res = res.filter((b) => Math.abs(b.w - medW) <= 0.08 * medW).map((b) => ({ ...b, w: medW }));
    // a card with very dark/flat artwork can fall apart into small blobs: fill holes of exactly k pitches
    res = fillRowGaps(res, medW);
  }
  res.sort((a, b) => (Math.abs(a.y + a.h / 2 - (b.y + b.h / 2)) > Math.min(a.h, b.h) * 0.45 ? a.y - b.y : a.x - b.x));
  return res;
}


/** Share of pixels that are plain background (almost no local gradient): high for the game's dark UI. */
function smoothShare(img: Img): number {
  const { data, width: W, height: H } = img;
  let flat = 0, n = 0;
  for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) {
    const o = (y * W + x) * 4, r = (y * W + x + 1) * 4, d = ((y + 1) * W + x) * 4;
    const dx = Math.abs(data[o + 1] - data[r + 1]), dy = Math.abs(data[o + 1] - data[d + 1]);
    if (dx <= 5 && dy <= 5) flat++;
    n++;
  }
  return n ? flat / n : 0;
}

/** Pure detector: coordinates returned here are in the source image's pixels. */
export function detectOnImg(img: Img, options: DetectOptions): Omit<DetectResult, "ms" | "width" | "height"> {
  const { width: W, height: H } = img;
  const platform = options.platform ?? "android";
  const gradient = edgeMap(img);
  const edge = new Uint8Array(gradient.length);
  const edgeThreshold = platform === "ios" ? 28 : 30;
  for (let i = 0; i < gradient.length; i++) edge[i] = gradient[i] > edgeThreshold ? 1 : 0;
  const adaptive = keepConsistent(detectAdaptiveGrid(img, edge, platform));
  // strict tolerance for clean gutters, looser one for textured / noisy backgrounds
  let flat: Box[] = [];
  for (const tol of [10, 18, 28]) {
    const f = findCardsByFlatLines(img, platform, tol);
    if (f.length > flat.length) flat = f;
  }

  // Use whichever strategy finds more cards of one consistent size; ties go to the adaptive one.
  let boxes = adaptive;
  let strategy = `${platform} · adaptive rows and complete card frames`;
  if (flat.length > adaptive.length) { boxes = flat; strategy = `${platform} · flat gutter lines`; }

  // Real in-game screenshots (dark smooth UI, few cards, half-visible cards at the list edges):
  // the blob detector knows a complete card when it sees one, so it wins unless a much denser grid exists.
  const blobs = findCardsByBlobs(img);
  if (blobs.length >= 1 && (boxes.length < 6 || blobs.length * 2 >= boxes.length || smoothShare(img) >= 0.5)) { boxes = blobs; strategy = `${platform} · complete card blobs`; }

  // A portrait image that already is one skin card must not be split by
  // text/artwork edges inside the illustration.
  if (boxes.length < 2 && H / W >= 1.25 && H / W <= 2.6) {
    return {
      boxes: [{ x: 0, y: 0, w: W, h: H, score: 1, whole: true } as Box],
      engine: "builtin",
      strategy: "single skin card · whole image",
      confidence: 1,
      notes: ["Single portrait card preserved as-is"],
    };
  }

  // Older detectors are retained only as fallbacks for unusual landscape screenshots.
  if (boxes.length < 2 && !blobs.length) {
    for (const key of ORDER[options.sensitivity] ?? ORDER[1]) {
      const p = PLATFORM_SETS[platform][key] ?? SETS[key];
      const legacy = pickCards(findCells(gradient, W, H, p), W, H, platform);
      const borderBoxes = findCardsByBorders(gradient, W, H, p, platform);
      const candidate = borderBoxes.length >= 2 ? borderBoxes : legacy.boxes;
      if (candidate.length > boxes.length) { boxes = candidate; strategy = p.name; }
    }
    if (boxes.length < 2) {
      const components = findCardsByComponents(img);
      if (components.length >= 2) { boxes = components; strategy = `${platform} · connected-frame fallback`; }
    }
  }


  const rowCount = new Set(boxes.map((b) => Math.round(b.y / Math.max(1, H * 0.08)))).size;
  return {
    boxes,
    engine: "builtin",
    strategy,
    confidence: boxes.length >= 2 ? 0.9 : boxes.length === 1 ? 1 : 0,
    notes: boxes.length >= 2 ? [`${boxes.length} complete card(s) detected across ${rowCount} row(s)`] : [],
  };
}

/**
 * Sub-pixel-accurate framing for complete cards found by the blob detector, done on the FULL
 * resolution bitmap. Each side snaps to the card's own border line:
 *  - left/right: the outermost vertical line that is nearly as strong as the strongest one nearby
 *    (ignores the soft glow outside and the artwork edges inside),
 *  - top/bottom: the strongest horizontal line, scored together for every card in the same row
 *    so all cards of a row get identical top and bottom.
 */
function snapCardEdges(full: Img, boxes: Rect[], radius: number): Rect[] {
  const { data, width: W, height: H } = full;
  const lum = (x: number, y: number) => { const o = (y * W + x) * 4; return (data[o] * 77 + data[o + 1] * 150 + data[o + 2] * 29) >> 8; };
  const clampX = (x: number) => Math.max(1, Math.min(W - 2, x));
  const clampY = (y: number) => Math.max(1, Math.min(H - 2, y));
  const vScore = (x: number, y0: number, y1: number) => { let e = 0, n = 0; for (let y = y0; y < y1; y++) { e += Math.abs(lum(clampX(x) + 1, y) - lum(clampX(x) - 1, y)); n++; } return n ? e / n : 0; };
  const hScore = (y: number, x0: number, x1: number) => { let e = 0, n = 0; for (let x = x0; x < x1; x++) { e += Math.abs(lum(x, clampY(y) + 1) - lum(x, clampY(y) - 1)); n++; } return n ? e / n : 0; };

  // rows of cards (same top within a third of a card height)
  const idx = boxes.map((_, i) => i).sort((a, b) => boxes[a].y - boxes[b].y);
  const rows: number[][] = [];
  for (const i of idx) {
    const row = rows.find((r) => Math.abs(boxes[r[0]].y - boxes[i].y) < boxes[r[0]].h * 0.3);
    if (row) row.push(i); else rows.push([i]);
  }
  const out: Rect[] = boxes.map((b) => ({ ...b }));
  for (const row of rows) {
    // top / bottom, aggregated over the row
    const prof = (center: number, spanKey: "t" | "b") => {
      let best = -1, by = center;
      for (let y = center - radius; y <= center + radius; y++) {
        let sc = 0;
        for (const i of row) { const b = boxes[i]; sc += hScore(y, b.x + Math.round(b.w * 0.06), b.x + b.w - Math.round(b.w * 0.06)); }
        if (sc > best) { best = sc; by = y; }
      }
      return by;
    };
    const medTop = [...row.map((i) => boxes[i].y)].sort((a, b) => a - b)[Math.floor(row.length / 2)];
    const medBot = [...row.map((i) => boxes[i].y + boxes[i].h - 1)].sort((a, b) => a - b)[Math.floor(row.length / 2)];
    const T = prof(medTop, "t");
    const B = prof(medBot, "b");
    for (const i of row) {
      const b = boxes[i];
      const y0 = T + Math.round((B - T) * 0.25), y1 = T + Math.round((B - T) * 0.85);
      // left/right: walk in from the plain background; the card starts at the first column whose colour
      // clearly differs from that background on most rows (reads the thin blue frame, ignores glow/shadow)
      const rowsY: number[] = [];
      for (let y = y0; y < y1; y += Math.max(1, Math.round((y1 - y0) / 60))) rowsY.push(y);
      const px = (x: number, y: number) => { const o = (y * W + clampX(x)) * 4; return [data[o], data[o + 1], data[o + 2]]; };
      const bgAt = (xa: number, xb: number) => {
        const acc = [0, 0, 0]; let n = 0;
        for (const y of rowsY) for (let x = xa; x <= xb; x++) { const c = px(x, y); acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; n++; }
        return acc.map((v) => v / Math.max(1, n));
      };
      const farFrom = (x: number, bg: number[]) => {
        let n = 0;
        for (const y of rowsY) { const c = px(x, y); if (Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]) > 40) n++; }
        return n / rowsY.length >= 0.7;
      };
      const side = (guess: number, isLeft: boolean) => {
        const bg = isLeft ? bgAt(guess - radius - 14, guess - radius - 5) : bgAt(guess + radius + 5, guess + radius + 14);
        if (isLeft) { for (let x = guess - radius; x <= guess + radius; x++) if (farFrom(x, bg)) return x; }
        else { for (let x = guess + radius; x >= guess - radius; x--) if (farFrom(x, bg)) return x; }
        return guess;
      };
      const L = side(b.x, true);
      const R = side(b.x + b.w - 1, false);
      if (R - L + 1 > b.w * 0.85 && R - L + 1 < b.w * 1.15) out[i] = { x: L, y: T, w: R - L + 1, h: B - T + 1 };
      else out[i] = { x: b.x, y: T, w: b.w, h: B - T + 1 };
    }
  }
  return out;
}


/** Groups numbers that are within `tol` of their neighbour; returns the group index of every value. */
function clusterIndex(vals: number[], tol: number): number[] {
  const order = vals.map((v, i) => i).sort((i, j) => vals[i] - vals[j]);
  const out = new Array<number>(vals.length);
  let g = -1, prev = -Infinity;
  for (const i of order) {
    if (vals[i] - prev > tol) g++;
    out[i] = g;
    prev = vals[i];
  }
  return out;
}

/**
 * Snaps cluster centres onto an evenly spaced line (centre = a + b * index) by least squares, so the
 * spacing of columns (or rows) is perfectly regular. Falls back to the plain centres when the cards
 * do not look like an even grid.
 */
function fitLattice(centres: number[], pitchGuess: number): number[] {
  if (centres.length < 3) return centres;
  const sorted = centres.map((c, i) => ({ c, i })).sort((p, q) => p.c - q.c);
  const diffs: number[] = [];
  for (let k = 1; k < sorted.length; k++) diffs.push(sorted[k].c - sorted[k - 1].c);
  const base = median(diffs.filter((d) => d < pitchGuess * 1.5));
  const pitch = base && base > pitchGuess * 0.5 ? base : pitchGuess;
  const idx = sorted.map((p) => Math.round((p.c - sorted[0].c) / pitch));
  const n = idx.length;
  const mi = idx.reduce((t, v) => t + v, 0) / n;
  const mc = sorted.reduce((t, p) => t + p.c, 0) / n;
  let num = 0, den = 0;
  idx.forEach((v, k) => { num += (v - mi) * (sorted[k].c - mc); den += (v - mi) * (v - mi); });
  if (!den) return centres;
  const slope = num / den, icpt = mc - slope * mi;
  const fitted = idx.map((v) => icpt + slope * v);
  const worst = Math.max(...fitted.map((f, k) => Math.abs(f - sorted[k].c)));
  if (worst > pitchGuess * 0.2) return centres; // not a regular grid: keep the measured centres
  const out = new Array<number>(centres.length);
  sorted.forEach((p, k) => { out[p.i] = fitted[k]; });
  return out;
}

/**
 * Makes every card of one screenshot 100% identical: the same width and height (the median) AND the
 * same framing. Skins sit on a regular grid, so the box centres are grouped into columns and rows,
 * the columns/rows are fitted onto an evenly spaced lattice, and every box is placed on its lattice
 * point. Per-card detection jitter (1-3 px edge errors) therefore never changes how a card is cropped.
 */
function equalizeBoxes<T extends Rect>(boxes: T[], W: number, H: number): T[] {
  if (boxes.length < 2) return boxes;
  const mw = Math.min(W, median(boxes.map((b) => b.w)));
  const mh = Math.min(H, median(boxes.map((b) => b.h)));
  const cx = boxes.map((b) => b.x + b.w / 2);
  const cy = boxes.map((b) => b.y + b.h / 2);
  const col = clusterIndex(cx, mw * 0.45);
  const row = clusterIndex(cy, mh * 0.45);
  const colIds = [...new Set(col)].sort((p, q) => p - q);
  const rowIds = [...new Set(row)].sort((p, q) => p - q);
  const colMed = colIds.map((g) => median(cx.filter((_, i) => col[i] === g)));
  const rowMed = rowIds.map((g) => median(cy.filter((_, i) => row[i] === g)));
  const colFit = fitLattice(colMed, mw * 1.04);
  const rowFit = fitLattice(rowMed, mh * 1.04);
  return boxes.map((b, i) => {
    const x = Math.max(0, Math.min(W - mw, Math.round(colFit[colIds.indexOf(col[i])] - mw / 2)));
    const y = Math.max(0, Math.min(H - mh, Math.round(rowFit[rowIds.indexOf(row[i])] - mh / 2)));
    return { ...b, x, y, w: mw, h: mh };
  });
}


/**
 * Pure pipeline (no DOM, testable in Node): `small` is the downscaled screenshot used to find the grid,
 * `full` is the original-resolution pixels used to refine every card to pixel accuracy.
 */
export function detectFull(small: Img, full: Img, options: DetectOptions): Omit<DetectResult, "ms"> {
  const res = detectOnImg(small, options);
  if (res.boxes.length === 1 && (res.boxes[0] as Box & { whole?: boolean }).whole) {
    return { ...res, boxes: [{ x: 0, y: 0, w: full.width, h: full.height, score: 1 }], width: full.width, height: full.height };
  }
  const k = full.width / small.width;
  const raws: Rect[] = res.boxes.map((b) => ({
    x: Math.round(b.x * k),
    y: Math.round(b.y * k),
    w: Math.min(full.width, Math.round(b.w * k)),
    h: Math.min(full.height, Math.round(b.h * k)),
  }));
  if (res.strategy.includes("blobs")) {
    const snapped = snapCardEdges(full, raws, Math.max(4, Math.round(k * 3)));
    const boxes = equalizeBoxes(res.boxes.map((b, i) => ({ ...b, x: snapped[i].x, y: snapped[i].y, w: snapped[i].w, h: snapped[i].h })), full.width, full.height);
    return { ...res, boxes, width: full.width, height: full.height };
  }
  const refinedRaw = raws.map((raw) => {
    const m = 4;
    const rx = Math.max(0, raw.x - m), ry = Math.max(0, raw.y - m);
    const rw = Math.min(full.width - rx, raw.w + 2 * m), rh = Math.min(full.height - ry, raw.h + 2 * m);
    const sub = new Uint8ClampedArray(rw * rh * 4);
    for (let y = 0; y < rh; y++) {
      const o = ((ry + y) * full.width + rx) * 4;
      sub.set(full.data.subarray(o, o + rw * 4), y * rw * 4);
    }
    const r = refineCard({ data: sub, width: rw, height: rh }, { x: raw.x - rx, y: raw.y - ry, w: raw.w, h: raw.h });
    return { x: r.x + rx, y: r.y + ry, w: r.w, h: r.h };
  });
  const boxes = equalizeBoxes(res.boxes.map((b, i) => ({ ...b, x: Math.round(refinedRaw[i].x), y: Math.round(refinedRaw[i].y), w: Math.round(refinedRaw[i].w), h: Math.round(refinedRaw[i].h) })), full.width, full.height);
  return { ...res, boxes, width: full.width, height: full.height };
}

/** Detect skin cards in a screenshot. Returned boxes are in the bitmap's own pixel coordinates. */
export async function detectCards(bmp: ImageBitmap, options: DetectOptions = { sensitivity: 1 }): Promise<DetectResult> {
  const t0 = performance.now();
  const scale = Math.min(1, MAX_W / bmp.width);
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h);
  c.width = c.height = 0;
  await new Promise<void>((r) => setTimeout(r, 0)); // let the UI paint the progress text
  const full = document.createElement("canvas");
  full.width = bmp.width;
  full.height = bmp.height;
  const fctx = full.getContext("2d", { willReadFrequently: true })!;
  fctx.drawImage(bmp, 0, 0);
  const fd = fctx.getImageData(0, 0, bmp.width, bmp.height);
  full.width = full.height = 0;
  const res = detectFull({ data: d.data, width: w, height: h }, { data: fd.data, width: bmp.width, height: bmp.height }, options);
  return { ...res, ms: Math.round(performance.now() - t0) };
}
