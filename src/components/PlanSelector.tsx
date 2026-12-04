"use client";

import Link from "next/link";
import { useState } from "react";
import type { Plan } from "@/lib/types";
import { mnt } from "@/lib/constants";

const HIGHLIGHT = "6 сар";

export default function PlanSelector({
  plans,
  loggedIn,
  configured,
}: {
  plans: Plan[];
  loggedIn: boolean;
  configured: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(plans[0]?.id ?? null);
  const plan = plans.find((p) => p.id === selected) ?? plans[0];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => {
          const active = p.id === selected;
          const best = p.name === HIGHLIGHT;
          const perMonth = p.price / Math.max(1, Math.round(p.duration_days / 30));
          return (
            <button
              key={p.id}
              onClick={() => setSelected(p.id)}
              className={`group relative overflow-hidden rounded-3xl border p-5 text-left transition-all duration-200 ${
                active
                  ? "border-arhat-cyan/60 bg-gradient-to-br from-arhat-cyan/12 via-arhat-violet/10 to-transparent shadow-glow"
                  : "border-white/10 bg-white/[0.035] hover:border-white/25 hover:bg-white/[0.06]"
              }`}
            >
              {best && (
                <span className="absolute right-3 top-3 rounded-full bg-gold-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[.14em] text-ink-950">
                  Түгээмэл
                </span>
              )}
              <p className="font-display text-[15px] uppercase tracking-[.24em] text-white/55">{p.name}</p>
              <p className="mt-3 font-display text-[34px] font-bold leading-none text-white">{mnt(p.price)}</p>
              <p className="mt-2 text-xs text-white/45">
                {p.duration_days} хоног · ~{mnt(perMonth)}/сар
              </p>
              <div
                className={`mt-4 h-1 w-full rounded-full ${
                  active ? "bg-gradient-to-r from-arhat-cyan via-arhat-violet to-arhat-pink" : "bg-white/10"
                }`}
              />
            </button>
          );
        })}
      </div>

      <div className="glass flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[.2em] text-white/40">Сонгосон багц</p>
          <p className="mt-1 font-display text-2xl uppercase tracking-[.1em] text-white">
            {plan ? `${plan.name} — ${mnt(plan.price)}` : "—"}
          </p>
        </div>
        {configured && !loggedIn ? (
          <Link href="/login?next=/plans" className="btn-primary w-full sm:w-auto">
            Эхлэхийн тулд нэвтрэх
          </Link>
        ) : (
          <Link href={`/payment?plan=${plan?.id ?? ""}`} className="btn-primary w-full sm:w-auto">
            Төлбөр төлөх →
          </Link>
        )}
      </div>
    </div>
  );
}
