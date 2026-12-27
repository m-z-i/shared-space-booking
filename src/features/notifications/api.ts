import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { requireSupabase } from '@/lib/supabase';
import { isReminderMinutes, type ReminderMinutes } from './model';
import { deviceSubscription, subscribeDevice } from './push';

export const notificationKeys = {
  all: ['notifications'] as const,
  settings: (userId: string) => [...notificationKeys.all, 'settings', userId] as const,
  device: () => [...notificationKeys.all, 'device'] as const,
};

export type NotificationSettings = {
  notifyPush: boolean;
  notifyEmailConfirmation: boolean;
  reminderMinutes: ReminderMinutes;
  /** Endpoints of the user's devices that receive push. */
  deviceEndpoints: string[];
};

/** Own preferences and push devices (RLS: own rows only, FR-NOTIF-005/006). */
export async function fetchNotificationSettings(userId: string): Promise<NotificationSettings> {
  const supabase = requireSupabase();
  const [profile, devices] = await Promise.all([
    supabase
      .from('profiles')
      .select('notify_push, notify_email_confirmation, reminder_minutes')
      .eq('id', userId)
      .single(),
    supabase.from('push_subscriptions').select('endpoint').eq('user_id', userId),
  ]);
  if (profile.error) throw profile.error;
  if (devices.error) throw devices.error;
  return {
    notifyPush: profile.data.notify_push,
    notifyEmailConfirmation: profile.data.notify_email_confirmation,
    reminderMinutes: isReminderMinutes(profile.data.reminder_minutes) ? profile.data.reminder_minutes : 60,
    deviceEndpoints: devices.data.map((d) => d.endpoint),
  };
}

export function useNotificationSettingsQuery(userId: string, enabled = true) {
  return useQuery({
    queryKey: notificationKeys.settings(userId),
    queryFn: () => fetchNotificationSettings(userId),
    enabled,
  });
}

/** Endpoint of this browser's push subscription, or null. */
export function useDeviceEndpointQuery(enabled = true) {
  return useQuery({
    queryKey: notificationKeys.device(),
    queryFn: async () => (await deviceSubscription())?.endpoint ?? null,
    enabled,
  });
}

/** Subscribe this device and turn push on (FR-NOTIF-005). */
export async function enablePush(userId: string): Promise<void> {
  const subscription = await subscribeDevice();
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: subscription.endpoint ?? '',
    p_p256dh: subscription.keys?.p256dh ?? '',
    p_auth: subscription.keys?.auth ?? '',
    p_user_agent: navigator.userAgent.slice(0, 300),
  });
  if (error) throw error;
  const profile = await supabase.from('profiles').update({ notify_push: true }).eq('id', userId);
  if (profile.error) throw profile.error;
}

/**
 * Remove this device. Push stays on while other devices remain; with the last device it is turned
 * off, which withdraws queued reminders (FR-NOTIF-006).
 */
export async function disablePush(userId: string, otherDevices: number): Promise<void> {
  const supabase = requireSupabase();
  const subscription = await deviceSubscription();
  if (subscription) {
    const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
    if (error) throw error;
    await subscription.unsubscribe();
  }
  if (otherDevices === 0) {
    const { error } = await supabase.from('profiles').update({ notify_push: false }).eq('id', userId);
    if (error) throw error;
  }
}

export type NotificationPatch = Partial<{ notify_email_confirmation: boolean; reminder_minutes: ReminderMinutes }>;

export async function updateNotificationPrefs(userId: string, patch: NotificationPatch): Promise<void> {
  const { error } = await requireSupabase().from('profiles').update(patch).eq('id', userId);
  if (error) throw error;
}

export function useNotificationMutations(userId: string) {
  const queryClient = useQueryClient();
  const onSettled = () => queryClient.invalidateQueries({ queryKey: notificationKeys.all });
  return {
    enable: useMutation({ mutationFn: () => enablePush(userId), onSettled }),
    disable: useMutation({ mutationFn: (otherDevices: number) => disablePush(userId, otherDevices), onSettled }),
    update: useMutation({
      mutationFn: (patch: NotificationPatch) => updateNotificationPrefs(userId, patch),
      onSettled,
    }),
  };
}
