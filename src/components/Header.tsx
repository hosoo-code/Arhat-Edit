"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { AccessState } from "@/lib/types";
import { getBrowserSupabase } from "@/lib/supabase/client";

const NAV = [
  { href: "/", label: "Нүүр" },
  { href: "/editor", label: "Editor" },
  { href: "/plans", label: "Багц" },
  { href: "/account", label: "Миний эрх" },
];

export default function Header({ access }: { access: AccessState }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const nav = access.role === "admin" ? [...NAV, { href: "/admin", label: "Админ" }] : NAV;

  async function signOut() {
    const sb = getBrowserSupabase();
    await sb?.auth.signOut();
    setOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/8 bg-ink-950/70 backdrop-blur-xl">
      <div className="section-pad flex h-[72px] items-center justify-between gap-3">
        <Link href="/" className="group flex items-center gap-3" onClick={() => setOpen(false)}>
          <span className="relative grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-arhat-cyan via-arhat-violet to-arhat-pink text-[15px] font-black text-ink-950 shadow-glow">
            A
          </span>
          <span className="leading-tight">
            <span className="block font-display text-[17px] font-semibold uppercase tracking-[.28em] text-white">
              Arhat
            </span>
            <span className="block text-[10px] uppercase tracking-[.42em] text-white/40">Edit</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {nav.map((n) => {
            const active = pathname === n.href || (n.href !== "/" && pathname.startsWith(n.href));
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  active ? "bg-white/12 text-white" : "text-white/55 hover:bg-white/6 hover:text-white"
                }`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {access.demo && <span className="chip border-amber-300/30 text-amber-200">DEMO горим</span>}
          {access.active && !access.demo && (
            <span className="chip border-emerald-300/30 text-emerald-200">Эрх идэвхтэй</span>
          )}
          {access.loggedIn ? (
            <>
              <span className="max-w-[160px] truncate text-xs text-white/45">{access.email}</span>
              <button className="btn-ghost btn-sm" onClick={signOut}>
                Гарах
              </button>
            </>
          ) : (
            access.configured && (
              <Link href="/login" className="btn-primary btn-sm">
                Нэвтрэх
              </Link>
            )
          )}
        </div>

        <button
          aria-label="Цэс"
          className="grid h-11 w-11 place-items-center rounded-2xl border border-white/12 bg-white/5 md:hidden"
          onClick={() => setOpen((o) => !o)}
        >
          <span className="space-y-1.5">
            <span className={`block h-[2px] w-5 bg-white transition ${open ? "translate-y-[8px] rotate-45" : ""}`} />
            <span className={`block h-[2px] w-5 bg-white transition ${open ? "opacity-0" : ""}`} />
            <span className={`block h-[2px] w-5 bg-white transition ${open ? "-translate-y-[8px] -rotate-45" : ""}`} />
          </span>
        </button>
      </div>

      {open && (
        <div className="border-t border-white/8 bg-ink-950/95 px-4 pb-5 pt-3 md:hidden">
          <div className="grid gap-2">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="rounded-2xl border border-white/8 bg-white/[0.04] px-4 py-3.5 text-[15px] font-semibold text-white"
              >
                {n.label}
              </Link>
            ))}
            {access.loggedIn ? (
              <button className="btn-ghost" onClick={signOut}>
                Гарах ({access.email})
              </button>
            ) : (
              access.configured && (
                <Link href="/login" className="btn-primary" onClick={() => setOpen(false)}>
                  Нэвтрэх
                </Link>
              )
            )}
          </div>
        </div>
      )}
    </header>
  );
}
