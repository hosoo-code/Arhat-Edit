"use client";

import { useState, useTransition } from "react";
import type { Plan, TemplateConfig, TemplateRow } from "@/lib/types";
import { deletePlan, deleteTemplate, saveTemplate, upsertPlan } from "@/app/admin/actions";
import { TEMPLATES } from "@/templates";
import { mnt } from "@/lib/constants";

/* ------------------------------- plans -------------------------------- */

export function PlanManagement({ plans }: { plans: Plan[] }) {
  const [draft, setDraft] = useState<{ id?: string; name: string; duration_days: number; price: number; is_active: boolean }>({
    name: "",
    duration_days: 30,
    price: 17999,
    is_active: true,
  });
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  function save() {
    start(async () => {
      const res = await upsertPlan(draft);
      setMsg(res.ok ? "Хадгаллаа" : `Алдаа: ${res.error}`);
      if (res.ok) setDraft({ name: "", duration_days: 30, price: 17999, is_active: true });
      setTimeout(() => setMsg(null), 3000);
    });
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {plans.map((p) => (
          <div key={p.id} className="glass-soft flex flex-wrap items-center gap-3 p-4">
            <div className="mr-auto">
              <p className="text-[15px] font-semibold text-white">{p.name}</p>
              <p className="text-[12px] text-white/40">
                {p.duration_days} хоног · {mnt(Number(p.price))} · {p.is_active ? "идэвхтэй" : "идэвхгүй"}
              </p>
            </div>
            <button
              className="btn-ghost btn-sm"
              onClick={() =>
                setDraft({
                  id: p.id,
                  name: p.name,
                  duration_days: p.duration_days,
                  price: Number(p.price),
                  is_active: p.is_active,
                })
              }
            >
              Засах
            </button>
            <button className="btn-danger btn-sm" disabled={pending} onClick={() => start(() => void deletePlan(p.id))}>
              Устгах
            </button>
          </div>
        ))}
      </div>

      <div className="glass-soft space-y-3 p-4">
        <p className="card-title text-[15px]">{draft.id ? "Багц засах" : "Шинэ багц"}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Нэр</label>
            <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="1 сар" />
          </div>
          <div>
            <label className="label">Хоног</label>
            <input
              className="input"
              type="number"
              value={draft.duration_days}
              onChange={(e) => setDraft({ ...draft, duration_days: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Үнэ (₮)</label>
            <input className="input" type="number" value={draft.price} onChange={(e) => setDraft({ ...draft, price: Number(e.target.value) })} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-[13px] text-white/60">
          <input type="checkbox" className="h-4 w-4 accent-[#8b5cf6]" checked={draft.is_active} onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })} />
          Идэвхтэй
        </label>
        <div className="flex gap-2">
          <button className="btn-primary btn-sm" disabled={pending || !draft.name} onClick={save}>
            Хадгалах
          </button>
          {draft.id && (
            <button className="btn-ghost btn-sm" onClick={() => setDraft({ name: "", duration_days: 30, price: 17999, is_active: true })}>
              Болих
            </button>
          )}
          {msg && <span className="chip">{msg}</span>}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- templates ------------------------------ */

export function TemplateManagement({ templates }: { templates: TemplateRow[] }) {
  const [json, setJson] = useState<string>(() => JSON.stringify(TEMPLATES[0], null, 2));
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  function save() {
    let parsed: TemplateConfig;
    try {
      parsed = JSON.parse(json) as TemplateConfig;
      if (!parsed.id || !parsed.colors || !parsed.canvas) throw new Error("id / colors / canvas шаардлагатай");
    } catch (e) {
      setMsg(`JSON алдаа: ${e instanceof Error ? e.message : ""}`);
      return;
    }
    start(async () => {
      const res = await saveTemplate(parsed);
      setMsg(res.ok ? "Загвар хадгалагдлаа" : `Алдаа: ${res.error}`);
      setTimeout(() => setMsg(null), 4000);
    });
  }

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-white/50">
        Загварууд нь JSON тохиргоо. Энд хадгалсан загвар editor-т нэмэлтээр гарч ирнэ. Загварын зурган элементүүдийг
        Supabase Storage-ийн <code className="text-white/70">template-assets</code> bucket-д байршуулж болно (энэ нь
        вэбсайтын өөрийн ассет, хэрэглэгчийн edit зураг биш).
      </p>

      <div className="flex flex-wrap gap-2">
        {TEMPLATES.map((t) => (
          <button key={t.id} className="btn-ghost btn-sm" onClick={() => setJson(JSON.stringify(t, null, 2))}>
            {t.name} JSON
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {templates.map((t) => (
          <div key={t.id} className="glass-soft flex flex-wrap items-center gap-3 p-4">
            <div className="mr-auto">
              <p className="text-[15px] font-semibold text-white">{t.name}</p>
              <p className="text-[12px] text-white/40">{t.id} · {t.is_active ? "идэвхтэй" : "идэвхгүй"}</p>
            </div>
            <button className="btn-ghost btn-sm" onClick={() => setJson(JSON.stringify(t.config, null, 2))}>
              Засах
            </button>
            <button className="btn-danger btn-sm" disabled={pending} onClick={() => start(() => void deleteTemplate(t.id))}>
              Устгах
            </button>
          </div>
        ))}
      </div>

      <textarea
        className="input h-[380px] font-mono text-[12px] leading-relaxed"
        value={json}
        onChange={(e) => setJson(e.target.value)}
        spellCheck={false}
      />
      <div className="flex items-center gap-2">
        <button className="btn-primary btn-sm" disabled={pending} onClick={save}>
          Загвар хадгалах
        </button>
        {msg && <span className="chip">{msg}</span>}
      </div>
    </div>
  );
}
