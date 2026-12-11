import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "../lib/db";
import { DUP_DISTANCE, dHash, decodeBitmap, hamming, uid } from "../lib/image";
import { DEFAULT_TEMPLATE_ID, isTemplateId, type FitMode, type TemplateId } from "../lib/template";
import { CATEGORIES, SLOT_COUNTS, type Category, type ProfileInfo, type Skin, type Slots } from "../lib/types";

const LS_KEY = "lynx-edit-layout-v1";

export interface SlotRef {
  cat: Category;
  index: number;
}

interface EditorData {
  slots: Slots;
  skins: Record<string, Skin>;
}

/** Keep cards packed at the start of each category so no gaps are left behind. */
const compact = (arr: (string | null)[]) => {
  const filled = arr.filter(Boolean) as string[];
  return [...filled, ...Array(arr.length - filled.length).fill(null)] as (string | null)[];
};

/** Profile / Favorite slots are positional (Recall thumbnails, name strip, hero card): never shift them. */
const compactCat = (cat: Category, arr: (string | null)[]) => (cat === "profile" || cat === "favorite" ? arr : compact(arr));

const cloneSlots = (s: Slots): Slots => ({
  profile: [...s.profile],
  collection: [...s.collection],
  favorite: [...s.favorite],
  skin: [...(s.skin ?? [])],
});

const emptySlots = (): Slots => ({
  profile: Array(SLOT_COUNTS.profile).fill(null),
  collection: Array(SLOT_COUNTS.collection).fill(null),
  favorite: Array(SLOT_COUNTS.favorite).fill(null),
  skin: Array(SLOT_COUNTS.skin).fill(null),
});

export interface NewSkin {
  blob: Blob;
  hash: string;
  w: number;
  h: number;
  source?: string;
}

export interface AddReport {
  placed: number;
  duplicates: number;
  full: number;
  /** ids of source items (index into the input array) that were placed */
  placedIdx: number[];
  duplicateIdx: number[];
}

interface Persisted {
  slots: Slots;
  info: ProfileInfo;
  fit: FitMode;
  templateId?: TemplateId;
}

function loadPersisted(): Persisted | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as Persisted) : null;
  } catch {
    return null;
  }
}

export function useEditor() {
  const initial = useRef(loadPersisted());
  const [data, setData] = useState<EditorData>({ slots: emptySlots(), skins: {} });
  const ref = useRef<EditorData>(data);
  const [info, setInfo] = useState<ProfileInfo>(
    initial.current?.info ?? { name: "", playerId: "", server: "", tagline: "" },
  );
  const [fit, setFit] = useState<FitMode>(initial.current?.fit ?? "cover");
  const [templateId, setTemplateId] = useState<TemplateId>(isTemplateId(initial.current?.templateId) ? initial.current!.templateId! : DEFAULT_TEMPLATE_ID);
  const [selected, setSelected] = useState<SlotRef | null>(null);
  const [ready, setReady] = useState(false);

  const commit = useCallback((next: EditorData) => {
    ref.current = next;
    setData(next);
  }, []);

  // restore skins from IndexedDB
  useEffect(() => {
    let alive = true;
    (async () => {
      const rows = await db.getAll<{ id: string; blob: Blob; hash: string; w: number; h: number; source?: string }>("skins");
      if (!alive) return;
      const skins: Record<string, Skin> = {};
      for (const r of rows) skins[r.id] = { ...r, url: URL.createObjectURL(r.blob) };
      const saved = cloneSlots(initial.current?.slots ?? emptySlots());
      // older saves allowed many photos per section: keep the first one, move the rest to the skin row
      for (const c of CATEGORIES) {
        if (SLOT_COUNTS[c] === 1 && saved[c].length > 1) {
          saved.skin.push(...saved[c].slice(1).filter(Boolean));
          saved[c] = saved[c].slice(0, 1);
        }
      }
      const slots = emptySlots();
      for (const c of CATEGORIES) {
        for (let i = 0; i < SLOT_COUNTS[c]; i++) {
          const id = saved[c]?.[i] ?? null;
          slots[c][i] = id && skins[id] ? id : null;
        }
      }
      for (const c of CATEGORIES) slots[c] = compactCat(c, slots[c]);
      // drop orphaned skins
      const used = new Set(Object.values(slots).flat());
      for (const id of Object.keys(skins)) {
        if (!used.has(id)) {
          URL.revokeObjectURL(skins[id].url);
          delete skins[id];
          void db.remove("skins", id);
        }
      }
      commit({ slots, skins });
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, [commit]);

  // persist layout
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ slots: data.slots, info, fit, templateId } satisfies Persisted));
    } catch {
      /* quota */
    }
  }, [data.slots, info, fit, templateId, ready]);

  const persistSkin = (s: Skin) => db.put("skins", { id: s.id, blob: s.blob, hash: s.hash, w: s.w, h: s.h, source: s.source });

  const dropSkin = (skins: Record<string, Skin>, id: string | null) => {
    if (!id || !skins[id]) return;
    URL.revokeObjectURL(skins[id].url);
    delete skins[id];
    void db.remove("skins", id);
  };

  /** Fill free cells in order. Skips duplicates (visual hash) and reports overflow. */
  const addSkins = useCallback(
    (items: NewSkin[], target: Category, overflow: boolean): AddReport => {
      const cur = ref.current;
      const slots: Slots = cloneSlots(cur.slots);
      const skins = { ...cur.skins };
      const order: Category[] = overflow ? [target, ...CATEGORIES.filter((c) => c !== target)] : [target];
      const rep: AddReport = { placed: 0, duplicates: 0, full: 0, placedIdx: [], duplicateIdx: [] };
      items.forEach((it, idx) => {
        const isDup = Object.values(skins).some((s) => hamming(s.hash, it.hash) <= DUP_DISTANCE);
        if (isDup) {
          rep.duplicates++;
          rep.duplicateIdx.push(idx);
          return;
        }
        for (const c of order) {
          const free = slots[c].indexOf(null);
          if (free >= 0) {
            const skin: Skin = { id: uid("skin"), ...it, url: URL.createObjectURL(it.blob) };
            skins[skin.id] = skin;
            slots[c][free] = skin.id;
            void persistSkin(skin);
            rep.placed++;
            rep.placedIdx.push(idx);
            return;
          }
        }
        rep.full++;
      });
      commit({ slots, skins });
      return rep;
    },
    [commit],
  );

  const removeAt = useCallback(
    (s: SlotRef) => {
      const cur = ref.current;
      const id = cur.slots[s.cat][s.index];
      if (!id) return;
      const slots = { ...cur.slots, [s.cat]: compactCat(s.cat, cur.slots[s.cat].map((v, i) => (i === s.index ? null : v))) } as Slots;
      const skins = { ...cur.skins };
      dropSkin(skins, id);
      commit({ slots, skins });
    },
    [commit],
  );

  const swap = useCallback(
    (a: SlotRef, b: SlotRef) => {
      const cur = ref.current;
      const slots: Slots = cloneSlots(cur.slots);
      const t = slots[a.cat][a.index];
      slots[a.cat][a.index] = slots[b.cat][b.index];
      slots[b.cat][b.index] = t;
      commit({ ...cur, slots });
    },
    [commit],
  );

  /** Move to first free cell of another category. Returns the new slot or null if full. */
  const moveToCategory = useCallback(
    (from: SlotRef, to: Category): SlotRef | null => {
      const cur = ref.current;
      const id = cur.slots[from.cat][from.index];
      if (!id || from.cat === to) return null;
      const free = cur.slots[to].indexOf(null);
      if (free < 0) return null;
      const slots: Slots = cloneSlots(cur.slots);
      slots[from.cat][from.index] = null;
      slots[from.cat] = compactCat(from.cat, slots[from.cat]);
      slots[to][free] = id;
      commit({ ...cur, slots });
      return { cat: to, index: free };
    },
    [commit],
  );

  const setFromFile = useCallback(
    async (s: SlotRef, file: Blob, source?: string) => {
      const bmp = await decodeBitmap(file);
      const c = document.createElement("canvas");
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext("2d")!.drawImage(bmp, 0, 0);
      const hash = dHash(c);
      const w = bmp.width;
      const h = bmp.height;
      bmp.close();
      const cur = ref.current;
      const skins = { ...cur.skins };
      const old = cur.slots[s.cat][s.index];
      dropSkin(skins, old);
      const skin: Skin = { id: uid("skin"), blob: file, hash, w, h, source, url: URL.createObjectURL(file) };
      skins[skin.id] = skin;
      void persistSkin(skin);
      const slots = { ...cur.slots, [s.cat]: cur.slots[s.cat].map((v, i) => (i === s.index ? skin.id : v)) } as Slots;
      commit({ slots, skins });
    },
    [commit],
  );

  const clearCategory = useCallback(
    (cat: Category) => {
      const cur = ref.current;
      const skins = { ...cur.skins };
      cur.slots[cat].forEach((id) => dropSkin(skins, id));
      commit({ slots: { ...cur.slots, [cat]: Array(SLOT_COUNTS[cat]).fill(null) }, skins });
    },
    [commit],
  );

  const clearAll = useCallback(() => {
    const cur = ref.current;
    Object.values(cur.skins).forEach((s) => URL.revokeObjectURL(s.url));
    void db.clear("skins");
    commit({ slots: emptySlots(), skins: {} });
    setSelected(null);
  }, [commit]);

  const hasHash = useCallback((hash: string) => Object.values(ref.current.skins).some((s) => hamming(s.hash, hash) <= DUP_DISTANCE), []);

  return {
    slots: data.slots,
    skins: data.skins,
    info,
    setInfo,
    fit,
    setFit,
    templateId,
    setTemplateId,
    selected,
    setSelected,
    ready,
    addSkins,
    removeAt,
    swap,
    moveToCategory,
    setFromFile,
    clearCategory,
    clearAll,
    hasHash,
  };
}

export type EditorApi = ReturnType<typeof useEditor>;
