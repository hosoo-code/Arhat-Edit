import { fail, getUser, sb } from "../_lib/common.js";

// POST {} - admin only: totals + the latest 50 payments (with the buyer's email).
export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");
  try {
    const user = await getUser(req);
    const admins = (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!user || !user.email || !admins.includes(user.email.toLowerCase())) return fail(res, 403, "Админ эрхгүй");

    const [recent, paidAll] = await Promise.all([
      sb("payments?select=id,user_id,kind,skins,amount,status,created_at,paid_at&order=created_at.desc&limit=50"),
      sb("payments?status=eq.paid&select=amount,kind,skins,paid_at"),
    ]);
    const ids = [...new Set((recent || []).map((p) => p.user_id))];
    const emails = {};
    if (ids.length) {
      const rows = await sb(`profiles?id=in.(${ids.join(",")})&select=id,email`);
      for (const r of rows || []) emails[r.id] = r.email;
    }
    const today = new Date().toISOString().slice(0, 10);
    const sum = (rows) => rows.reduce((a, p) => a + Number(p.amount || 0), 0);
    const all = paidAll || [];
    res.status(200).json({
      totals: {
        revenue: sum(all),
        today: sum(all.filter((p) => (p.paid_at || "").slice(0, 10) === today)),
        skinsSold: all.reduce((a, p) => a + (p.kind === "skins" ? Number(p.skins || 0) : 0), 0),
        paidCount: all.length,
      },
      recent: (recent || []).map((p) => ({ ...p, email: emails[p.user_id] || "—" })),
    });
  } catch (e) {
    console.error(e);
    fail(res, 500, "Төлбөрийн мэдээлэл унших үед алдаа гарлаа");
  }
}
