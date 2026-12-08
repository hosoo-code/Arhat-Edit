"use client";

import { useState } from "react";
import type { EditorState, TemplateConfig } from "@/lib/types";
import type { FitMode } from "@/lib/render";
import { downloadBlob, exportFilename, generateShowcaseBlob, waitForFonts } from "@/lib/export";

/** One-tap "ТАТАЖ АВАХ": generate + save in a single action (mobile friendly). */
export default function DownloadButton({
  state,
  tpl,
  fit,
  locked,
  className = "",
}: {
  state: EditorState;
  tpl: TemplateConfig;
  fit: FitMode;
  locked?: boolean;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [readyBlob, setReadyBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (locked) return;
    setBusy(true);
    setError(null);
    setReadyBlob(null);
    try {
      await waitForFonts();
      const { blob } = await generateShowcaseBlob(state, tpl, { fit, scale: 2, format: "png" });
      setReadyBlob(blob);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Зураг үүсгэхэд алдаа гарлаа.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!readyBlob) return;
    try {
      await downloadBlob(readyBlob, exportFilename(state, "png"));
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      setError("Хадгалж чадсангүй. Дахин оролдоно уу.");
    }
  }

  return (
    <div className={`space-y-2 ${className}`}>
      <button className="btn-gold w-full" onClick={readyBlob ? save : run} disabled={busy || locked}>
        {busy ? "Бэлдэж байна…" : readyBlob ? "ЗУРГИЙГ ХАДГАЛАХ" : "ТАТАЖ АВАХ"}
      </button>
      {readyBlob && <p className="text-xs text-center">Зураг бэлэн. iPhone дээр “Зургийг хадгалах” гэж сонгоно уу.</p>}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
