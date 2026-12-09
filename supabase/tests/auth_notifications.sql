DO $$
DECLARE
  profiles_rls boolean;
  notifications_rls boolean;
  subscription_rls boolean;
  dispatch_rls boolean;
  user_trigger boolean;
  vendor_gated_policy_count integer;
BEGIN
  IF has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.profiles', 'vendor_approved', 'UPDATE')
     OR NOT has_column_privilege('authenticated', 'public.profiles', 'notifications_opt_in', 'UPDATE') THEN
    RAISE EXCEPTION 'Profile column grants allow a privileged-field update or block consent updates';
  END IF;

  IF has_function_privilege('anon', 'public.complete_signup(text,boolean)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.complete_signup(text,boolean)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.is_approved_vendor()', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.is_approved_vendor()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.admin_set_vendor_approval(uuid,boolean)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.admin_set_vendor_approval(uuid,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Signup or vendor approval RPC execute grants are incorrect';
  END IF;

  IF has_column_privilege('authenticated', 'public.push_subscriptions', 'user_id', 'UPDATE')
     OR has_column_privilege('authenticated', 'public.push_subscriptions', 'endpoint', 'UPDATE')
     OR NOT has_column_privilege('authenticated', 'public.push_subscriptions', 'p256dh', 'UPDATE') THEN
    RAISE EXCEPTION 'Push subscription update grants allow ownership or endpoint changes';
  END IF;

  IF has_table_privilege('anon', 'public.notifications', 'SELECT')
     OR has_table_privilege('anon', 'public.user_notifications', 'SELECT')
     OR has_table_privilege('anon', 'public.push_subscriptions', 'SELECT')
     OR has_table_privilege('authenticated', 'public.notifications', 'INSERT')
     OR has_table_privilege('authenticated', 'public.user_notifications', 'INSERT')
     OR has_table_privilege('authenticated', 'public.notification_push_dispatches', 'SELECT') THEN
    RAISE EXCEPTION 'Notification or push table grants expose private delivery data';
  END IF;

  SELECT relrowsecurity INTO profiles_rls
  FROM pg_class WHERE oid = 'public.profiles'::regclass;
  SELECT relrowsecurity INTO notifications_rls
  FROM pg_class WHERE oid = 'public.user_notifications'::regclass;
  SELECT relrowsecurity INTO subscription_rls
  FROM pg_class WHERE oid = 'public.push_subscriptions'::regclass;
  SELECT relrowsecurity INTO dispatch_rls
  FROM pg_class WHERE oid = 'public.notification_push_dispatches'::regclass;
  IF NOT profiles_rls OR NOT notifications_rls OR NOT subscription_rls OR NOT dispatch_rls THEN
    RAISE EXCEPTION 'RLS must be enabled for profiles, inbox, push subscriptions, and dispatches';
  END IF;

  SELECT count(*) INTO vendor_gated_policy_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND policyname = ANY (ARRAY[
      'Vendors create shops',
      'Vendors update own shops',
      'Vendors manage products',
      'Vendors manage variants',
      'Vendors manage own offers',
      'Vendors read own events',
      'Vendors manage shop sales'
    ])
    AND concat_ws(' ', qual, with_check) ILIKE '%is_approved_vendor%';
  IF vendor_gated_policy_count <> 7 THEN
    RAISE EXCEPTION 'Vendor data policies are not all gated by server-side approval';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'on_auth_user_created' AND NOT tgisinternal
  ) INTO user_trigger;
  IF NOT user_trigger THEN
    RAISE EXCEPTION 'Server-side auth profile trigger is missing';
  END IF;
END;
$$;
