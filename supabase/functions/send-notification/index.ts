import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import webpush from 'npm:web-push@3.6.7';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const readApiKey = (keysVariable: string, legacyVariable: string): string | undefined => {
  const keysJson = Deno.env.get(keysVariable);
  if (keysJson) {
    try {
      const keys: unknown = JSON.parse(keysJson);
      if (typeof keys === 'object' && keys !== null && !Array.isArray(keys)) {
        const defaultKey = (keys as Record<string, unknown>).default;
        if (typeof defaultKey === 'string' && defaultKey) return defaultKey;
      }
    } catch {
      // Fall back to legacy variable below.
    }
  }
  return Deno.env.get(legacyVariable);
};

const publishableKey = readApiKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const secretKey = readApiKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
const allowedOrigins = (Deno.env.get('APP_ORIGIN') ?? '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const isAllowedOrigin = (origin: string | null): origin is string =>
  Boolean(origin && allowedOrigins.includes(origin));
const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY');
const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY');
const vapidSubject = Deno.env.get('VAPID_SUBJECT');

const corsHeaders = (origin: string | null) => ({
  'Access-Control-Allow-Origin': isAllowedOrigin(origin) ? origin : 'null',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin'
});

const jsonResponse = (status: number, body: Record<string, unknown>, origin: string | null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' }
  });

interface NotificationPayload {
  id: string;
  audience: 'everyone' | 'customers' | 'vendors';
  title: string;
  body: string;
}

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin');
  if (request.method === 'OPTIONS') {
    if (!isAllowedOrigin(origin)) {
      return jsonResponse(403, { error: 'Origin not allowed.' }, origin);
    }
    return new Response('ok', { headers: corsHeaders(origin) });
  }
  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' }, origin);
  }
  if (!supabaseUrl || !publishableKey || !secretKey || !isAllowedOrigin(origin)) {
    return jsonResponse(503, { error: 'Notification service is not configured.' }, origin);
  }

  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return jsonResponse(401, { error: 'Authentication required.' }, origin);
  }

  let payload: NotificationPayload;
  try {
    const raw = await request.json();
    if (
      typeof raw.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw.id) ||
      !['everyone', 'customers', 'vendors'].includes(raw.audience) ||
      typeof raw.title !== 'string' ||
      raw.title.trim().length < 1 ||
      raw.title.trim().length > 100 ||
      typeof raw.body !== 'string' ||
      raw.body.trim().length < 1 ||
      raw.body.trim().length > 500
    ) {
      return jsonResponse(400, { error: 'Invalid notification request.' }, origin);
    }
    payload = {
      id: raw.id,
      audience: raw.audience,
      title: raw.title.trim(),
      body: raw.body.trim()
    };
  } catch {
    return jsonResponse(400, { error: 'Invalid notification request.' }, origin);
  }

  const authClient = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: { user }, error: authError } = await authClient.auth.getUser();
  if (authError || !user) {
    return jsonResponse(401, { error: 'Authentication required.' }, origin);
  }

  const adminClient = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) {
    return jsonResponse(500, { error: 'Could not verify notification permissions.' }, origin);
  }
  if (profile?.role !== 'admin') {
    return jsonResponse(403, { error: 'Admin access required.' }, origin);
  }

  const { error: insertNotificationError } = await adminClient
    .from('notifications')
    .upsert(
      {
        id: payload.id,
        created_by: user.id,
        audience: payload.audience,
        title: payload.title,
        body: payload.body
      },
      { onConflict: 'id', ignoreDuplicates: true }
    );
  if (insertNotificationError) {
    return jsonResponse(500, { error: 'Could not create the notification.' }, origin);
  }

  const { data: notification, error: existingNotificationError } = await adminClient
    .from('notifications')
    .select('id, created_by, audience, title, body')
    .eq('id', payload.id)
    .single();
  if (existingNotificationError || !notification) {
    return jsonResponse(500, { error: 'Could not confirm the notification.' }, origin);
  }
  if (
    notification.created_by !== user.id ||
    notification.audience !== payload.audience ||
    notification.title !== payload.title ||
    notification.body !== payload.body
  ) {
    return jsonResponse(409, { error: 'This confirmation ID was already used for a different notification.' }, origin);
  }

  const recipients: Array<{ id: string }> = [];
  for (let offset = 0; ; offset += 500) {
    let audienceQuery = adminClient
      .from('profiles')
      .select('id')
      .eq('notifications_opt_in', true)
      .order('id')
      .range(offset, offset + 499);
    if (payload.audience === 'customers') audienceQuery = audienceQuery.eq('role', 'customer');
    if (payload.audience === 'vendors') audienceQuery = audienceQuery.eq('role', 'vendor');

    const { data, error } = await audienceQuery;
    if (error || !data) {
      return jsonResponse(500, { error: 'Could not load notification recipients.' }, origin);
    }
    recipients.push(...data);
    if (data.length < 500) break;
  }

  for (let offset = 0; offset < recipients.length; offset += 250) {
    const recipientRows = recipients.slice(offset, offset + 250).map(({ id }) => ({
      notification_id: payload.id,
      user_id: id
    }));
    const { error } = await adminClient
      .from('user_notifications')
      .upsert(recipientRows, { onConflict: 'notification_id,user_id', ignoreDuplicates: true });
    if (error) {
      return jsonResponse(500, { error: 'Could not deliver in-app notifications.' }, origin);
    }
  }

  let pushAttempted = 0;
  if (vapidPublicKey && vapidPrivateKey && vapidSubject) {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    const recipientIds = recipients.map(({ id }) => id);
    const subscriptions: PushSubscriptionRow[] = [];

    for (let offset = 0; offset < recipientIds.length; offset += 100) {
      const users = recipientIds.slice(offset, offset + 100);
      for (let rowOffset = 0; ; rowOffset += 500) {
        const { data, error } = await adminClient
          .from('push_subscriptions')
          .select('id, user_id, endpoint, p256dh, auth')
          .in('user_id', users)
          .range(rowOffset, rowOffset + 499);
        if (error || !data) {
          return jsonResponse(500, { error: 'Could not load push subscriptions.' }, origin);
        }
        subscriptions.push(...data);
        if (data.length < 500) break;
      }
    }

    for (let offset = 0; offset < subscriptions.length; offset += 100) {
      const batch = subscriptions.slice(offset, offset + 100);
      const dispatchRows = batch.map((subscription) => ({
        notification_id: payload.id,
        subscription_id: subscription.id,
        status: 'sending'
      }));
      const { data: dispatches, error } = await adminClient
        .from('notification_push_dispatches')
        .upsert(dispatchRows, {
          onConflict: 'notification_id,subscription_id',
          ignoreDuplicates: true
        })
        .select('subscription_id');
      if (error) {
        return jsonResponse(500, { error: 'Could not prepare browser push delivery.' }, origin);
      }

      const dispatchIds = new Set((dispatches || []).map(({ subscription_id }) => subscription_id));
      const { data: retriedDispatches, error: retryError } = await adminClient
        .from('notification_push_dispatches')
        .update({ status: 'sending', attempted_at: new Date().toISOString() })
        .eq('notification_id', payload.id)
        .in('subscription_id', batch.map(({ id }) => id))
        .eq('status', 'failed')
        .select('subscription_id');
      if (retryError) {
        return jsonResponse(500, { error: 'Could not retry failed browser push deliveries.' }, origin);
      }
      for (const { subscription_id } of retriedDispatches || []) {
        dispatchIds.add(subscription_id);
      }
      const work = batch.filter((subscription) => dispatchIds.has(subscription.id));
      for (let workOffset = 0; workOffset < work.length; workOffset += 10) {
        const concurrentBatch = work.slice(workOffset, workOffset + 10);
        const results = await Promise.all(concurrentBatch.map(async (subscription) => {
          try {
            await webpush.sendNotification(
              {
                endpoint: subscription.endpoint,
                keys: { p256dh: subscription.p256dh, auth: subscription.auth }
              },
              JSON.stringify({ title: payload.title, body: payload.body, url: '/' }),
              { TTL: 86400 }
            );
            const { error: updateError } = await adminClient
              .from('notification_push_dispatches')
              .update({ status: 'sent' })
              .eq('notification_id', payload.id)
              .eq('subscription_id', subscription.id);
            if (updateError) {
              await adminClient
                .from('notification_push_dispatches')
                .update({ status: 'failed' })
                .eq('notification_id', payload.id)
                .eq('subscription_id', subscription.id);
              return false;
            }
            return true;
          } catch (error) {
            const statusCode = typeof error === 'object' && error !== null && 'statusCode' in error
              ? Number((error as { statusCode?: number }).statusCode)
              : 0;
            if (statusCode === 404 || statusCode === 410) {
              const { error: deleteError } = await adminClient
                .from('push_subscriptions')
                .delete()
                .eq('id', subscription.id);
              const { error: dispatchUpdateError } = await adminClient
                .from('notification_push_dispatches')
                .update({ status: deleteError ? 'failed' : 'expired' })
                .eq('notification_id', payload.id)
                .eq('subscription_id', subscription.id);
              return !deleteError && !dispatchUpdateError;
            }
            await adminClient
              .from('notification_push_dispatches')
              .update({ status: 'failed' })
              .eq('notification_id', payload.id)
              .eq('subscription_id', subscription.id);
            return false;
          }
        }));
        pushAttempted += concurrentBatch.length;
        if (results.some((success) => !success)) {
          return jsonResponse(502, {
            error: 'In-app notifications were saved, but some browser push deliveries failed.'
          }, origin);
        }
      }
    }
  }

  return jsonResponse(200, {
    recipientCount: recipients.length,
    pushAttempted
  }, origin);
});
