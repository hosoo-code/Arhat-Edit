import { CATEGORY_LABEL, SLOT_COUNTS, type Category, type ProfileInfo, type Slots } from "./types";
import { prepareSource } from "./resample";

/** Lynx Edit-style showcase: one shared grid split into Profile / Collection / Favorite zones. */
export const CANVAS_W = 1080;
const PAD = 8;
const HEADER_H = 350; // tall header: the first photo of each section is shown here as a large cover
const OUTER_BOTTOM = 12;
const GAP = 2;
const CARD_RATIO = 1.8; // portrait skin-card proportions (height / width)
const CATEGORY_ORDER: Category[] = ["profile", "collection", "favorite"]; // header sections
const CATEGORY_WIDTHS: Record<string, number> = { profile: 0.55, collection: 0.2, favorite: 0.25 };

export interface SlotRect { cat: Category; index: number; x: number; y: number; w: number; h: number; header?: boolean }
export interface Layout { height: number; slots: SlotRect[]; titles: Array<{ cat: Category; x: number; y: number; w: number }> }
export interface View { filled: Record<Category, number>; showAdd: boolean }

/**
 * Profile / Collection / Favorite photos are tiled inside their own header section.
 * The bottom skin row is separate: N cards per line (row size), plus one "+ ADD" cell.
 */
export function visibleCounts(slots: Slots, showAdd: boolean): View {
  const filled = {} as Record<Category, number>;
  for (const cat of [...CATEGORY_ORDER, "skin"] as Category[]) {
    let n = 0;
    (slots[cat] ?? []).forEach((id, i) => { if (id) n = i + 1; });
    filled[cat] = n;
  }
  return { filled, showAdd };
}

/** Size of the remove (x) badge for a card of this width. */
export const removeBadge = (cardW: number) => Math.min(76, Math.max(34, cardW * 0.62));

export function computeLayout(rowSize = 10, view: View = { filled: { profile: 0, collection: 0, favorite: 0, skin: 0 }, showAdd: true }): Layout {
  const slots: SlotRect[] = [];
  const titles: Layout["titles"] = [];
  const usableW = CANVAS_W - PAD * 2;
  const n = Math.max(5, Math.min(35, Math.round(rowSize)));
  const cardW = (usableW - GAP * (n - 1)) / n;
  const cardH = cardW * CARD_RATIO;

  let sectionX = PAD;
  for (const cat of CATEGORY_ORDER) {
    const w = usableW * CATEGORY_WIDTHS[cat];
    titles.push({ cat, x: sectionX, y: 0, w });
    const count = view.filled[cat];
    if (count > 0) {
      // tile every photo of this section inside its header area
      const cols = Math.ceil(Math.sqrt(count));
      const rows = Math.ceil(count / cols);
      const HG = 3;
      const areaW = w - 3;
      const areaH = HEADER_H - 8;
      const tw = (areaW - HG * (cols - 1)) / cols;
      const th = (areaH - HG * (rows - 1)) / rows;
      for (let i = 0; i < count; i++) {
        slots.push({ cat, index: i, x: sectionX + (i % cols) * (tw + HG), y: 8 + Math.floor(i / cols) * (th + HG), w: tw, h: th, header: true });
      }
    }
    sectionX += w;
  }

  const cells = view.filled.skin + (view.showAdd ? 1 : 0);
  const rows = Math.max(1, Math.ceil(cells / n));
  for (let g = 0; g < cells; g++) {
    slots.push({ cat: "skin", index: g, x: PAD + (g % n) * (cardW + GAP), y: HEADER_H + Math.floor(g / n) * (cardH + GAP), w: cardW, h: cardH });
  }
  const height = Math.ceil(HEADER_H + rows * cardH + Math.max(0, rows - 1) * GAP + OUTER_BOTTOM);
  return { height, slots, titles };
}

export type FitMode = "cover" | "contain";
export interface DrawOptions {
  slots: Slots;
  images: Map<string, CanvasImageSource & { width?: number; height?: number }>;
  info: ProfileInfo;
  fit: FitMode;
  selected: { cat: Category; index: number } | null;
  forExport: boolean;
  rowSize?: number;
  /** show the "+ ADD" cell and tap hints (editor preview only) */
  active?: Category | null;
}

function srcSize(img: CanvasImageSource & { width?: number; height?: number }) {
  const a = img as unknown as { naturalWidth?: number; naturalHeight?: number; width: number; height: number };
  return { w: a.naturalWidth || a.width, h: a.naturalHeight || a.height };
}

function drawBackground(ctx: CanvasRenderingContext2D, height: number) {
  ctx.fillStyle = "#f7f5ff";
  ctx.fillRect(0, 0, CANVAS_W, height);
  ctx.fillStyle = "rgba(91,78,120,.12)";
  for (let y = 12; y < height; y += 38) {
    for (let x = 12; x < CANVAS_W; x += 38) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.strokeStyle = "#17141d";
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, CANVAS_W - 6, height - 6);
}

function drawHeader(ctx: CanvasRenderingContext2D, L: Layout, forExport: boolean, covered: Record<Category, boolean>) {
  ctx.fillStyle = "#f7f5ff";
  ctx.fillRect(PAD, 8, CANVAS_W - PAD * 2, HEADER_H - 8);
  for (const t of L.titles) {
    if (covered[t.cat]) continue;
    ctx.fillStyle = "#5c5868";
    ctx.font = "800 31px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(CATEGORY_LABEL[t.cat].toUpperCase(), t.x + t.w / 2, HEADER_H * 0.56);
    if (!forExport) {
      // tap hint: the section title is a button that opens the photo picker
      ctx.fillStyle = "#8b8498";
      ctx.font = "700 22px Arial, sans-serif";
      ctx.fillText("+ ADD", t.x + t.w / 2, HEADER_H * 0.56 + 40);
    }
    if (t.cat !== "favorite") {
      ctx.strokeStyle = "rgba(255,255,255,.95)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(t.x + t.w, 12);
      ctx.lineTo(t.x + t.w, HEADER_H - 2);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = "rgba(30,25,40,.10)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, HEADER_H);
  ctx.lineTo(CANVAS_W - PAD, HEADER_H);
  ctx.stroke();
}

function drawRemoveControl(ctx: CanvasRenderingContext2D, x: number, y: number, cardW: number) {
  const r = Math.min(30, cardW * 0.3);
  const cx = x + cardW - r - 4;
  const cy = y + r + 4;
  ctx.save();
  ctx.fillStyle = "rgba(18,17,24,.85)";
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.stroke();
  const k = r * 0.33;
  ctx.lineWidth = Math.max(2, r * 0.13);
  ctx.beginPath();
  ctx.moveTo(cx - k, cy - k); ctx.lineTo(cx + k, cy + k);
  ctx.moveTo(cx + k, cy - k); ctx.lineTo(cx - k, cy + k);
  ctx.stroke();
  ctx.restore();
}

function drawHeaderRemove(ctx: CanvasRenderingContext2D, s: SlotRect) {
  const r = Math.min(30, s.w * 0.22);
  const cx = s.x + s.w - r - 8;
  const cy = s.y + r + 8;
  ctx.save();
  ctx.fillStyle = "rgba(18,17,24,.85)";
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy - 10); ctx.lineTo(cx + 10, cy + 10);
  ctx.moveTo(cx + 10, cy - 10); ctx.lineTo(cx - 10, cy + 10);
  ctx.stroke();
  ctx.restore();
}

export function drawTemplate(ctx: CanvasRenderingContext2D, o: DrawOptions) {
  const L = computeLayout(o.rowSize ?? 10, visibleCounts(o.slots, !o.forExport));
  ctx.clearRect(0, 0, CANVAS_W, L.height);
  drawBackground(ctx, L.height);
  drawHeader(ctx, L, o.forExport, { profile: !!o.slots.profile[0], collection: !!o.slots.collection[0], favorite: !!o.slots.favorite[0], skin: false });

  for (const s of L.slots) {
    const id = o.slots[s.cat][s.index];
    const img = id ? o.images.get(id) : undefined;
    const isSel = !o.forExport && !!o.selected && o.selected.cat === s.cat && o.selected.index === s.index;
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(s.x, s.y, s.w, s.h);

    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(s.x, s.y, s.w, s.h);
      ctx.clip();
      const { w: iw, h: ih } = srcSize(img);
      if (iw && ih) {
        const k = Math.max(s.w / iw, s.h / ih); // always fill the whole cell
        const dw = iw * k;
        const dh = ih * k;
        ctx.imageSmoothingQuality = "high";
        const t = ctx.getTransform().a || 1;
        ctx.drawImage(prepareSource(img, dw * t, dh * t), s.x + (s.w - dw) / 2, s.y + (s.h - dh) / 2, dw, dh);
      }
      ctx.restore();
      if (!o.forExport) { if (s.header) drawHeaderRemove(ctx, s); else drawRemoveControl(ctx, s.x, s.y, s.w); }
      ctx.strokeStyle = "rgba(255,255,255,.45)";
      ctx.lineWidth = 1;
      ctx.strokeRect(s.x + .5, s.y + .5, s.w - 1, s.h - 1);
    } else if (!o.forExport) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = "#d5d0df";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
      ctx.setLineDash([]);
      ctx.fillStyle = "#777181";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const k = Math.min(1, s.w / 100);
      ctx.font = `300 ${Math.round(48 * k)}px Arial`;
      ctx.fillText("+", s.x + s.w / 2, s.y + s.h / 2 - 8 * k);
      ctx.font = `600 ${Math.max(10, Math.round(15 * k))}px Arial`;
      ctx.fillText("ADD", s.x + s.w / 2, s.y + s.h / 2 + 25 * k);
    }

    if (isSel) {
      ctx.strokeStyle = "#d52e58";
      ctx.lineWidth = 7;
      ctx.strokeRect(s.x + 3, s.y + 3, s.w - 6, s.h - 6);
    }
    ctx.restore();
  }
}
