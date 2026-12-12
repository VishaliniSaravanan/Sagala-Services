# 🚀 Non-Expert Step-by-Step Setup Guide

This guide walks you through setting up a **100% free** Supabase backend and deploying SAGALA SERVICE to Cloudflare Pages or Vercel with zero credit card required.

---

## Part 1: Create a Free Supabase Project

1. Visit [supabase.com](https://supabase.com) and click **Start your project** (Sign up using GitHub or Google).
2. Click **New Project**:
   - **Name**: `sagala-service`
   - **Database Password**: Choose a strong password (save it safely).
   - **Region**: Choose `ap-south-1` (Mumbai, India) for the lowest latency in Madurai.
   - **Pricing Plan**: Free ($0/month).
3. Wait ~1 minute while Supabase provisions your PostgreSQL database.

---

## Part 2: Run the Database Migration (SQL)

1. In your Supabase project dashboard, open the **SQL Editor** from the left sidebar (icon with `>_`).
2. Click **New query**.
3. Open the project-root [`schema.sql`](../schema.sql) from this project.
4. Copy the entire contents of `schema.sql` and paste them into the Supabase SQL Editor.
5. Click **Run** (or press `Cmd + Enter` / `Ctrl + Enter`) to create the schema and seed data.
6. For a **new** project, open [`20261129131000_security_hardening.sql`](../supabase/migrations/20261129131000_security_hardening.sql), copy it into a new SQL Editor query, and run it after the schema. For an **existing** project, do not rerun `schema.sql`; run only this migration.
7. Open [`20261201120000_auth_notifications.sql`](../supabase/migrations/20261201120000_auth_notifications.sql), copy it into another new query, and run it after the security migration. For existing projects, run both migrations in timestamp order.
8. After both migrations succeed, run [`security_hardening.sql`](../supabase/tests/security_hardening.sql) and [`auth_notifications.sql`](../supabase/tests/auth_notifications.sql) in separate SQL Editor queries. These are assertions only; they do not create test accounts or alter application records.
9. You will see:
   - `Success. No rows returned`
   - All 10 tables (`profiles`, `categories`, `localities`, `shops`, `products`, `variants`, `offers`, `favourites`, `events`, `sales`) are created.
   - 2 SQL Analytics Views (`view_vendor_analytics`, `view_offer_analytics`) are created.
   - Indexes and Row Level Security (RLS) policies are active.
   - The security migration restricts profile access, shop approval fields, variant visibility, and analytics views.
   - The Auth/notifications migration adds server-validated profile setup, vendor approval, notification preferences, private push subscriptions, and inbox tables.
   - Initial Madurai seed data (shops, localities, categories, active offers) is populated.

---

## Part 3: Configure authentication

### Email and password

1. In Supabase, open **Authentication → Providers → Email** and enable email/password sign-up.
2. Choose whether email confirmation is required. If enabled, users must confirm their email before they can sign in.
3. Open **Authentication → URL Configuration**:
   - Set **Site URL** to your deployed origin, for example `https://sagala-services.onrender.com`.
   - Add redirect URLs for local development (`http://localhost:5173/**`) and your deployed origin (`https://sagala-services.onrender.com/**`). Use your actual production hostname.
4. Open **Authentication → SMTP Settings** (or **Emails → SMTP Settings**, depending on dashboard layout). Enable custom SMTP and enter the provider's host, port, username, password, sender name, and verified sender address. Keep SMTP credentials only in the Supabase dashboard; configure SPF/DKIM with the mail provider. Do not put SMTP credentials in `.env`, frontend code, or Git.
5. In **Authentication → Rate Limits**, keep provider defaults or lower them for your expected traffic. In **Authentication → Attack Protection → CAPTCHA**, choose Cloudflare Turnstile and enter its **secret key** in Supabase. Put only its **site key** in `VITE_TURNSTILE_SITE_KEY`. Register both localhost and the production host with Turnstile if both are used.

### Google sign-in

1. In Google Cloud Console, create/select a project and configure the OAuth consent screen.
2. Create an OAuth client ID of type **Web application**.
3. Add authorized JavaScript origins: `http://localhost:5173` and your deployed site origin (for example `https://sagala-services.onrender.com`).
4. Add this exact authorized redirect URI, replacing `<project-ref>` with the Supabase project reference:
   `https://<project-ref>.supabase.co/auth/v1/callback`
5. In Supabase, open **Authentication → Providers → Google**, enable it, and paste the Google client ID and client secret there. **Never add the Google client secret to this repository or frontend environment.**
6. Confirm local and production app origins are in **Authentication → URL Configuration → Redirect URLs**.

New Google users choose customer or vendor after OAuth returns. The database accepts only customer/vendor signup choices. Vendor accounts remain locked until an admin approves them; admin is never offered as a signup choice.

### First administrator

Do not create an administrator through sign-up. Sign in to a trusted account, then use Supabase **SQL Editor** as the project owner to assign that account's role:

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE id = (SELECT id FROM auth.users WHERE email = 'admin@example.com')
  AND (SELECT count(*) FROM auth.users WHERE email = 'admin@example.com') = 1;
```

Replace the example email with the exact account email. Confirm the query changed exactly one row. Do not run this query from the app or expose database owner credentials.

---

## Part 4: Configure Web Push

1. Generate a VAPID key pair in a trusted local Node.js environment:
   ```powershell
   npx --yes web-push generate-vapid-keys
   ```
   Keep the private key secret. Never put it in the frontend, `.env`, or Git.
2. Add only the **public** key to local `.env` and your hosting provider's build environment as `VITE_VAPID_PUBLIC_KEY`.
3. Install/authenticate the Supabase CLI, link the project, and deploy the Edge Function:
   ```powershell
   npx supabase link --project-ref <project-ref>
   npx supabase functions deploy send-notification
   ```
4. Set server-side function secrets from your terminal. Use your actual app origin and generated key values; do not put private values in source control:
   ```powershell
   npx supabase secrets set APP_ORIGIN=https://your-app.example.com VAPID_SUBJECT=mailto:admin@your-domain.example
   npx supabase secrets set VAPID_PUBLIC_KEY=<public-key> VAPID_PRIVATE_KEY=<private-key>
   ```
   Supabase supplies `SUPABASE_PUBLISHABLE_KEYS` and `SUPABASE_SECRET_KEYS` to Edge Functions. The function uses the `default` keys, with legacy environment-variable fallback for older projects. Never expose a secret key or VAPID private key.
5. Browser push requires HTTPS in production (localhost is allowed during development). Each user must opt in and grant browser permission. Denying browser permission still leaves in-app notifications available.
6. Test with opted-in and opted-out accounts, and verify customers/vendors/everyone audiences. An opted-out account must receive nothing.

---

## Part 5: Configure the Supabase API Keys

1. In Supabase, open **Project Settings → API Keys** (or use the project **Connect** dialog).
2. Select the **Publishable and secret API keys** tab:
   - Copy the **Project URL**.
   - Copy the default **Publishable key** (`sb_publishable_...`) for the browser.
   - Keep the **Secret key** (`sb_secret_...`) on the server only. Edge Functions receive it through `SUPABASE_SECRET_KEYS`; do not put it in a frontend `.env` file.
3. In your local project folder:
   - Copy `.env.example` to `.env`:
     ```bash
     cp .env.example .env
     ```
   - Paste your keys:
     ```env
     VITE_VAPID_PUBLIC_KEY=your-public-vapid-key
     VITE_TURNSTILE_SITE_KEY=your-turnstile-site-key
     NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
     NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
     ```
   Existing deployments using `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, or `VITE_SUPABASE_ANON_KEY` continue to work as fallbacks, but `.env.example` uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` with the publishable key for new setups. The anon key is not a secret, but it is the legacy key format.

---

## Part 6: Push to GitHub

1. Initialize git and commit:
   ```bash
   git init
   git add .
   git commit -m "Initial commit of SAGALA SERVICE PWA"
   ```
2. Create a new repository on [github.com](https://github.com) called `sagala-service`.
3. Push your code:
   ```bash
   git remote add origin https://github.com/your-username/sagala-service.git
   git branch -M main
   git push -u origin main
   ```

---

## Part 7: Deploy to Cloudflare Pages (or Vercel) for Free

### Option A: Cloudflare Pages (Recommended)
1. Go to [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages**.
2. Click **Create Application** → **Pages** → **Connect to Git**.
3. Select your `sagala-service` GitHub repository.
4. Set build configurations:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
5. Click **Environment variables (advanced)**:
   - Add `NEXT_PUBLIC_SUPABASE_URL` = your Supabase URL
   - Add `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = your Supabase publishable key
   - Add `VITE_VAPID_PUBLIC_KEY` = your VAPID public key
   - Add `VITE_TURNSTILE_SITE_KEY` = your Turnstile site key
6. Click **Save and Deploy**. Your website is live worldwide with free SSL (e.g. `https://sagala-service.pages.dev`)!

### Option B: Vercel
1. Go to [vercel.com](https://vercel.com) and click **Add New...** → **Project**.
2. Import your `sagala-service` repository.
3. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY`, and `VITE_TURNSTILE_SITE_KEY`.
4. Click **Deploy**. Your live app is ready in under 60 seconds!
