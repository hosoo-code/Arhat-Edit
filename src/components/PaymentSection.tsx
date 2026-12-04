"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { AccessState, Plan } from "@/lib/types";
import { PAYMENT, mnt } from "@/lib/constants";
import { getBrowserSupabase } from "@/lib/supabase/client";

type Step = "form" | "sent";

export default function PaymentSection({
  plans,
  access,
  initialPlanId,
}: {
  plans: Plan[];
  access: AccessState;
  initialPlanId?: string;
}) {
  const [planId, setPlanId] = useState(initialPlanId || plans[0]?.id || "");
  const plan = useMemo(() => plans.find((p) => p.id === planId) ?? plans[0], [plans, planId]);
  const [email, setEmail] = useState(access.email ?? "");
  const [ref, setRef] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("form");
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function copyNumber() {
    try {
      await navigator.clipboard.writeText(PAYMENT.number);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErr("Хуулж чадсангүй. Гараар бичнэ үү.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const sb = getBrowserSupabase();
    if (!sb) {
      setErr("Supabase тохируулаагүй байна. DEMO горимд төлбөрийн хүсэлт илгээх боломжгүй.");
      return;
    }
    if (!plan) return;
    setBusy(true);
    try {
      const {
        data: { user },
      } = await sb.auth.getUser();
      if (!user) throw new Error("Эхлээд нэвтэрнэ үү.");

      // receipt goes to the PRIVATE `receipts` bucket (payment proof only,
      // never an edit image) under the user's own folder
      let receiptPath: string | null = null;
      if (file) {
        const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
        const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await sb.storage.from("receipts").upload(path, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type || "image/jpeg",
        });
        if (upErr) throw upErr;
        receiptPath = path;
      }

      const { error } = await sb.from("payment_requests").insert({
        user_id: user.id,
        email: email || user.email,
        plan_id: plan.id.startsWith("demo-") ? null : plan.id,
        plan_name: plan.name,
        amount: plan.price,
        payment_method: PAYMENT.method,
        transaction_reference: ref || null,
        receipt_url: receiptPath,
        status: "pending",
      });
      if (error) throw error;
      setStep("sent");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Алдаа гарлаа");
    } finally {
      setBusy(false);
    }
  }

  if (step === "sent") {
    return (
      <div className="glass mx-auto max-w-xl p-8 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-emerald-400/15 text-3xl">✓</div>
        <h2 className="mt-5 font-display text-2xl uppercase tracking-[.12em] text-white">
          Таны төлбөрийг хүлээн авлаа
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-white/60">
          Админ шалгасны дараа эрх идэвхжинэ. Төлөв:{" "}
          <span className="font-semibold text-amber-300">PENDING — Төлбөр шалгагдаж байна</span>
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/account" className="btn-primary">
            Миний эрх харах
          </Link>
          <Link href="/editor" className="btn-ghost">
            Editor руу
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      {/* payment details */}
      <div className="glass p-6">
        <p className="card-title">Төлбөрийн мэдээлэл</p>

        <div className="mt-4 grid gap-2">
          {plans.map((p) => (
            <button
              key={p.id}
              onClick={() => setPlanId(p.id)}
              className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                p.id === planId ? "border-arhat-cyan/60 bg-arhat-cyan/10" : "border-white/10 bg-white/[0.03]"
              }`}
            >
              <span className="text-[15px] font-semibold text-white">{p.name}</span>
              <span className="font-display text-[18px] text-white">{mnt(p.price)}</span>
            </button>
          ))}
        </div>

        <dl className="mt-6 space-y-3 text-sm">
          <Row k="Багц" v={plan?.name ?? "—"} />
          <Row k="Үнэ" v={plan ? mnt(plan.price) : "—"} />
          <Row k="Төлбөрийн хэлбэр" v={PAYMENT.method} />
          <Row k="Хүлээн авагч" v={PAYMENT.recipient} />
        </dl>

        <div className="mt-5 rounded-2xl border border-gold-400/30 bg-gold-400/[0.08] p-4">
          <p className="text-[11px] uppercase tracking-[.18em] text-gold-400/80">MonPay дугаар</p>
          <div className="mt-2 flex items-center gap-3">
            <p className="font-display text-3xl tracking-[.06em] text-white">{PAYMENT.number}</p>
            <button className="btn-ghost btn-sm ml-auto" onClick={copyNumber}>
              {copied ? "Хуулагдлаа ✓" : "Хуулах"}
            </button>
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-gold-400/90">{PAYMENT.instruction}</p>
        </div>
      </div>

      {/* request form */}
      <form className="glass space-y-4 p-6" onSubmit={submit}>
        <p className="card-title">Төлбөр шалгуулах</p>

        {!access.loggedIn && access.configured && (
          <div className="rounded-2xl border border-amber-300/30 bg-amber-400/[0.08] p-3 text-[13px] text-amber-100">
            Хүсэлт илгээхийн тулд{" "}
            <Link href="/login?next=/payment" className="underline">
              нэвтэрнэ үү
            </Link>
            .
          </div>
        )}
        {!access.configured && (
          <div className="rounded-2xl border border-amber-300/30 bg-amber-400/[0.08] p-3 text-[13px] text-amber-100">
            DEMO горим: Supabase тохируулсны дараа төлбөрийн хүсэлт бодитоор бүртгэгдэнэ.
          </div>
        )}

        <div>
          <label className="label">Email</label>
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" />
        </div>

        <div>
          <label className="label">Гүйлгээний утга / дугаар</label>
          <input className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Жишээ: MP-123456 эсвэл email" />
        </div>

        <div>
          <label className="label">Төлбөрийн баримт (screenshot)</label>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-white/20 bg-white/[0.03] p-4 text-left hover:border-arhat-cyan/50"
          >
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/8 text-lg">🧾</span>
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold text-white">
                {file ? file.name : "Баримт зураг сонгох"}
              </span>
              <span className="block text-[11px] text-white/40">
                Зөвхөн админ болон та өөрөө харна. Edit зурагнаас тусдаа, хамгаалагдсан хадгалалт.
              </span>
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>

        <button className="btn-primary w-full text-base" disabled={busy || !access.loggedIn}>
          {busy ? "Илгээж байна…" : "ТӨЛБӨР ШАЛГУУЛАХ"}
        </button>

        {err && <p className="text-[13px] text-rose-300">{err}</p>}
        <p className="text-[12px] leading-relaxed text-white/40">
          Хүсэлт илгээсний дараа төлөв <span className="text-amber-300">PENDING</span> болно. Админ баталгаажуулмагц
          “Эрх идэвхжлээ” гэсэн мэдэгдэл таны эрхийн хуудсанд харагдана.
        </p>
      </form>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between border-b border-white/6 pb-2">
      <dt className="text-white/45">{k}</dt>
      <dd className="font-semibold text-white">{v}</dd>
    </div>
  );
}
