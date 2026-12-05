import { useEffect } from "react";
import PageShell, { card } from "../components/PageShell";
import PayPanel from "../components/PayPanel";
import type { AuthApi } from "../state/useAuth";

export default function Payment({ auth }: { auth: AuthApi }) {
  useEffect(() => { if (auth.ready && auth.configured && !auth.user) window.location.replace("/login?next=/payment"); }, [auth.ready, auth.configured, auth.user]);

  return (
    <PageShell right={<a href="/" className="rounded-xl border-2 border-[#d9d2e4] bg-white px-3 py-2.5 text-sm font-extrabold">← Нүүр</a>}>
      <section className={`${card} mx-auto mt-10 max-w-md`}>
        <h1 className="mb-1 text-center text-2xl font-black">VIP эрх 👑</h1>
        {auth.paidPremium && <p className="mb-3 rounded-xl bg-emerald-50 p-3 text-center text-sm font-extrabold text-emerald-700">Таны VIP {auth.daysLeft} хоног үлдсэн. Дахин төлвөл нэмэгдэж сунгагдана.</p>}
        {!auth.ready || !auth.user ? <p className="py-6 text-center text-sm text-[#777181]">Шалгаж байна…</p> : auth.vipFree ? <p className="rounded-xl bg-emerald-50 p-4 text-center font-extrabold text-emerald-700">VIP эрх одоогоор бүгдэд үнэгүй 🎉<a href="/editor" className="mt-3 block underline">Edit хийх</a></p> : <PayPanel auth={auth} plan={auth.plan} />}
      </section>
    </PageShell>
  );
}
