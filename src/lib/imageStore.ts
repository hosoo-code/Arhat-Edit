"use client";

/* =========================================================================
   ARHAT EDIT — in-memory image store
   -------------------------------------------------------------------------
   User edit images (profile / recall / skins) NEVER leave the browser.
   They are kept as decoded HTMLImageElements + object URLs in a module
   level Map. Nothing is uploaded, persisted, or turned into a shareable
   URL. A page refresh clears everything by design.
   ========================================================================= */

export type StoredImage = {
  id: string;
  el: HTMLImageElement;
  url: string;
  name: string;
  width: number;
  height: number;
};

const images = new Map<string, StoredImage>();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function subscribeImages(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getImage(id: string | null | undefined): StoredImage | null {
  if (!id) return null;
  return images.get(id) ?? null;
}

export function imageCount() {
  return images.size;
}

let seq = 0;
export function uid(prefix = "id") {
  seq += 1;
  return `${prefix}_${Date.now().toString(36)}_${seq.toString(36)}`;
}

const MAX_EDGE = 4096; // only truly huge photos are shrunk; normal screenshots keep their full resolution

/** Load a File into memory. Returns the local id (never a server URL). */
export function addImageFile(file: File): Promise<StoredImage> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Зөвхөн зураг файл оруулна уу."));
      return;
    }
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.decoding = "async";
    el.onload = async () => {
      let finalEl = el;
      let finalUrl = url;
      const big = Math.max(el.naturalWidth, el.naturalHeight);
      if (big > MAX_EDGE) {
        try {
          const scale = MAX_EDGE / big;
          const c = document.createElement("canvas");
          c.width = Math.round(el.naturalWidth * scale);
          c.height = Math.round(el.naturalHeight * scale);
          const ctx = c.getContext("2d")!;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(el, 0, 0, c.width, c.height);
          const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/png"));
          if (blob) {
            const nUrl = URL.createObjectURL(blob);
            const nEl = new Image();
            await new Promise((r, j) => {
              nEl.onload = () => r(null);
              nEl.onerror = j;
              nEl.src = nUrl;
            });
            URL.revokeObjectURL(url);
            finalEl = nEl;
            finalUrl = nUrl;
          }
        } catch {
          /* keep original */
        }
      }
      const rec: StoredImage = {
        id: uid("img"),
        el: finalEl,
        url: finalUrl,
        name: file.name,
        width: finalEl.naturalWidth,
        height: finalEl.naturalHeight,
      };
      images.set(rec.id, rec);
      emit();
      resolve(rec);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Зургийг уншиж чадсангүй."));
    };
    el.src = url;
  });
}

export async function addImageFiles(files: FileList | File[]): Promise<StoredImage[]> {
  const out: StoredImage[] = [];
  for (const f of Array.from(files)) {
    try {
      out.push(await addImageFile(f));
    } catch {
      /* skip broken file */
    }
  }
  return out;
}

/** Drop an image from memory + revoke its object URL. */
export function removeImage(id: string | null | undefined) {
  if (!id) return;
  const rec = images.get(id);
  if (!rec) return;
  URL.revokeObjectURL(rec.url);
  images.delete(id);
  emit();
}

/** Nuke everything (reset / unmount). */
export function clearImages(keep: Set<string> = new Set()) {
  for (const [id, rec] of images) {
    if (keep.has(id)) continue;
    URL.revokeObjectURL(rec.url);
    images.delete(id);
  }
  emit();
}
