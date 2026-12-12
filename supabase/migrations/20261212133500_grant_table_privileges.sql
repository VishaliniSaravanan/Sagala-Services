BEGIN;

-- Grant table-level privileges required alongside existing RLS policies.
-- Without explicit GRANTs, PostgREST returns HTTP 401 (42501 permission denied)
-- when default schema grants are not present for anon/authenticated roles.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Public catalog & reference tables (RLS controls row visibility & admin/vendor writes)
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

-- User favourites & vendor sales (authenticated only; RLS enforces ownership/approval)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.favourites,
  public.sales
  TO authenticated;

-- First-party analytics events (public/anon can insert; approved vendors & admins can read via RLS)
GRANT INSERT ON TABLE public.events TO anon, authenticated;
GRANT SELECT ON TABLE public.events TO authenticated;

-- Ensure service_role retains full access across core tables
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

COMMIT;
