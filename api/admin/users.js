import { fail, getUser, requireOrigin, sb } from "../_lib/common.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST { action: "list" }            -> all users with VIP status
// POST { action: "delete", id }      -> deletes the user (auth + profile + payments via cascade)
// Only emails listed in ADMIN_EMAILS may call it.
export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");
  if (requireOrigin(req, res)) return;
  try {
    const me = await getUser(req);
    const admins = (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!me || !me.email || !admins.includes(me.email.toLowerCase())) return fail(res, 403, me ? "Админ биш: " + me.email : "Нэвтрэлт танигдсангүй");

    const b = req.body || {};

    if (b.action === "list") {
      const rows = await sb("profiles?select=*&limit=1000");
      const users = (rows || []).map((r) => ({ id: r.id, email: r.email, premium_until: r.premium_until || null, skin_credits: Number(r.skin_credits) || 0, created_at: r.created_at, is_admin: !!r.email && admins.includes(r.email.toLowerCase()) }));
      users.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      return res.status(200).json({ users });
    }

    if (b.action === "delete") {
      const id = String(b.id || "");
      if (!UUID.test(id)) return fail(res, 400, "Буруу ID");
      if (id === me.id) return fail(res, 400, "Өөрийгөө устгах боломжгүй");
      const rows = await sb(`profiles?id=eq.${id}&select=email`);
      const email = rows && rows[0] && rows[0].email ? String(rows[0].email).toLowerCase() : "";
      if (email && admins.includes(email)) return fail(res, 400, "Админыг устгах боломжгүй");

      const base = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const r = await fetch(`${base}/auth/v1/admin/users/${id}`, { method: "DELETE", headers: { apikey: key, Authorization: `Bearer ${key}` } });
      if (!r.ok && r.status !== 404) throw new Error(`Supabase auth ${r.status}: ${await r.text()}`);
      await sb(`profiles?id=eq.${id}`, { method: "DELETE" }); // no-op when the cascade already removed it
      return res.status(200).json({ ok: true });
    }

    fail(res, 400, "Буруу action");
  } catch (e) {
    console.error(e);
    fail(res, 500, "Алдаа: " + String((e && e.message) || e).slice(0, 300));
  }
}
