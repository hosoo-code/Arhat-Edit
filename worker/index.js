// Vercel хэлбэрийн api/ функцуудыг Cloudflare Worker дээр ажиллуулна
import grant from "../api/admin/grant.js";
import payments from "../api/admin/payments.js";
import settings from "../api/admin/settings.js";
import users from "../api/admin/users.js";
import consume from "../api/skins/consume.js";

const routes = {
  "/api/admin/grant": grant,
  "/api/admin/payments": payments,
  "/api/admin/settings": settings,
  "/api/admin/users": users,
  "/api/skins/consume": consume,
};

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/api/check") {
      const e = process.env, k = e.SUPABASE_SERVICE_ROLE_KEY || "";
      let type = k ? "unknown" : "MISSING";
      if (k.startsWith("sb_secret_")) type = "secret (OK)";
      if (k.startsWith("sb_publishable_")) type = "publishable (WRONG)";
      try { type = "jwt " + JSON.parse(atob(k.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role; } catch {}
      let db = "not tested";
      try { db = (await fetch(e.SUPABASE_URL + "/rest/v1/profiles?select=id&limit=1", { headers: { apikey: k, Authorization: "Bearer " + k } })).status; } catch { db = "fetch failed"; }
      return Response.json({ url: !!e.SUPABASE_URL, key: type, db, admins: (e.ADMIN_EMAILS || "").split(",").filter(Boolean).length });
    }
    const handler = routes[url.pathname.replace(/\/$/, "")];
    if (!handler) return Response.json({ error: "Not found" }, { status: 404 });

    const headers = Object.fromEntries(request.headers);
    headers.host = url.host;
    delete headers["x-forwarded-host"];

    const text = await request.text();
    let body = text;
    try { body = text ? JSON.parse(text) : {}; } catch {}

    let status = 200;
    let out = null;
    const outHeaders = new Headers();
    const res = {
      status(code) { status = code; return res; },
      setHeader(k, v) { outHeaders.set(k, v); return res; },
      json(data) { outHeaders.set("content-type", "application/json"); out = JSON.stringify(data); return res; },
      send(data) { out = data; return res; },
    };

    try {
      await handler({ method: request.method, headers, body, query: Object.fromEntries(url.searchParams) }, res);
    } catch (e) {
      console.error(e);
      return Response.json({ error: "Server error" }, { status: 500 });
    }
    return new Response(out, { status, headers: outHeaders });
  },
};
