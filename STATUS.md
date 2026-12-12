# SAGALA SERVICE — Project Status

> Current status of implemented features, backend/database setup, and remaining deployment tasks.
> Refer to [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) for full step-by-step instructions.

---

## ✅ Done

### 1. Core Application & PWA
- Customer feed, Madurai shop directory, category & locality filtering, product multi-variant search, 3-way product comparison, cart, favourites, and bilingual UI (`English` / `தமிழ்`).
- Installable PWA manifest, icons, Workbox build, and push service worker (`public/push-sw.js`).
- TypeScript and Vite production build (`npm run build`) and local preview (`/` and `/push-sw.js`) verified.

### 2. Supabase Schema & Security Hardening
- Full database schema (`schema.sql` / `supabase/schema.sql`) with `profiles`, `categories`, `localities`, `shops`, `products`, `variants`, `offers`, `favourites`, `events`, `sales`, `notifications`, `user_notifications`, `push_subscriptions`, and `notification_push_dispatches`.
- Security & auth migrations (`supabase/migrations/20261129131000_security_hardening.sql` and `20261201120000_auth_notifications.sql`) with Row Level Security (RLS), server-validated signup trigger (`handle_new_auth_user`), `complete_signup` RPC, admin-only vendor approval RPC (`admin_set_vendor_approval`), and security-invoker analytics views.
- SQL verification scripts (`supabase/tests/security_hardening.sql`, `supabase/tests/auth_notifications.sql`).
- Supabase project created, SQL schema/migrations applied, Email & Password provider configured, and Google OAuth provider configured (up to before **First administrator** in `docs/SETUP_GUIDE.md`).

### 3. Authentication & Role-Based Access
- Email/password sign-up, sign-in, password reset, and recovery update modal (`src/components/common/AuthModal.tsx`) with optional Cloudflare Turnstile CAPTCHA widget support.
- Google OAuth sign-in and post-OAuth role/notification opt-in completion (`complete_signup`).
- Role-gated **Admin Console** (`src/components/admin/AdminDashboard.tsx`) and **Vendor Dashboard** (`src/components/vendor/VendorDashboard.tsx`) with Header & Profile navigation shortcuts.
- Vendor account approval queue (`src/components/admin/VendorApprovalsPanel.tsx`) and vendor shop scoping by `owner_id`.
- Live Supabase data reload on auth/role changes, UUID generation for live inserts, and synced user favourites.

### 4. Notifications & Web Push
- User notification opt-in toggle and realtime in-app inbox (`src/components/customer/ProfileView.tsx`, `src/context/AppContext.tsx`).
- Browser Web Push subscription & removal (`src/lib/pushNotifications.ts`, `public/push-sw.js`) with dev-mode service worker fallback.
- Admin notification preview & broadcast UI (`src/components/admin/AdminNotificationsPanel.tsx`).
- Server-side Edge Function (`supabase/functions/send-notification/index.ts`) with admin verification, opted-in audience filtering (`everyone`, `customers`, `vendors`), idempotent dispatch tracking, and multi-origin CORS allowlist (`APP_ORIGIN`).

---

## 📝 To Do

### 1. Supabase Setup (Remaining Steps from `docs/SETUP_GUIDE.md`)
- [ ] **Assign First Administrator**: Sign in once with the intended admin account, then promote it in Supabase **SQL Editor**:
  ```sql
  UPDATE public.profiles
  SET role = 'admin'
  WHERE id = (SELECT id FROM auth.users WHERE email = 'admin@example.com')
    AND (SELECT count(*) FROM auth.users WHERE email = 'admin@example.com') = 1;
  ```
- [ ] **Verify SQL Tests** (if not yet run): Run `supabase/tests/security_hardening.sql` and `supabase/tests/auth_notifications.sql` in Supabase **SQL Editor** and confirm no errors.
- [ ] **Configure Cloudflare Turnstile (Optional / Recommended)**: Add secret key in Supabase **Authentication → Attack Protection → CAPTCHA** and set `VITE_TURNSTILE_SITE_KEY` in `.env` and hosting env vars.
- [ ] **Configure Custom SMTP & Rate Limits (Recommended for Production)**: Set SMTP credentials and rate limits in Supabase **Authentication**.

### 2. Web Push & Edge Function Deployment (Part 4 of `docs/SETUP_GUIDE.md`)
- [ ] Generate VAPID keys locally:
  ```powershell
  npx --yes web-push generate-vapid-keys
  ```
- [ ] Add `VITE_VAPID_PUBLIC_KEY` to `.env` (keep the private key secret).
- [ ] Link Supabase CLI and deploy the Edge Function:
  ```powershell
  npx supabase link --project-ref <project-ref>
  npx supabase functions deploy send-notification
  ```
- [ ] Set Edge Function secrets (comma-separate local and production origins in `APP_ORIGIN`):
  ```powershell
  npx supabase secrets set APP_ORIGIN="http://localhost:5173,https://sagala-services.onrender.com" VAPID_SUBJECT="mailto:admin@your-domain.example"
  npx supabase secrets set VAPID_PUBLIC_KEY="<public-key>" VAPID_PRIVATE_KEY="<private-key>"
  ```

### 3. Live End-to-End Verification & Hosting
- [ ] Test customer sign-up / Google login, password reset, and favourites persistence against live Supabase.
- [ ] Test vendor sign-up → admin approval in `AdminDashboard` → shop registration → offer/product creation.
- [ ] Test notifications with opted-in and opted-out accounts across `customers`, `vendors`, and `everyone` audiences (both in-app inbox and browser Web Push).
- [ ] Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `VITE_VAPID_PUBLIC_KEY`, and `VITE_TURNSTILE_SITE_KEY` in your hosting provider (Render / Cloudflare Pages / Vercel) and deploy.

### 4. Future Phase 2 Items (Not Built Yet)
- [ ] Server-side image validation & Supabase Storage upload policies for shop/offer/product images.
- [ ] Atomic server-side coupon redemption / order & payment flows.
- [ ] Location storage & nearby search (PostGIS + consent flow).
