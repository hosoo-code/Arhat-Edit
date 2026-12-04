"use client";

import { useRef, useState } from "react";
import type { SkinRow as SkinRowType } from "@/lib/types";
import { addImageFiles, getImage, removeImage, uid } from "@/lib/imageStore";

export default function SkinRow({
  row,
  index,
  onChange,
  onDelete,
  onMoveRow,
  isFirst,
  isLast,
}: {
  row: SkinRowType;
  index: number;
  onChange: (row: SkinRowType) => void;
  onDelete: () => void;
  onMoveRow: (dir: -1 | 1) => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const rowInput = useRef<HTMLInputElement>(null);
  const slotInput = useRef<HTMLInputElement>(null);
  const [targetSlot, setTargetSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const filled = row.slots.filter((s) => s.imageId).length;

  function setSlots(count: number) {
    const next = Math.max(1, Math.min(40, count));
    const slots = [...row.slots];
    while (slots.length < next) slots.push({ id: uid("slot"), imageId: null });
    while (slots.length > next) {
      const rm = slots.pop();
      if (rm?.imageId) removeImage(rm.imageId);
    }
    onChange({ ...row, slots });
  }

  /** Fill the row starting from the first empty slot; grow the row if needed. */
  async function addToRow(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    const recs = await addImageFiles(files);
    const slots = [...row.slots];
    let i = 0;
    for (const rec of recs) {
      while (i < slots.length && slots[i].imageId) i += 1;
      if (i >= slots.length) slots.push({ id: uid("slot"), imageId: null });
      slots[i] = { ...slots[i], imageId: rec.id };
      i += 1;
    }
    onChange({ ...row, slots });
    setBusy(false);
    if (rowInput.current) rowInput.current.value = "";
  }

  async function setSlotImage(slotId: string, files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    const recs = await addImageFiles(files);
    if (recs.length) {
      const slots = row.slots.map((s) => {
        if (s.id !== slotId) return s;
        if (s.imageId) removeImage(s.imageId);
        return { ...s, imageId: recs[0].id };
      });
      // extra files spill into the following empty slots
      let idx = slots.findIndex((s) => s.id === slotId) + 1;
      for (const rec of recs.slice(1)) {
        while (idx < slots.length && slots[idx].imageId) idx += 1;
        if (idx >= slots.length) slots.push({ id: uid("slot"), imageId: null });
        slots[idx] = { ...slots[idx], imageId: rec.id };
        idx += 1;
      }
      onChange({ ...row, slots });
    }
    setBusy(false);
    if (slotInput.current) slotInput.current.value = "";
  }

  function clearSlot(slotId: string) {
    const slots = row.slots.map((s) => {
      if (s.id !== slotId) return s;
      if (s.imageId) removeImage(s.imageId);
      return { ...s, imageId: null };
    });
    onChange({ ...row, slots });
  }

  function deleteSlot(slotId: string) {
    const target = row.slots.find((s) => s.id === slotId);
    if (target?.imageId) removeImage(target.imageId);
    const slots = row.slots.filter((s) => s.id !== slotId);
    onChange({ ...row, slots: slots.length ? slots : [{ id: uid("slot"), imageId: null }] });
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= row.slots.length) return;
    const slots = [...row.slots];
    [slots[i], slots[j]] = [slots[j], slots[i]];
    onChange({ ...row, slots });
  }

  function compact() {
    const withImg = row.slots.filter((s) => s.imageId);
    const empty = row.slots.filter((s) => !s.imageId);
    onChange({ ...row, slots: [...withImg, ...empty] });
  }

  return (
    <div className="glass-soft overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-white/8 bg-white/[0.03] p-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-arhat-violet/25 font-display text-[12px] text-white">
          {index + 1}
        </span>
        <input
          value={row.title}
          onChange={(e) => onChange({ ...row, title: e.target.value })}
          placeholder="Мөрийн нэр"
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-[13px] font-semibold uppercase tracking-[.12em] text-white outline-none focus:border-arhat-cyan/50"
        />
        <span className="chip">{filled}/{row.slots.length}</span>

        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
          <button className="h-8 w-8 rounded-lg text-white/70 hover:bg-white/10" onClick={() => setSlots(row.slots.length - 1)} aria-label="Слот хасах">
            −
          </button>
          <input
            type="number"
            min={1}
            max={40}
            value={row.slots.length}
            onChange={(e) => setSlots(Number(e.target.value) || 1)}
            className="w-12 bg-transparent text-center text-[13px] font-semibold text-white outline-none"
          />
          <button className="h-8 w-8 rounded-lg text-white/70 hover:bg-white/10" onClick={() => setSlots(row.slots.length + 1)} aria-label="Слот нэмэх">
            +
          </button>
        </div>

        <button className="btn-ghost btn-sm" onClick={() => onMoveRow(-1)} disabled={isFirst} aria-label="Дээш">
          ↑
        </button>
        <button className="btn-ghost btn-sm" onClick={() => onMoveRow(1)} disabled={isLast} aria-label="Доош">
          ↓
        </button>
        <button className="btn-danger btn-sm" onClick={onDelete}>
          Мөр устгах
        </button>
      </div>

      <div className="p-3">
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
          {row.slots.map((slot, i) => {
            const img = getImage(slot.imageId);
            return (
              <div key={slot.id} className="group relative">
                <button
                  type="button"
                  onClick={() => {
                    setTargetSlot(slot.id);
                    slotInput.current?.click();
                  }}
                  className={`relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-xl border transition ${
                    img
                      ? "border-arhat-cyan/50 bg-black/40"
                      : "border-dashed border-white/18 bg-white/[0.03] hover:border-arhat-cyan/45"
                  }`}
                >
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img.url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex flex-col items-center gap-0.5 px-1 text-center leading-tight">
                      <span className="text-base text-white/40">＋</span>
                      <span className="text-[9px] font-semibold uppercase tracking-[.1em] text-white/55">SKIN</span>
                      <span className="text-[8px] uppercase tracking-[.06em] text-white/30">Зураг оруулах</span>
                    </span>
                  )}
                </button>

                {img ? (
                  <div className="mt-1 flex justify-center gap-1">
                    <button className="rounded-md bg-white/8 px-1.5 py-0.5 text-[10px] text-white/70 hover:bg-white/16" onClick={() => move(i, -1)}>
                      ←
                    </button>
                    <button className="rounded-md bg-white/8 px-1.5 py-0.5 text-[10px] text-white/70 hover:bg-white/16" onClick={() => clearSlot(slot.id)}>
                      ✕
                    </button>
                    <button className="rounded-md bg-white/8 px-1.5 py-0.5 text-[10px] text-white/70 hover:bg-white/16" onClick={() => move(i, 1)}>
                      →
                    </button>
                  </div>
                ) : (
                  <div className="mt-1 flex justify-center">
                    <button
                      className="rounded-md bg-white/6 px-1.5 py-0.5 text-[9px] uppercase tracking-[.08em] text-white/40 hover:bg-rose-500/20 hover:text-rose-200"
                      onClick={() => deleteSlot(slot.id)}
                    >
                      Слот устгах
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-ghost btn-sm" onClick={() => rowInput.current?.click()} disabled={busy}>
            {busy ? "Уншиж байна…" : "+ Энэ мөрөнд зураг нэмэх"}
          </button>
          <button className="btn-ghost btn-sm" onClick={compact}>
            Хоосныг ард нь жигдрүүлэх
          </button>
        </div>
      </div>

      <input ref={rowInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addToRow(e.target.files)} />
      <input
        ref={slotInput}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => targetSlot && setSlotImage(targetSlot, e.target.files)}
      />
    </div>
  );
}
