"use client";

import { renderShowcase } from "@/lib/render";
import { getImage } from "@/lib/imageStore";
import type { EditorState, TemplateConfig } from "@/lib/types";
import type { FitMode } from "@/lib/render";

export const resolveLocalImage = (id: string | null | undefined) => {
  const rec = getImage(id);
  return rec ? { width: rec.width, height: rec.height, el: rec.el as CanvasImageSource } : null;
};

export type ExportFormat = "png" | "jpeg";

/**
 * Renders the final showcase 100% client-side and returns a Blob that only
 * lives in browser memory. Nothing is uploaded anywhere.
 */
export async function generateShowcaseBlob(
  state: EditorState,
  tpl: TemplateConfig,
  opts: { fit?: FitMode; scale?: number; format?: ExportFormat; quality?: number } = {},
): Promise<{ blob: Blob; width: number; height: number }> {
  const { fit = "cover", scale = 2, format = "png", quality = 1 } = opts;
  const canvas = document.createElement("canvas");
  renderShowcase(canvas, { state, tpl, resolve: resolveLocalImage, fit, scale });
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, format === "png" ? "image/png" : "image/jpeg", quality),
  );
  const size = { width: canvas.width, height: canvas.height };
  // release the backing store as soon as possible
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error("Зураг үүсгэж чадсангүй.");
  return { blob, ...size };
}

/** Save generated images with an iOS share-sheet path and a normal browser download elsewhere. */
export async function downloadBlob(blob: Blob, filename: string) {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  if (isIOS && typeof navigator.share === "function") {
    const file = new File([blob], filename, { type: blob.type || "image/png" });
    if (typeof navigator.canShare !== "function" || navigator.canShare({ files: [file] })) {
      // Must be called directly from the user's tap; iOS then offers “Save Image”.
      await navigator.share({ files: [file], title: filename });
      return;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Keep the object URL alive long enough for mobile browsers to consume it.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function exportFilename(state: EditorState, format: ExportFormat) {
  const name =
    state.info.find((f) => f.id === "name")?.value?.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 40) || "arhat-edit";
  const stamp = new Date().toISOString().slice(0, 10);
  return `${name}-${stamp}.${format === "png" ? "png" : "jpg"}`;
}

/** Ensure canvas text uses the real webfonts before rendering. */
export async function waitForFonts() {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  try {
    await Promise.all([
      document.fonts.load("700 64px Oswald"),
      document.fonts.load("700 24px Inter"),
      document.fonts.load("600 18px Inter"),
    ]);
    await document.fonts.ready;
  } catch {
    /* fonts are optional */
  }
}
