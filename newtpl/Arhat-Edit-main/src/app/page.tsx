import Link from "next/link";
import Hero from "@/components/Hero";
import PlanSelector from "@/components/PlanSelector";
import PrivacyNotice from "@/components/PrivacyNotice";
import { getAccess, getPlans } from "@/lib/access";
import { PAYMENT } from "@/lib/constants";
import { TEMPLATES } from "@/templates";

export default async function HomePage() {
  const [access, plans] = await Promise.all([getAccess(), getPlans()]);

  return (
    <div>
      <Hero canEdit={access.active} />

      {/* templates ------------------------------------------------- */}
      <section className="section-pad py-10">
        <h2 className="font-display text-3xl uppercase tracking-[.14em] text-white">Загварууд</h2>
        <p className="mt-2 max-w-2xl text-sm text-white/50">
          Загвар солиход таны оруулсан зураг, мэдээлэл устахгүй — зөвхөн харагдах байдал өөрчлөгдөнө.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {TEMPLATES.map((t) => (
            <div key={t.id} className="glass overflow-hidden">
              <div className="h-28" style={{ background: t.previewGradient }} />
              <div className="p-4">
                <p className="font-display text-[15px] uppercase tracking-[.16em] text-white">{t.name}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-white/45">{t.tagline}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* features -------------------------------------------------- */}
      <section className="section-pad grid gap-4 py-10 md:grid-cols-3">
        {[
          {
            t: "Crop editor байхгүй",
            d: "Та зургаа Messenger, Gallery эсвэл өөр аппаар урьдчилан бэлдэнэ. Манай систем зөвхөн слотод автоматаар тааруулж байрлуулна.",
          },
          {
            t: "Динамик skin мөр",
            d: "Мөр бүр өөр өөр тооны skin агуулж болно (7, 12, 20...). Карт бүрийн хэмжээ автоматаар тохирно.",
          },
          {
            t: "Зураг серверт хадгалагдахгүй",
            d: "Бүх боловсруулалт таны хөтөч дотор canvas дээр хийгдэж, эцсийн зураг шууд төхөөрөмж рүү татагдана.",
          },
        ].map((f) => (
          <div key={f.t} className="glass p-6">
            <p className="card-title">{f.t}</p>
            <p className="mt-3 text-sm leading-relaxed text-white/55">{f.d}</p>
          </div>
        ))}
      </section>

      {/* plans ----------------------------------------------------- */}
      <section id="plans" className="section-pad py-10">
        <h2 className="font-display text-3xl uppercase tracking-[.14em] text-white">Багц сонгох</h2>
        <p className="mt-2 text-sm text-white/50">
          Төлбөр: {PAYMENT.method} · Хүлээн авагч: {PAYMENT.recipient} · {PAYMENT.number}
        </p>
        <div className="mt-6">
          <PlanSelector plans={plans} loggedIn={access.loggedIn} configured={access.configured} />
        </div>
      </section>

      <section className="section-pad pb-16">
        <div className="glass flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <PrivacyNotice />
          </div>
          <Link href="/editor" className="btn-gold shrink-0">
            Editor руу орох
          </Link>
        </div>
      </section>
    </div>
  );
}
