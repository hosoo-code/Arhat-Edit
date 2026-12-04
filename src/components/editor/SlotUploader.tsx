"use client";

import { useRef, useState } from "react";
import { addImageFile, getImage } from "@/lib/imageStore";

/**
 * Predefined header slot (Profile / Recall).
 * NO crop UI: the user picks an already prepared image and it is fitted
 * into the slot automatically.
 */
export default function SlotUploader({
  kind,
  imageId,
  onPick,
  onRemove,
  aspect = "3 / 4",
}: {
  kind: "PROFILE" | "RECALL";
  imageId: string | null;
  onPick: (id: string) => void;
  onRemove: () => void;
  aspect?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const img = getImage(imageId);

  async function handle(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setErr(null);
    try {
      const rec = await addImageFile(files[0]);
      onPick(rec.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Алдаа гарлаа");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="label mb-0">{kind}</span>
        {img && <span className="chip">{img.width}×{img.height}</span>}
      </div>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`relative w-full overflow-hidden rounded-2xl border-2 transition ${
          img
            ? "border-arhat-cyan/45 bg-black/40"
            : "border-dashed border-white/20 bg-white/[0.03] hover:border-arhat-cyan/50 hover:bg-white/[0.06]"
        }`}
        style={{ aspectRatio: aspect }}
      >
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img.url} alt={kind} className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center">
            <span className="text-2xl text-white/40">＋</span>
            <span className="font-display text-[13px] uppercase tracking-[.2em] text-white/70">{kind}</span>
            <span className="text-[11px] uppercase tracking-[.12em] text-white/40">Зураг оруулах</span>
          </span>
        )}
        {busy && (
          <span className="absolute inset-0 grid place-items-center bg-black/60 text-xs text-white">
            Уншиж байна…
          </span>
        )}
      </button>

      <div className="flex gap-2">
        <button className="btn-ghost btn-sm flex-1" onClick={() => inputRef.current?.click()}>
          {img ? "Зураг солих" : "Зураг оруулах"}
        </button>
        {img && (
          <button className="btn-danger btn-sm" onClick={onRemove}>
            Устгах
          </button>
        )}
      </div>

      {err && <p className="text-[12px] text-rose-300">{err}</p>}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handle(e.target.files)}
      />
    </div>
  );
}
