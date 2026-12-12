BEGIN;

-- Use the SECURITY DEFINER helper public.is_current_user_admin() in public
-- catalog RLS policies so anonymous visitors do not evaluate direct subqueries
-- against public.profiles (which anon has no SELECT privilege on).

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_current_user_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO anon, authenticated;

DROP POLICY IF EXISTS "Public read approved shops" ON public.shops;
CREATE POLICY "Public read approved shops"
  ON public.shops
  FOR SELECT
  TO anon, authenticated
  USING (
    status = 'approved'
    OR owner_id = auth.uid()
    OR public.is_current_user_admin()
  );

DROP POLICY IF EXISTS "Public read products" ON public.products;
CREATE POLICY "Public read products"
  ON public.products
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.shops
      WHERE shops.id = products.shop_id
        AND (shops.status = 'approved' OR shops.owner_id = auth.uid())
    )
    OR public.is_current_user_admin()
  );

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
          OR public.is_current_user_admin()
        )
    )
  );

DROP POLICY IF EXISTS "Public read active offers" ON public.offers;
CREATE POLICY "Public read active offers"
  ON public.offers
  FOR SELECT
  TO anon, authenticated
  USING (
    (
      is_active = true
      AND ends_at > NOW()
      AND EXISTS (
        SELECT 1
        FROM public.shops
        WHERE shops.id = offers.shop_id AND shops.status = 'approved'
      )
    )
    OR EXISTS (
      SELECT 1
      FROM public.shops
      WHERE shops.id = offers.shop_id AND shops.owner_id = auth.uid()
    )
    OR public.is_current_user_admin()
  );

DROP POLICY IF EXISTS "Admin modify categories" ON public.categories;
CREATE POLICY "Admin modify categories"
  ON public.categories
  FOR ALL
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "Admin modify localities" ON public.localities;
CREATE POLICY "Admin modify localities"
  ON public.localities
  FOR ALL
  TO authenticated
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

DROP POLICY IF EXISTS "Admin delete shops" ON public.shops;
CREATE POLICY "Admin delete shops"
  ON public.shops
  FOR DELETE
  TO authenticated
  USING (public.is_current_user_admin());

COMMIT;
