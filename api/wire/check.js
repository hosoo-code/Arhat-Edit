import { fail, getUser, requireConfig, requireOrigin, sb, settleIfPaid } from "../_lib/common.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");
  const missing = requireConfig();
  if (requireOrigin(req, res)) return;
  if (missing) return fail(res, 500, missing);
  try {
    const user = await getUser(req);
    if (!user) return fail(res, 401, "Эхлээд нэвтэрнэ үү");
    const id = (req.body || {}).payment_id;
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return fail(res, 400, "payment_id буруу");
    const rows = await sb(`payments?id=eq.${id}&user_id=eq.${user.id}&select=*`);
    if (!rows || !rows.length) return fail(res, 404, "Төлбөр олдсонгүй");
    res.status(200).json({ paid: await settleIfPaid(rows[0]), kind: rows[0].kind || "vip", skins: rows[0].skins || 0 });
  } catch (e) {
    console.error(e);
    fail(res, 500, "Төлбөр шалгаж чадсангүй");
  }
}
