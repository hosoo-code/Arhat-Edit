import { requireConfig, sb, settleIfPaid } from "../_lib/common.js";

// Register https://<your-site>/api/wire/webhook in Wire dashboard (event: payment_intent.succeeded).
// The request body is never trusted: it only tells us WHICH payment to re-check; settleIfPaid() then
// re-reads the intent from Wire's API with our secret key (Wire's own recommended approach).
export default async function handler(req, res) {
  try {
    if (requireConfig()) return res.status(500).send("not configured");
    const ev = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const obj = (ev.data && (ev.data.object || ev.data)) || ev;
    const intentId = obj.id && String(obj.id).startsWith("pi_") ? obj.id : obj.payment_intent || null;
    const pid = obj.metadata && obj.metadata.payment_id;

    let rows = null;
    if (pid && /^[0-9a-f-]{36}$/i.test(pid)) rows = await sb(`payments?id=eq.${pid}&select=*`);
    else if (intentId) rows = await sb(`payments?wire_intent_id=eq.${encodeURIComponent(intentId)}&select=*`);
    if (rows && rows.length) await settleIfPaid(rows[0]);
    res.status(200).send("ok");
  } catch (e) {
    console.error(e);
    res.status(500).send("error");
  }
}
