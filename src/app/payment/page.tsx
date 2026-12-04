import PaymentSection from "@/components/PaymentSection";
import { getAccess, getPlans } from "@/lib/access";

export const dynamic = "force-dynamic";
export const metadata = { title: "Төлбөр — ARHAT EDIT" };

export default async function PaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const [{ plan }, access, plans] = await Promise.all([searchParams, getAccess(), getPlans()]);
  return (
    <div className="section-pad py-10">
      <h1 className="font-display text-4xl uppercase tracking-[.12em] text-white">Төлбөр</h1>
      <p className="mt-2 max-w-2xl text-sm text-white/50">
        MonPay-р шилжүүлээд баримтаа илгээнэ үү. Автомат төлбөрийн систем ашиглаагүй тул админ гараар шалгана.
      </p>
      <div className="mt-8">
        <PaymentSection plans={plans} access={access} initialPlanId={plan} />
      </div>
    </div>
  );
}
