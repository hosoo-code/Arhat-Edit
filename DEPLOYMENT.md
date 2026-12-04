# 🚀 ARHAT EDIT — Vercel Deployment Guide

Complete step-by-step instructions to deploy ARHAT EDIT to production on Vercel with Supabase as the backend.

---

## 📋 Prerequisites

| Account | Required | Purpose |
|---------|----------|---------|
| [GitHub](https://github.com) | ✅ | Source code hosting |
| [Supabase](https://supabase.com) | ✅ | Database, auth, payment-receipt storage |
| [Vercel](https://vercel.com) | ✅ | Hosting & deployment |
| [MonPay](https://monpay.mn) | ✅ | Manual payment verification (already configured) |
| Custom domain (optional) | ❌ | Recommended for production |

**Local requirements:**
- Node.js 18.18+ (Node 20 LTS recommended)
- npm 9+

---

## 1. 🗄️ Supabase Setup (one-time, ~15 min)

### 1.1 Create a project

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard)
2. **New project** → choose a server region closest to your audience (Tokyo `ap-northeast-1` or Singapore `ap-southeast-1` are good for Mongolia)
3. Generate a strong database password → **save it somewhere safe**
4. Wait ~2 minutes for provisioning

### 1.2 Run the schema

1. Open **SQL Editor** in the Supabase dashboard
2. Click **New query**
3. Copy the entire contents of `supabase-setup.sql` (or `supabase/*.sql` in this repo) and paste it
4. Click **Run** (Ctrl+Enter)
5. Verify with this query:

```sql
select table_name from information_schema.tables
where table_schema = 'public' order by table_name;
```

You should see: `payment_requests`, `plans`, `profiles`, `subscriptions`, `templates`.

### 1.3 Create the private storage bucket

1. Go to **Storage** → **New bucket**
2. Name: `payment-receipts`
3. **Public bucket**: ❌ **unchecked** (must be PRIVATE)
4. Click **Create bucket**

### 1.4 Add storage policies

Still in **Storage** → select the `payment-receipts` bucket → **Policies**:

```sql
-- A user can upload only into their own folder (payment-receipts/{user_id}/*)
create policy "receipt_upload_own_folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'payment-receipts'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- A user can read only their own receipts
create policy "receipt_read_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'payment-receipts'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Admins can read every receipt
create policy "receipt_admin_read_all"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'payment-receipts'
    and exists(select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );
```

### 1.5 Enable email auth

1. Go to **Authentication** → **Providers**
2. Confirm **Email** is enabled
3. Optional: turn off "Confirm email" for local development (re-enable in production)

### 1.6 Get your project credentials

1. Go to **Project Settings** → **API**
2. Copy:
   - **Project URL** (e.g. `https://abcdefgh.supabase.co`)
   - **anon public key** (a long JWT starting with `eyJ...`)
3. ⚠️ Never commit these to git — we'll add them as Vercel env vars.

### 1.7 Create your admin account

1. **Authentication** → **Users** → **Add user** → **Create new user**
   - Email: your admin email
   - Password: a strong one
   - **Auto Confirm User**: ✅ on
2. Then in **SQL Editor**:
   ```sql
   update profiles set role = 'admin' where email = 'YOUR_ADMIN_EMAIL';
   ```

---

## 2. 🔗 Vercel Deployment

### 2.1 Import the repo

1. Go to [vercel.com/new](https://vercel.com/new)
2. **Import** the `hosoo-code/Arhat-Edit` repository
3. Vercel auto-detects **Next.js** — confirm these settings:

| Setting | Value |
|---------|-------|
| Framework Preset | Next.js |
| Build Command | `next build` (auto) |
| Output Directory | `.next` (auto) |
| Install Command | `npm install` (auto) |
| Root Directory | `./` (leave empty) |
| Node.js Version | 20.x |

### 2.2 Set environment variables

In the deployment configuration, expand **Environment Variables** and add:

| Name | Value | Environments |
|------|-------|--------------|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://YOUR-PROJECT.supabase.co` | Production, Preview, Development |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJ...your-anon-key` | Production, Preview, Development |

💡 Both env vars are safe to expose to the browser — Supabase auth uses them with RLS-enforced tables to control access.

### 2.3 Deploy

1. Click **Deploy**
2. Wait ~1–2 minutes for the build
3. You'll be redirected to `https://arhat-edit-xxx.vercel.app`

### 2.4 Verify the deployment

Visit these URLs and confirm each returns 200:

- `/` — landing page
- `/login` — login form
- `/subscription` — plan selector
- `/editor` — should show "Subscribe first" gate
- `/admin` — should show "Access denied" gate

---

## 3. 🌐 Custom Domain (recommended)

### 3.1 Add a domain in Vercel

1. Project → **Settings** → **Domains**
2. Type your domain (e.g. `arhat-edit.mn`)
3. Vercel gives you DNS records (A + CNAME)

### 3.2 Update your DNS

At your registrar (Namecheap, GoDaddy, MN-NIC, etc.):

```
A      @    76.76.21.21
CNAME  www  cname.vercel-dns.com
```

(Replace with the values Vercel actually shows you.)

### 3.3 Update Supabase auth settings

1. **Authentication** → **URL Configuration**
2. **Site URL**: `https://arhat-edit.mn`
3. **Redirect URLs**: add `https://arhat-edit.mn/auth/callback`

This is critical — OAuth callbacks will fail if these don't match.

---

## 4. ⚙️ First-Time Configuration

After deploying, complete these one-time setup steps.

### 4.1 Seed default plans

1. Visit `/login` → sign in with your admin account
2. Visit `/admin` → open **Багц** tab
3. Click **+ Default 4 оруулах**

This creates the 4 official plans (17,999₮ / 36,999₮ / 52,999₮ / 69,999₮).

### 4.2 Seed default templates

1. In `/admin`, open **Template** tab
2. Click **+ Default 5 оруулах**

This loads the 5 built-in templates (CLASSIC, PREMIUM, DARK, LUXURY, MINIMAL).

### 4.3 Configure payment info

The MonPay number `99106925689` and recipient `Arhat Edit` are already in the code (`src/lib/types.ts → MONPAY_INFO`). To change them, edit that constant, commit, and push — Vercel auto-redeploys.

---

## 5. 📊 Post-Deployment Checklist

Run through this list on day-one in production:

- [ ] Sign up a test user → verify email confirmation works (if enabled)
- [ ] Log in → land on `/subscription` → select a plan
- [ ] Submit a test payment receipt (any image)
- [ ] Open `/admin` as admin → see the pending request → click **ЗӨВШӨӨРӨХ**
- [ ] As the test user, refresh `/subscription` → see "Таны ARHAT EDIT эрх идэвхтэй байна"
- [ ] Open `/editor` → upload a profile, recall, and a few skin images → click **ТАТАЖ АВАХ**
- [ ] Verify the downloaded PNG contains your images, layout, account info
- [ ] Switch between each of the 5 templates — preview should update instantly
- [ ] Test on a real iPhone and Android device
- [ ] Test fullscreen preview, zoom controls, reset button

---

## 6. 🔒 Production Security Hardening

### 6.1 Vercel password protection (optional, during beta)

Project → **Settings** → **Deployment Protection** → **Password Protection**

Useful for soft-launch.

### 6.2 Force HTTPS

Vercel handles this automatically — verify with [securityheaders.com](https://securityheaders.com). The `vercel.json` ships with HSTS and other security headers out of the box.

### 6.3 Confirm RLS is enforced

In Supabase SQL Editor:

```sql
select tablename, rowsecurity from pg_tables where schemaname = 'public';
```

All application tables should show `rowsecurity = true`.

### 6.4 Rate-limit Supabase (recommended)

In **Supabase** → **Auth** → **Rate Limits**:
- Email sign-ups: 30/hour
- Email sign-ins: 60/hour
- Token refresh: 200/hour

### 6.5 Never expose service-role key

The `service_role` Supabase key bypasses RLS. **Never** put it in any `NEXT_PUBLIC_*` env var or in client code. If you accidentally did, **rotate it immediately** in the Supabase dashboard.

---

## 7. 🛠 Maintenance

### 7.1 Deploy new changes

```bash
git pull origin arena/01a01a5c-arhat-edit
npm install
npm run dev   # verify locally
git add -A
git commit -m "..."
git push origin arena/01a01a5c-arhat-edit
```

Vercel will auto-create a preview deployment. Click **Promote to Production** when ready.

### 7.2 Roll back a bad deploy

In Vercel **Deployments** tab → find the last good deployment → ⋯ → **Promote to Production**.

### 7.3 Database migrations

For schema changes:
1. Edit the SQL file in `supabase/` folder (or `supabase-setup.sql`)
2. Add a new migration file `supabase/migrations/2026-01-XX.sql`
3. Run it in **Supabase SQL Editor** against production
4. Commit both files to git

### 7.4 Logs and debugging

- **Vercel**: Project → **Logs** (real-time function logs)
- **Supabase**: Project → **Logs** (database queries, auth events, storage)

Free tiers keep 7 days of logs.

---

## 8. 🆘 Troubleshooting

### "Invalid Supabase URL"

Environment variables weren't set in Vercel. Project → Settings → Environment Variables → re-add them → **Redeploy**.

### OAuth login redirects to wrong URL

`https://your-domain/auth/callback` is missing from Supabase → Authentication → URL Configuration → Redirect URLs.

### CORS errors in browser console

Usually means anon key is wrong or Supabase project is paused. Check the Supabase dashboard.

### Build fails on Vercel but works locally

Usually a Node version mismatch. Create a `.nvmrc` file pinning to 20:

```bash
echo "20" > .nvmrc
git add .nvmrc && git commit -m "pin Node 20" && git push
```

### RLS blocks admin from viewing receipts

Confirm your admin user actually has `role = 'admin'`:

```sql
select id, email, role from profiles;
```

If role is `user`, update it:

```sql
update profiles set role = 'admin' where email = 'YOUR_EMAIL';
```

### Users see "эрх идэвхгүй" even after admin approval

Active subscription row not inserted. Check the `admin_note` field on the payment — if you see a SQL error there, the `subscriptions` table RLS blocked the upsert. Verify the admin policy exists:

```sql
select policyname from pg_policies where tablename = 'subscriptions';
```

Should include `subscriptions_admin_write`.

---

## 9. 📈 Scaling Notes

| Concern | Limit | Fix |
|---------|-------|-----|
| Vercel function execution | 10s Hobby / 60s Pro | Editor's canvas export runs **client-side**, never hits the function. Fine. |
| Supabase Storage | 1 GB free | Receipts are small (~200KB each), lasts ~5,000 receipts. Upgrade for production. |
| Database rows | 500 MB free / 2 GB paid | Each subscription is ~200 bytes. Free tier holds ~10M. |
| Image rendering memory | Browser limit | 100+ skin images × 1080×1920 px ≈ 50 MB peak. Modern mobile devices handle this. |
| Bandwidth | 100 GB Vercel free | The editor doesn't ship images to the server, so bandwidth usage stays minimal. |

---

## 10. 📞 Support

If you hit a problem not covered here:

1. Check [Vercel status](https://vercel-status.com)
2. Check [Supabase status](https://status.supabase.com)
3. Run `npm run build` locally and read the error
4. Check Vercel deployment logs (real-time)
5. Open a GitHub issue on `hosoo-code/Arhat-Edit`

---

## Quick reference — environment variables

```env
# .env.local (NEVER commit!)
NEXT_PUBLIC_SUPABASE_URL=https://YOUR.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

Those two are everything you need. There is no server secret key in this project — the editor does all image processing in the browser, so the client only reads/writes user data through Supabase's RLS-protected API.

---

**🎉 That's it. ARHAT EDIT is in production.**
