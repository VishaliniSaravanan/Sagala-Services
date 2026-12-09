BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS vendor_approved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS signup_complete boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notifications_opt_in boolean NOT NULL DEFAULT false;

UPDATE public.profiles
SET name = left(
  COALESCE(
    NULLIF(btrim(regexp_replace(name, '[^[:alnum:] .''-]', '', 'g')), ''),
    'Sagala shopper'
  ),
  80
);

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_name_safe;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_name_safe
  CHECK (char_length(name) BETWEEN 1 AND 80 AND name !~ '[[:cntrl:]]')
  NOT VALID;
ALTER TABLE public.profiles VALIDATE CONSTRAINT profiles_name_safe;

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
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
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND role = 'vendor' AND vendor_approved
  );
$$;
REVOKE ALL ON FUNCTION public.is_approved_vendor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_vendor() TO authenticated;

DROP POLICY IF EXISTS "Admins read profiles" ON public.profiles;
CREATE POLICY "Admins read profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.is_current_user_admin());

GRANT UPDATE (notifications_opt_in)
  ON TABLE public.profiles TO authenticated;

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
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_privilege_changes();

CREATE OR REPLACE FUNCTION public.admin_set_vendor_approval(
  p_vendor_id uuid,
  p_approved boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.profiles
  SET vendor_approved = p_approved
  WHERE id = p_vendor_id AND role = 'vendor';
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_vendor_approval(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_vendor_approval(uuid, boolean) TO authenticated;

DROP POLICY IF EXISTS "Vendors create shops" ON public.shops;
CREATE POLICY "Vendors create shops"
  ON public.shops
  FOR INSERT
  TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND status = 'pending'
    AND is_verified IS FALSE
    AND public.is_approved_vendor()
  );

DROP POLICY IF EXISTS "Vendors update own shops" ON public.shops;
CREATE POLICY "Vendors update own shops"
  ON public.shops
  FOR UPDATE
  TO authenticated
  USING (
    (
      owner_id = auth.uid()
      AND public.is_approved_vendor()
    )
    OR public.is_current_user_admin()
  )
  WITH CHECK (
    (
      owner_id = auth.uid()
      AND public.is_approved_vendor()
    )
    OR public.is_current_user_admin()
  );

DROP POLICY IF EXISTS "Vendors manage products" ON public.products;
CREATE POLICY "Vendors manage products"
  ON public.products FOR ALL TO authenticated
  USING (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (
        SELECT 1 FROM public.shops
        WHERE shops.id = products.shop_id AND shops.owner_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (
        SELECT 1 FROM public.shops
        WHERE shops.id = products.shop_id AND shops.owner_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Vendors manage variants" ON public.variants;
CREATE POLICY "Vendors manage variants"
  ON public.variants FOR ALL TO authenticated
  USING (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (
        SELECT 1 FROM public.products
        JOIN public.shops ON shops.id = products.shop_id
        WHERE products.id = variants.product_id AND shops.owner_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (
        SELECT 1 FROM public.products
        JOIN public.shops ON shops.id = products.shop_id
        WHERE products.id = variants.product_id AND shops.owner_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Vendors manage own offers" ON public.offers;
CREATE POLICY "Vendors manage own offers"
  ON public.offers FOR ALL TO authenticated
  USING (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (
        SELECT 1 FROM public.shops
        WHERE shops.id = offers.shop_id AND shops.owner_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (
        SELECT 1 FROM public.shops
        WHERE shops.id = offers.shop_id AND shops.owner_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Vendors read own events" ON public.events;
CREATE POLICY "Vendors read own events"
  ON public.events FOR SELECT TO authenticated
  USING (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (
        SELECT 1 FROM public.shops
        WHERE shops.id = events.shop_id AND shops.owner_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Vendors manage shop sales" ON public.sales;
CREATE POLICY "Vendors manage shop sales"
  ON public.sales FOR ALL TO authenticated
  USING (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (
        SELECT 1 FROM public.shops
        WHERE shops.id = sales.shop_id AND shops.owner_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_current_user_admin()
    OR (
      public.is_approved_vendor()
      AND EXISTS (
        SELECT 1 FROM public.shops
        WHERE shops.id = sales.shop_id AND shops.owner_id = auth.uid()
      )
    )
  );

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  audience text NOT NULL CHECK (audience IN ('everyone', 'customers', 'vendors')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (notification_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_user_notifications_inbox
  ON public.user_notifications (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (endpoint LIKE 'https://%'),
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user
  ON public.push_subscriptions (user_id);

CREATE TABLE IF NOT EXISTS public.notification_push_dispatches (
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES public.push_subscriptions(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending', 'sent', 'expired', 'failed')),
  attempted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, subscription_id)
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_push_dispatches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Recipients read notifications" ON public.notifications;
CREATE POLICY "Recipients read notifications"
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_notifications
      WHERE user_notifications.notification_id = notifications.id
        AND user_notifications.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users read own notifications" ON public.user_notifications;
CREATE POLICY "Users read own notifications"
  ON public.user_notifications
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users mark own notifications read" ON public.user_notifications;
CREATE POLICY "Users mark own notifications read"
  ON public.user_notifications
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users manage own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users manage own push subscriptions"
  ON public.push_subscriptions
  FOR ALL
  TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND notifications_opt_in
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND notifications_opt_in
    )
  );

REVOKE ALL ON TABLE public.notifications,
  public.user_notifications,
  public.push_subscriptions,
  public.notification_push_dispatches
  FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.notifications TO authenticated;
GRANT SELECT ON TABLE public.user_notifications TO authenticated;
GRANT UPDATE (read_at) ON TABLE public.user_notifications TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.push_subscriptions TO authenticated;
GRANT UPDATE (p256dh, auth, updated_at) ON TABLE public.push_subscriptions TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.notifications,
    public.user_notifications,
    public.push_subscriptions,
    public.notification_push_dispatches
  TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.user_notifications_id_seq TO service_role;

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
    NEW.id,
    selected_role,
    left(selected_name, 80),
    NULLIF(left(COALESCE(NEW.phone, ''), 32), ''),
    false,
    is_complete,
    opted_in
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

CREATE OR REPLACE FUNCTION public.complete_signup(
  p_role text,
  p_notifications_opt_in boolean
)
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
  SET role = p_role,
      vendor_approved = false,
      notifications_opt_in = COALESCE(p_notifications_opt_in, false),
      signup_complete = true
  WHERE id = auth.uid()
    AND signup_complete = false
    AND role = 'customer';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Signup is already complete' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_signup(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_signup(text, boolean) TO authenticated;

COMMIT;
