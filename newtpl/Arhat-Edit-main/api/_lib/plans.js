import { sb } from "./common.js";

const DEFAULTS = { price: 8000, days: 30, free: false, skinPrice: 100 };

/** Server-side source of truth for prices: the `settings` table (edited in the admin panel). */
export async function getPlan() {
  try {
    const rows = await sb("settings?id=eq.1&select=*");
    const r = rows && rows[0];
    if (r) return {
      id: "vip", label: "VIP эрх", amount: Number(r.vip_price), days: Number(r.vip_days), free: !!r.vip_free,
      skinPrice: Number.isInteger(Number(r.skin_price)) && Number(r.skin_price) > 0 ? Number(r.skin_price) : DEFAULTS.skinPrice,
    };
  } catch (e) { console.error("settings read failed, using defaults", e); }
  return { id: "vip", label: "VIP эрх", amount: DEFAULTS.price, days: DEFAULTS.days, free: DEFAULTS.free, skinPrice: DEFAULTS.skinPrice };
}
