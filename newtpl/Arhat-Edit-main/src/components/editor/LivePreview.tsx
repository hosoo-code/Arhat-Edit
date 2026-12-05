"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { EditorState, TemplateConfig } from "@/lib/types";
import { renderShowcase, type FitMode } from "@/lib/render";
import { subscribeImages, imageCount } from "@/lib/imageStore";
import { resolveLocalImage, waitForFonts } from "@/lib/export";

const PREVIEW_MAX_PX = 1500;

export default function LivePreview({
  state,
  tpl,
  fit,
  onFit,
  onReset,
  children,
}: {
  state: EditorState;
  tpl: TemplateConfig;
  fit: FitMode;
  onFit: (f: FitMode) => void;
  onReset: () => void;
  children?: React.ReactNode;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const [fontsReady, setFontsReady] = useState(false);

  // re-render when any image is added / removed
  const imgVersion = useSyncExternalStore(
    (cb) => subscribeImages(cb),
    () => imageCount(),
    () => 0,
  );

  useEffect(() => {
    waitForFonts().then(() => setFontsReady(true));
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);
    const scale = Math.min(dpr, PREVIEW_MAX_PX / tpl.canvas.width);
    const layout = renderShowcase(canvas, {
      state,
      tpl,
      resolve: resolveLocalImage,
      fit,
      scale,
    });
    setDims({ w: layout.width, h: layout.height });
  }, [state, tpl, fit]);

  useEffect(() => {
    const id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [draw, imgVersion, fontsReady]);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [full]);

  const canvasEl = (
    <canvas
      ref={canvasRef}
      className="h-auto w-full rounded-xl shadow-[0_30px_80px_-40px_rgba(0,0,0,1)]"
      style={{ width: `${zoom * 100}%`, maxWidth: "none" }}
    />
  );

  return (
    <div className={full ? "fixed inset-0 z-[100] flex flex-col bg-ink-950/97 backdrop-blur-xl" : "glass p-3 sm:p-4"}>
      <div className="mb-3 flex flex-wrap items-center gap-2 px-1">
        <p className="card-title mr-auto text-[15px]">Live preview</p>
        <span className="chip">
          {dims.w}×{dims.h}px
        </span>

        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
          <button className="h-8 w-8 rounded-lg text-white/70 hover:bg-white/10" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.2).toFixed(2)))}>
            −
          </button>
          <span className="w-12 text-center text-[12px] font-semibold text-white/70">{Math.round(zoom * 100)}%</span>
          <button className="h-8 w-8 rounded-lg text-white/70 hover:bg-white/10" onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(2)))}>
            +
          </button>
        </div>

        <button className="btn-ghost btn-sm" onClick={() => setZoom(1)}>
          Fit
        </button>
        <button className="btn-ghost btn-sm" onClick={() => onFit(fit === "cover" ? "contain" : "cover")}>
          {fit === "cover" ? "Дүүргэх" : "Бүтнээр"}
        </button>
        <button className="btn-ghost btn-sm" onClick={() => setFull((f) => !f)}>
          {full ? "Хаах" : "Бүтэн дэлгэц"}
        </button>
        <button className="btn-danger btn-sm" onClick={onReset}>
          Reset
        </button>
      </div>

      <div
        ref={boxRef}
        className={`checker overflow-auto rounded-2xl border border-white/8 bg-black/40 p-2 ${
          full ? "flex-1" : "max-h-[70vh]"
        }`}
      >
        {canvasEl}
      </div>

      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}
