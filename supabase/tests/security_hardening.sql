DO $$
DECLARE
  profile_select_policy text;
  shop_insert_policy text;
  variant_select_policy text;
  vendor_view_options text[];
  offer_view_options text[];
  shop_control_trigger boolean;
BEGIN
  IF has_table_privilege('anon', 'public.profiles', 'SELECT')
     OR has_column_privilege('anon', 'public.profiles', 'id', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous users can read profiles';
  END IF;

  IF has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
     OR NOT has_column_privilege('authenticated', 'public.profiles', 'name', 'UPDATE') THEN
    RAISE EXCEPTION 'Profile column update grants are not restricted';
  END IF;

  SELECT qual INTO profile_select_policy
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'profiles'
    AND policyname = 'Users read own profile';
  IF profile_select_policy IS NULL
     OR position('auth.uid() = id' IN profile_select_policy) = 0 THEN
    RAISE EXCEPTION 'Profile select policy does not restrict reads to the owner';
  END IF;

  SELECT with_check INTO shop_insert_policy
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'shops'
    AND policyname = 'Vendors create shops';
  IF shop_insert_policy IS NULL
     OR position('owner_id = auth.uid()' IN shop_insert_policy) = 0
     OR position('pending' IN shop_insert_policy) = 0
     OR position('is_verified IS FALSE' IN shop_insert_policy) = 0 THEN
    RAISE EXCEPTION 'Shop insert policy does not enforce owner and pending state';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'prevent_non_admin_shop_control_changes'
      AND NOT tgisinternal
  ) INTO shop_control_trigger;
  IF NOT shop_control_trigger THEN
    RAISE EXCEPTION 'Shop approval/ownership guard trigger is missing';
  END IF;

  SELECT qual INTO variant_select_policy
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'variants'
    AND policyname = 'Public read variants';
  IF variant_select_policy IS NULL
     OR position('approved' IN variant_select_policy) = 0
     OR position('shops.owner_id = auth.uid()' IN variant_select_policy) = 0 THEN
    RAISE EXCEPTION 'Variant visibility does not follow shop visibility';
  END IF;

  IF has_table_privilege('anon', 'public.view_vendor_analytics', 'SELECT')
     OR has_table_privilege('authenticated', 'public.view_vendor_analytics', 'SELECT')
     OR has_table_privilege('anon', 'public.view_offer_analytics', 'SELECT')
     OR has_table_privilege('authenticated', 'public.view_offer_analytics', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.view_vendor_analytics', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.view_offer_analytics', 'SELECT') THEN
    RAISE EXCEPTION 'Analytics view grants are not restricted to server-side access';
  END IF;

  SELECT reloptions INTO vendor_view_options
  FROM pg_class
  WHERE oid = 'public.view_vendor_analytics'::regclass;
  SELECT reloptions INTO offer_view_options
  FROM pg_class
  WHERE oid = 'public.view_offer_analytics'::regclass;
  IF NOT ('security_invoker=true' = ANY(COALESCE(vendor_view_options, ARRAY[]::text[])))
     OR NOT ('security_invoker=true' = ANY(COALESCE(offer_view_options, ARRAY[]::text[]))) THEN
    RAISE EXCEPTION 'Analytics views are not configured with security_invoker';
  END IF;
END;
$$;
