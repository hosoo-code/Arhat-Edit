import { sb } from "./common.js";

const DEFAULTS = { price: 8000, days: 30, free: false };

/** Server-side source of truth for the VIP price: the `settings` table (edited in the admin panel). */
export async function getPlan() {
  try {
    const rows = await sb("settings?id=eq.1&select=vip_price,vip_days,vip_free");
    const r = rows && rows[0];
    if (r) return { id: "vip", label: "VIP эрх", amount: Number(r.vip_price), days: Number(r.vip_days), free: !!r.vip_free };
  } catch (e) { console.error("settings read failed, using defaults", e); }
  return { id: "vip", label: "VIP эрх", amount: DEFAULTS.price, days: DEFAULTS.days, free: DEFAULTS.free };
}
