"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/editor";
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const sb = getBrowserSupabase();
    if (!sb) {
      setErr("Supabase тохируулаагүй байна (DEMO горим).");
      return;
    }
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      if (mode === "up") {
        const { data, error } = await sb.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) {
          setMsg("Бүртгэл үүслээ. Email хаягаа шалгаж баталгаажуулна уу.");
          return;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      router.push(next);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Алдаа гарлаа");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="section-pad flex min-h-[70vh] items-center justify-center py-10">
      <div className="glass w-full max-w-md p-6 sm:p-8">
        <h1 className="font-display text-3xl uppercase tracking-[.14em] text-white">
          {mode === "in" ? "Нэвтрэх" : "Бүртгүүлэх"}
        </h1>
        <p className="mt-2 text-[13px] text-white/45">
          ARHAT EDIT эрх, төлбөрийн хүсэлтээ удирдахын тулд нэвтэрнэ үү.
        </p>

        {!isSupabaseConfigured && (
          <div className="mt-4 rounded-2xl border border-amber-300/30 bg-amber-400/[0.08] p-3 text-[12px] text-amber-100">
            Supabase тохиргоо алга байна. Одоогоор DEMO горимд ажиллаж байгаа тул editor нээлттэй.
            <br />
            <code className="text-[11px] text-amber-200/80">NEXT_PUBLIC_SUPABASE_URL</code> болон{" "}
            <code className="text-[11px] text-amber-200/80">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>-г тохируулна уу.
          </div>
        )}

        <form className="mt-6 space-y-4" onSubmit={submit}>
          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@email.com"
            />
          </div>
          <div>
            <label className="label">Нууц үг</label>
            <input
              className="input"
              type="password"
              required
              minLength={6}
              autoComplete={mode === "in" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <button className="btn-primary w-full" disabled={busy || !isSupabaseConfigured}>
            {busy ? "Түр хүлээнэ үү…" : mode === "in" ? "Нэвтрэх" : "Бүртгүүлэх"}
          </button>
        </form>

        {msg && <p className="mt-4 text-[13px] text-emerald-300">{msg}</p>}
        {err && <p className="mt-4 text-[13px] text-rose-300">{err}</p>}

        <button
          className="mt-6 w-full text-center text-[13px] text-white/50 hover:text-white"
          onClick={() => setMode((m) => (m === "in" ? "up" : "in"))}
        >
          {mode === "in" ? "Шинэ хэрэглэгч үү? Бүртгүүлэх" : "Бүртгэлтэй юу? Нэвтрэх"}
        </button>

        <Link href="/editor" className="mt-3 block text-center text-[12px] text-white/35 hover:text-white/70">
          Эхлээд editor-ийг үзэх →
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="section-pad py-20 text-center text-white/40">Уншиж байна…</div>}>
      <LoginInner />
    </Suspense>
  );
}
