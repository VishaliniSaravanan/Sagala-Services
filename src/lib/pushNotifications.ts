import { supabase } from './supabase';

const decodeVapidPublicKey = (key: string): ArrayBuffer => {
  const padding = '='.repeat((4 - (key.length % 4)) % 4);
  const base64 = (key + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const keyBuffer = new ArrayBuffer(raw.length);
  const keyBytes = new Uint8Array(keyBuffer);
  for (let index = 0; index < raw.length; index += 1) {
    keyBytes[index] = raw.charCodeAt(index);
  }
  return keyBuffer;
};

export const subscribeToPushNotifications = async (userId: string): Promise<void> => {
  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if (!supabase || !vapidPublicKey) {
    throw new Error('Browser push is not configured. In-app notifications remain available.');
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('This browser does not support push notifications.');
  }

  let registration = await navigator.serviceWorker.getRegistration();
  if (!registration) {
    registration = await navigator.serviceWorker.register('/push-sw.js');
  }
  const readyRegistration = await navigator.serviceWorker.ready;
  const subscription =
    (await readyRegistration.pushManager.getSubscription()) ??
    (await readyRegistration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeVapidPublicKey(vapidPublicKey)
    }));
  const subscriptionJson = subscription.toJSON();

  if (!subscriptionJson.endpoint || !subscriptionJson.keys?.p256dh || !subscriptionJson.keys.auth) {
    throw new Error('The browser returned an incomplete push subscription.');
  }

  const { data: existing, error: lookupError } = await supabase
    .from('push_subscriptions')
    .select('id')
    .eq('user_id', userId)
    .eq('endpoint', subscriptionJson.endpoint)
    .maybeSingle();
  if (lookupError) {
    throw new Error('Could not check your saved push preference. Please try again.');
  }

  const writeResult = existing
    ? await supabase
      .from('push_subscriptions')
      .update({
        p256dh: subscriptionJson.keys.p256dh,
        auth: subscriptionJson.keys.auth,
        updated_at: new Date().toISOString()
      })
      .eq('id', existing.id)
      .eq('user_id', userId)
    : await supabase
      .from('push_subscriptions')
      .insert({
        user_id: userId,
        endpoint: subscriptionJson.endpoint,
        p256dh: subscriptionJson.keys.p256dh,
        auth: subscriptionJson.keys.auth
      });
  if (writeResult.error) {
    throw new Error('Could not save your push preference. Please try again.');
  }
};

export const requestPushPermission = async (): Promise<NotificationPermission | 'unsupported'> => {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
};

export const removePushSubscription = async (userId: string): Promise<void> => {
  if (!supabase) return;
  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('user_id', userId);
  if (error) throw new Error('Could not remove your saved push subscriptions.');

  if ('serviceWorker' in navigator && 'PushManager' in window) {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) await subscription.unsubscribe();
  }
};
