"use client";

import { useState, useTransition } from "react";
import type { Profile } from "@/lib/types";
import { setUserRole } from "@/app/admin/actions";
import { formatDate } from "@/lib/constants";

export default function UserManagement({ users, meId }: { users: Profile[]; meId: string | null }) {
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const list = users.filter((u) => u.email.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-3">
      <input className="input" placeholder="Email хайх…" value={q} onChange={(e) => setQ(e.target.value)} />
      {list.map((u) => (
        <div key={u.id} className="glass-soft flex flex-wrap items-center gap-3 p-4">
          <div className="mr-auto min-w-[200px]">
            <p className="text-[15px] font-semibold text-white">{u.email}</p>
            <p className="text-[12px] text-white/35">Бүртгүүлсэн: {formatDate(u.created_at)}</p>
          </div>
          <span className={`chip ${u.role === "admin" ? "border-gold-400/40 text-gold-400" : ""}`}>{u.role}</span>
          {u.id !== meId && (
            <button
              className="btn-ghost btn-sm"
              disabled={pending}
              onClick={() => start(() => void setUserRole(u.id, u.role === "admin" ? "user" : "admin"))}
            >
              {u.role === "admin" ? "Админ эрх хасах" : "Админ болгох"}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
