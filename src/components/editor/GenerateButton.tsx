"use client";

import { useState } from "react";
import type { EditorState, TemplateConfig } from "@/lib/types";
import type { FitMode } from "@/lib/render";
import { downloadBlob, exportFilename, generateShowcaseBlob, waitForFonts, type ExportFormat } from "@/lib/export";
import PrivacyNotice from "@/components/PrivacyNotice";

/**
 * GENERATE → SAVE. Both steps run entirely in the browser; the resulting
 * blob is kept in memory only and released after the download.
 */
export default function GenerateButton({
  state,
  tpl,
  fit,
  locked,
}: {
  state: EditorState;
  tpl: TemplateConfig;
  fit: FitMode;
  locked?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [format, setFormat] = useState<ExportFormat>("png");
  const [scale, setScale] = useState(2);
  const [result, setResult] = useState<{ url: string; blob: Blob; w: number; h: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    if (locked) return;
    setBusy(true);
    setError(null);
    try {
      await waitForFonts();
      const { blob, width, height } = await generateShowcaseBlob(state, tpl, { fit, scale, format });
      if (result) URL.revokeObjectURL(result.url);
      setResult({ url: URL.createObjectURL(blob), blob, w: width, h: height });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Алдаа гарлаа");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!result) return;
    try {
      await downloadBlob(result.blob, exportFilename(state, format));
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      setError("Хадгалж чадсангүй. Дахин оролдоно уу.");
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-xl border border-white/12">
          {(["png", "jpeg"] as ExportFormat[]).map((f) => (
            <button
              key={f}
              onClick={() => setFormat(f)}
              className={`px-3 py-2 text-[12px] font-semibold uppercase ${
                format === f ? "bg-white/15 text-white" : "text-white/45 hover:bg-white/6"
              }`}
            >
              {f === "png" ? "PNG" : "JPG"}
            </button>
          ))}
        </div>
        <div className="flex overflow-hidden rounded-xl border border-white/12">
          {[1, 2, 3, 4].map((s) => (
            <button
              key={s}
              onClick={() => setScale(s)}
              className={`px-3 py-2 text-[12px] font-semibold ${
                scale === s ? "bg-white/15 text-white" : "text-white/45 hover:bg-white/6"
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
        <span className="chip">{tpl.canvas.width * scale}px өргөн</span>
      </div>

      <button className="btn-primary w-full text-base" onClick={generate} disabled={busy || locked}>
        {busy ? "Үүсгэж байна…" : "Generate Edit"}
      </button>

      {result && (
        <div className="space-y-3 rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.06] p-3">
          <p className="text-[12px] text-emerald-100/80">
            Зураг бэлэн боллоо · {result.w}×{result.h}px · {(result.blob.size / 1024 / 1024).toFixed(2)} MB
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button className="btn-gold flex-1" onClick={save}>
              Хадгалах / Татаж авах
            </button>
            <a className="btn-ghost flex-1 justify-center" href={result.url} target="_blank" rel="noreferrer">
              Шинэ цонхонд харах
            </a>
          </div>
        </div>
      )}

      {error && <p className="text-[13px] text-rose-300">{error}</p>}
      {locked && (
        <p className="text-center text-[12px] text-amber-200/80">
          Таны ARHAT EDIT эрх идэвхгүй байна. Татахын тулд багц идэвхжүүлнэ үү.
        </p>
      )}

      <PrivacyNotice compact />
    </div>
  );
}
