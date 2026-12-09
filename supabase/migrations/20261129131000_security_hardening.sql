BEGIN;

-- Keep profile rows private and prevent clients from changing role or identity.
DROP POLICY IF EXISTS "Public read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users update own profile fields" ON public.profiles;

CREATE POLICY "Users read own profile"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Users update own profile fields"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

REVOKE SELECT, UPDATE ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (id, role, name, phone, created_at, updated_at)
  ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (name, phone, updated_at) ON TABLE public.profiles TO authenticated;

-- Vendors may create only their own pending, unverified shops.
DROP POLICY IF EXISTS "Vendors create shops" ON public.shops;
CREATE POLICY "Vendors create shops"
  ON public.shops
  FOR INSERT
  TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND status = 'pending'
    AND is_verified IS FALSE
  );

-- Owners may edit their shops, but approval and ownership changes are admin-only.
DROP POLICY IF EXISTS "Vendors update own shops" ON public.shops;
CREATE POLICY "Vendors update own shops"
  ON public.shops
  FOR UPDATE
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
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
    SELECT role INTO actor_role
    FROM public.profiles
    WHERE id = auth.uid();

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

DROP TRIGGER IF EXISTS prevent_non_admin_shop_control_changes ON public.shops;
CREATE TRIGGER prevent_non_admin_shop_control_changes
  BEFORE UPDATE OF owner_id, status, is_verified ON public.shops
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_non_admin_shop_control_changes();

-- Apply the same approved-shop visibility rule to variants as to products.
DROP POLICY IF EXISTS "Public read variants" ON public.variants;
CREATE POLICY "Public read variants"
  ON public.variants
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.products
      JOIN public.shops ON shops.id = products.shop_id
      WHERE products.id = variants.product_id
        AND (
          shops.status = 'approved'
          OR shops.owner_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND role = 'admin'
          )
        )
    )
  );

-- Views are not exposed through the browser API. Server-side access is required.
REVOKE ALL PRIVILEGES
  ON TABLE public.view_vendor_analytics, public.view_offer_analytics
  FROM PUBLIC, anon, authenticated;
GRANT SELECT
  ON TABLE public.view_vendor_analytics, public.view_offer_analytics
  TO service_role;

ALTER VIEW public.view_vendor_analytics SET (security_invoker = true);
ALTER VIEW public.view_offer_analytics SET (security_invoker = true);

COMMIT;
