import { fail, getUser, requireConfig, requireOrigin, sb } from "../_lib/common.js";

// POST { count } - spends `count` skin credits (atomically) right before the browser renders + saves the image.
// VIP users never need this; the browser only calls it for the free ("Энгийн") plan.
export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");
  const missing = requireConfig();
  if (requireOrigin(req, res)) return;
  if (missing) return fail(res, 500, missing);
  try {
    const user = await getUser(req);
    if (!user) return fail(res, 401, "Эхлээд нэвтэрнэ үү");
    const count = Number((req.body || {}).count);
    if (!Number.isInteger(count) || count < 1 || count > 1000) return fail(res, 400, "Skin-ийн тоо буруу байна");
    const left = await sb("rpc/consume_skin_credits", { method: "POST", body: { uid: user.id, n: count } });
    if (left === null || left === undefined) return fail(res, 402, "Skin эрх хүрэлцэхгүй байна");
    res.status(200).json({ ok: true, credits: left });
  } catch (e) {
    console.error(e);
    fail(res, 500, "Skin эрх хасаж чадсангүй");
  }
}
