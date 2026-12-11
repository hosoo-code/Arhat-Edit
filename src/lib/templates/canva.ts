import { CATEGORY_LABEL, type Category } from "../types";
import { prepareSource } from "../resample";
import { CANVAS_W, drawHeaderRemove, drawRemoveControl, srcSize, type DrawOptions, type Layout, type SlotRect, type View } from "./common";

/* =========================================================================
   CANVA template — completely self-contained (own constants, layout, drawing).
   Copied 1:1 from the Canva design "120 skin" (3000x3000 page): skin grid on top, then
   Profile (+ 3 Recall thumbnails + name strip) | Collection | Favorite (+ hero card).
   Editing this file never changes the Classic template.
   ========================================================================= */
// Canva design "120 skin" is a 3000x3000 page. Every number below is read straight from the
// design's elements (x, y, w, h on that page) and scaled to the 1080px canvas.
const C_CARD_RATIO = 2; // skin cards are 150 x 300 on the Canva page
// The skin cards tile with no gap; the thin white outline comes from each card's 1px white stroke.
const CANVA_SKIN_GAP = 0;
// Equal white margin on all four sides of the page; the Canva geometry is scaled into the area inside it.
const C_MARGIN = 14;
const C_INNER_W = CANVAS_W - C_MARGIN * 2;
const CS = C_INNER_W / 3000;
/** Overlays on the lower section: [category, slot index, x, y(rel. to section), w, h] on the 3000px page. */
const C_OVERLAYS: Array<{ cat: Category; index: number; x: number; y: number; w: number; h: number; label: string }> = [
  { cat: "profile", index: 1, x: 1574.0, y: 166.41, w: 151.0, h: 157.12, label: "RECALL 1" },
  { cat: "profile", index: 2, x: 1575.0, y: 343.47, w: 150.0, h: 150.51, label: "RECALL 2" },
  { cat: "profile", index: 3, x: 1569.25, y: 513.98, w: 155.75, h: 163.37, label: "RECALL 3" },
  { cat: "profile", index: 4, x: 335.0, y: 162.0, w: 267.88, h: 48.0, label: "NAME" }, // sits over the ID line of the in-game profile screenshot
  { cat: "favorite", index: 1, x: 2478.16, y: 245.95, w: 293.51, h: 387.96, label: "HERO CARD" },
];

/**
 * Canva layout (1:1 with the Canva design "120 skin"): skin grid on top (Row size = columns,
 * 20 in the design), then Profile 60% | Collection 15% | Favorite 25%, with the three Recall
 * thumbnails + name strip over the Profile and the hero card over the Favorite.
 * Overlay slots come after the base slots so they are drawn (and hit-tested) on top.
 */
export function computeCanvaLayout(rowSize: number, view: View): Layout {
  const slots: SlotRect[] = [];
  const titles: Layout["titles"] = [];
  const columns = Math.max(5, Math.min(35, Math.round(rowSize)));
  const cardW = (C_INNER_W - CANVA_SKIN_GAP * (columns - 1)) / columns;
  const cardH = cardW * C_CARD_RATIO;
  const skinCells = view.filled.skin + (view.showAdd ? 1 : 0);
  const gridRows = Math.max(1, Math.ceil(skinCells / columns));
  const gridH = gridRows * cardH + Math.max(0, gridRows - 1) * CANVA_SKIN_GAP;

  for (let index = 0; index < skinCells; index++) {
    slots.push({
      cat: "skin",
      index,
      x: C_MARGIN + (index % columns) * (cardW + CANVA_SKIN_GAP),
      y: C_MARGIN + Math.floor(index / columns) * (cardH + CANVA_SKIN_GAP),
      w: cardW,
      h: cardH,
    });
  }

  const y0 = C_MARGIN + gridH;
  const sectionH = 987.97 * CS;
  const base: Array<{ cat: Category; x: number; w: number }> = [
    { cat: "profile", x: 0, w: 1800 * CS },
    { cat: "collection", x: 1800 * CS, w: 449.84 * CS },
    { cat: "favorite", x: 2249.84 * CS, w: 750.16 * CS },
  ];
  for (const b of base) {
    if (view.filled[b.cat] > 0 || view.showAdd) {
      slots.push({ cat: b.cat, index: 0, x: C_MARGIN + b.x, y: y0, w: b.w, h: sectionH, header: true });
    }
    // tapping an empty part of a section (when no slot is under the finger) opens its picker
    titles.push({ cat: b.cat, x: C_MARGIN + b.x, y: y0, w: b.w, h: sectionH });
  }
  for (const o of C_OVERLAYS) {
    if (view.filled[o.cat] > o.index || view.showAdd) {
      slots.push({ cat: o.cat, index: o.index, x: C_MARGIN + o.x * CS, y: y0 + o.y * CS, w: o.w * CS, h: o.h * CS, header: true });
    }
  }
  // exported image with no Profile / Collection / Favorite photos: end right after the skins (no blank band)
  const hasLower = view.showAdd || view.filled.profile > 0 || view.filled.collection > 0 || view.filled.favorite > 0;
  return { height: Math.ceil((hasLower ? y0 + sectionH : y0) + C_MARGIN), slots, titles };
}

/** Colors of the cell placeholders. */
interface CellTheme { cellBg: string; imgStroke: string; emptyStroke: string; emptyText: string }
const DARK_CELLS: CellTheme = { cellBg: "#111526", imgStroke: "#ffffff", emptyStroke: "#3b4468", emptyText: "#8d98c4" };

function drawCells(ctx: CanvasRenderingContext2D, L: Layout, o: DrawOptions) {
  for (const s of L.slots) {
    const id = o.slots[s.cat][s.index];
    const img = id ? o.images.get(id) : undefined;
    const isSel = !o.forExport && !!o.selected && o.selected.cat === s.cat && o.selected.index === s.index;
    if (!img && o.forExport) continue; // empty cells are never exported
    ctx.save();
    ctx.fillStyle = DARK_CELLS.cellBg;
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
      // outline widths follow the Canva design's stroke weights (3000px page -> 1080px canvas)
      const lw = s.cat === "skin" ? 0.5 : s.index === 0 ? 0.75 : s.cat === "favorite" ? 1.5 : 0;
      if (lw > 0) {
        ctx.strokeStyle = DARK_CELLS.imgStroke;
        ctx.lineWidth = lw;
        ctx.strokeRect(s.x + lw / 2, s.y + lw / 2, s.w - lw, s.h - lw);
      }
    } else if (!o.forExport) {
      ctx.fillStyle = DARK_CELLS.cellBg;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = DARK_CELLS.emptyStroke;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
      ctx.setLineDash([]);
      ctx.fillStyle = DARK_CELLS.emptyText;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const overlay = C_OVERLAYS.find((c) => c.cat === s.cat && c.index === s.index);
      if (overlay) {
        // small Canva overlay targets (Recall thumbnails, name strip, hero card)
        const cx = s.x + s.w / 2;
        const cy = s.y + s.h / 2;
        if (s.h < 34) {
          ctx.font = `700 ${Math.max(8, Math.round(s.h * 0.5))}px Arial, sans-serif`;
          ctx.fillText(`+ ${overlay.label}`, cx, cy);
        } else {
          ctx.font = `300 ${Math.round(Math.min(s.w, s.h) * 0.42)}px Arial, sans-serif`;
          ctx.fillText("+", cx, cy - 6);
          ctx.font = `700 ${Math.max(8, Math.round(s.w * 0.11))}px Arial, sans-serif`;
          ctx.fillText(overlay.label, cx, cy + Math.min(s.w, s.h) * 0.28);
        }
      } else if (s.cat !== "skin") {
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

export function drawCanva(ctx: CanvasRenderingContext2D, L: Layout, o: DrawOptions) {
  // Canva source page background is white; the unoccupied bottom margin stays white.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, CANVAS_W, L.height);
  // The skin grid area is painted dark so an unfinished last row (or the "+ ADD" row)
  // never leaves a white hole between the skins and the lower section.
  const gridBottom = L.titles[0]?.y ?? 0;
  if (gridBottom > C_MARGIN) {
    ctx.fillStyle = "#0b0e1a";
    ctx.fillRect(C_MARGIN, C_MARGIN, C_INNER_W, gridBottom - C_MARGIN);
  }
  drawCells(ctx, L, o);
}
