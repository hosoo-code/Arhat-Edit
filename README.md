# Arhat Edit

Хуудсууд (live сайтын бүтцийг дагасан):

- `/`         — нүүр: төлөв ("Энгийн" / "VIP 👑"), Edit хийх, VIP эрх (8,000₮)
- `/login`    — нэвтрэх / бүртгүүлэх
- `/payment`  — VIP эрх авах (Wire/QPay)
- `/admin`    — админ: хэрэглэгчид VIP олгох / цуцлах
- `/editor`   — editor (нэвтэрсэн хүн орно)

**Энгийн** эрх: Save хийхэд skin бүр 100₮ (60 skin = 6,000₮, 125 skin = 12,500₮; үнийг /admin-аас өөрчилнө), QPay-ээр төлнө. Row size 35 хүртэл, хадгалах чанар 2× хүртэл.
**VIP 👑**: Skin үнэгүй, авто crop, хадгалах чанар 6× хүртэл. (Хязгаарыг `src/lib/plans.ts`-д өөрчилнө.)

## 1. Supabase (бүртгэл + Premium эрхийн мэдээлэл)

1. https://supabase.com дээр төсөл үүсгэнэ.
2. **SQL Editor** → `supabase/schema.sql`-ийн агуулгыг paste хийж **Run** дарна.
3. **Project Settings → API** хэсгээс `Project URL`, `anon public` түлхүүр, `service_role` түлхүүрийг авна.
4. (Заавал биш) **Authentication → Providers → Email** дээр "Confirm email"-г унтрааж болно. Асаалттай бол бүртгүүлсэн хүн имэйлээ баталгаажуулах ёстой.

## 2. Орчны хувьсагчид (`.env.example`-ийг хар)

Локал: `lynx_project/.env.local` файл үүсгэнэ:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

Vercel: **Project → Settings → Environment Variables** дээр `.env.example` доторх бүгдийг оруулна
(`SUPABASE_SERVICE_ROLE_KEY`, `WIRE_*`, `SITE_URL` зэрэг нь сервер талын нууц — `VITE_` угтвар **бүү** тавь).

## 3. Төлбөр (Wire — app.wire.mn, QPay-г Wire-ээр дамжуулна)

1. https://app.wire.mn дээр нэвтэрч, KYC хийгээд project үүсгэнэ. **Суваг** хэсгээс QPay-г холбоно (sandbox дээр `sk_test_…` + `WIRE_ALLOWED_OPERATORS=sandbox`).
2. API key-ийг Vercel-д `WIRE_API_KEY` болгон оруулна (QPay username/password/invoice code **хэрэггүй**).
3. Wire dashboard-д webhook нэмнэ: `https://<сайт>/api/wire/webhook` (event: `payment_intent.succeeded`).
4. Үнэ/хоног/үнэгүй горимыг **/admin** хуудаснаас өөрчилнө (Supabase `settings` хүснэгтэд хадгалагдана; `supabase/schema.sql`-ийг дахин Run хийж хүснэгтийг үүсгэнэ).
5. Админ: `ADMIN_EMAILS` / `VITE_ADMIN_EMAILS`.
6. Хуучин QPay схем ажиллуулсан бол `supabase/schema.sql`-ийн төгсгөлийн rename хэсгийг дахин Run хийнэ.

Урсгал: "Wire-ээр төлөх" → `/api/wire/create` (PaymentIntent + checkout session) → `pay.wire.mn` (QPay QR) →
буцаж `/payment?pid=…` → `/api/wire/check` Wire-ээс төлөв дахин уншина → `premium_until` нэг л удаа сунгагдана.

## 4. Deploy

```bash
npm i -g vercel
vercel --prod
```

`vercel.json` нь `/editor` зэрэг замуудыг SPA-руу чиглүүлнэ, `api/` хавтас серверийн функц болно.

## Локал дээр ажиллуулах (Termux)

```bash
npm install
npm run dev -- --host 0.0.0.0     # http://localhost:5173
```

- `npm run dev` үед `.env.local`-д Supabase түлхүүр **байхгүй бол** `/editor` нээлттэй (бүх боломж онгорхой) (хөгжүүлэлтийн горим).
- `/api/*` (Wire/QPay) нь зөвхөн Vercel дээр (эсвэл `vercel dev`) ажиллана.

## Хуулбарлахаас хамгаалах (нэмсэн давхаргууд)

Browser дээр ажилладаг кодыг **100% хуулбарлахаас сэргийлэх боломжгүй** (хэн ч DevTools нээж болно). Доорх нь хуулбарлахыг хэцүү, ашиггүй болгоно:

1. **`requireOrigin()`** (`api/_lib/common.js`) — `ALLOWED_ORIGINS` env-д байгаагүй домайноос `/api/*`-д хандах хүсэлтийг 403-оор цуцална. Ингэснээр хэн нэгэн frontend-ийг хуулж өөр домайн дээр байршуулаад ч таны Supabase/Wire түлхүүрээр ажилладаг API-г ашиглаж чадахгүй. Production дээр `ALLOWED_ORIGINS=https://таны-домайн.мн` гэж заавал тохируулна.
2. **Production build obfuscation** (`vite.config.ts`) — `vite-plugin-javascript-obfuscator` нь хувьсагчийн нэр, string-үүдийг самууруулж, `npm i -D vite-plugin-javascript-obfuscator` хийсний дараа ажиллана. Source map унтраасан тул эх кодын маппинг гарахгүй. `src/cv/` (Collection crop-ийн пиксел-тоолох алгоритм) **огт obfuscate хийгдэхгүй**, мөн `controlFlowFlattening`/`deadCodeInjection` бүх кодоор унтраасан — эдгээр нь crop detection-ийг маш удаан болгодог байсан тул арилгасан.
3. **`LICENSE.md`** — эрх зөвшөөрөлгүй хуулбарлах, дахин байршуулахыг хориглосон эрх зүйн баримт (техникийн бус, хуулийн хамгаалалт).
4. **VIP/төлбөрийн логик сервер дээр** (өөрчлөгдөөгүй, аль хэдийн зөв хийгдсэн) — frontend-ийг бүхэлд нь хуулаад ч Supabase service key, Wire API key байхгүй бол хэн ч өөрийгөө VIP болгож чадахгүй.

**Хийж чадахгүй зүйл:** кодыг бүрмөсөн "уншигдахгүй" болгох, эсвэл хэн нэгэн DevTools-оор нээж харахаас (зөвхөн хуулбарыг ашиггүй болгож чадна).

## Аюулгүй байдлын тайлбар

Editor нь бүхэлдээ browser дотор ажилладаг тул нэвтрэлт болон VIP хязгаарлалт (Row size, чанар) нь **UI түвшний**
хамгаалалт: код нь хуудас дотор ачаалагддаг тул тусгай чадвартай хүн тойроод гарч болзошгүй.
Premium эрх, төлбөр нь сервер дээр (Supabase RLS + service key) хамгаалагдсан тул хуурамчаар олгох боломжгүй.


## Adaptive MLBB Collection Crop

The Collection crop detector now finds card rows first and then finds individual cards inside each row. It supports different card heights in the same screenshot, preserves the complete card frame and bottom nameplate, and ignores the left navigation/header area when identifying cards. Android and iOS keep separate sensitivity profiles while sharing the adaptive frame-detection pipeline.

Verified locally against the supplied MLBB Collection screenshot: **7 cards detected (5 in the first row and 2 in the second row)** for both Android and iOS. The individual crops retained the skin name and hero name. A separate portrait single-card image was also verified to remain a whole image. Other device layouts should still be tested with their own original screenshots.

### Tailwind / Vercel build note

This project uses the `@tailwindcss/vite` Vite plugin configured in `vite.config.ts`. Do not keep an old Tailwind v3-style `postcss.config.mjs` that registers `tailwindcss` as a PostCSS plugin. If that old file remains in an existing checkout, remove it before building: `rm -f postcss.config.mjs`.
