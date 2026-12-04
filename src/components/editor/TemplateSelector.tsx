"use client";

import type { TemplateConfig } from "@/lib/types";

export default function TemplateSelector({
  templates,
  value,
  onChange,
}: {
  templates: TemplateConfig[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div>
      <p className="card-title">Загвар</p>
      <p className="mt-1 text-[12px] text-white/45">
        Загвар солиход зураг, мэдээлэл, мөрүүд хэвээрээ үлдэнэ — зөвхөн дизайн солигдоно.
      </p>
      <div className="mt-3 flex gap-3 overflow-x-auto pb-2 hide-scrollbar sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-3">
        {templates.map((t) => {
          const active = t.id === value;
          return (
            <button
              key={t.id}
              onClick={() => onChange(t.id)}
              className={`min-w-[190px] shrink-0 overflow-hidden rounded-2xl border text-left transition ${
                active ? "border-arhat-cyan/70 shadow-glow" : "border-white/10 hover:border-white/25"
              }`}
            >
              <div className="h-16 w-full" style={{ background: t.previewGradient }} />
              <div className="bg-white/[0.03] p-3">
                <p className="font-display text-[13px] uppercase tracking-[.16em] text-white">{t.name}</p>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/40">{t.tagline}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
