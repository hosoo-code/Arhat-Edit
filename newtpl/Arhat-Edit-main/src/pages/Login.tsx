import { useEffect, useState } from "react";
import PageShell, { card, field, primaryBtn } from "../components/PageShell";
import type { AuthApi } from "../state/useAuth";

const errText = (e: unknown) => {
  const m = (e as Error)?.message ?? "";
  if (/invalid login/i.test(m)) return "Имэйл эсвэл нууц үг буруу байна";
  if (/already registered|already been registered/i.test(m)) return "Энэ имэйл бүртгэлтэй байна";
  if (/password/i.test(m) && /6/.test(m)) return "Нууц үг хамгийн багадаа 6 тэмдэгт байна";
  if (/email not confirmed/i.test(m)) return "Имэйлээ баталгаажуулна уу";
  return m || "Алдаа гарлаа";
};

// only allow redirects to our own pages
const nextPath = () => {
  const n = new URLSearchParams(window.location.search).get("next") || "/";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/";
};

export default function Login({ auth }: { auth: AuthApi }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => { if (auth.user) window.location.replace(nextPath()); }, [auth.user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      if (mode === "register") {
        const r = await auth.signUp(email.trim(), password);
        if (r.needsConfirm) setMsg({ ok: true, text: "Бүртгэл үүслээ. Имэйлээ шалгаад холбоос дээр дарж баталгаажуулна уу." });
      } else await auth.signIn(email.trim(), password);
    } catch (err) { setMsg({ ok: false, text: errText(err) }); }
    finally { setBusy(false); }
  };

  return (
    <PageShell right={<a href="/" className="rounded-xl border-2 border-[#d9d2e4] bg-white px-3 py-2.5 text-sm font-extrabold">← Нүүр</a>}>
      <section className={`${card} mx-auto mt-10 max-w-md`}>
        {!auth.configured && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-700">Supabase тохируулаагүй байна (README-г харна уу).</p>}
        <form onSubmit={submit}>
          <div className="mb-4 grid grid-cols-2 gap-2">
            {(["login", "register"] as const).map((m) => <button type="button" key={m} onClick={() => { setMode(m); setMsg(null); }} className={`rounded-xl px-3 py-2.5 font-extrabold ${mode === m ? "bg-[#211d2b] text-white" : "bg-[#f0edf6]"}`}>{m === "login" ? "Нэвтрэх" : "Бүртгүүлэх"}</button>)}
          </div>
          <label className="mb-1 block text-xs font-bold text-[#777181]">Имэйл</label>
          <input className={field} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="mb-1 mt-3 block text-xs font-bold text-[#777181]">Нууц үг</label>
          <input className={field} type="password" required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          {msg && <p className={`mt-3 rounded-xl p-3 text-sm font-bold ${msg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"}`}>{msg.text}</p>}
          <button disabled={busy || !auth.configured} className={`${primaryBtn} mt-4 w-full`}>{busy ? "…" : mode === "login" ? "Нэвтрэх" : "Бүртгүүлэх"}</button>
        </form>
      </section>
    </PageShell>
  );
}
