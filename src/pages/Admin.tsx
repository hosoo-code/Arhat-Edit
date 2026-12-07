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
  const [skinPrice, setSkinPrice] = useState("100");
  type Pay = { id: string; email: string; kind: string; skins: number; amount: number; status: string; created_at: string };
  const [stats, setStats] = useState<{ totals: { revenue: number; today: number; skinsSold: number; paidCount: number }; recent: Pay[] } | null>(null);
  const [statsErr, setStatsErr] = useState("");
  const isAdmin = isAdminEmail(auth.user?.email);

  useEffect(() => {
    if (!auth.ready || !isAdmin || !auth.token) return;
    fetch("/api/admin/payments", { method: "POST", headers: { Authorization: `Bearer ${auth.token}` } })
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error((d as { error?: string }).error || "Алдаа гарлаа"); setStats(d); })
      .catch((e: Error) => setStatsErr(e.message));
  }, [auth.ready, auth.token, isAdmin]);
  const [pmsg, setPmsg] = useState<{ text: string; ok: boolean } | null>(null);

  type U = { id: string; email: string | null; premium_until: string | null; skin_credits: number; created_at: string; is_admin: boolean };
  const [users, setUsers] = useState<U[]>([]);
  const [uq, setUq] = useState("");
  const [uf, setUf] = useState<"all" | "vip" | "free">("all");
  const [uerr, setUerr] = useState("");
  const [ubusy, setUbusy] = useState("");
  const hasVip = (u: U) => !!u.premium_until && Date.parse(u.premium_until) > Date.now();

  const callUsers = async (body: object) => {
    const res = await fetch("/api/admin/users", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => null);
    if (!d) throw new Error(`API хариу өгсөнгүй (${res.status}) — api/admin/users.js push хийж deploy хийсэн эсэхээ шалга`);
    if (!res.ok) throw new Error((d as { error?: string }).error || "Алдаа гарлаа");
    return d as { users?: U[] };
  };
  const loadUsers = () => callUsers({ action: "list" }).then((d) => { setUsers(d.users || []); setUerr(""); }).catch((e: Error) => setUerr(e.message));
  useEffect(() => { if (auth.ready && isAdmin && auth.token) void loadUsers(); }, [auth.ready, auth.token, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  const setVip = async (u: U, d: number) => {
    if (!u.email) return;
    setUbusy(u.id); setUerr("");
    try {
      const res = await fetch("/api/admin/grant", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ email: u.email, days: d }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error || "Алдаа гарлаа");
      await loadUsers();
    } catch (e) { setUerr((e as Error).message); }
    finally { setUbusy(""); }
  };
  const delUser = async (u: U) => {
    if (!window.confirm(`${u.email || u.id} хэрэглэгчийг бүр мөсөн устгах уу?`)) return;
    setUbusy(u.id); setUerr("");
    try { await callUsers({ action: "delete", id: u.id }); setUsers((x) => x.filter((y) => y.id !== u.id)); }
    catch (e) { setUerr((e as Error).message); }
    finally { setUbusy(""); }
  };
  const shownUsers = users.filter((u) => (u.email || "").toLowerCase().includes(uq.trim().toLowerCase()) && (uf === "all" || (uf === "vip" ? hasVip(u) : !hasVip(u))));

  // fill the form once the current settings are loaded
  useEffect(() => { if (auth.ready) { setPrice(String(auth.plan.amount)); setPlanDays(String(auth.plan.days)); setFree(auth.vipFree); setSkinPrice(String(auth.skinPrice)); } }, [auth.ready, auth.plan.amount, auth.plan.days, auth.vipFree, auth.skinPrice]);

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
      const res = await fetch("/api/admin/settings", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ price: Number(price), days: Number(planDays), free, skin_price: Number(skinPrice) }) });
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
        <h1 className="mb-4 text-xl font-black">👥 Хэрэглэгчид ({users.length})</h1>
        <input className={field} placeholder="Имэйл хайх…" value={uq} onChange={(e) => setUq(e.target.value)} />
        <div className="mt-2 grid grid-cols-3 gap-2 text-sm font-extrabold">
          {([["all", "Бүгд"], ["vip", "VIP эрхтэй"], ["free", "Эрхгүй"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setUf(k)} className={`rounded-xl border-2 px-2 py-2 ${uf === k ? "border-[#6d4bd8] bg-[#f0edf6]" : "border-[#d9d2e4] bg-white"}`}>{l}</button>
          ))}
        </div>
        {uerr && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-600">{uerr}</p>}
        <ul className="mt-3 max-h-96 space-y-2 overflow-auto text-xs">
          {shownUsers.map((u) => (
            <li key={u.id} className="rounded-xl border border-[#ded9e8] p-2">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-bold">{u.email || u.id}</span>
                {u.is_admin && <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 font-extrabold text-amber-700">Админ</span>}
                <span className={`whitespace-nowrap rounded-full px-2 py-0.5 font-extrabold ${hasVip(u) ? "bg-emerald-100 text-emerald-700" : "bg-[#f0edf6] text-[#777181]"}`}>{hasVip(u) ? `VIP · ${Math.ceil((Date.parse(u.premium_until as string) - Date.now()) / 86400000)}х` : "Эрхгүй"}</span>
              </div>
              <div className="mt-1 text-[#777181]">Бүртгүүлсэн: {new Date(u.created_at).toLocaleDateString("en-CA")} · Skin: {u.skin_credits}</div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <button disabled={!!ubusy || !u.email} onClick={() => void setVip(u, Number(days) || auth.plan.days)} className="rounded-lg border-2 border-[#6d4bd8] py-1.5 font-extrabold text-[#6d4bd8] disabled:opacity-50">VIP олгох</button>
                <button disabled={!!ubusy || !u.email || !hasVip(u)} onClick={() => void setVip(u, 0)} className="rounded-lg border-2 border-[#d9d2e4] py-1.5 font-extrabold disabled:opacity-40">Эрх цуцлах</button>
                <button disabled={!!ubusy || u.is_admin || u.id === auth.user?.id} onClick={() => void delUser(u)} className="rounded-lg border-2 border-[#c83e60] py-1.5 font-extrabold text-[#c83e60] disabled:opacity-40">Устгах</button>
              </div>
            </li>
          ))}
          {!shownUsers.length && !uerr && <li className="text-center text-[#777181]">Хэрэглэгч олдсонгүй</li>}
        </ul>
      </section>

      <section className={`${card} mx-auto mt-10 max-w-md`}>
        <h1 className="mb-4 text-xl font-black">📊 Орлого</h1>
        {statsErr && <p className="rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-600">{statsErr}</p>}
        {!stats && !statsErr && <p className="text-sm text-[#777181]">Уншиж байна…</p>}
        {stats && (<>
          <div className="grid grid-cols-2 gap-2 text-center">
            {([["Нийт орлого", `${stats.totals.revenue.toLocaleString("en-US")}₮`], ["Өнөөдөр", `${stats.totals.today.toLocaleString("en-US")}₮`], ["Зарагдсан skin", String(stats.totals.skinsSold)], ["Төлөгдсөн", String(stats.totals.paidCount)]] as const).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-[#f0edf6] p-3"><div className="text-xs font-bold text-[#777181]">{k}</div><div className="text-lg font-black">{v}</div></div>
            ))}
          </div>
          <ul className="mt-3 max-h-72 space-y-1 overflow-auto text-xs">
            {stats.recent.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#ded9e8] px-2 py-1.5">
                <span className="min-w-0 flex-1 truncate font-semibold">{p.email}</span>
                <span className="whitespace-nowrap text-[#777181]">{p.kind === "skins" ? `${p.skins} skin` : "VIP"}</span>
                <span className="whitespace-nowrap font-extrabold">{p.amount.toLocaleString("en-US")}₮</span>
                <span className={`whitespace-nowrap font-extrabold ${p.status === "paid" ? "text-emerald-600" : "text-amber-600"}`}>{p.status === "paid" ? "✓" : "…"}</span>
              </li>
            ))}
          </ul>
        </>)}
      </section>

      <section className={`${card} mx-auto mt-10 max-w-md`}>
        <h1 className="mb-4 text-xl font-black">💰 VIP үнэ тохируулах</h1>
        <label className="mb-1 block text-xs font-bold text-[#777181]">Үнэ (₮)</label>
        <input className={field} type="number" min={100} step={100} value={price} onChange={(e) => setPrice(e.target.value)} />
        <label className="mb-1 mt-3 block text-xs font-bold text-[#777181]">Хэдэн хоногийн эрх</label>
        <input className={field} type="number" min={1} value={planDays} onChange={(e) => setPlanDays(e.target.value)} />
        <label className="mb-1 mt-3 block text-xs font-bold text-[#777181]">Skin тутамд (₮) — Энгийн эрхтэй хэрэглэгч</label>
        <input className={field} type="number" min={100} step={100} value={skinPrice} onChange={(e) => setSkinPrice(e.target.value)} />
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
