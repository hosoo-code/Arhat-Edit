"use client";

import type { InfoField, StatField } from "@/lib/types";

function FieldRow({
  field,
  onChange,
  placeholder,
}: {
  field: InfoField | StatField;
  onChange: (f: InfoField | StatField) => void;
  placeholder?: string;
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-2xl border p-2 transition ${
        field.enabled ? "border-white/10 bg-white/[0.04]" : "border-white/6 bg-white/[0.015] opacity-55"
      }`}
    >
      <button
        onClick={() => onChange({ ...field, enabled: !field.enabled })}
        aria-label="Талбар нуух/харуулах"
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          field.enabled ? "bg-gradient-to-r from-arhat-cyan to-arhat-violet" : "bg-white/12"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
            field.enabled ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[.14em] text-white/40">{field.label}</p>
        <input
          value={field.value}
          placeholder={placeholder ?? "—"}
          onChange={(e) => onChange({ ...field, value: e.target.value })}
          disabled={!field.enabled}
          className="w-full bg-transparent text-[15px] font-semibold text-white outline-none placeholder:text-white/25"
        />
      </div>
    </div>
  );
}

export default function AccountInfo({
  info,
  stats,
  watermark,
  onInfo,
  onStats,
  onWatermark,
}: {
  info: InfoField[];
  stats: StatField[];
  watermark: string;
  onInfo: (f: InfoField[]) => void;
  onStats: (f: StatField[]) => void;
  onWatermark: (v: string) => void;
}) {
  const setInfo = (f: InfoField | StatField) => onInfo(info.map((x) => (x.id === f.id ? (f as InfoField) : x)));
  const setStat = (f: InfoField | StatField) => onStats(stats.map((x) => (x.id === f.id ? (f as StatField) : x)));

  return (
    <div className="space-y-5">
      <div>
        <p className="card-title">Аккаунтын мэдээлэл</p>
        <p className="mt-1 text-[12px] text-white/45">Шилжүүлэгчийг унтраавал тухайн талбар edit дээр харагдахгүй.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {info.map((f) => (
            <FieldRow key={f.id} field={f} onChange={setInfo} />
          ))}
        </div>
      </div>

      <div>
        <p className="card-title">Статистик мөр</p>
        <p className="mt-1 text-[12px] text-white/45">Battle Points, Diamonds, Tickets, Emblems гэх мэт.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {stats.map((f) => (
            <FieldRow key={f.id} field={f} onChange={setStat} />
          ))}
        </div>
      </div>

      <div>
        <p className="label">Watermark / холбоо барих</p>
        <input className="input" value={watermark} onChange={(e) => onWatermark(e.target.value)} placeholder="@arhat.edit" />
      </div>
    </div>
  );
}
