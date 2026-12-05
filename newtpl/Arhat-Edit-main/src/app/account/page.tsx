import Link from "next/link";
import { getAccess } from "@/lib/access";
import { getServerSupabase } from "@/lib/supabase/server";
import { formatDate, formatDateTime, mnt } from "@/lib/constants";
import type { PaymentRequest, Subscription } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Миний эрх — ARHAT EDIT" };

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  pending: { text: "Төлбөр шалгагдаж байна", cls: "border-amber-300/30 text-amber-200" },
  approved: { text: "Төлбөр баталгаажлаа", cls: "border-emerald-300/30 text-emerald-200" },
  rejected: { text: "Татгалзсан", cls: "border-rose-300/30 text-rose-200" },
};

export default async function AccountPage() {
  const access = await getAccess();
  const supabase = await getServerSupabase();

  let requests: PaymentRequest[] = [];
  let subs: Subscription[] = [];
  if (supabase && access.loggedIn) {
    const [r, s] = await Promise.all([
      supabase.from("payment_requests").select("*").order("created_at", { ascending: false }).limit(20),
      supabase.from("subscriptions").select("*").order("created_at", { ascending: false }).limit(10),
    ]);
    requests = (r.data as PaymentRequest[]) ?? [];
    subs = (s.data as Subscription[]) ?? [];
  }

  const expired = !access.active && access.everSubscribed;

  return (
    <div className="section-pad py-10">
      <h1 className="font-display text-4xl uppercase tracking-[.12em] text-white">Миний эрх</h1>

      {!access.configured && (
        <div className="glass mt-6 p-6 text-sm text-amber-100">
          DEMO горим: Supabase тохируулаагүй тул эрхийн мэдээлэл хадгалагдахгүй, editor нээлттэй байна.
        </div>
      )}

      {access.configured && !access.loggedIn && (
        <div className="glass mt-6 flex flex-col items-start gap-4 p-6">
          <p className="text-sm text-white/60">Эрхээ харахын тулд нэвтэрнэ үү.</p>
          <Link href="/login?next=/account" className="btn-primary">
            Нэвтрэх
          </Link>
        </div>
      )}

      {access.loggedIn && (
        <>
          <div
            className={`glass mt-6 p-6 ${
              access.active ? "border-emerald-300/25" : expired ? "border-rose-300/25" : "border-amber-300/25"
            }`}
          >
            <p className="font-display text-2xl uppercase tracking-[.1em] text-white">
              {access.active
                ? "Таны ARHAT EDIT эрх идэвхтэй байна."
                : expired
                  ? "Таны эрхийн хугацаа дууссан байна."
                  : "Таны ARHAT EDIT эрх идэвхгүй байна."}
            </p>
            {access.active ? (
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <Stat k="Багц" v={access.planName ?? "—"} />
                <Stat k="Дуусах огноо" v={formatDate(access.expiresAt)} />
                <Stat k="Үлдсэн хоног" v={`${access.daysLeft ?? 0} хоног`} />
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <Link href="/plans" className="btn-gold">
                  Багц идэвхжүүлэх
                </Link>
                <Link href="/editor" className="btn-ghost">
                  Editor туршиж үзэх
                </Link>
              </div>
            )}
          </div>

          <section className="mt-8">
            <h2 className="card-title">Төлбөрийн хүсэлтүүд</h2>
            <div className="mt-3 space-y-2">
              {requests.length === 0 && (
                <p className="rounded-2xl border border-white/8 bg-white/[0.03] p-5 text-sm text-white/40">
                  Одоогоор хүсэлт байхгүй байна.
                </p>
              )}
              {requests.map((r) => {
                const st = STATUS_LABEL[r.status] ?? STATUS_LABEL.pending;
                return (
                  <div key={r.id} className="glass-soft flex flex-wrap items-center gap-3 p-4">
                    <div className="mr-auto">
                      <p className="text-[15px] font-semibold text-white">
                        {r.plan_name} · {mnt(Number(r.amount))}
                      </p>
                      <p className="text-[12px] text-white/40">
                        {formatDateTime(r.created_at)} · {r.payment_method}
                        {r.transaction_reference ? ` · ${r.transaction_reference}` : ""}
                      </p>
                      {r.admin_note && <p className="mt-1 text-[12px] text-white/55">Тайлбар: {r.admin_note}</p>}
                    </div>
                    <span className={`chip ${st.cls}`}>{st.text}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="mt-8">
            <h2 className="card-title">Захиалгын түүх</h2>
            <div className="mt-3 space-y-2">
              {subs.length === 0 && (
                <p className="rounded-2xl border border-white/8 bg-white/[0.03] p-5 text-sm text-white/40">
                  Захиалга байхгүй.
                </p>
              )}
              {subs.map((s) => (
                <div key={s.id} className="glass-soft flex flex-wrap items-center gap-3 p-4">
                  <div className="mr-auto">
                    <p className="text-[15px] font-semibold text-white">{s.plan_name}</p>
                    <p className="text-[12px] text-white/40">
                      {formatDate(s.started_at)} → {formatDate(s.expires_at)}
                    </p>
                  </div>
                  <span
                    className={`chip ${
                      s.status === "active" && new Date(s.expires_at) > new Date()
                        ? "border-emerald-300/30 text-emerald-200"
                        : "border-white/12 text-white/50"
                    }`}
                  >
                    {s.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
      <p className="text-[11px] uppercase tracking-[.16em] text-white/40">{k}</p>
      <p className="mt-1 font-display text-xl text-white">{v}</p>
    </div>
  );
}
