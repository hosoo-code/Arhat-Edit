const env = process.env;
const SB_URL = () => env.SUPABASE_URL || env.VITE_SUPABASE_URL;
const SB_SERVICE = () => env.SUPABASE_SERVICE_ROLE_KEY;
const WIRE_BASE = () => env.WIRE_API_BASE_URL || "https://api.wire.mn";

export function fail(res, code, message) {
  res.status(code).json({ error: message });
}

/**
 * Anti-clone guard: rejects requests whose Origin/Referer isn't your own site.
 * This does NOT stop someone from copying the source code - it stops a copy that
 * is hosted on another domain from piggy-backing on YOUR live API (your Supabase
 * service key, your Wire/QPay account, your money). Set ALLOWED_ORIGINS in env
 * (comma-separated, e.g. "https://arhatedit.mn,https://www.arhatedit.mn").
 * Call this first thing in any handler that touches payments, credits or admin data.
 */
export function requireOrigin(req, res) {
  // Always trust the host Vercel says this request actually arrived on - this is the
  // real "am I calling my own backend" check and needs zero manual configuration.
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  const selfOrigins = host ? [`https://${host}`, `http://${host}`] : [];
  // Optional extra allow-list (e.g. a custom domain that proxies to a different host),
  // on top of the automatic same-origin check above.
  const extra = (env.ALLOWED_ORIGINS || env.SITE_URL || "")
    .split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
  const allowed = [...selfOrigins, ...extra];
  if (!allowed.length) return false; // couldn't determine host at all -> don't break the request
  const origin = (req.headers.origin || "").replace(/\/$/, "");
  const referer = req.headers.referer || "";
  const ok = (origin && allowed.includes(origin)) || allowed.some((a) => referer.startsWith(a));
  if (ok) return false;
  fail(res, 403, "Энэ домайноос хандах эрхгүй");
  return true; // caller must `if (requireOrigin(req, res)) return;`
}

export function requireConfig() {
  const missing = ["SUPABASE_SERVICE_ROLE_KEY", "WIRE_API_KEY"].filter((k) => !env[k]);
  if (!SB_URL()) missing.push("SUPABASE_URL");
  return missing.length ? "Серверийн тохиргоо дутуу: " + missing.join(", ") : null;
}

/** Verifies the Supabase access token sent by the browser and returns the user. */
export async function getUser(req) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const r = await fetch(`${SB_URL()}/auth/v1/user`, { headers: { apikey: SB_SERVICE(), Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  return r.json();
}

/** PostgREST call with the service role key (bypasses RLS - server only). */
export async function sb(path, { method = "GET", body, prefer } = {}) {
  const r = await fetch(`${SB_URL()}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SB_SERVICE(),
      Authorization: `Bearer ${SB_SERVICE()}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

// ---- Wire (app.wire.mn) ----------------------------------------------------
// API key: Wire dashboard -> project -> API keys (sk_live_... / sk_test_...). Amounts are whole togrog (MNT).
const wireReq = async (method, path, { body, idempotencyKey } = {}) => {
  const r = await fetch(`${WIRE_BASE()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.WIRE_API_KEY}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Wire ${r.status}: ${JSON.stringify(d)}`);
  return d;
};

export const wireCreateIntent = (payment, description) => {
  const ops = (env.WIRE_ALLOWED_OPERATORS || "").split(",").map((s) => s.trim()).filter(Boolean);
  return wireReq("POST", "/v1/payment_intents", {
    idempotencyKey: `pay-${payment.id}`,
    body: {
      amount: payment.amount,
      currency: "MNT",
      description,
      metadata: { payment_id: payment.id, user_id: payment.user_id },
      ...(ops.length ? { allowed_operators: ops } : {}),
    },
  });
};

/**
 * Hosted checkout (pay.wire.mn shows the QPay QR + bank links). Do NOT call /confirm on the intent first.
 * NOTE: the exact path/body of the session call is the one thing not confirmed from public docs - check
 * https://docs.wire.mn ("Checkout") and adjust ONLY this function if it differs.
 */
export const wireCreateCheckout = async (intentId, returnUrl, idempotencyKey) => {
  const full = { payment_intent: intentId, payment_intent_id: intentId, return_url: returnUrl, success_url: returnUrl, cancel_url: returnUrl };
  const nested = { return_url: returnUrl, success_url: returnUrl, cancel_url: returnUrl };
  const tries = [
    ...(env.WIRE_CHECKOUT_PATH ? [[env.WIRE_CHECKOUT_PATH.replace("{id}", intentId), full]] : []),
    [`/v1/payment_intents/${intentId}/checkout_session`, nested],
    [`/v1/payment_intents/${intentId}/checkout_sessions`, nested],
    [`/v1/payment_intents/${intentId}/checkout`, nested],
    ["/v1/checkout/sessions", full],
    ["/v1/checkout_sessions", full],
    ["/v1/checkout-sessions", full],
    ["/v1/sessions", full],
  ];
  const errors = [];
  for (const [path, body] of tries) {
    try {
      const d = await wireReq("POST", path, { body, idempotencyKey });
      console.log("Wire checkout path OK:", path);
      return d;
    } catch (e) {
      errors.push(`${path} -> ${e.message}`);
      if (!/Wire (404|405)/.test(e.message)) break; // real error (auth, validation...) - stop guessing
    }
  }
  throw new Error("Wire checkout failed: " + errors.join(" | "));
};

export const wireGetIntent = (id) => wireReq("GET", `/v1/payment_intents/${encodeURIComponent(id)}`);

/** Asks Wire whether the payment intent succeeded; if yes, marks it paid ONCE and extends premium. */
export async function settleIfPaid(payment) {
  if (payment.status === "paid") return true;
  if (!payment.wire_intent_id) return false;
  const pi = await wireGetIntent(payment.wire_intent_id);
  const amountOk = pi.amount == null || Number(pi.amount) >= payment.amount;
  const paid = pi.status === "succeeded" && amountOk;
  if (!paid) return false;

  // only the request that flips pending -> paid extends the premium (idempotent for callback + polling)
  const updated = await sb(`payments?id=eq.${payment.id}&status=eq.pending`, {
    method: "PATCH",
    body: { status: "paid", paid_at: new Date().toISOString() },
    prefer: "return=representation",
  });
  if (!updated || !updated.length) return true;

  if (payment.kind === "skins") {
    await sb("rpc/add_skin_credits", { method: "POST", body: { uid: payment.user_id, n: payment.skins } });
    return true;
  }

  const rows = await sb(`profiles?id=eq.${payment.user_id}&select=premium_until`);
  const current = rows && rows[0] && rows[0].premium_until ? Date.parse(rows[0].premium_until) : 0;
  const until = new Date(Math.max(Date.now(), current) + payment.days * 86400000).toISOString();
  await sb("profiles?on_conflict=id", { method: "POST", body: { id: payment.user_id, premium_until: until }, prefer: "resolution=merge-duplicates" });
  return true;
}
