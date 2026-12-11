import type { Category, ProfileInfo, Slots } from "../types";

/* Pieces shared by every template: ids, geometry types, the draw options and the small
   remove (x) controls. Nothing here is specific to one template's look or layout. */
export type TemplateId = "classic" | "canva-showcase";
export const CANVAS_W = 1080;

export interface SlotRect { cat: Category; index: number; x: number; y: number; w: number; h: number; header?: boolean }
export interface Layout { height: number; headerH?: number; slots: SlotRect[]; titles: Array<{ cat: Category; x: number; y: number; w: number; h?: number }> }
export interface View { filled: Record<Category, number>; showAdd: boolean; /** header photo height / width per section (classic sizes its header from these) */ ratios?: Partial<Record<Category, number>> }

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
  templateId?: TemplateId;
}

/** Size of the remove (x) badge for a card of this width. */
export const removeBadge = (cardW: number) => Math.min(76, Math.max(34, cardW * 0.62));

export function srcSize(img: CanvasImageSource & { width?: number; height?: number }) {
  const a = img as unknown as { naturalWidth?: number; naturalHeight?: number; width: number; height: number };
  return { w: a.naturalWidth || a.width, h: a.naturalHeight || a.height };
}

export function drawRemoveControl(ctx: CanvasRenderingContext2D, x: number, y: number, cardW: number) {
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

export function drawHeaderRemove(ctx: CanvasRenderingContext2D, s: SlotRect) {
  const r = Math.min(30, s.w * 0.22, s.h * 0.22);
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
