"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { AccessState, EditorState, SkinRow as SkinRowType, TemplateConfig } from "@/lib/types";
import type { FitMode } from "@/lib/render";
import { skinTotal } from "@/lib/render";
import { defaultState } from "@/lib/defaults";
import { clearImages } from "@/lib/imageStore";
import { getTemplate, TEMPLATES } from "@/templates";
import AccountInfo from "./AccountInfo";
import ProfileUploader from "./ProfileUploader";
import RecallUploader from "./RecallUploader";
import SkinRowManager from "./SkinRowManager";
import TemplateSelector from "./TemplateSelector";
import LivePreview from "./LivePreview";
import GenerateButton from "./GenerateButton";
import DownloadButton from "./DownloadButton";
import Link from "next/link";

const STORAGE_KEY = "arhat-edit:draft:v1";

type Tab = "info" | "images" | "skins" | "template";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "info", label: "Мэдээлэл", icon: "📝" },
  { id: "images", label: "Profile / Recall", icon: "🖼️" },
  { id: "skins", label: "Skins", icon: "🎴" },
  { id: "template", label: "Загвар", icon: "🎨" },
];

export default function AccountEditor({
  access,
  remoteTemplates = [],
}: {
  access: AccessState;
  remoteTemplates?: TemplateConfig[];
}) {
  const [state, setState] = useState<EditorState>(() => defaultState());
  const [fit, setFit] = useState<FitMode>("cover");
  const [tab, setTab] = useState<Tab>("info");
  const [sheet, setSheet] = useState(false); // mobile preview sheet
  const [hydrated, setHydrated] = useState(false);

  const templates = useMemo(() => [...remoteTemplates, ...TEMPLATES], [remoteTemplates]);
  const tpl = useMemo(() => getTemplate(state.templateId, remoteTemplates), [state.templateId, remoteTemplates]);
  const total = skinTotal(state);
  const locked = !access.active;

  /* -------- text-only draft persistence (images stay in memory) -------- */
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as EditorState;
        // images are never persisted: strip every image reference
        saved.profileImageId = null;
        saved.recallImageId = null;
        saved.rows = (saved.rows ?? []).map((r) => ({ ...r, slots: r.slots.map((s) => ({ ...s, imageId: null })) }));
        setState({ ...defaultState(), ...saved });
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => {
      const copy: EditorState = {
        ...state,
        profileImageId: null,
        recallImageId: null,
        rows: state.rows.map((r) => ({ ...r, slots: r.slots.map((s) => ({ ...s, imageId: null })) })),
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(copy));
      } catch {
        /* quota */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [state, hydrated]);

  /* -------- warn before leaving with unsaved images -------- */
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      const hasImages = state.profileImageId || state.recallImageId || state.rows.some((r) => r.slots.some((s) => s.imageId));
      if (hasImages) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [state]);

  const patch = useCallback((p: Partial<EditorState>) => setState((s) => ({ ...s, ...p })), []);
  const setRows = useCallback((rows: SkinRowType[]) => patch({ rows }), [patch]);

  function reset() {
    if (!confirm("Бүх мэдээлэл болон оруулсан зургийг цэвэрлэх үү?")) return;
    clearImages();
    setState(defaultState());
  }

  const previewBlock = (
    <LivePreview state={state} tpl={tpl} fit={fit} onFit={setFit} onReset={reset}>
      <GenerateButton state={state} tpl={tpl} fit={fit} locked={locked} />
    </LivePreview>
  );

  return (
    <div className="section-pad py-6">
      {/* status strip -------------------------------------------------- */}
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-3xl border border-white/10 bg-white/[0.04] p-4">
        <div className="mr-auto">
          <h1 className="font-display text-2xl uppercase tracking-[.16em] text-white">Account Editor</h1>
          <p className="mt-1 text-[12px] text-white/45">
            Зургаа урьдчилан crop хийж бэлдээд оруулна. Энд crop editor байхгүй.
          </p>
        </div>
        <span className="chip border-arhat-cyan/30 text-arhat-cyan">SKINS — {total}</span>
        {access.demo ? (
          <span className="chip border-amber-300/30 text-amber-200">DEMO горим</span>
        ) : access.active ? (
          <span className="chip border-emerald-300/30 text-emerald-200">
            Эрх идэвхтэй{access.daysLeft != null ? ` · ${access.daysLeft} хоног` : ""}
          </span>
        ) : (
          <Link href="/plans" className="btn-gold btn-sm">
            Эрх идэвхжүүлэх
          </Link>
        )}
      </div>

      {locked && (
        <div className="mb-5 rounded-3xl border border-amber-300/30 bg-amber-400/[0.08] p-4 text-[13px] text-amber-100">
          Таны ARHAT EDIT эрх идэвхгүй байна. Та editor-ийг чөлөөтэй туршиж болно, гэхдээ эцсийн зургийг татахын
          тулд багц идэвхжүүлэх шаардлагатай.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(430px,46%)] xl:grid-cols-[minmax(0,1fr)_minmax(520px,44%)]">
        {/* ---------------- controls ---------------- */}
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-1 hide-scrollbar">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`shrink-0 rounded-2xl border px-4 py-2.5 text-[13px] font-semibold transition ${
                  tab === t.id
                    ? "border-arhat-cyan/50 bg-arhat-cyan/12 text-white"
                    : "border-white/10 bg-white/[0.03] text-white/55 hover:text-white"
                }`}
              >
                <span className="mr-1.5">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>

          <div className="glass p-4 sm:p-5">
            {tab === "info" && (
              <AccountInfo
                info={state.info}
                stats={state.stats}
                watermark={state.watermark}
                onInfo={(info) => patch({ info })}
                onStats={(stats) => patch({ stats })}
                onWatermark={(watermark) => patch({ watermark })}
              />
            )}

            {tab === "images" && (
              <div className="space-y-5">
                <div>
                  <p className="card-title">Profile & Recall</p>
                  <p className="mt-1 text-[12px] text-white/45">
                    Урьдчилан бэлдсэн зургаа сонгоход слотод автоматаар тохирно.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-4 sm:max-w-md">
                  <ProfileUploader
                    imageId={state.profileImageId}
                    onPick={(id) => patch({ profileImageId: id })}
                    onRemove={() => patch({ profileImageId: null })}
                  />
                  <RecallUploader
                    imageId={state.recallImageId}
                    onPick={(id) => patch({ recallImageId: id })}
                    onRemove={() => patch({ recallImageId: null })}
                  />
                </div>
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <label className="flex items-center gap-3 text-[13px] text-white/70">
                    <input
                      type="checkbox"
                      checked={state.showEmptyPlaceholders}
                      onChange={(e) => patch({ showEmptyPlaceholders: e.target.checked })}
                      className="h-5 w-5 accent-[#8b5cf6]"
                    />
                    Хоосон слотод “+ SKIN ЗУРАГ ОРУУЛАХ” текст харуулах (унтраавал “НЭМЭЭГҮЙ — ХООСОН БАЙНА”)
                  </label>
                </div>
              </div>
            )}

            {tab === "skins" && <SkinRowManager rows={state.rows} onRows={setRows} total={total} />}

            {tab === "template" && (
              <TemplateSelector templates={templates} value={state.templateId} onChange={(templateId) => patch({ templateId })} />
            )}
          </div>
        </div>

        {/* ---------------- preview (desktop) ---------------- */}
        <div className="hidden lg:block">
          <div className="sticky top-[88px]">{previewBlock}</div>
        </div>
      </div>

      {/* ---------------- preview (mobile bottom sheet) ---------------- */}
      <div className="lg:hidden">
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink-950/92 p-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-xl">
          <div className="flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => setSheet(true)}>
              Preview үзэх
            </button>
            <DownloadButton state={state} tpl={tpl} fit={fit} locked={locked} className="flex-1" />
          </div>
        </div>

        {sheet && (
          <div className="fixed inset-0 z-50 flex flex-col bg-ink-950/96 backdrop-blur-xl">
            <div className="flex items-center justify-between border-b border-white/10 p-3">
              <p className="font-display text-sm uppercase tracking-[.2em] text-white">Live preview</p>
              <button className="btn-ghost btn-sm" onClick={() => setSheet(false)}>
                Хаах
              </button>
            </div>
            <div className="flex-1 overflow-auto p-3">{previewBlock}</div>
          </div>
        )}

        {!sheet && <div className="mt-6">{previewBlock}</div>}
        <div className="h-20" />
      </div>
    </div>
  );
}
