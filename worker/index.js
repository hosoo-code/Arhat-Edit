// Vercel хэлбэрийн api/ функцуудыг Cloudflare Worker дээр ажиллуулна
import grant from "../api/admin/grant.js";
import payments from "../api/admin/payments.js";
import settings from "../api/admin/settings.js";
import users from "../api/admin/users.js";
import consume from "../api/skins/consume.js";
import check from "../api/wire/check.js";
import create from "../api/wire/create.js";
import webhook from "../api/wire/webhook.js";

const routes = {
  "/api/admin/grant": grant,
  "/api/admin/payments": payments,
  "/api/admin/settings": settings,
  "/api/admin/users": users,
  "/api/skins/consume": consume,
  "/api/wire/check": check,
  "/api/wire/create": create,
  "/api/wire/webhook": webhook,
};

export default {
  async fetch(request) {
    const url = new URL(request.url);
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
