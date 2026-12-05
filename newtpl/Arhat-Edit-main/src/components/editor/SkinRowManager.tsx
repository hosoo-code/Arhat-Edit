"use client";

import type { SkinRow as SkinRowType } from "@/lib/types";
import SkinRow from "./SkinRow";
import SkinUploader from "./SkinUploader";
import { makeRow } from "@/lib/defaults";
import { removeImage } from "@/lib/imageStore";

export default function SkinRowManager({
  rows,
  onRows,
  total,
}: {
  rows: SkinRowType[];
  onRows: (rows: SkinRowType[]) => void;
  total: number;
}) {
  function updateRow(id: string, next: SkinRowType) {
    onRows(rows.map((r) => (r.id === id ? next : r)));
  }

  function deleteRow(id: string) {
    const row = rows.find((r) => r.id === id);
    row?.slots.forEach((s) => removeImage(s.imageId));
    onRows(rows.filter((r) => r.id !== id));
  }

  function moveRow(id: string, dir: -1 | 1) {
    const i = rows.findIndex((r) => r.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    onRows(next);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="card-title">Skin мөрүүд</p>
          <p className="mt-1 text-[12px] text-white/45">
            Мөр бүр өөр өөр тооны skin агуулж болно. Картын хэмжээ автоматаар тохирно.
          </p>
        </div>
        <span className="chip border-arhat-cyan/30 text-arhat-cyan">SKINS — {total}</span>
      </div>

      <SkinUploader rows={rows} onRows={onRows} />

      {rows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center">
          <p className="font-display text-sm uppercase tracking-[.2em] text-white/60">Нэмээгүй — хоосон байна</p>
          <p className="mt-1 text-[12px] text-white/35">Доорх товчоор эхний мөрөө нэмнэ үү.</p>
        </div>
      )}

      {rows.map((row, i) => (
        <SkinRow
          key={row.id}
          row={row}
          index={i}
          isFirst={i === 0}
          isLast={i === rows.length - 1}
          onChange={(next) => updateRow(row.id, next)}
          onDelete={() => deleteRow(row.id)}
          onMoveRow={(dir) => moveRow(row.id, dir)}
        />
      ))}

      <div className="flex flex-wrap gap-2">
        <button className="btn-primary btn-sm" onClick={() => onRows([...rows, makeRow(8, `ROW ${rows.length + 1}`)])}>
          + Мөр нэмэх
        </button>
        <button
          className="btn-ghost btn-sm"
          onClick={() => onRows([...rows, makeRow(12, `ROW ${rows.length + 1}`)])}
        >
          + 12 слоттой мөр
        </button>
        <button
          className="btn-ghost btn-sm"
          onClick={() => onRows([...rows, makeRow(20, `ROW ${rows.length + 1}`)])}
        >
          + 20 слоттой мөр
        </button>
      </div>
    </div>
  );
}
