"use client";

import { useState, useTransition } from "react";
import type { PaymentRequest } from "@/lib/types";
import { approvePayment, getReceiptUrl, rejectPayment } from "@/app/admin/actions";
import { formatDateTime, mnt } from "@/lib/constants";

const FILTERS = [
  { id: "pending", label: "Хүлээгдэж буй" },
  { id: "approved", label: "Батлагдсан" },
  { id: "rejected", label: "Татгалзсан" },
  { id: "all", label: "Бүгд" },
] as const;

export default function PaymentManagement({ requests }: { requests: PaymentRequest[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const list = requests.filter((r) => (filter === "all" ? true : r.status === filter));

  function act(fn: () => Promise<{ ok: boolean; error?: string }>, okText: string) {
    start(async () => {
      const res = await fn();
      setMsg(res.ok ? okText : `Алдаа: ${res.error}`);
      setTimeout(() => setMsg(null), 4000);
    });
  }

  async function openReceipt(path: string) {
    const res = await getReceiptUrl(path);
    if (res.ok && res.url) window.open(res.url, "_blank", "noopener");
    else setMsg(`Баримт нээхэд алдаа: ${res.error}`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-xl px-3.5 py-2 text-[13px] font-semibold transition ${
              filter === f.id ? "bg-white/15 text-white" : "bg-white/[0.04] text-white/50 hover:text-white"
            }`}
          >
            {f.label}
            <span className="ml-2 text-[11px] text-white/35">
              {f.id === "all" ? requests.length : requests.filter((r) => r.status === f.id).length}
            </span>
          </button>
        ))}
        {msg && <span className="chip border-arhat-cyan/30 text-arhat-cyan">{msg}</span>}
      </div>

      {list.length === 0 && (
        <p className="rounded-2xl border border-white/8 bg-white/[0.03] p-6 text-sm text-white/40">
          Хүсэлт алга байна.
        </p>
      )}

      <div className="space-y-3">
        {list.map((r) => (
          <div key={r.id} className="glass-soft p-4">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-[200px] flex-1">
                <p className="text-[15px] font-semibold text-white">{r.email}</p>
                <p className="text-[12px] text-white/40">
                  {r.plan_name} · {mnt(Number(r.amount))} · {r.payment_method}
                </p>
                <p className="text-[12px] text-white/35">
                  {formatDateTime(r.created_at)}
                  {r.transaction_reference ? ` · Ref: ${r.transaction_reference}` : ""}
                </p>
              </div>
              <span
                className={`chip ${
                  r.status === "pending"
                    ? "border-amber-300/30 text-amber-200"
                    : r.status === "approved"
                      ? "border-emerald-300/30 text-emerald-200"
                      : "border-rose-300/30 text-rose-200"
                }`}
              >
                {r.status}
              </span>
              {r.receipt_url ? (
                <button className="btn-ghost btn-sm" onClick={() => openReceipt(r.receipt_url!)}>
                  Баримт харах
                </button>
              ) : (
                <span className="chip">Баримтгүй</span>
              )}
            </div>

            {r.status === "pending" && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  className="input flex-1 py-2.5 text-[13px]"
                  placeholder="Админ тайлбар (заавал биш)"
                  value={notes[r.id] ?? ""}
                  onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                />
                <button
                  className="btn-primary btn-sm"
                  disabled={pending}
                  onClick={() => act(() => approvePayment(r.id, notes[r.id]), "Зөвшөөрөгдлөө — эрх идэвхжлээ")}
                >
                  ЗӨВШӨӨРӨХ
                </button>
                <button
                  className="btn-danger btn-sm"
                  disabled={pending}
                  onClick={() => act(() => rejectPayment(r.id, notes[r.id]), "Татгалзлаа")}
                >
                  ТАТГАЛЗАХ
                </button>
              </div>
            )}

            {r.admin_note && <p className="mt-2 text-[12px] text-white/50">Тайлбар: {r.admin_note}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
