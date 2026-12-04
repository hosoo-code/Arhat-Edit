import { fail, getUser, requireOrigin, sb } from "../_lib/common.js";

// POST { email, days }  - days > 0 extends VIP, days = 0 revokes it. Only emails listed in ADMIN_EMAILS may call it.
export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");
  if (requireOrigin(req, res)) return;
  try {
    const user = await getUser(req);
    const admins = (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!user || !user.email || !admins.includes(user.email.toLowerCase())) return fail(res, 403, "Админ эрхгүй");

    const email = String((req.body || {}).email || "").trim().toLowerCase();
    const days = Number((req.body || {}).days);
    if (!email || !Number.isFinite(days) || days < 0 || days > 3650) return fail(res, 400, "Имэйл эсвэл хоног буруу");

    const rows = await sb(`profiles?email=eq.${encodeURIComponent(email)}&select=id,premium_until`);
    if (!rows || !rows.length) return fail(res, 404, "Ийм имэйлтэй хэрэглэгч олдсонгүй");

    let until = null;
    if (days > 0) {
      const current = rows[0].premium_until ? Date.parse(rows[0].premium_until) : 0;
      until = new Date(Math.max(Date.now(), current) + days * 86400000).toISOString();
    }
    await sb(`profiles?id=eq.${rows[0].id}`, { method: "PATCH", body: { premium_until: until } });
    res.status(200).json({ ok: true, premium_until: until });
  } catch (e) {
    console.error(e);
    fail(res, 500, "Алдаа гарлаа");
  }
}
