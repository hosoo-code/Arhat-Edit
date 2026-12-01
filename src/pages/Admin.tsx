import { useEffect, useState } from "react";
import PageShell, { card, field, primaryBtn } from "../components/PageShell";
import { isAdminEmail, type AuthApi } from "../state/useAuth";

export default function Admin({ auth }: { auth: AuthApi }) {
  const [email, setEmail] = useState("");
  const [days, setDays] = useState("30");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [price, setPrice] = useState("");
  const [planDays, setPlanDays] = useState("");
  const [free, setFree] = useState(false);
  const [pmsg, setPmsg] = useState<{ text: string; ok: boolean } | null>(null);

  // fill the form once the current settings are loaded
  useEffect(() => { if (auth.ready) { setPrice(String(auth.plan.amount)); setPlanDays(String(auth.plan.days)); setFree(auth.vipFree); } }, [auth.ready, auth.plan.amount, auth.plan.days, auth.vipFree]);

  const back = <a href="/" className="rounded-xl border-2 border-[#d9d2e4] bg-white px-3 py-2.5 text-sm font-extrabold">← Нүүр</a>;

  if (!auth.ready) return <PageShell right={back}><p className="mt-10 text-center text-[#777181]">Шалгаж байна…</p></PageShell>;
  if (!isAdminEmail(auth.user?.email)) return <PageShell right={back}><p className={`${card} mx-auto mt-10 max-w-md text-center font-bold`}>Админ эрх шаардлагатай.</p></PageShell>;

  const run = async (d: number) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/grant", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ email, days: d }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error || "Алдаа гарлаа");
      setMsg({ ok: true, text: d === 0 ? "VIP эрх цуцлагдлаа" : `VIP ${d} хоногоор сунгагдлаа` });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  const saveSettings = async () => {
    setBusy(true);
    setPmsg(null);
    try {
      const res = await fetch("/api/admin/settings", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ price: Number(price), days: Number(planDays), free }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error || "Алдаа гарлаа");
      await auth.refresh();
      setPmsg({ ok: true, text: free ? "Хадгаллаа · VIP одоо бүгдэд үнэгүй" : `Хадгаллаа · ${Number(price).toLocaleString("en-US")}₮ / ${planDays} хоног` });
    } catch (e) { setPmsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  return (
    <PageShell right={back}>
      <section className={`${card} mx-auto mt-10 max-w-md`}>
        <h1 className="mb-4 text-xl font-black">💰 VIP үнэ тохируулах</h1>
        <label className="mb-1 block text-xs font-bold text-[#777181]">Үнэ (₮)</label>
        <input className={field} type="number" min={100} step={100} value={price} onChange={(e) => setPrice(e.target.value)} />
        <label className="mb-1 mt-3 block text-xs font-bold text-[#777181]">Хэдэн хоногийн эрх</label>
        <input className={field} type="number" min={1} value={planDays} onChange={(e) => setPlanDays(e.target.value)} />
        <label className="mt-4 flex items-center gap-3 rounded-xl border-2 border-[#d9d2e4] p-3 font-bold">
          <input type="checkbox" className="h-5 w-5" checked={free} onChange={(e) => setFree(e.target.checked)} />
          <span>VIP-г бүгдэд үнэгүй болгох 🎉</span>
        </label>
        {pmsg && <p className={`mt-3 rounded-xl p-3 text-sm font-bold ${pmsg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"}`}>{pmsg.text}</p>}
        <button disabled={busy} onClick={() => void saveSettings()} className={`${primaryBtn} mt-4 w-full`}>Хадгалах</button>
      </section>

      <section className={`${card} mx-auto mt-10 max-w-md`}>
        <h1 className="mb-4 text-xl font-black">⚙️ Админ · VIP олгох</h1>
        <label className="mb-1 block text-xs font-bold text-[#777181]">Хэрэглэгчийн имэйл</label>
        <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="mb-1 mt-3 block text-xs font-bold text-[#777181]">Хоног</label>
        <input className={field} type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} />
        {msg && <p className={`mt-3 rounded-xl p-3 text-sm font-bold ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"}`}>{msg.text}</p>}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button disabled={busy || !email} onClick={() => void run(Number(days))} className={primaryBtn}>VIP олгох</button>
          <button disabled={busy || !email} onClick={() => void run(0)} className="min-h-12 rounded-xl border-[3px] border-[#c83e60] font-extrabold text-[#c83e60] disabled:opacity-50">Цуцлах</button>
        </div>
      </section>
    </PageShell>
  );
}
