"use client";

import { useState } from "react";
import type { PaymentRequest, Plan, Profile, Subscription, TemplateRow } from "@/lib/types";
import PaymentManagement from "./PaymentManagement";
import SubscriptionManagement from "./SubscriptionManagement";
import UserManagement from "./UserManagement";
import { PlanManagement, TemplateManagement } from "./TemplateManagement";
import { mnt } from "@/lib/constants";

type Tab = "payments" | "subscriptions" | "plans" | "templates" | "users";

const TABS: { id: Tab; label: string }[] = [
  { id: "payments", label: "PAYMENTS" },
  { id: "subscriptions", label: "SUBSCRIPTIONS" },
  { id: "plans", label: "PLANS" },
  { id: "templates", label: "TEMPLATES" },
  { id: "users", label: "USERS" },
];

export default function AdminDashboard({
  requests,
  subscriptions,
  plans,
  templates,
  users,
  meId,
}: {
  requests: PaymentRequest[];
  subscriptions: Subscription[];
  plans: Plan[];
  templates: TemplateRow[];
  users: Profile[];
  meId: string | null;
}) {
  const [tab, setTab] = useState<Tab>("payments");

  const pendingCount = requests.filter((r) => r.status === "pending").length;
  const activeSubs = subscriptions.filter(
    (s) => s.status === "active" && new Date(s.expires_at) > new Date(),
  ).length;
  const revenue = requests.filter((r) => r.status === "approved").reduce((a, r) => a + Number(r.amount), 0);

  return (
    <div className="section-pad py-8">
      <h1 className="font-display text-4xl uppercase tracking-[.12em] text-white">Админ самбар</h1>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KPI k="Хүлээгдэж буй төлбөр" v={String(pendingCount)} accent />
        <KPI k="Идэвхтэй захиалга" v={String(activeSubs)} />
        <KPI k="Нийт хэрэглэгч" v={String(users.length)} />
        <KPI k="Батлагдсан орлого" v={mnt(revenue)} />
      </div>

      <div className="mt-6 flex gap-2 overflow-x-auto pb-1 hide-scrollbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-2xl px-4 py-2.5 text-[12px] font-bold tracking-[.14em] transition ${
              tab === t.id ? "bg-white/15 text-white" : "bg-white/[0.04] text-white/45 hover:text-white"
            }`}
          >
            {t.label}
            {t.id === "payments" && pendingCount > 0 && (
              <span className="ml-2 rounded-full bg-amber-400 px-1.5 text-[10px] text-ink-950">{pendingCount}</span>
            )}
          </button>
        ))}
      </div>

      <div className="glass mt-4 p-4 sm:p-6">
        {tab === "payments" && <PaymentManagement requests={requests} />}
        {tab === "subscriptions" && <SubscriptionManagement subscriptions={subscriptions} />}
        {tab === "plans" && <PlanManagement plans={plans} />}
        {tab === "templates" && <TemplateManagement templates={templates} />}
        {tab === "users" && <UserManagement users={users} meId={meId} />}
      </div>
    </div>
  );
}

function KPI({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <div className={`glass p-5 ${accent ? "border-amber-300/25" : ""}`}>
      <p className="text-[11px] uppercase tracking-[.16em] text-white/40">{k}</p>
      <p className="mt-1 font-display text-3xl text-white">{v}</p>
    </div>
  );
}
