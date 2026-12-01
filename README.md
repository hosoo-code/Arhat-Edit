# Arhat Edit

Хуудсууд (live сайтын бүтцийг дагасан):

- `/`         — нүүр: төлөв ("Энгийн" / "VIP 👑"), Edit хийх, VIP эрх (8,000₮)
- `/login`    — нэвтрэх / бүртгүүлэх
- `/payment`  — VIP эрх авах (Wire/QPay)
- `/admin`    — админ: хэрэглэгчид VIP олгох / цуцлах
- `/editor`   — editor (нэвтэрсэн хүн орно)

**Энгийн** эрх: Row size 15 хүртэл, хадгалах чанар 2× хүртэл.
**VIP 👑**: Row size 35 хүртэл, хадгалах чанар 6× хүртэл. (Хязгаарыг `src/lib/plans.ts`-д өөрчилнө.)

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

## Аюулгүй байдлын тайлбар

Editor нь бүхэлдээ browser дотор ажилладаг тул нэвтрэлт болон VIP хязгаарлалт (Row size, чанар) нь **UI түвшний**
хамгаалалт: код нь хуудас дотор ачаалагддаг тул тусгай чадвартай хүн тойроод гарч болзошгүй.
Premium эрх, төлбөр нь сервер дээр (Supabase RLS + service key) хамгаалагдсан тул хуурамчаар олгох боломжгүй.
