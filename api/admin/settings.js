import { fail, getUser, requireOrigin, sb } from "../_lib/common.js";

// POST { price, days, free } - saves the VIP price (MNT), duration (days) and the "free for everyone" switch.
export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");
  if (requireOrigin(req, res)) return;
  try {
    const user = await getUser(req);
    const admins = (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!user || !user.email || !admins.includes(user.email.toLowerCase())) return fail(res, 403, "Админ эрхгүй");

    const b = req.body || {};
    const price = Number(b.price), days = Number(b.days), free = !!b.free, skinPrice = b.skin_price == null ? 100 : Number(b.skin_price);
    if (!Number.isInteger(price) || price < 100 || price > 10000000) return fail(res, 400, "Үнэ 100₮-аас дээш бүхэл тоо байх ёстой");
    if (!Number.isInteger(days) || days < 1 || days > 3650) return fail(res, 400, "Хоног 1-3650 хооронд байх ёстой");

    if (!Number.isInteger(skinPrice) || skinPrice < 100 || skinPrice > 100000) return fail(res, 400, "Skin-ийн үнэ 100₮-аас дээш бүхэл тоо байх ёстой");

    await sb("settings?on_conflict=id", {
      method: "POST",
      body: { id: 1, vip_price: price, vip_days: days, vip_free: free, skin_price: skinPrice, updated_at: new Date().toISOString() },
      prefer: "resolution=merge-duplicates",
    });
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    fail(res, 500, "Хадгалж чадсангүй (settings хүснэгт үүссэн эсэхийг шалгана уу)");
  }
}
