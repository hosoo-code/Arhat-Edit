"use client";

import { useRef, useState } from "react";
import type { SkinRow } from "@/lib/types";
import { addImageFiles, uid } from "@/lib/imageStore";
import { makeRow } from "@/lib/defaults";

const AUTO_ROW_SIZE = 12;

/**
 * Global multi-image adder. Every uploaded image lands in the next free
 * slot; if every slot is taken, new slots / rows are created so nothing is
 * lost. Placeholder text of a filled slot disappears automatically.
 */
export default function SkinUploader({
  rows,
  onRows,
}: {
  rows: SkinRow[];
  onRows: (rows: SkinRow[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function handle(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setMsg(null);
    const recs = await addImageFiles(files);
    const next: SkinRow[] = rows.length ? rows.map((r) => ({ ...r, slots: [...r.slots] })) : [makeRow(AUTO_ROW_SIZE, "ROW 1")];

    let ri = 0;
    let si = 0;
    for (const rec of recs) {
      // find next empty slot
      let placed = false;
      while (!placed) {
        if (ri >= next.length) {
          next.push(makeRow(AUTO_ROW_SIZE, `ROW ${next.length + 1}`));
        }
        const row = next[ri];
        while (si < row.slots.length && row.slots[si].imageId) si += 1;
        if (si >= row.slots.length) {
          ri += 1;
          si = 0;
          continue;
        }
        row.slots[si] = { ...row.slots[si], imageId: rec.id };
        si += 1;
        placed = true;
      }
    }
    onRows(next);
    setBusy(false);
    setMsg(`${recs.length} зураг нэмэгдлээ`);
    if (input.current) input.current.value = "";
    setTimeout(() => setMsg(null), 2500);
  }

  return (
    <div className="rounded-2xl border border-arhat-cyan/25 bg-gradient-to-br from-arhat-cyan/8 via-transparent to-arhat-violet/8 p-4">
      <button className="btn-primary w-full text-[15px]" onClick={() => input.current?.click()} disabled={busy}>
        {busy ? "Уншиж байна…" : "+ SKIN ЗУРАГ НЭМЭХ"}
      </button>
      <p className="mt-2 text-center text-[11px] leading-relaxed text-white/45">
        Олон зураг нэг дор сонгож болно. Зураг бүр дараагийн хоосон слотод автоматаар орно.
        <br />
        Зургаа урьдчилан crop хийж бэлдсэн байх ёстой — энд crop editor байхгүй.
      </p>
      {msg && <p className="mt-2 text-center text-[12px] font-semibold text-emerald-300">{msg}</p>}
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => handle(e.target.files)} />
    </div>
  );
}

export function ensureSlotId() {
  return uid("slot");
}
