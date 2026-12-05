import Link from "next/link";

const STEPS = [
  { n: "01", t: "Багц сонгох", d: "1 сар, 3 сар, 6 сар эсвэл 1 жилийн эрх." },
  { n: "02", t: "MonPay-р төлөх", d: "Гүйлгээний утгад email-ээ бичээд баримтаа илгээнэ." },
  { n: "03", t: "Админ баталгаажуулна", d: "Гараар шалгаад эрхийг тань идэвхжүүлнэ." },
  { n: "04", t: "Edit хийж татах", d: "Zurag-аа оруулаад final PNG-ээ утсандаа хадгална." },
];

export default function Hero({ canEdit }: { canEdit: boolean }) {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-32 top-0 h-72 w-72 rounded-full bg-arhat-cyan/20 blur-[110px]" />
        <div className="absolute right-0 top-24 h-80 w-80 rounded-full bg-arhat-violet/25 blur-[130px]" />
      </div>

      <div className="section-pad grid items-center gap-12 py-14 lg:grid-cols-[1.05fr_.95fr] lg:py-20">
        <div className="animate-fadeup">
          <span className="chip">Mobile Legends · Account showcase</span>
          <h1 className="mt-5 font-display text-[42px] font-bold uppercase leading-[0.98] tracking-[.02em] text-white sm:text-[62px] lg:text-[72px]">
            Аккаунтаа
            <span className="block bg-gradient-to-r from-arhat-cyan via-arhat-violet to-arhat-pink bg-clip-text text-transparent">
              премиум edit
            </span>
            болгон харуул.
          </h1>
          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-white/60 sm:text-base">
            Урьдчилан бэлдсэн (crop хийсэн) Profile, Recall, Skin зургуудаа оруулахад ARHAT EDIT нь
            загварын слот бүрт автоматаар байрлуулж, өндөр чанартай showcase зураг үүсгэнэ.
            <span className="text-white/85"> Crop editor байхгүй — зөвхөн оруул, тааруул, тат.</span>
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/editor" className="btn-primary text-base">
              {canEdit ? "Editor нээх" : "Editor үзэх"}
            </Link>
            <Link href="/plans" className="btn-ghost text-base">
              Багц & үнэ
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap gap-2">
            {["Crop editor байхгүй", "100+ skin дэмжинэ", "Динамик мөрүүд", "Client-side export", "Сервер хадгалахгүй"].map(
              (f) => (
                <span key={f} className="chip">
                  {f}
                </span>
              ),
            )}
          </div>
        </div>

        <div className="animate-fadeup [animation-delay:120ms]">
          <div className="glass relative overflow-hidden p-4">
            <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-arhat-cyan via-arhat-violet to-arhat-pink" />
            <MockShowcase />
          </div>
        </div>
      </div>

      <div className="section-pad grid gap-3 pb-8 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map((s) => (
          <div key={s.n} className="glass-soft p-5">
            <p className="font-display text-[13px] tracking-[.3em] text-arhat-cyan">{s.n}</p>
            <p className="mt-2 text-[15px] font-semibold text-white">{s.t}</p>
            <p className="mt-1 text-[13px] leading-relaxed text-white/50">{s.d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Lightweight CSS mock of the generated showcase (not the real renderer). */
function MockShowcase() {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#070b1e] via-[#131c4d] to-[#3c1466] p-3">
      <div className="mb-3 flex items-center justify-between rounded-lg bg-gradient-to-r from-arhat-cyan/40 via-arhat-violet/30 to-gold-400/30 px-3 py-1.5">
        <span className="font-display text-[11px] tracking-[.3em] text-white">ARHAT EDIT</span>
        <span className="text-[10px] text-white/70">@arhat.edit</span>
      </div>
      <div className="flex gap-3">
        <div className="h-24 w-16 rounded-lg border border-arhat-cyan/50 bg-arhat-cyan/10 sm:h-28 sm:w-20" />
        <div className="flex-1 space-y-2">
          <div className="mx-auto h-5 w-3/4 rounded bg-white/20" />
          <div className="flex justify-center gap-1.5">
            {["ID", "SERVER", "LVL"].map((x) => (
              <span key={x} className="rounded-full bg-arhat-violet/25 px-2 py-0.5 text-[9px] text-white/70">
                {x}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-7 rounded bg-white/8" />
            ))}
          </div>
        </div>
        <div className="h-24 w-16 rounded-lg border border-arhat-pink/50 bg-arhat-pink/10 sm:h-28 sm:w-20" />
      </div>
      <div className="mt-3 rounded-lg bg-gradient-to-r from-arhat-cyan via-arhat-violet to-gold-400 py-1.5 text-center font-display text-[13px] tracking-[.3em] text-ink-950">
        SKINS - 128
      </div>
      <div className="mt-3 space-y-2">
        {[7, 12, 20].map((count, r) => (
          <div key={r} className="flex gap-1">
            {Array.from({ length: count }).map((_, i) => (
              <div
                key={i}
                className="aspect-[3/4] flex-1 rounded-[3px] border border-arhat-cyan/40 bg-gradient-to-br from-white/12 to-white/[0.03]"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
