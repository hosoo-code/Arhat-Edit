"use client";

import { useTransition } from "react";
import type { Subscription } from "@/lib/types";
import { endSubscription } from "@/app/admin/actions";
import { formatDate } from "@/lib/constants";

export default function SubscriptionManagement({ subscriptions }: { subscriptions: Subscription[] }) {
  const [pending, start] = useTransition();
  const now = Date.now();

  return (
    <div className="space-y-3">
      {subscriptions.length === 0 && (
        <p className="rounded-2xl border border-white/8 bg-white/[0.03] p-6 text-sm text-white/40">Захиалга алга.</p>
      )}
      {subscriptions.map((s) => {
        const live = s.status === "active" && new Date(s.expires_at).getTime() > now;
        const days = Math.max(0, Math.ceil((new Date(s.expires_at).getTime() - now) / 86_400_000));
        return (
          <div key={s.id} className="glass-soft flex flex-wrap items-center gap-3 p-4">
            <div className="mr-auto min-w-[200px]">
              <p className="text-[15px] font-semibold text-white">{s.email}</p>
              <p className="text-[12px] text-white/40">
                {s.plan_name} · {formatDate(s.started_at)} → {formatDate(s.expires_at)}
              </p>
            </div>
            <span className={`chip ${live ? "border-emerald-300/30 text-emerald-200" : "border-white/12 text-white/50"}`}>
              {live ? `${days} хоног үлдсэн` : s.status}
            </span>
            {live && (
              <button className="btn-danger btn-sm" disabled={pending} onClick={() => start(() => void endSubscription(s.id))}>
                Зогсоох
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
