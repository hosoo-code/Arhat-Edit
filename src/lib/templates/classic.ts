import { CATEGORY_LABEL, type Category } from "../types";
import { prepareSource } from "../resample";
import { CANVAS_W, drawHeaderRemove, drawRemoveControl, srcSize, type DrawOptions, type Layout, type SlotRect, type View } from "./common";

/* =========================================================================
   CLASSIC template — completely self-contained (own constants, layout, drawing).
   Header with Profile | Collection | Favorite (one whole photo each), skins below.
   Editing this file never changes the Canva template.
   ========================================================================= */
const PAD = 4; // white margin between the black outline and the content (was 8)
const TOP = 4;
const HEADER_H_DEFAULT = 350;
const HEADER_H = HEADER_H_DEFAULT;
const OUTER_BOTTOM = 6;
const GAP = 2;
const CARD_RATIO = 1.8; // portrait skin-card proportions (height / width)
const CATEGORY_ORDER: Category[] = ["profile", "collection", "favorite"]; // header sections
const CATEGORY_WIDTHS: Record<string, number> = { profile: 0.55, collection: 0.2, favorite: 0.25 };
// The classic header shows ONE whole photo per section.
const CLASSIC_MAX: Record<string, number> = { profile: 1, collection: 1, favorite: 1 };

export function computeClassicLayout(rowSize: number, view: View): Layout {
  const slots: SlotRect[] = [];
  const titles: Layout["titles"] = [];
  const usableW = CANVAS_W - PAD * 2;
  const n = Math.max(5, Math.min(35, Math.round(rowSize)));
  const cardW = (usableW - GAP * (n - 1)) / n;
  const cardH = cardW * CARD_RATIO;
  // Header: ONE whole photo per section. All three share one height and each section's width
  // follows its own photo's proportions, so every photo fills its box exactly (no crop, no bars).
  const SEP = 3;
  const DEFAULT_ASPECT: Record<string, number> = { profile: 2.2, collection: 0.6, favorite: 0.75 }; // width / height of an empty section
  const known = CATEGORY_ORDER.some((c) => view.filled[c] > 0 && !!view.ratios?.[c]);
  const widths: Record<string, number> = {};
  let headerH = HEADER_H;
  if (known) {
    const asp = (c: Category) => (view.filled[c] > 0 && view.ratios?.[c] ? 1 / (view.ratios[c] as number) : DEFAULT_ASPECT[c]);
    const sum = CATEGORY_ORDER.reduce((t, c) => t + asp(c), 0);
    const boxH = Math.min(760, Math.max(160, (usableW - SEP * 2) / sum));
    const raw = CATEGORY_ORDER.map((c) => asp(c) * boxH);
    const f = (usableW - SEP * 2) / raw.reduce((t, v) => t + v, 0); // only differs from 1 when the height was clamped
    CATEGORY_ORDER.forEach((c, i) => { widths[c] = raw[i] * f; });
    headerH = Math.round(TOP + boxH);
  } else {
    for (const c of CATEGORY_ORDER) widths[c] = usableW * CATEGORY_WIDTHS[c] - (c === "favorite" ? 0 : SEP);
  }
  let sectionX = PAD;
  for (const cat of CATEGORY_ORDER) {
    const w = widths[cat];
    titles.push({ cat, x: sectionX, y: 0, w: w + (cat === "favorite" ? 0 : SEP / 2) });
    if (Math.min(view.filled[cat], CLASSIC_MAX[cat]) > 0) {
      slots.push({ cat, index: 0, x: sectionX, y: TOP, w, h: headerH - TOP, header: true });
    }
    sectionX += w + SEP;
  }

  const cells = view.filled.skin + (view.showAdd ? 1 : 0);
  const rows = Math.max(1, Math.ceil(cells / n));
  for (let g = 0; g < cells; g++) {
    slots.push({ cat: "skin", index: g, x: PAD + (g % n) * (cardW + GAP), y: headerH + Math.floor(g / n) * (cardH + GAP), w: cardW, h: cardH });
  }
  const height = Math.ceil(headerH + rows * cardH + Math.max(0, rows - 1) * GAP + OUTER_BOTTOM);
  return { height, headerH, slots, titles };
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
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, CANVAS_W - 4, height - 4);
}

function drawHeader(ctx: CanvasRenderingContext2D, L: Layout, forExport: boolean, covered: Record<Category, boolean>) {
  const HEADER_H = L.headerH ?? HEADER_H_DEFAULT;
  ctx.fillStyle = "#f7f5ff";
  ctx.fillRect(PAD, TOP, CANVAS_W - PAD * 2, HEADER_H - TOP);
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
      ctx.moveTo(t.x + t.w, TOP + 4);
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

/** Colors of the cell placeholders. */
interface CellTheme { cellBg: string; imgStroke: string; emptyStroke: string; emptyText: string }
const LIGHT_CELLS: CellTheme = { cellBg: "#ffffff", imgStroke: "rgba(255,255,255,.45)", emptyStroke: "#d5d0df", emptyText: "#777181" };

function drawCells(ctx: CanvasRenderingContext2D, L: Layout, o: DrawOptions) {
  for (const s of L.slots) {
    const id = o.slots[s.cat][s.index];
    const img = id ? o.images.get(id) : undefined;
    const isSel = !o.forExport && !!o.selected && o.selected.cat === s.cat && o.selected.index === s.index;
    if (!img && o.forExport) continue; // empty cells are never exported
    ctx.save();
    ctx.fillStyle = LIGHT_CELLS.cellBg;
    ctx.fillRect(s.x, s.y, s.w, s.h);

    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(s.x, s.y, s.w, s.h);
      ctx.clip();
      const { w: iw, h: ih } = srcSize(img);
      if (iw && ih) {
        // Classic Profile: show the whole screenshot at its own proportions (no cropping, no tiling)
        const whole = s.header; // every header photo is shown whole
        const k = whole ? Math.min(s.w / iw, s.h / ih) : Math.max(s.w / iw, s.h / ih);
        const dw = iw * k;
        const dh = ih * k;
        ctx.imageSmoothingQuality = "high";
        const t = ctx.getTransform().a || 1;
        ctx.drawImage(prepareSource(img, dw * t, dh * t), s.x + (s.w - dw) / 2, s.y + (s.h - dh) / 2, dw, dh);
      }
      ctx.restore();
      if (!o.forExport) { if (s.header) drawHeaderRemove(ctx, s); else drawRemoveControl(ctx, s.x, s.y, s.w); }
      // thin 1px outline around every image
      const lw = 1;
      if (lw > 0) {
        ctx.strokeStyle = LIGHT_CELLS.imgStroke;
        ctx.lineWidth = lw;
        ctx.strokeRect(s.x + lw / 2, s.y + lw / 2, s.w - lw, s.h - lw);
      }
    } else if (!o.forExport) {
      ctx.fillStyle = LIGHT_CELLS.cellBg;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = LIGHT_CELLS.emptyStroke;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
      ctx.setLineDash([]);
      ctx.fillStyle = LIGHT_CELLS.emptyText;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (s.cat !== "skin") {
        // Large section placeholder (Canva layout): section name + "+ ADD".
        const label = CATEGORY_LABEL[s.cat].toUpperCase();
        const fs = Math.max(11, Math.min(28, (s.w - 16) / (label.length * 0.68)));
        // Favorite keeps its centre free for the hero-card overlay slot
        const ly = s.cat === "favorite" ? s.y + 36 : s.y + s.h / 2 - 16;
        ctx.font = `800 ${Math.round(fs)}px Arial, sans-serif`;
        ctx.fillText(label, s.x + s.w / 2, ly);
        ctx.font = `700 ${Math.round(Math.min(20, fs * 0.72))}px Arial, sans-serif`;
        ctx.fillText("+ ADD", s.x + s.w / 2, ly + Math.min(36, fs * 1.3));
      } else {
        const k = Math.min(1, s.w / 100);
        ctx.font = `300 ${Math.round(48 * k)}px Arial`;
        ctx.fillText("+", s.x + s.w / 2, s.y + s.h / 2 - 8 * k);
        ctx.font = `600 ${Math.max(10, Math.round(15 * k))}px Arial`;
        ctx.fillText("ADD", s.x + s.w / 2, s.y + s.h / 2 + 25 * k);
      }
    }

    if (isSel) {
      ctx.strokeStyle = "#d52e58";
      ctx.lineWidth = 7;
      ctx.strokeRect(s.x + 3, s.y + 3, s.w - 6, s.h - 6);
    }
    ctx.restore();
  }
}

export function drawClassic(ctx: CanvasRenderingContext2D, L: Layout, o: DrawOptions) {
  drawBackground(ctx, L.height);
  drawHeader(ctx, L, o.forExport, { profile: !!o.slots.profile[0], collection: !!o.slots.collection[0], favorite: !!o.slots.favorite[0], skin: false });
  drawCells(ctx, L, o);
}
