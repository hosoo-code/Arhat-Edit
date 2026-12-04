import PlanSelector from "@/components/PlanSelector";
import { getAccess, getPlans } from "@/lib/access";
import { PAYMENT, mnt } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Багц — ARHAT EDIT" };

export default async function PlansPage() {
  const [access, plans] = await Promise.all([getAccess(), getPlans()]);
  return (
    <div className="section-pad py-10">
      <h1 className="font-display text-4xl uppercase tracking-[.12em] text-white">Багц сонгох</h1>
      <p className="mt-2 max-w-2xl text-sm text-white/50">
        ARHAT EDIT эрх нь идэвхжсэн үеэс тухайн хугацааны туршид бүх загвар, бүх боломжийг нээнэ.
      </p>

      <div className="mt-8">
        <PlanSelector plans={plans} loggedIn={access.loggedIn} configured={access.configured} />
      </div>

      <div className="glass mt-8 grid gap-6 p-6 md:grid-cols-2">
        <div>
          <p className="card-title">Төлбөрийн заавар</p>
          <ol className="mt-3 space-y-2 text-sm text-white/60">
            <li>1. Багцаа сонгоно.</li>
            <li>2. {PAYMENT.method}-ээр {PAYMENT.recipient} ({PAYMENT.number}) рүү шилжүүлнэ.</li>
            <li>3. {PAYMENT.instruction}</li>
            <li>4. Баримтаа хуулж “ТӨЛБӨР ШАЛГУУЛАХ” дарна.</li>
            <li>5. Админ шалгасны дараа эрх идэвхжинэ.</li>
          </ol>
        </div>
        <div>
          <p className="card-title">Багцын үнэ</p>
          <ul className="mt-3 space-y-2 text-sm text-white/60">
            {plans.map((p) => (
              <li key={p.id} className="flex justify-between border-b border-white/6 pb-2">
                <span>{p.name}</span>
                <span className="font-semibold text-white">{mnt(p.price)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
