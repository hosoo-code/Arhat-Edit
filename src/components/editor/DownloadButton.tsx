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

  async function run() {
    if (locked) return;
    setBusy(true);
    try {
      await waitForFonts();
      const { blob } = await generateShowcaseBlob(state, tpl, { fit, scale: 2, format: "png" });
      downloadBlob(blob, exportFilename(state, "png"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className={`btn-gold ${className}`} onClick={run} disabled={busy || locked}>
      {busy ? "Бэлдэж байна…" : "ТАТАЖ АВАХ"}
    </button>
  );
}
