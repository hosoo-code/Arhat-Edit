import { getPlan } from "../_lib/plans.js";
import { fail, getUser, requireConfig, requireOrigin, sb, wireCreateCheckout, wireCreateIntent } from "../_lib/common.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "POST only");
  const missing = requireConfig();
  if (requireOrigin(req, res)) return;
  if (missing) return fail(res, 500, missing);
  try {
    const user = await getUser(req);
    if (!user) return fail(res, 401, "Эхлээд нэвтэрнэ үү");
    const plan = await getPlan();
    if (plan.free) return fail(res, 400, "VIP эрх одоогоор үнэгүй байна, төлбөр шаардлагагүй");

    // kind "skins": pay per skin (price from settings, the amount is ALWAYS computed here, never taken from the browser)
    const body = req.body || {};
    const skins = body.kind === "skins" ? Number(body.skins) : 0;
    if (body.kind === "skins" && (!Number.isInteger(skins) || skins < 1 || skins > 1000)) return fail(res, 400, "Skin-ийн тоо буруу байна");
    const amount = skins ? skins * plan.skinPrice : plan.amount;
    if (!Number.isInteger(amount) || amount < 100) return fail(res, 400, "Үнэ буруу тохируулагдсан байна");

    const [payment] = await sb("payments", {
      method: "POST",
      body: skins
        ? { user_id: user.id, plan: "skins", kind: "skins", skins, days: 0, amount }
        : { user_id: user.id, plan: plan.id, kind: "vip", days: plan.days, amount },
      prefer: "return=representation",
    });
    const site = process.env.SITE_URL || `https://${req.headers.host}`;
    const intent = await wireCreateIntent(payment, skins ? `Arhat Editor ${skins} skin` : "Arhat Editor premium эрх");
    const session = await wireCreateCheckout(intent.id, `${site}/payment?pid=${payment.id}`, `cs-${payment.id}`);
    const url = session.url || session.checkout_url || session.redirect_url || (session.token ? `https://pay.wire.mn/c/${session.token}` : null);
    if (!url) throw new Error("Wire checkout url missing: " + JSON.stringify(session));
    await sb(`payments?id=eq.${payment.id}`, { method: "PATCH", body: { wire_intent_id: intent.id } });
    res.status(200).json({ payment_id: payment.id, url });
  } catch (e) {
    console.error(e);
    fail(res, 500, "Төлбөрийн нэхэмжлэл үүсгэж чадсангүй");
  }
}
