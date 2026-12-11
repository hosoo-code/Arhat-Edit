import { useCallback, useEffect, useRef, useState } from "react";
import { detectCards } from "../cv/detect";
import { cropBitmapFixed, decodeBitmap, downloadBlob, idle, isSupportedImage } from "../lib/image";
import type { NewSkin } from "../state/useEditor";
import type { CropPlatform } from "../cv/types";
import { FREE_MAX_ROW, FREE_MAX_SCALE, MAX_ROW, formatMNT } from "../lib/plans";
import { CANVAS_W, computeLayout, drawTemplate, removeBadge, visibleCounts } from "../lib/template";
import { CATEGORIES, CATEGORY_LABEL, SLOT_COUNTS, type Category } from "../lib/types";
import type { EditorApi } from "../state/useEditor";
import TemplatePicker from "./TemplatePicker";
import { TEMPLATES, getTemplateMeta } from "../lib/template";

interface Props {
  editor: EditorApi;
  toast: (msg: string, kind?: "ok" | "warn" | "err") => void;
  account?: {
    email: string; vip: boolean; daysLeft: number; free?: boolean; onSignOut: () => void;
    /** pay-per-skin (free plan): 100₮ per skin, paid by QPay through Wire */
    token?: string | null; skinPrice: number; skinCredits: number; setSkinCredits: (n: number) => void;
  };
}

const PAID_KEY = "arhat-paid-skins-v1";
/** hashes of skins this browser already paid for, so re-saving the same skins is not charged twice */
const loadPaid = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(PAID_KEY) || "[]") as string[]); } catch { return new Set(); } };
const storePaid = (s: Set<string>) => { try { localStorage.setItem(PAID_KEY, JSON.stringify([...s].slice(-5000))); } catch { /* ignore */ } };

export default function EditorView({ editor, toast, account }: Props) {
  const { slots, skins, info, fit, selected, templateId } = editor;
  const vip = account ? account.vip : true; // no account object = local dev mode, everything unlocked
  const VIP_CROP_MSG = "Авто crop нь VIP 👑 эрхтэй хэрэглэгчдэд нээлттэй";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const images = useRef(new Map<string, HTMLImageElement>());
  const [version, setVersion] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const categoryFileRefs = useRef<Record<Category, HTMLInputElement | null>>({ profile: null, collection: null, favorite: null, skin: null });
  const [rowSize, setRowSize] = useState(() => TEMPLATES.find((t) => t.id === templateId)?.defaultRowSize ?? 10);
  const [scale, setScale] = useState<number>(account && !account.vip ? FREE_MAX_SCALE : 4);
  const [saving, setSaving] = useState(false);
  const [payAsk, setPayAsk] = useState<{ unpaid: number; missing: number } | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  const [activeCategory, setActiveCategory] = useState<Category>("profile");
  const startSlot = useRef<number | null>(null);
  const templateSections = getTemplateMeta(templateId).sections;
  const activeSection = templateSections.find((sec) => sec.cat === activeCategory) ?? null;
  const [addOpen, setAddOpen] = useState(false);
  const autoRef = useRef<HTMLInputElement>(null);
  const [autoBusy, setAutoBusy] = useState<string | null>(null);
  const [cropPlatform, setCropPlatform] = useState<CropPlatform>("android");
  const layout = computeLayout(rowSize, visibleCounts(slots, true, skins), templateId);
  const [skinOpen, setSkinOpen] = useState(false);
  const [skinQuery, setSkinQuery] = useState("");
  const [skinResults, setSkinResults] = useState<{ name: string; image: string }[]>([]);
  const [skinBusy, setSkinBusy] = useState(false);
  const [fbOpen, setFbOpen] = useState(false);
  const [fbType, setFbType] = useState<"suggestion" | "complaint" | "skin">("suggestion");
  const [fbText, setFbText] = useState("");
  const [dark, setDark] = useState(() => { try { return localStorage.getItem("lynx-theme") !== "light"; } catch { return true; } });
  const toggleTheme = () => setDark((d) => { const n = !d; try { localStorage.setItem("lynx-theme", n ? "dark" : "light"); } catch { /* ignore */ } return n; });
  useEffect(() => { document.documentElement.classList.toggle("lynx-dark", dark); }, [dark]);
  const SKIN_API = import.meta.env.VITE_SKIN_API as string | undefined;
  const FEEDBACK_API = import.meta.env.VITE_FEEDBACK_API as string | undefined;

  const searchSkins = async () => {
    const q = skinQuery.trim();
    if (!q) return;
    if (!SKIN_API) { toast("Skin database холбогдоогүй байна (VITE_SKIN_API)", "warn"); return; }
    setSkinBusy(true);
    try {
      const res = await fetch(`${SKIN_API}${SKIN_API.includes("?") ? "&" : "?"}q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setSkinResults(Array.isArray(data) ? data : data.results ?? []);
    } catch { toast("Skin хайлт амжилтгүй боллоо", "err"); }
    finally { setSkinBusy(false); }
  };
  const pickSkin = async (item: { name: string; image: string }) => {
    try {
      const blob = await (await fetch(item.image)).blob();
      await addFilesToCategory("skin", [new File([blob], `${item.name}.png`, { type: blob.type || "image/png" })]);
    } catch { toast("Skin зургийг татаж чадсангүй", "err"); }
  };
  const sendFeedback = async () => {
    const text = fbText.trim();
    if (!text) { toast("Мессежээ бичнэ үү", "warn"); return; }
    try {
      if (FEEDBACK_API) {
        const res = await fetch(FEEDBACK_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: fbType, message: text }) });
        if (!res.ok) throw new Error();
      }
      setFbText(""); setFbOpen(false);
      toast("Баярлалаа! Илгээгдлээ");
    } catch { toast("Илгээж чадсангүй", "err"); }
  };

  useEffect(() => {
    const map = images.current;
    for (const id of [...map.keys()]) if (!skins[id]) map.delete(id);
    for (const skin of Object.values(skins)) {
      if (map.has(skin.id)) continue;
      const img = new Image();
      img.onload = () => setVersion((v) => v + 1);
      img.src = skin.url;
      map.set(skin.id, img);
    }
  }, [skins]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = CANVAS_W;
    canvas.height = layout.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const ready = new Map<string, HTMLImageElement>();
    images.current.forEach((img, id) => img.complete && img.naturalWidth && ready.set(id, img));
    drawTemplate(ctx, { slots, images: ready, info, fit, selected, forExport: false, rowSize, active: activeCategory, templateId });
  }, [slots, skins, info, fit, selected, version, rowSize, layout.height, activeCategory, templateId]);

  const onCanvasTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const x = ((e.clientX - bounds.left) / bounds.width) * CANVAS_W;
    const y = ((e.clientY - bounds.top) / bounds.height) * layout.height;
    const hit = [...layout.slots].reverse().find((slot) => x >= slot.x && x <= slot.x + slot.w && y >= slot.y && y <= slot.y + slot.h);
    if (!hit) {
      // Tapping a section (its title or empty area) opens the photo picker for that section.
      const section = layout.titles.find((t) => x >= t.x && x < t.x + t.w && (t.h === undefined || (y >= t.y && y < t.y + t.h)));
      editor.setSelected(null);
      if (section) openCategoryUpload(section.cat);
      return;
    }
    const target = { cat: hit.cat, index: hit.index };
    const hitId = slots[hit.cat][hit.index];
    // Lynx-style X control: tap the top-left badge on a filled skin to remove it immediately.
    const badge = removeBadge(hit.w);
    const small = Math.min(hit.w, hit.h);
    const bs = hit.header ? (small >= 32 ? Math.min(76, small * 0.5) : 0) : badge;
    const onBadge = bs > 0 && x >= hit.x + hit.w - bs && y <= hit.y + bs;
    if (hitId && onBadge) {
      editor.removeAt(target);
      editor.setSelected(null);
      toast("Photo removed");
      return;
    }
    if (hit.cat !== "skin") setActiveCategory(hit.cat);
    // Tapping an empty slot opens the photo picker for that exact slot.
    if (!hitId) {
      editor.setSelected(null);
      startSlot.current = hit.index;
      categoryFileRefs.current[hit.cat]?.click();
      return;
    }
    if (!selected) { editor.setSelected(target); return; }
    if (selected.cat === target.cat && selected.index === target.index) { editor.setSelected(null); return; }
    const fromId = slots[selected.cat][selected.index];
    if (fromId) { editor.swap(selected, target); editor.setSelected(target); }
    else editor.setSelected(target);
  };

  const selId = selected ? slots[selected.cat][selected.index] : null;
  const totalFilled = CATEGORIES.reduce((n, category) => n + slots[category].filter(Boolean).length, 0);

  const addFilesToCategory = async (category: Category, files: FileList | File[] | null) => {
    if (!files || !files.length) return;
    let accepted = Array.from(files).filter((file) => /image\/(png|jpeg|webp)/i.test(file.type));
    
    if (SLOT_COUNTS[category] === 1) {
      // Profile / Collection / Favorite hold a single big photo: the new one replaces the old
      const file = accepted[accepted.length - 1];
      if (!file) { toast("Choose JPG, PNG or WEBP images", "warn"); return; }
      try { await editor.setFromFile({ cat: category, index: 0 }, file, file.name); toast(`${CATEGORY_LABEL[category]} photo set`); }
      catch { toast("Could not read this image", "err"); }
      return;
    }
    if (!accepted.length) { toast("Choose JPG, PNG or WEBP images", "warn"); return; }
    if (category === "skin" && vip) {
      // collection screenshots (2+ cards found) are auto-cropped even when added through the normal upload
      const shots: File[] = [];
      const plain: File[] = [];
      setAutoBusy("Screenshot шалгаж байна…");
      for (const file of accepted) {
        let bmp: ImageBitmap | null = null;
        try {
          bmp = await decodeBitmap(file);
          const res = await detectCards(bmp, { sensitivity: 1, platform: cropPlatform });
          (res.boxes.length >= 2 || (res.boxes.length === 1 && res.boxes[0].w < bmp.width * 0.9) ? shots : plain).push(file);
        } catch { plain.push(file); }
        finally { bmp?.close(); }
      }
      setAutoBusy(null);
      if (shots.length) await autoCropShots(shots);
      accepted = plain;
      if (!accepted.length) return;
    }
    // Track newly occupied positions locally because React props update after each commit.
    const occupied = [...slots[category]];
    let added = 0;
    let failed = 0;
    for (const file of accepted) {
      let index = occupied.findIndex((value) => value === null);
      if (startSlot.current !== null && occupied[startSlot.current] === null) index = startSlot.current;
      startSlot.current = null;
      if (index < 0) break;
      occupied[index] = "__pending__";
      try {
        await editor.setFromFile({ cat: category, index }, file, file.name);
        added++;
      } catch {
        occupied[index] = null;
        failed++;
      }
    }
    const full = accepted.length - added - failed;
    if (added) toast(`${added} photo${added === 1 ? "" : "s"} added to ${CATEGORY_LABEL[category]}`);
    if (full) toast(`${full} photo${full === 1 ? "" : "s"} could not fit: ${CATEGORY_LABEL[category]} is full`, "warn");
    if (failed) toast(`${failed} image${failed === 1 ? "" : "s"} could not be read`, "err");
  };

  /** Auto crop is a VIP feature: free accounts are told so instead of opening the file picker. */
  const openAutoCrop = () => { if (!vip) { toast(VIP_CROP_MSG, "warn"); return; } autoRef.current?.click(); };

  /** Collection screenshot(s) -> detect every skin card, crop it, and drop it straight into the next free skin cell. */
  const autoCropShots = async (files: FileList | File[] | null) => {
    if (!files || !files.length || autoBusy) return;
    if (!vip) { toast(VIP_CROP_MSG, "warn"); return; }
    const shots = Array.from(files).filter(isSupportedImage);
    if (!shots.length) { toast("Choose JPG, PNG or WEBP images", "warn"); return; }
    let placed = 0, dups = 0, full = 0, empty = 0, failed = 0;
    for (let i = 0; i < shots.length; i++) {
      setAutoBusy(`Screenshot ${i + 1}/${shots.length} — card хайж байна…`);
      let bmp: ImageBitmap | null = null;
      try {
        bmp = await decodeBitmap(shots[i]);
        const res = await detectCards(bmp, { sensitivity: 1, platform: cropPlatform });
        if (!res.boxes.length) { empty++; continue; }
        const items: NewSkin[] = [];
        for (let k = 0; k < res.boxes.length; k++) {
          setAutoBusy(`Screenshot ${i + 1}/${shots.length} — crop ${k + 1}/${res.boxes.length}`);
          items.push({ ...(await cropBitmapFixed(bmp, res.boxes[k])), source: `${shots[i].name}#${k + 1}` });
          await idle();
        }
        const available = items.length;
        const batch = items.slice(0, available);
        if (batch.length < items.length) full += items.length - batch.length;
        const rep = batch.length ? editor.addSkins(batch, "skin", false) : { placed: 0, duplicates: 0, full: 0 };
        placed += rep.placed; dups += rep.duplicates; full += rep.full;
      } catch { failed++; }
      finally { bmp?.close(); }
    }
    setAutoBusy(null);
    if (placed) toast(`${placed} skin автоматаар crop хийгдэж орлоо${dups ? ` · ${dups} давхардсан алгассан` : ""}`);
    if (full) toast(`${full} skin багтсангүй (Skin мөр дүүрсэн)`, "warn");
    if (empty && !placed) toast("Card олдсонгүй. Skin-үүд тор (grid) хэлбэртэй, завсартай харагдаж байгаа screenshot оруулна уу", "warn");
    else if (empty) toast(`${empty} зургаас card олдсонгүй`, "warn");
    if (failed) toast(`${failed} зургийг уншиж чадсангүй`, "err");
    if (!placed && dups && !empty) toast("Бүх skin өмнө нь орсон байна", "warn");
  };

  const openCategoryUpload = (category: Category) => {
    startSlot.current = null;
    if (category !== "skin") setActiveCategory(category);
    categoryFileRefs.current[category]?.click();
  };

  const savePhoto = useCallback(async () => {
    setSaving(true);
    try {
      const ready = new Map<string, HTMLImageElement>();
      await Promise.all(Object.values(skins).map((skin) => new Promise<void>((resolve) => {
        const cached = images.current.get(skin.id);
        if (cached?.complete && cached.naturalWidth) { ready.set(skin.id, cached); resolve(); return; }
        const img = new Image();
        img.onload = () => { ready.set(skin.id, img); resolve(); };
        img.onerror = () => resolve();
        img.src = skin.url;
      })));
      const out = document.createElement("canvas");
      const exportLayout = computeLayout(rowSize, visibleCounts(slots, false, skins), templateId);
      // Browsers limit canvas size, so step the scale down only if the result would be too large.
      const MAX_PIXELS = 36_000_000;
      const k = Math.min(vip ? scale : Math.min(scale, FREE_MAX_SCALE), Math.floor(Math.sqrt(MAX_PIXELS / (CANVAS_W * exportLayout.height)) * 100) / 100);
      out.width = Math.round(CANVAS_W * k);
      out.height = Math.round(exportLayout.height * k);
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("Canvas is unavailable");
      ctx.scale(out.width / CANVAS_W, out.height / exportLayout.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      drawTemplate(ctx, { slots, images: ready, info, fit, selected: null, forExport: true, rowSize, active: null, templateId });
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("PNG export failed");

      // free plan: 100₮ per skin in the skin row (VIP / dev mode skip this)
      if (account && !vip) {
        const paid = loadPaid();
        const unpaid = (slots.skin.filter(Boolean) as string[]).map((id) => skins[id]?.hash || id).filter((h) => !paid.has(h));
        if (unpaid.length) {
          const credits = account.skinCredits;
          if (credits < unpaid.length) { setPayAsk({ unpaid: unpaid.length, missing: unpaid.length - credits }); return; }
          if (!account.token) throw new Error("Дахин нэвтэрнэ үү");
          const r = await fetch("/api/skins/consume", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${account.token}` }, body: JSON.stringify({ count: unpaid.length }) });
          const d = (await r.json().catch(() => ({}))) as { error?: string; credits?: number };
          if (r.status === 402) { setPayAsk({ unpaid: unpaid.length, missing: Math.max(1, unpaid.length - credits) }); return; }
          if (!r.ok) throw new Error(d.error || "Skin эрх хасаж чадсангүй");
          account.setSkinCredits(d.credits ?? Math.max(0, credits - unpaid.length));
          for (const h of unpaid) paid.add(h);
          storePaid(paid);
        }
      }
      downloadBlob(blob, `arhat-edit-${(info.name.trim() || "showcase").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`);
      toast(`Saved ${out.width} × ${out.height} PNG`);
    } catch (error) { toast((error as Error).message || "Could not export image", "err"); }
    finally { setSaving(false); }
  }, [skins, slots, info, fit, scale, toast, rowSize, vip, account, templateId]);

  const payForSkins = async () => {
    if (!payAsk || !account?.token) return;
    setPayBusy(true);
    try {
      const res = await fetch("/api/wire/create", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${account.token}` }, body: JSON.stringify({ kind: "skins", skins: payAsk.missing }) });
      const d = (await res.json().catch(() => ({}))) as { error?: string; url?: string };
      if (!res.ok || !d.url) throw new Error(d.error || "Төлбөрийн нэхэмжлэл үүсгэж чадсангүй");
      window.location.href = d.url;
    } catch (e) { toast((e as Error).message, "err"); setPayBusy(false); }
  };

  const tabClass = (category: Category) => `min-h-[58px] flex-1 rounded-[22px] border-[3px] border-[#19171f] bg-white px-2 text-[15px] font-extrabold text-[#24212b] shadow-[3px_4px_0_#19171f] active:translate-y-[2px] active:shadow-none ${activeCategory === category ? "ring-2 ring-[#c6a6ff]" : ""}`;

  return (
    <div className={`min-h-screen bg-[#f7f5ff] pb-28 text-[#201d28]`} style={{ backgroundImage: "radial-gradient(circle, rgba(91,78,120,.12) 1.2px, transparent 1.3px)", backgroundSize: "28px 28px" }}>
      <header className="border-b border-[#ded9e8] bg-[#f7f5ff]/95">
        <div className="mx-auto max-w-5xl px-4 pb-4 pt-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3"><img src="/logo.png" alt="Arhat Editor" className="h-11 w-11 rounded-xl" /><span className="text-[22px] font-black tracking-tight">Arhat Editor</span></div>
            <div className="flex items-center gap-2">
              <a href="/" className="rounded-2xl border-2 border-[#d9d2e4] bg-white px-4 py-2.5 text-sm font-bold text-[#201d28]">← Нүүр</a>
              <button onClick={toggleTheme} aria-label="Theme" className={`flex h-11 w-[74px] items-center rounded-full border-2 border-[#8b6cf0] px-1 ${dark ? "justify-end bg-[#a58bf5]" : "justify-start bg-[#d9ccfb]"}`}><span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-base">{dark ? "🌙" : "☀️"}</span></button>
            </div>
          </div>
          <div className="inline-flex rounded-full border-2 border-[#d9d2e4] bg-white/80 px-4 py-1.5 text-[11px] font-extrabold tracking-[.16em] text-[#716a80]">ACCOUNT EDITOR</div>
          <h1 className="mt-2 text-[34px] font-black leading-none tracking-tight">Arhat Edit</h1>
          {account && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#777181]">
              <span className="break-all">{account.email}</span>
              {account.vip ? <span className="font-extrabold text-emerald-600">VIP 👑 · {account.free ? "Үнэгүй" : `${account.daysLeft} хоног`}</span> : <a href="/payment" className="font-extrabold text-emerald-600">Энгийн · VIP эрх авах 👑</a>}
              <button onClick={account.onSignOut} className="font-extrabold text-[#514b5e] underline">Гарах</button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5">
        {/* Section tabs come from the selected template: each template decides which sections and upload slots it has */}
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${templateSections.length}, minmax(0, 1fr))` }}>
          {templateSections.map((sec) => (
            <button
              key={sec.cat}
              className={tabClass(sec.cat)}
              onClick={() => {
                editor.setSelected(null);
                if (sec.slots.length > 1) { setActiveCategory(sec.cat); return; } // pick a slot below
                openCategoryUpload(sec.cat);
              }}
            >{sec.label}</button>
          ))}
        </div>
        {activeSection && activeSection.slots.length > 1 && (
          <div className="mt-3 rounded-[20px] border border-[#ded9e8] bg-white p-3 shadow-sm">
            {activeSection.hint && <div className="mb-2 text-xs font-semibold text-[#777181]">{activeSection.hint}</div>}
            <div className="flex flex-wrap gap-2">
              {activeSection.slots.map((sl) => {
                const filled = !!slots[activeSection.cat][sl.index];
                const isSel = !!selected && selected.cat === activeSection.cat && selected.index === sl.index;
                return (
                  <button
                    key={sl.index}
                    onClick={() => {
                      if (filled) { editor.setSelected({ cat: activeSection.cat, index: sl.index }); return; }
                      editor.setSelected(null);
                      startSlot.current = sl.index;
                      categoryFileRefs.current[activeSection.cat]?.click();
                    }}
                    className={`min-h-11 rounded-xl border-2 px-3 text-sm font-bold ${filled ? "border-[#12bd88] bg-[#e9fbf4] text-[#0c7a58]" : "border-dashed border-[#c9c2d8] bg-white text-[#514b5e]"} ${isSel ? "ring-2 ring-[#d52e58]" : ""}`}
                  >{filled ? "✓ " : "+ "}{sl.label}</button>
                );
              })}
            </div>
            <div className="mt-2 text-[11px] text-[#777181]">Хоосон слот дээр дарж зураг нэмнэ · ✓ дээр дарж сонгоод солих/устгана</div>
          </div>
        )}

        <TemplatePicker value={templateId} onChange={(id) => { editor.setSelected(null); editor.setTemplateId(id); setRowSize(TEMPLATES.find((t) => t.id === id)?.defaultRowSize ?? 10); }} />

        <div className="mt-5 rounded-[20px] border border-[#ded9e8] bg-white p-3 shadow-sm">
          <div className="mb-2 text-sm font-extrabold text-[#514b5e]">Collection crop төрөл сонгох</div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={cropPlatform === "android"} onClick={() => setCropPlatform("android")} className={`min-h-12 rounded-xl border-2 px-3 text-sm font-extrabold ${cropPlatform === "android" ? "border-[#8b6cf0] bg-[#eee7ff] text-[#38245f]" : "border-[#ded9e8] bg-white text-[#777181]"}`}>🤖 Android Crop</button>
            <button type="button" aria-pressed={cropPlatform === "ios"} onClick={() => setCropPlatform("ios")} className={`min-h-12 rounded-xl border-2 px-3 text-sm font-extrabold ${cropPlatform === "ios" ? "border-[#8b6cf0] bg-[#eee7ff] text-[#38245f]" : "border-[#ded9e8] bg-white text-[#777181]"}`}> iOS Crop</button>
          </div>
          <p className="mt-2 text-[11px] text-[#777181]">Оруулах Collection screenshot-ийн төхөөрөмжтэй тааруулж сонгоно.{vip ? "" : " Авто crop нь VIP 👑 эрхтэй."}</p>
        </div>

        {CATEGORIES.map((category) => (
          <input key={`file-${category}`} ref={(node) => { categoryFileRefs.current[category] = node; }} type="file" multiple accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" className="hidden" onChange={(event) => { void addFilesToCategory(category, event.target.files); event.target.value = ""; }} />
        ))}

        <input ref={autoRef} type="file" multiple accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" className="hidden" onChange={(event) => { void autoCropShots(event.target.files); event.target.value = ""; }} />
        <button onClick={openAutoCrop} disabled={!!autoBusy} className="mt-5 flex min-h-[68px] w-full items-center justify-center gap-2 rounded-[22px] border-[3px] border-[#19171f] bg-[#c6a6ff] px-3 text-[16px] font-extrabold text-[#24212b] shadow-[3px_4px_0_#19171f] active:translate-y-[2px] active:shadow-none disabled:opacity-60">{autoBusy ?? `✂️ Collection screenshot оруулах (авто crop)${vip ? "" : " 👑"}`}</button>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button onClick={() => setAddOpen(true)} className="min-h-[62px] rounded-[22px] border-[3px] border-[#19171f] bg-white px-3 text-[16px] font-extrabold shadow-[3px_4px_0_#19171f] active:translate-y-[2px] active:shadow-none">+ Add Photos</button>
          <button onClick={() => { if (confirm("Clear all Profile, Collection and Favorite photos?")) { editor.clearAll(); toast("All photos cleared"); } }} className="min-h-[62px] rounded-[22px] border-[3px] border-[#c83e60] bg-transparent px-3 text-[16px] font-extrabold text-[#c83e60]">Clear All</button>
        </div>

        { (
          <div className="mt-5 flex items-center justify-between rounded-[20px] border border-[#ded9e8] bg-white px-4 py-3 shadow-sm">
            <span className="text-sm font-semibold text-[#777181]">Row size</span>
            <button aria-label="Decrease row size" onClick={() => setRowSize((v) => Math.max(5, v - 1))} disabled={rowSize <= 5} className="h-12 w-12 rounded-xl border-[3px] border-[#201d28] bg-white text-2xl font-bold disabled:opacity-35">−</button>
            <span className="min-w-8 text-center text-xl font-extrabold tabular-nums">{rowSize}</span>
            <button aria-label="Increase row size" onClick={() => { if (!vip && rowSize >= FREE_MAX_ROW) { toast(`Row size ${FREE_MAX_ROW}-аас дээш VIP 👑 эрх шаардлагатай`, "warn"); return; } setRowSize((v) => Math.min(MAX_ROW, v + 1)); }} disabled={rowSize >= MAX_ROW} className="h-12 w-12 rounded-xl border-[3px] border-[#201d28] bg-white text-2xl font-bold disabled:opacity-35">+</button>
          </div>
        )}

        <div className="mt-8 border-[3px] border-[#19171f] bg-[#f7f5ff] shadow-[8px_8px_0_#19171f]">
          <canvas ref={canvasRef} onClick={onCanvasTap} className="block h-auto w-full touch-manipulation" style={{ aspectRatio: `${CANVAS_W} / ${layout.height}` }} />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#777181]">
          <span>{totalFilled} photos placed</span>
          <span>Tap a section title or tab to add there · "+ ADD" adds a skin</span>
        </div>

        {selected && (
          <section className="mt-4 rounded-2xl border border-[#d9d2e4] bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="text-sm font-extrabold">{CATEGORY_LABEL[selected.cat]} · Slot {selected.index + 1} {selId ? "(filled)" : "(empty)"}</div>
              <button onClick={() => editor.setSelected(null)} className="rounded-lg bg-[#f0edf6] px-3 py-2 text-xs font-bold">Close</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => fileRef.current?.click()} className="min-h-11 rounded-xl bg-[#eee8fb] px-3 text-sm font-bold">{selId ? "Replace image" : "Upload image here"}</button>
              <button disabled={!selId} onClick={() => { editor.removeAt(selected); toast("Photo removed"); }} className="min-h-11 rounded-xl bg-rose-50 px-3 text-sm font-bold text-rose-600 disabled:opacity-30">Remove photo</button>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {CATEGORIES.filter((category) => category !== selected.cat).map((category) => <button key={category} disabled={!selId} onClick={() => { const to = editor.moveToCategory(selected, category); if (to) { editor.setSelected(to); setActiveCategory(category); } else toast(`${CATEGORY_LABEL[category]} is full`, "warn"); }} className="min-h-10 rounded-lg bg-[#f0edf6] text-xs font-bold disabled:opacity-30">Move to {CATEGORY_LABEL[category]}</button>)}
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" className="hidden" onChange={async (event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) { try { await editor.setFromFile(selected, file, file.name); toast("Photo added"); } catch { toast("Could not read this image", "err"); } } }} />
          </section>
        )}

        <button onClick={() => setAddOpen(true)} className="mt-8 flex min-h-[100px] w-full items-center justify-center rounded-[28px] border-[3px] border-dashed border-[#777181] bg-white/70 px-4 text-center text-lg font-extrabold text-[#292532]">Add photos — click here</button>

        <details open className="mt-4 rounded-2xl border border-[#ded9e8] bg-white/90 px-4 py-3 text-xs text-[#777181]">
          <summary className="cursor-pointer font-extrabold text-[#4f4a5c]">Advanced image settings</summary>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span>Export resolution</span>
              {[1, 2, 3, 4, 6].map((value) => <button key={value} onClick={() => { if (!vip && value > FREE_MAX_SCALE) { toast("Өндөр чанар нь VIP 👑 эрхтэй", "warn"); return; } setScale(value); }} className={`rounded-lg px-3 py-2 font-bold ${scale === value ? "bg-[#211d2b] text-white" : "bg-[#f0edf6] text-[#55505f]"}`}>{value}×{!vip && value > FREE_MAX_SCALE ? " 👑" : ""}</button>)}
            </div>
          </div>
        </details>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#ded9e8] bg-[#f7f5ff]/95 p-3 backdrop-blur">
        <div className="mx-auto max-w-5xl">
          <button onClick={() => void savePhoto()} disabled={saving} className="min-h-[68px] w-full rounded-[22px] border-[3px] border-[#19171f] bg-[#12bd88] px-3 text-base font-extrabold text-[#073d30] shadow-[3px_4px_0_#19171f] disabled:opacity-60">{saving ? "Saving…" : "Save photo"}</button>
          {account && !vip && (() => {
            const paid = loadPaid();
            const unpaid = (slots.skin.filter(Boolean) as string[]).filter((id) => !paid.has(skins[id]?.hash || id)).length;
            const due = Math.max(0, unpaid - account.skinCredits);
            return <p className="mt-1 text-center text-[11px] font-bold text-[#777181]">{unpaid === 0 ? "Төлөх skin алга · үнэгүй хадгална" : `${unpaid} skin × ${formatMNT(account.skinPrice)}${account.skinCredits ? ` · эрх ${account.skinCredits}` : ""} = ${formatMNT(due * account.skinPrice)}`} · VIP бол үнэгүй</p>;
          })()}
        </div>
      </div>
      {payAsk && account && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={() => !payBusy && setPayAsk(null)}>
          <div className="w-full max-w-sm rounded-[28px] border-[3px] border-[#19171f] bg-white p-5 text-[#201d28] shadow-[6px_6px_0_#19171f]" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-black">Skin-ийн төлбөр</h3>
            <p className="mt-1 text-sm text-[#777181]">Энгийн эрхээр хадгалахад skin бүр {formatMNT(account.skinPrice)}. VIP 👑 эрхтэй бол үнэгүй.</p>
            <div className="mt-4 space-y-1 rounded-2xl bg-[#f0edf6] p-3 text-sm font-bold">
              <div className="flex justify-between"><span>Төлөх skin</span><span>{payAsk.missing}</span></div>
              {account.skinCredits > 0 && <div className="flex justify-between text-[#777181]"><span>Үлдэгдэл эрх</span><span>{account.skinCredits}</span></div>}
              <div className="flex justify-between border-t border-[#d9d2e4] pt-2 text-base font-black"><span>Нийт</span><span>{formatMNT(payAsk.missing * account.skinPrice)}</span></div>
            </div>
            <button onClick={() => void payForSkins()} disabled={payBusy} className="mt-4 min-h-12 w-full rounded-xl border-[3px] border-[#19171f] bg-[#12bd88] font-extrabold text-[#073d30] disabled:opacity-60">{payBusy ? "Түр хүлээнэ үү…" : "QPay-ээр төлөх"}</button>
            <p className="mt-2 text-center text-xs text-[#777181]">Төлсний дараа энд буцаж ирээд “Save photo” дарна. Зураг чинь төхөөрөмж дээрээ хадгалагдсан хэвээр байна.</p>
            <button onClick={() => setPayAsk(null)} disabled={payBusy} className="mt-2 min-h-11 w-full rounded-xl bg-[#f0edf6] font-bold">Болих</button>
          </div>
        </div>
      )}
      <button onClick={() => setFbOpen(true)} className="fixed bottom-24 right-3 z-30 rounded-full border-[3px] border-[#19171f] bg-white px-4 py-2 text-sm font-extrabold shadow-[3px_4px_0_#19171f]">💬 Санал, гомдол</button>

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={() => setAddOpen(false)}>
          <div className="w-full max-w-md rounded-3xl border-[3px] border-[#19171f] bg-white p-5 text-[#201d28]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-black">Зураг нэмэх</h2><button onClick={() => setAddOpen(false)} aria-label="Close">✕</button></div>
            <button onClick={() => { setAddOpen(false); openAutoCrop(); }} className="mb-3 flex w-full items-center gap-3 rounded-2xl border-2 border-[#8b6cf0] bg-[#f3edff] p-4 text-left"><span className="text-2xl">✂️</span><span><b className="block">Collection screenshot ({cropPlatform === "ios" ? "iOS" : "Android"} crop){vip ? "" : " 👑 VIP"}</b><span className="text-xs text-[#777181]">Сонгосон төхөөрөмжийн grid-д тааруулж skin card бүрийг бүтнээр нь crop хийнэ</span></span></button>
            <button onClick={() => { setAddOpen(false); openCategoryUpload("skin"); }} className="mb-3 flex w-full items-center gap-3 rounded-2xl border-2 border-[#d9d2e4] p-4 text-left"><span className="text-2xl">📁</span><span><b className="block">Өөрөө оруулах</b><span className="text-xs text-[#777181]">Утас эсвэл компьютероосоо зураг сонгох</span></span></button>
            <button onClick={() => { setAddOpen(false); setSkinOpen(true); }} className="flex w-full items-center gap-3 rounded-2xl border-2 border-[#d9d2e4] p-4 text-left"><span className="text-2xl">🔎</span><span><b className="block">Skin хайх</b><span className="text-xs text-[#777181]">MLBB skin-ийг нэрээр нь database-аас хайх</span></span></button>
          </div>
        </div>
      )}

      {skinOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={() => setSkinOpen(false)}>
          <div className="max-h-[85vh] w-full max-w-md overflow-auto rounded-3xl border-[3px] border-[#19171f] bg-white p-5 text-[#201d28]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-black">MLBB skin хайх</h2><button onClick={() => setSkinOpen(false)} aria-label="Close">✕</button></div>
            <form onSubmit={(e) => { e.preventDefault(); void searchSkins(); }} className="flex gap-2">
              <input value={skinQuery} onChange={(e) => setSkinQuery(e.target.value)} placeholder="Skin-ий нэрийг бичнэ үү" className="min-w-0 flex-1 rounded-xl border-2 border-[#d9d2e4] px-3 py-2" />
              <button className="rounded-xl bg-[#211d2b] px-4 font-bold text-white">{skinBusy ? "…" : "Хайх"}</button>
            </form>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {skinResults.map((r) => <button key={r.name} onClick={() => void pickSkin(r)} className="text-xs font-bold"><img src={r.image} alt={r.name} className="aspect-square w-full rounded-lg object-cover" />{r.name}</button>)}
            </div>
          </div>
        </div>
      )}

      {fbOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={() => setFbOpen(false)}>
          <div className="w-full max-w-md rounded-3xl border-[3px] border-[#19171f] bg-white p-5 text-[#201d28]" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-3 text-lg font-black">Санал, гомдол</h2>
            <div className="mb-3 grid grid-cols-3 gap-2">
              {([["suggestion", "Санал"], ["complaint", "Гомдол"], ["skin", "Skin хүсэлт"]] as const).map(([k, label]) => <button key={k} onClick={() => setFbType(k)} className={`rounded-xl px-2 py-2 text-sm font-bold ${fbType === k ? "bg-[#211d2b] text-white" : "bg-[#f0edf6]"}`}>{label}</button>)}
            </div>
            <textarea value={fbText} onChange={(e) => setFbText(e.target.value)} rows={5} className="w-full rounded-xl border-2 border-[#d9d2e4] p-3" />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => setFbOpen(false)} className="min-h-11 rounded-xl bg-[#f0edf6] font-bold">Болих</button>
              <button onClick={() => void sendFeedback()} className="min-h-11 rounded-xl bg-[#12bd88] font-bold text-[#073d30]">Илгээх</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
