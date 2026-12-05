import { TEMPLATES, type TemplateId } from "../lib/template";

/** Tiny CSS mock of the classic layout (header with 3 sections + skin grid). */
function ClassicThumb() {
  return (
    <div className="flex h-full w-full flex-col gap-[2px] bg-[#f7f5ff] p-[3px]">
      <div className="flex h-[38%] gap-[2px]">
        <div className="w-[55%] bg-[#d9d2e4]" />
        <div className="w-[20%] bg-[#e7e2f0]" />
        <div className="w-[25%] bg-[#d9d2e4]" />
      </div>
      <div className="grid flex-1 grid-cols-8 gap-[2px]">
        {Array.from({ length: 32 }, (_, i) => <div key={i} className="bg-[#c6bfd6]" />)}
      </div>
    </div>
  );
}

export default function TemplatePicker({ value, onChange }: { value: TemplateId; onChange: (id: TemplateId) => void }) {
  return (
    <div className="mt-5 rounded-[20px] border border-[#ded9e8] bg-white p-3 shadow-sm">
      <div className="mb-2 text-sm font-extrabold text-[#514b5e]">Template сонгох</div>
      <div className="grid grid-cols-2 gap-3">
        {TEMPLATES.map((t) => {
          const active = t.id === value;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(t.id)}
              className={`overflow-hidden rounded-2xl border-[3px] text-left transition ${active ? "border-[#8b6cf0] shadow-[3px_4px_0_#19171f]" : "border-[#ded9e8]"}`}
            >
              <div className="aspect-square w-full bg-[#0b0e1a]">
                {t.preview ? <img src={t.preview} alt={t.name} className="h-full w-full object-cover" loading="lazy" /> : <ClassicThumb />}
              </div>
              <div className={`px-2.5 py-2 ${active ? "bg-[#eee7ff]" : "bg-white"}`}>
                <div className="flex items-center justify-between gap-1 text-sm font-extrabold text-[#24212b]">
                  <span>{t.name}</span>
                  {active && <span className="text-[#12bd88]">✓</span>}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-[#777181]">{t.tagline}</div>
              </div>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-[#777181]">Template солиход оруулсан зургууд устахгүй — зөвхөн байрлал өөрчлөгдөнө.</p>
    </div>
  );
}
