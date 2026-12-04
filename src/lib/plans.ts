// Defaults only. The real values live in the Supabase `settings` table (edit them in /admin).
export interface Plan { id: string; days: number; amount: number; label: string }

export const DEFAULT_PLAN: Plan = { id: "vip", days: 30, amount: 8000, label: "VIP эрх" };

export const DEFAULT_SKIN_PRICE = 100; // ₮ per skin for the free ("Энгийн") plan; real value is settings.skin_price

export const formatMNT = (n: number) => `${n.toLocaleString("en-US")}₮`;

// What the free ("Энгийн") account is limited to. VIP removes these limits.
export const FREE_MAX_ROW = 35;
export const FREE_MAX_SCALE = 2;
export const MAX_ROW = 35;
