import { useEffect, useState } from "react";
import { formatMNT, type Plan } from "../lib/plans";
import type { AuthApi } from "../state/useAuth";

async function api<T>(path: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Алдаа гарлаа");
  return data as T;
}

/** Wire (app.wire.mn) hosted checkout: redirect to pay.wire.mn, then verify on return. */
export default function PayPanel({ auth, plan }: { auth: AuthApi; plan: Plan }) {
  const pid = new URLSearchParams(window.location.search).get("pid");
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const [kind, setKind] = useState<"vip" | "skins">("vip");
  const [skinCount, setSkinCount] = useState(0);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    if (!auth.token) return;
    setBusy(true); setError("");
    try {
      const d = await api<{ url: string }>("/api/wire/create", auth.token, { plan: plan.id });
      window.location.href = d.url;
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  // back from pay.wire.mn (?pid=...): keep checking until Wire reports the payment as succeeded
  useEffect(() => {
    if (!pid || paid || !auth.token) return;
    const token = auth.token;
    const check = async () => {
      try {
        const r = await api<{ paid: boolean; kind?: string; skins?: number }>("/api/wire/check", token, { payment_id: pid });
        if (r.paid) { setKind(r.kind === "skins" ? "skins" : "vip"); setSkinCount(r.skins ?? 0); setPaid(true); await auth.refresh(); }
      } catch { /* keep polling */ }
    };
    check();
    const t = window.setInterval(check, 4000);
    return () => window.clearInterval(t);
  }, [pid, paid, auth]);

  if (paid) return (
    <div className="text-center">
      <div className="text-5xl">✅</div>
      <p className="mt-3 text-lg font-extrabold">Төлбөр баталгаажлаа!</p>
      <p className="mt-1 text-sm text-[#777181]">{kind === "skins" ? `${skinCount} skin-ийн эрх нэмэгдлээ. Editor руу буцаад “Save photo” дарна уу.` : "VIP эрх идэвхжлээ."}</p>
      <a href="/editor" className="mt-4 block rounded-2xl border-[3px] border-[#19171f] bg-[#12bd88] px-4 py-3 text-center font-extrabold text-[#073d30]">{kind === "skins" ? "Editor руу буцах" : "Edit хийх"}</a>
    </div>
  );
  if (pid) return (
    <div className="text-center">
      <p className="py-6 text-sm text-[#777181]">Төлбөр шалгаж байна…</p>
      <button onClick={start} disabled={busy} className="text-xs font-bold underline">Дахин төлөх</button>
      {error && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-600">{error}</p>}
    </div>
  );
  return (
    <div className="text-center">
      <p className="text-4xl font-black">{formatMNT(plan.amount)}</p>
      <p className="mt-1 text-sm text-[#777181]">{plan.days} хоногийн VIP эрх</p>
      <button onClick={start} disabled={busy} className="mt-4 min-h-12 w-full rounded-xl border-[3px] border-[#19171f] bg-[#12bd88] font-extrabold text-[#073d30] disabled:opacity-60">{busy ? "Түр хүлээнэ үү…" : "Wire-ээр төлөх (QPay)"}</button>
      {error && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-600">{error}</p>}
    </div>
  );
}
