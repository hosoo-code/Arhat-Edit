import { formatMNT, type Plan } from "../lib/plans";
import type { AuthApi } from "../state/useAuth";

/** VIP access is granted manually by an admin. */
export default function PayPanel({ auth, plan }: { auth: AuthApi; plan: Plan }) {
  return (
    <div className="text-center">
      <p className="text-4xl font-black">{formatMNT(plan.amount)}</p>
      <p className="mt-1 text-sm text-[#777181]">{plan.days} хоногийн VIP эрх</p>
      <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-700">Эрх авахын тулд админтай холбогдож, бүртгэлтэй имэйлээ өгнө үү.</p>
      <p className="mt-3 break-all text-sm font-extrabold">{auth.user?.email}</p>
    </div>
  );
}
