import type { Category, Slots } from "./types";
import { CANVAS_W, removeBadge, srcSize, type DrawOptions, type FitMode, type Layout, type SlotRect, type TemplateId, type View } from "./templates/common";
import { computeClassicLayout, drawClassic } from "./templates/classic";
import { computeCanvaLayout, drawCanva } from "./templates/canva";

/* =========================================================================
   Template registry. Every template shares the same slots (profile / collection /
   favorite / skin) so switching template never loses the user's photos.
   Each template lives in its OWN file and shares no layout / drawing code:
     - src/lib/templates/classic.ts  : header with 3 sections, skins below
     - src/lib/templates/canva.ts    : 120 Skin Canva layout (3000x3000 page)
     - src/lib/templates/common.ts   : only ids, types and the small remove (x) controls
   ========================================================================= */
export { CANVAS_W, removeBadge };
export type { TemplateId, FitMode, DrawOptions, Layout, SlotRect, View };

/** One upload target inside a section (e.g. Profile artwork, Recall 1, Name strip). */
export interface SectionSlotDef { index: number; label: string }
/** A section tab (Profile / Collection / Favorite) as this template offers it. */
export interface SectionDef { cat: Category; label: string; hint?: string; slots: SectionSlotDef[] }

export interface TemplateMeta { id: TemplateId; name: string; tagline: string; preview?: string; defaultRowSize: number; sections: SectionDef[] }

export const TEMPLATES: TemplateMeta[] = [
  { id: "classic", name: "Classic", tagline: "Profile · Collection · Favorite дээд талд, skin доор", defaultRowSize: 10,
    sections: [
      { cat: "profile", label: "Profile", hint: "Дээд талд том зураг (нэг бүтэн зураг, хэмжээгээрээ)", slots: [{ index: 0, label: "Profile" }] },
      { cat: "collection", label: "Collection", slots: [{ index: 0, label: "Collection" }] },
      { cat: "favorite", label: "Favorite", slots: [{ index: 0, label: "Favorite" }] },
    ] },
  { id: "canva-showcase", name: "Canva Layout", tagline: "120 Skin · Profile + Recall · Collection · Favorite (Canva дизайн 1:1)", preview: "/templates/canva-showcase.png", defaultRowSize: 20,
    sections: [
      { cat: "profile", label: "Profile", hint: "Profile зураг + 3 Recall + нэрний зурвас (ID таглана)", slots: [
        { index: 0, label: "Profile" }, { index: 1, label: "Recall 1" }, { index: 2, label: "Recall 2" }, { index: 3, label: "Recall 3" }, { index: 4, label: "Name" },
      ] },
      { cat: "collection", label: "Collection", slots: [{ index: 0, label: "Collection" }] },
      { cat: "favorite", label: "Favorite", hint: "Favorite зураг + Hero card", slots: [{ index: 0, label: "Favorite" }, { index: 1, label: "Hero card" }] },
    ] },
];
export const getTemplateMeta = (id: TemplateId): TemplateMeta => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
export const DEFAULT_TEMPLATE_ID: TemplateId = "classic";
export const isTemplateId = (v: unknown): v is TemplateId => TEMPLATES.some((t) => t.id === v);

const HEADER_CATEGORIES: Category[] = ["profile", "collection", "favorite"];

/**
 * Profile / Collection / Favorite photos are tiled inside their own header section.
 * The bottom skin row is separate: N cards per line (row size), plus one "+ ADD" cell.
 */
export function visibleCounts(slots: Slots, showAdd: boolean, skins?: Record<string, { w: number; h: number }>): View {
  const filled = {} as Record<Category, number>;
  for (const cat of [...HEADER_CATEGORIES, "skin"] as Category[]) {
    let n = 0;
    (slots[cat] ?? []).forEach((id, i) => { if (id) n = i + 1; });
    filled[cat] = n;
  }
  const ratios: Partial<Record<Category, number>> = {};
  for (const cat of HEADER_CATEGORIES) {
    const id = slots[cat]?.[0];
    const sz = id && skins ? skins[id] : undefined;
    if (sz && sz.w > 0 && sz.h > 0) ratios[cat] = sz.h / sz.w;
  }
  return { filled, showAdd, ratios };
}

const EMPTY_VIEW: View = { filled: { profile: 0, collection: 0, favorite: 0, skin: 0 }, showAdd: true };

export function computeLayout(rowSize = 10, view: View = EMPTY_VIEW, templateId: TemplateId = DEFAULT_TEMPLATE_ID): Layout {
  return templateId === "canva-showcase" ? computeCanvaLayout(rowSize, view) : computeClassicLayout(rowSize, view);
}

export function drawTemplate(ctx: CanvasRenderingContext2D, o: DrawOptions) {
  const templateId = o.templateId ?? DEFAULT_TEMPLATE_ID;
  // the drawn layout must match the editor's: feed it the header photos' real sizes
  const sizes: Record<string, { w: number; h: number }> = {};
  for (const cat of HEADER_CATEGORIES) {
    const id = o.slots[cat][0];
    const img = id ? o.images.get(id) : undefined;
    if (id && img) sizes[id] = srcSize(img);
  }
  const L = computeLayout(o.rowSize ?? 10, visibleCounts(o.slots, !o.forExport, sizes), templateId);
  ctx.clearRect(0, 0, CANVAS_W, L.height);
  if (templateId === "canva-showcase") drawCanva(ctx, L, o);
  else drawClassic(ctx, L, o);
}
