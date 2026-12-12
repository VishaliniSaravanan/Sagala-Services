-- ══════════════════════════════════════════════════════════════
-- SAGALA SERVICE - Madurai Hyperlocal Offers Platform
-- PostgreSQL Database Schema, Views, RLS Policies & Seed Data
-- ══════════════════════════════════════════════════════════════

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('customer', 'vendor', 'admin')) DEFAULT 'customer',
  name TEXT NOT NULL,
  phone TEXT,
  vendor_approved BOOLEAN NOT NULL DEFAULT false,
  signup_complete BOOLEAN NOT NULL DEFAULT true,
  notifications_opt_in BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT profiles_name_safe CHECK (char_length(name) BETWEEN 1 AND 80 AND name !~ '[[:cntrl:]]'),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. CATEGORIES
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name_en TEXT NOT NULL UNIQUE,
  name_ta TEXT NOT NULL,
  icon TEXT NOT NULL,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. LOCALITIES (Madurai Hubs)
CREATE TABLE IF NOT EXISTS localities (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL UNIQUE,
  pincode TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. SHOPS
CREATE TABLE IF NOT EXISTS shops (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  category_id UUID REFERENCES categories(id) ON DELETE RESTRICT,
  locality_id UUID REFERENCES localities(id) ON DELETE RESTRICT,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  logo_url TEXT,
  banner_url TEXT,
  timings TEXT DEFAULT '9:30 AM - 9:30 PM',
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')) DEFAULT 'pending',
  is_verified BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. PRODUCTS
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. VARIANTS
CREATE TABLE IF NOT EXISTS variants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  label TEXT NOT NULL, -- e.g. "55 inch", "Blue / XL", "25 kg"
  price NUMERIC(10, 2) NOT NULL,
  in_stock BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. OFFERS
CREATE TABLE IF NOT EXISTS offers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  old_price NUMERIC(10, 2),
  offer_price NUMERIC(10, 2) NOT NULL,
  discount_pct INT,
  coupon_code TEXT NOT NULL, -- e.g. "SGL-4821"
  starts_at TIMESTAMPTZ DEFAULT NOW(),
  ends_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN DEFAULT true,
  is_featured BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. FAVOURITES
CREATE TABLE IF NOT EXISTS favourites (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, shop_id)
);

-- 9. FIRST-PARTY EVENT TRACKER
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'offer_view', 'offer_click', 'shop_view',
      'call_tap', 'whatsapp_tap', 'directions_tap',
      'favourite_add', 'share', 'search'
    )
  ),
  offer_id UUID REFERENCES offers(id) ON DELETE SET NULL,
  shop_id UUID REFERENCES shops(id) ON DELETE SET NULL,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  session_id TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. SALES TRACKING ("SALES BOOST" ENGINE)
CREATE TABLE IF NOT EXISTS sales (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  offer_id UUID REFERENCES offers(id) ON DELETE SET NULL,
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  coupon_code TEXT NOT NULL,
  amount NUMERIC(10, 2) DEFAULT 0,
  confirmed_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY,
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  audience TEXT NOT NULL CHECK (audience IN ('everyone', 'customers', 'vendors')),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_notifications (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (notification_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_user_notifications_inbox
  ON user_notifications (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE CHECK (endpoint LIKE 'https://%'),
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions (user_id);

CREATE TABLE IF NOT EXISTS notification_push_dispatches (
  notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'sending' CHECK (status IN ('sending', 'sent', 'expired', 'failed')),
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (notification_id, subscription_id)
);

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;
REVOKE ALL ON FUNCTION public.is_current_user_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_approved_vendor()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'vendor' AND vendor_approved
  );
$$;
REVOKE ALL ON FUNCTION public.is_approved_vendor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_vendor() TO authenticated;

CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  completing_own_signup boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  completing_own_signup :=
    OLD.id = auth.uid()
    AND OLD.signup_complete IS FALSE
    AND NEW.signup_complete IS TRUE
    AND OLD.role = 'customer'
    AND NEW.role IN ('customer', 'vendor');
  IF NEW.id IS DISTINCT FROM OLD.id
     OR (NEW.role IS DISTINCT FROM OLD.role AND NOT completing_own_signup)
     OR (NEW.signup_complete IS DISTINCT FROM OLD.signup_complete AND NOT completing_own_signup)
     OR (NEW.vendor_approved IS DISTINCT FROM OLD.vendor_approved AND NOT public.is_current_user_admin()) THEN
    RAISE EXCEPTION 'Profile privilege fields cannot be changed by this account'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_profile_privilege_changes() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS prevent_profile_privilege_changes ON public.profiles;
CREATE TRIGGER prevent_profile_privilege_changes
  BEFORE UPDATE OF id, role, signup_complete, vendor_approved ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privilege_changes();

CREATE OR REPLACE FUNCTION public.admin_set_vendor_approval(p_vendor_id uuid, p_approved boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET vendor_approved = p_approved
  WHERE id = p_vendor_id AND role = 'vendor';
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_vendor_approval(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_vendor_approval(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  auth_provider text;
  selected_role text;
  selected_name text;
  opted_in boolean;
  is_complete boolean;
BEGIN
  auth_provider := COALESCE(NEW.raw_app_meta_data ->> 'provider', 'email');
  IF auth_provider = 'email' THEN
    selected_role := COALESCE(NEW.raw_user_meta_data ->> 'signup_role', 'customer');
    IF selected_role NOT IN ('customer', 'vendor') THEN
      RAISE EXCEPTION 'Invalid signup role' USING ERRCODE = '22023';
    END IF;
    opted_in := COALESCE(NEW.raw_user_meta_data ->> 'notifications_opt_in' = 'true', false);
    is_complete := true;
  ELSE
    selected_role := 'customer';
    opted_in := false;
    is_complete := false;
  END IF;
  selected_name := COALESCE(
    NULLIF(btrim(regexp_replace(
      COALESCE(
        NEW.raw_user_meta_data ->> 'name',
        NEW.raw_user_meta_data ->> 'full_name',
        split_part(COALESCE(NEW.email, ''), '@', 1)
      ),
      '[^[:alnum:] .''-]', '', 'g'
    )), ''),
    'Sagala shopper'
  );
  INSERT INTO public.profiles (
    id, role, name, phone, vendor_approved, signup_complete, notifications_opt_in
  )
  VALUES (
    NEW.id, selected_role, left(selected_name, 80),
    NULLIF(left(COALESCE(NEW.phone, ''), 32), ''),
    false, is_complete, opted_in
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

CREATE OR REPLACE FUNCTION public.complete_signup(p_role text, p_notifications_opt_in boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR p_role NOT IN ('customer', 'vendor') THEN
    RAISE EXCEPTION 'Invalid signup request' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles
  SET role = p_role, vendor_approved = false,
      notifications_opt_in = COALESCE(p_notifications_opt_in, false),
      signup_complete = true
  WHERE id = auth.uid() AND signup_complete = false AND role = 'customer';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Signup is already complete' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.complete_signup(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_signup(text, boolean) TO authenticated;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_push_dispatches ENABLE ROW LEVEL SECURITY;

-- ══════════════════════════════════════════════════════════════
-- INDEXES FOR MAXIMUM QUERY PERFORMANCE
-- ══════════════════════════════════════════════════════════════
CREATE INDEX IF NOT EXISTS idx_offers_ends_active ON offers(ends_at, is_active);
CREATE INDEX IF NOT EXISTS idx_offers_shop ON offers(shop_id);
CREATE INDEX IF NOT EXISTS idx_offers_featured ON offers(is_featured) WHERE is_featured = true;
CREATE INDEX IF NOT EXISTS idx_events_shop_created ON events(shop_id, created_at);
CREATE INDEX IF NOT EXISTS idx_events_offer_created ON events(offer_id, created_at);
CREATE INDEX IF NOT EXISTS idx_events_session ON events(session_id, created_at);
CREATE INDEX IF NOT EXISTS idx_shops_status_locality ON shops(status, locality_id);
CREATE INDEX IF NOT EXISTS idx_sales_shop ON sales(shop_id, confirmed_at);

-- ══════════════════════════════════════════════════════════════
-- ANALYTICS SQL VIEWS
-- ══════════════════════════════════════════════════════════════

-- 1. View: Per-Vendor Analytics
CREATE OR REPLACE VIEW view_vendor_analytics AS
SELECT
  s.id AS shop_id,
  s.name AS shop_name,
  s.owner_id,
  s.status AS shop_status,
  COUNT(DISTINCT CASE WHEN e.event_type = 'shop_view' THEN e.id END) AS shop_views,
  COUNT(DISTINCT CASE WHEN e.event_type = 'offer_view' THEN e.id END) AS offer_views,
  COUNT(DISTINCT CASE WHEN e.event_type IN ('call_tap', 'whatsapp_tap', 'directions_tap') THEN e.id END) AS total_enquiries,
  COUNT(DISTINCT CASE WHEN e.event_type = 'call_tap' THEN e.id END) AS call_taps,
  COUNT(DISTINCT CASE WHEN e.event_type = 'whatsapp_tap' THEN e.id END) AS whatsapp_taps,
  COUNT(DISTINCT CASE WHEN e.event_type = 'directions_tap' THEN e.id END) AS directions_taps,
  COUNT(DISTINCT CASE WHEN e.event_type = 'favourite_add' THEN e.id END) AS favourites_count,
  COALESCE(sl.sales_count, 0) AS confirmed_sales,
  COALESCE(sl.total_revenue, 0) AS total_revenue_influenced,
  ROUND(
    CASE 
      WHEN COUNT(DISTINCT CASE WHEN e.event_type = 'offer_view' THEN e.id END) > 0 
      THEN (COALESCE(sl.sales_count, 0)::NUMERIC / COUNT(DISTINCT CASE WHEN e.event_type = 'offer_view' THEN e.id END)::NUMERIC) * 100
      ELSE 0
    END, 2
  ) AS conversion_pct
FROM shops s
LEFT JOIN events e ON s.id = e.shop_id
LEFT JOIN (
  SELECT shop_id, COUNT(*) AS sales_count, SUM(amount) AS total_revenue
  FROM sales
  GROUP BY shop_id
) sl ON s.id = sl.shop_id
GROUP BY s.id, s.name, s.owner_id, s.status, sl.sales_count, sl.total_revenue;

-- 2. View: Per-Offer Performance
CREATE OR REPLACE VIEW view_offer_analytics AS
SELECT
  o.id AS offer_id,
  o.title AS offer_title,
  o.coupon_code,
  o.shop_id,
  s.name AS shop_name,
  o.is_active,
  o.ends_at,
  COUNT(DISTINCT CASE WHEN e.event_type = 'offer_view' THEN e.id END) AS views_count,
  COUNT(DISTINCT CASE WHEN e.event_type = 'offer_click' THEN e.id END) AS clicks_count,
  COUNT(DISTINCT CASE WHEN e.event_type IN ('call_tap', 'whatsapp_tap', 'directions_tap') THEN e.id END) AS enquiries_count,
  COUNT(DISTINCT sl.id) AS confirmed_sales_count,
  COALESCE(SUM(sl.amount), 0) AS sales_revenue
FROM offers o
JOIN shops s ON o.shop_id = s.id
LEFT JOIN events e ON o.id = e.offer_id
LEFT JOIN sales sl ON o.id = sl.offer_id
GROUP BY o.id, o.title, o.coupon_code, o.shop_id, s.name, o.is_active, o.ends_at;

ALTER VIEW public.view_vendor_analytics SET (security_invoker = true);
ALTER VIEW public.view_offer_analytics SET (security_invoker = true);
REVOKE ALL PRIVILEGES
  ON TABLE public.view_vendor_analytics, public.view_offer_analytics
  FROM PUBLIC, anon, authenticated;
GRANT SELECT
  ON TABLE public.view_vendor_analytics, public.view_offer_analytics
  TO service_role;

-- ══════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ══════════════════════════════════════════════════════════════
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE localities ENABLE ROW LEVEL SECURITY;
ALTER TABLE shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE favourites ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;

-- Profiles: users read and update only their own non-privileged fields.
CREATE POLICY "Users read own profile" ON profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Admins read profiles" ON profiles FOR SELECT TO authenticated USING (public.is_current_user_admin());
CREATE POLICY "Users update own profile fields" ON profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
REVOKE SELECT, UPDATE ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (id, role, name, phone, created_at, updated_at)
  ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (name, phone, updated_at) ON TABLE public.profiles TO authenticated;
GRANT UPDATE (notifications_opt_in) ON TABLE public.profiles TO authenticated;

-- Categories & Localities: public read, admin modify
CREATE POLICY "Public read categories" ON categories FOR SELECT USING (true);
CREATE POLICY "Admin modify categories" ON categories FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY "Public read localities" ON localities FOR SELECT USING (true);
CREATE POLICY "Admin modify localities" ON localities FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);

-- Shops: public reads approved shops; vendors read/edit own; admin edits all
CREATE POLICY "Public read approved shops" ON shops FOR SELECT USING (
  status = 'approved' OR 
  owner_id = auth.uid() OR
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Vendors create shops" ON shops FOR INSERT TO authenticated
 WITH CHECK (
   owner_id = auth.uid() AND status = 'pending' AND is_verified IS FALSE
   AND public.is_approved_vendor()
 );
CREATE POLICY "Vendors update own shops" ON shops FOR UPDATE TO authenticated USING (
 (
   owner_id = auth.uid()
   AND public.is_approved_vendor()
 ) OR public.is_current_user_admin()
) WITH CHECK (
 (
   owner_id = auth.uid()
   AND public.is_approved_vendor()
 ) OR public.is_current_user_admin()
);

CREATE OR REPLACE FUNCTION public.prevent_non_admin_shop_control_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  actor_role text;
BEGIN
  IF OLD.owner_id = auth.uid()
     AND (
       NEW.owner_id IS DISTINCT FROM OLD.owner_id
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.is_verified IS DISTINCT FROM OLD.is_verified
     ) THEN
    SELECT role INTO actor_role FROM public.profiles WHERE id = auth.uid();
    IF actor_role IS DISTINCT FROM 'admin' THEN
      RAISE EXCEPTION 'Only an admin can change shop ownership or approval'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_non_admin_shop_control_changes()
  FROM PUBLIC, anon, authenticated;
CREATE TRIGGER prevent_non_admin_shop_control_changes
  BEFORE UPDATE OF owner_id, status, is_verified ON public.shops
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_non_admin_shop_control_changes();
CREATE POLICY "Admin delete shops" ON shops FOR DELETE USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);

-- Products & Variants: public read for approved shops; vendor manage own
CREATE POLICY "Public read products" ON products FOR SELECT USING (
  EXISTS (SELECT 1 FROM shops WHERE shops.id = products.shop_id AND (shops.status = 'approved' OR shops.owner_id = auth.uid())) OR
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Vendors manage products" ON products FOR ALL TO authenticated
  USING (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (SELECT 1 FROM shops WHERE shops.id = products.shop_id AND shops.owner_id = auth.uid())
    )
  )
  WITH CHECK (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (SELECT 1 FROM shops WHERE shops.id = products.shop_id AND shops.owner_id = auth.uid())
    )
  );

CREATE POLICY "Public read variants" ON variants FOR SELECT TO anon, authenticated USING (
  EXISTS (
    SELECT 1 FROM public.products
    JOIN public.shops ON shops.id = products.shop_id
    WHERE products.id = variants.product_id
      AND (
        shops.status = 'approved'
        OR shops.owner_id = auth.uid()
        OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
      )
  )
);
CREATE POLICY "Vendors manage variants" ON variants FOR ALL TO authenticated
  USING (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (
        SELECT 1 FROM products JOIN shops ON shops.id = products.shop_id
        WHERE products.id = variants.product_id AND shops.owner_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (
        SELECT 1 FROM products JOIN shops ON shops.id = products.shop_id
        WHERE products.id = variants.product_id AND shops.owner_id = auth.uid()
      )
    )
  );

-- Offers: public read active offers for approved shops; vendor manage own; admin manage all
CREATE POLICY "Public read active offers" ON offers FOR SELECT USING (
  (is_active = true AND ends_at > NOW() AND EXISTS (SELECT 1 FROM shops WHERE shops.id = offers.shop_id AND shops.status = 'approved')) OR
  EXISTS (SELECT 1 FROM shops WHERE shops.id = offers.shop_id AND shops.owner_id = auth.uid()) OR
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Vendors manage own offers" ON offers FOR ALL TO authenticated
  USING (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (SELECT 1 FROM shops WHERE shops.id = offers.shop_id AND shops.owner_id = auth.uid())
    )
  )
  WITH CHECK (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (SELECT 1 FROM shops WHERE shops.id = offers.shop_id AND shops.owner_id = auth.uid())
    )
  );

-- Events: anyone can insert events; vendors can read their shop events; admin reads all
CREATE POLICY "Public insert events" ON events FOR INSERT WITH CHECK (true);
CREATE POLICY "Vendors read own events" ON events FOR SELECT TO authenticated
  USING (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (SELECT 1 FROM shops WHERE shops.id = events.shop_id AND shops.owner_id = auth.uid())
    )
  );

-- Sales: vendors insert & read their shop sales; admin reads all
CREATE POLICY "Vendors manage shop sales" ON sales FOR ALL TO authenticated
  USING (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (SELECT 1 FROM shops WHERE shops.id = sales.shop_id AND shops.owner_id = auth.uid())
    )
  )
  WITH CHECK (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (SELECT 1 FROM shops WHERE shops.id = sales.shop_id AND shops.owner_id = auth.uid())
    )
  );

-- Favourites: users manage own
CREATE POLICY "Users manage favourites" ON favourites FOR ALL USING (auth.uid() = user_id);

-- Notifications are created by the server function, never directly by browser clients.
CREATE POLICY "Recipients read notifications" ON notifications FOR SELECT TO authenticated USING (
  EXISTS (
    SELECT 1 FROM user_notifications
    WHERE user_notifications.notification_id = notifications.id
      AND user_notifications.user_id = auth.uid()
  )
);
CREATE POLICY "Users read own notifications" ON user_notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "Users mark own notifications read" ON user_notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users manage own push subscriptions" ON push_subscriptions FOR ALL TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND notifications_opt_in)
  )
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND notifications_opt_in)
  );
REVOKE ALL ON TABLE public.notifications, public.user_notifications,
  public.push_subscriptions, public.notification_push_dispatches
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.notifications, public.user_notifications TO authenticated;
GRANT UPDATE (read_at) ON TABLE public.user_notifications TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.push_subscriptions TO authenticated;
GRANT UPDATE (p256dh, auth, updated_at) ON TABLE public.push_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notifications,
  public.user_notifications, public.push_subscriptions, public.notification_push_dispatches
  TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.user_notifications_id_seq TO service_role;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON TABLE
  public.categories,
  public.localities,
  public.shops,
  public.products,
  public.variants,
  public.offers
  TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE
  public.categories,
  public.localities,
  public.shops,
  public.products,
  public.variants,
  public.offers
  TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.favourites,
  public.sales
  TO authenticated;
GRANT INSERT ON TABLE public.events TO anon, authenticated;
GRANT SELECT ON TABLE public.events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.categories,
  public.localities,
  public.shops,
  public.products,
  public.variants,
  public.offers,
  public.favourites,
  public.events,
  public.sales
  TO service_role;

-- ══════════════════════════════════════════════════════════════
-- SEED DATA (MADURAI HYPERLOCAL ECOSYSTEM)
-- ══════════════════════════════════════════════════════════════

-- Insert Categories
INSERT INTO categories (id, name_en, name_ta, icon, sort_order) VALUES
  ('c1111111-1111-1111-1111-111111111111', 'Electronics', 'மின்சாதனங்கள்', 'Tv', 1),
  ('c2222222-2222-2222-2222-222222222222', 'Clothing', 'ஆடைகள்', 'Shirt', 2),
  ('c3333333-3333-3333-3333-333333333333', 'Groceries', 'மளிகை', 'ShoppingBag', 3),
  ('c4444444-4444-4444-4444-444444444444', 'Home Appliances', 'வீட்டு உபயோக பொருட்கள்', 'Refrigerator', 4),
  ('c5555555-5555-5555-5555-555555555555', 'Furniture', 'மரச்சாமான்கள்', 'Armchair', 5),
  ('c6666666-6666-6666-6666-666666666666', 'Hardware', 'வன்பொருட்கள்', 'Wrench', 6),
  ('c7777777-7777-7777-7777-777777777777', 'Women Boutiques', 'பெண்கள் பூட்டிக் & ஆடைகள்', 'Sparkles', 7),
  ('c8888888-8888-8888-8888-888888888888', 'Kids Wear', 'குழந்தைகள் ஆடைகள்', 'Baby', 8),
  ('c9999999-9999-9999-9999-999999999999', 'Catering Services', 'கேட்டரிங் சேவைகள்', 'UtensilsCrossed', 9),
  ('caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Gift Shops', 'பரிசுப் பொருட்கள் கடைகள்', 'Gift', 10),
  ('cbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Tools Rentals', 'கருவிகள் வாடகை', 'Hammer', 11),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Construction Materials', 'கட்டுமான பொருட்கள்', 'HardHat', 12),
  ('cddddddd-dddd-dddd-dddd-dddddddddddd', 'Chemicals', 'இரசாயன பொருட்கள்', 'FlaskConical', 13),
  ('ceeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Textiles & Apparel', 'ஜவுளி & ஆடை உற்பத்தி', 'Scissors', 14),
  ('cfffffff-ffff-ffff-ffff-ffffffffffff', 'Food & Agro-Processing', 'உணவு & விவசாய பதப்படுத்துதல்', 'Wheat', 15)
ON CONFLICT (name_en) DO NOTHING;

-- Insert Localities in Madurai
INSERT INTO localities (id, name, pincode) VALUES
  ('a1111111-1111-1111-1111-111111111111', 'Anna Nagar', '625020'),
  ('a2222222-2222-2222-2222-222222222222', 'KK Nagar', '625020'),
  ('a3333333-3333-3333-3333-333333333333', 'Simmakkal', '625001'),
  ('a4444444-4444-4444-4444-444444444444', 'Goripalayam', '625002'),
  ('a5555555-5555-5555-5555-555555555555', 'Meenakshi Temple Area', '625001'),
  ('a6666666-6666-6666-6666-666666666666', 'Mattuthavani', '625007'),
  ('a7777777-7777-7777-7777-777777777777', 'SS Colony', '625016'),
  ('a8888888-8888-8888-8888-888888888888', 'South Gate', '625001')
ON CONFLICT (name) DO NOTHING;

-- Insert Realistic Madurai Shops
INSERT INTO shops (id, name, category_id, locality_id, address, phone, whatsapp, logo_url, banner_url, timings, status, is_verified) VALUES
  (
    'b1111111-1111-1111-1111-111111111111',
    'Meenakshi Silks & Sarees',
    'c2222222-2222-2222-2222-222222222222',
    'a3333333-3333-3333-3333-333333333333',
    '45, West Tower Street, Simmakkal, Madurai',
    '+919842101234',
    '+919842101234',
    'https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=150&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=800&auto=format&fit=crop&q=80',
    '9:30 AM - 9:30 PM',
    'approved',
    true
  ),
  (
    'b2222222-2222-2222-2222-222222222222',
    'Madurai Tech Zone & Mobiles',
    'c1111111-1111-1111-1111-111111111111',
    'a1111111-1111-1111-1111-111111111111',
    '12, 80 Feet Road, Near Apollo Hospital, Anna Nagar, Madurai',
    '+919842234567',
    '+919842234567',
    'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=150&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1550009158-9ebf69173e03?w=800&auto=format&fit=crop&q=80',
    '10:00 AM - 10:00 PM',
    'approved',
    true
  ),
  (
    'b3333333-3333-3333-3333-333333333333',
    'Pandian Home Appliances',
    'c4444444-4444-4444-4444-444444444444',
    'a2222222-2222-2222-2222-222222222222',
    '78, Rajaji Street, KK Nagar Arch, Madurai',
    '+919842345678',
    '+919842345678',
    'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?w=150&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?w=800&auto=format&fit=crop&q=80',
    '9:00 AM - 9:00 PM',
    'approved',
    true
  ),
  (
    'b4444444-4444-4444-4444-444444444444',
    'Nadar Maligai Superstore',
    'c3333333-3333-3333-3333-333333333333',
    'a4444444-4444-4444-4444-444444444444',
    '15, Alagar Kovil Main Road, Goripalayam, Madurai',
    '+919842456789',
    '+919842456789',
    'https://images.unsplash.com/photo-1542838132-92c53300491e?w=150&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=800&auto=format&fit=crop&q=80',
    '8:00 AM - 10:00 PM',
    'approved',
    true
  ),
  (
    'b5555555-5555-5555-5555-555555555555',
    'Vaigai Teak & Home Furniture',
    'c5555555-5555-5555-5555-555555555555',
    'a6666666-6666-6666-6666-666666666666',
    '102, Ring Road Junction, Mattuthavani, Madurai',
    '+919842567890',
    '+919842567890',
    'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=150&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=800&auto=format&fit=crop&q=80',
    '10:00 AM - 8:30 PM',
    'approved',
    true
  ),
  (
    'b6666666-6666-6666-6666-666666666666',
    'Madura Power Tools & Hardware',
    'c6666666-6666-6666-6666-666666666666',
    'a8888888-8888-8888-8888-888888888888',
    '23, South Masi Street, South Gate, Madurai',
    '+919842678901',
    '+919842678901',
    'https://images.unsplash.com/photo-1581783342308-f792dbdd27c5?w=150&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1504148455328-c376907d081c?w=800&auto=format&fit=crop&q=80',
    '9:00 AM - 8:00 PM',
    'approved',
    true
  )
ON CONFLICT (id) DO NOTHING;

-- Insert Products
INSERT INTO products (id, shop_id, category_id, name, description, image_url) VALUES
  ('d1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'c2222222-2222-2222-2222-222222222222', 'Pure Kanchipuram Silk Saree', 'Traditional bridal silk saree with rich pure zari pallu and contrasting blouse piece', 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&auto=format&fit=crop&q=80'),
  ('d2222222-2222-2222-2222-222222222222', 'b2222222-2222-2222-2222-222222222222', 'c1111111-1111-1111-1111-111111111111', 'OnePlus Nord CE 4 5G', 'Snapdragon 7 Gen 3, 100W SuperVOOC fast charging, 120Hz AMOLED display', 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=600&auto=format&fit=crop&q=80'),
  ('d3333333-3333-3333-3333-333333333333', 'b3333333-3333-3333-3333-333333333333', 'c4444444-4444-4444-4444-444444444444', 'Samsung 4K Crystal UHD Smart TV', 'Ultra HD 4K, HDR10+, Dynamic Crystal Color, Motion Xcelerator with voice remote', 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=600&auto=format&fit=crop&q=80'),
  ('d4444444-4444-4444-4444-444444444444', 'b4444444-4444-4444-4444-444444444444', 'c3333333-3333-3333-3333-333333333333', 'Premium Traditional Ponni Rice Bag', 'Aged sortex clean first quality Ponni boiled rice, sweet aroma and non-sticky', 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&auto=format&fit=crop&q=80'),
  ('d5555555-5555-5555-5555-555555555555', 'b5555555-5555-5555-5555-555555555555', 'c5555555-5555-5555-5555-555555555555', 'Solid Teak Wood 6-Seater Dining Set', 'Crafted from pure Indian teakwood with tempered glass top and cushioned chairs', 'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=600&auto=format&fit=crop&q=80'),
  ('d6666666-6666-6666-6666-666666666666', 'b6666666-6666-6666-6666-666666666666', 'c6666666-6666-6666-6666-666666666666', 'Bosch Heavy Duty Impact Drill Kit', '550W rotary hammer with 100-piece accessory toolbox for home and professional use', 'https://images.unsplash.com/photo-1504148455328-c376907d081c?w=600&auto=format&fit=crop&q=80')
ON CONFLICT (id) DO NOTHING;

-- Insert Variants
INSERT INTO variants (product_id, label, price, in_stock) VALUES
  ('d1111111-1111-1111-1111-111111111111', 'Royal Maroon & Gold Zari', 9499.00, true),
  ('d1111111-1111-1111-1111-111111111111', 'Temple Peacock Green', 11999.00, true),
  ('d2222222-2222-2222-2222-222222222222', '8GB RAM + 128GB Storage (Celadon Marble)', 24999.00, true),
  ('d2222222-2222-2222-2222-222222222222', '8GB RAM + 256GB Storage (Dark Chrome)', 26999.00, true),
  ('d3333333-3333-3333-3333-333333333333', '43 inch 4K Ultra HD', 29990.00, true),
  ('d3333333-3333-3333-3333-333333333333', '55 inch 4K Ultra HD', 44990.00, true),
  ('d4444444-4444-4444-4444-444444444444', '10 kg Pack', 680.00, true),
  ('d4444444-4444-4444-4444-444444444444', '25 kg Family Bag', 1650.00, true),
  ('d5555555-5555-5555-5555-555555555555', '4-Seater Compact Teak', 24500.00, true),
  ('d5555555-5555-5555-5555-555555555555', '6-Seater Royal Teak + Cushion', 38000.00, true),
  ('d6666666-6666-6666-6666-666666666666', 'Standard 550W Drill Kit', 4200.00, true),
  ('d6666666-6666-6666-6666-666666666666', 'Professional 750W Hammer Drill + 120 pcs', 6800.00, true)
ON CONFLICT DO NOTHING;

-- Insert Offers (Active, Featured, and Ending Soon)
INSERT INTO offers (id, shop_id, product_id, title, description, image_url, old_price, offer_price, discount_pct, coupon_code, starts_at, ends_at, is_active, is_featured) VALUES
  (
    'e1111111-1111-1111-1111-111111111111',
    'b1111111-1111-1111-1111-111111111111',
    'd1111111-1111-1111-1111-111111111111',
    'Grand Wedding Silk Saree Festival - 40% Off!',
    'Direct weaver special! Flat 40% off on all bridal silk sarees. Free matching silk stole on every purchase above ₹10,000.',
    'https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=800&auto=format&fit=crop&q=80',
    15999.00,
    9499.00,
    40,
    'SGL-4821',
    NOW() - INTERVAL '1 day',
    NOW() + INTERVAL '3 days',
    true,
    true
  ),
  (
    'e2222222-2222-2222-2222-222222222222',
    'b2222222-2222-2222-2222-222222222222',
    'd2222222-2222-2222-2222-222222222222',
    'OnePlus 5G Mega Launch Offer + Free Earbuds',
    'Get flat ₹3,000 instant discount on OnePlus Nord CE 4 with free OnePlus wireless earphones and scratch guard in Madurai.',
    'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=800&auto=format&fit=crop&q=80',
    27999.00,
    23999.00,
    14,
    'SGL-9102',
    NOW() - INTERVAL '2 hours',
    NOW() + INTERVAL '24 hours',
    true,
    true
  ),
  (
    'e3333333-3333-3333-3333-333333333333',
    'b3333333-3333-3333-3333-333333333333',
    'd3333333-3333-3333-3333-333333333333',
    'Samsung 55" 4K Smart TV - Flash Weekend Sale',
    'Stunning 4K resolution. Free wall mounting bracket and 3-year extended panel warranty when you quote SAGALA code at counter.',
    'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=800&auto=format&fit=crop&q=80',
    59990.00,
    42990.00,
    28,
    'SGL-3341',
    NOW() - INTERVAL '6 hours',
    NOW() + INTERVAL '18 hours', -- Ending soon!
    true,
    true
  ),
  (
    'e4444444-4444-4444-4444-444444444444',
    'b4444444-4444-4444-4444-444444444444',
    'd4444444-4444-4444-4444-444444444444',
    'Month-End Grocery Bonanza: Ponni Rice 25kg + 1L Oil Free',
    'Buy 1 bag of Super Grade Ponni Rice (25kg) and get 1 Litre Gold Winner Sunflower Oil 100% free! Goripalayam store only.',
    'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=800&auto=format&fit=crop&q=80',
    1850.00,
    1499.00,
    19,
    'SGL-7729',
    NOW() - INTERVAL '1 day',
    NOW() + INTERVAL '5 days',
    true,
    false
  ),
  (
    'e5555555-5555-5555-5555-555555555555',
    'b5555555-5555-5555-5555-555555555555',
    'd5555555-5555-5555-5555-555555555555',
    'Solid Teak Dining Table Set - Flat 35% Off Clearance',
    'Direct factory outlet clearance in Mattuthavani. 100% water resistant, termite treated. Free delivery anywhere in Madurai city.',
    'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=800&auto=format&fit=crop&q=80',
    49000.00,
    31850.00,
    35,
    'SGL-8815',
    NOW() - INTERVAL '2 days',
    NOW() + INTERVAL '4 days',
    true,
    false
  ),
  (
    'e6666666-6666-6666-6666-666666666666',
    'b6666666-6666-6666-6666-666666666666',
    'd6666666-6666-6666-6666-666666666666',
    'Bosch 550W Impact Drill + 100pc Tool Kit at 30% Off',
    'Professional drill machine complete set for contractors and home fixes. Genuine 1-year Bosch India warranty.',
    'https://images.unsplash.com/photo-1504148455328-c376907d081c?w=800&auto=format&fit=crop&q=80',
    5200.00,
    3640.00,
    30,
    'SGL-5520',
    NOW() - INTERVAL '3 hours',
    NOW() + INTERVAL '48 hours',
    true,
    false
  )
ON CONFLICT (id) DO NOTHING;

-- Insert Seed Events (to simulate real traffic and sales boost)
INSERT INTO events (event_type, offer_id, shop_id, session_id, created_at) VALUES
  ('offer_view', 'e1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'sess_demo_1', NOW() - INTERVAL '4 hours'),
  ('offer_view', 'e1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'sess_demo_2', NOW() - INTERVAL '3 hours'),
  ('whatsapp_tap', 'e1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'sess_demo_2', NOW() - INTERVAL '3 hours'),
  ('offer_view', 'e2222222-2222-2222-2222-222222222222', 'b2222222-2222-2222-2222-222222222222', 'sess_demo_3', NOW() - INTERVAL '2 hours'),
  ('call_tap', 'e2222222-2222-2222-2222-222222222222', 'b2222222-2222-2222-2222-222222222222', 'sess_demo_3', NOW() - INTERVAL '2 hours'),
  ('directions_tap', 'e3333333-3333-3333-3333-333333333333', 'b3333333-3333-3333-3333-333333333333', 'sess_demo_4', NOW() - INTERVAL '1 hour');

-- Insert Seed Confirmed Sales (demonstrating Sales Boost with coupon codes)
INSERT INTO sales (offer_id, shop_id, coupon_code, amount, confirmed_at) VALUES
  ('e1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'SGL-4821', 9499.00, NOW() - INTERVAL '2 hours'),
  ('e2222222-2222-2222-2222-222222222222', 'b2222222-2222-2222-2222-222222222222', 'SGL-9102', 23999.00, NOW() - INTERVAL '1 hour');
