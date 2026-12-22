import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '@/components/ui/form-alert';
import { SelectField } from '@/components/ui/select-field';
import { SwitchRow } from '@/components/ui/switch-row';
import { useDeviceEndpointQuery, useNotificationMutations, useNotificationSettingsQuery } from '../api';
import { isReminderMinutes, pushAvailability, REMINDER_MINUTES } from '../model';
import { browserPushInfo, PushPermissionError } from '../push';

/** Push on this device, reminder lead time and confirmation e-mails (FR-NOTIF-005, FR-NOTIF-006). */
export function NotificationSettings({ userId }: { userId: string }) {
  const { t } = useTranslation('profile');
  const [availability] = useState(() => pushAvailability(browserPushInfo()));
  const settings = useNotificationSettingsQuery(userId);
  const device = useDeviceEndpointQuery();
  const { enable, disable, update } = useNotificationMutations(userId);

  if (!settings.data) {
    return settings.isError ? <FormAlert>{t('notifications.error')}</FormAlert> : null;
  }

  const { notifyPush, notifyEmailConfirmation, reminderMinutes, deviceEndpoints } = settings.data;
  const endpoint = device.data ?? null;
  const onThisDevice = notifyPush && endpoint !== null && deviceEndpoints.includes(endpoint);
  const otherDevices = deviceEndpoints.filter((e) => e !== endpoint).length;
  const busy = enable.isPending || disable.isPending;
  const denied = enable.error instanceof PushPermissionError;
  const failed = (enable.isError && !denied) || disable.isError || update.isError;

  const pushHint =
    availability === 'needsInstall'
      ? t('notifications.pushNeedsInstall')
      : availability === 'unsupported'
        ? t('notifications.pushUnsupported')
        : availability === 'blocked' || denied
          ? t('notifications.pushBlocked')
          : otherDevices > 0
            ? t('notifications.pushOtherDevices', { count: otherDevices })
            : t('notifications.pushHint');

  return (
    <>
      <SwitchRow
        label={t('notifications.push')}
        hint={pushHint}
        checked={onThisDevice}
        disabled={busy || (!onThisDevice && (availability !== 'ready' || denied))}
        onCheckedChange={(on) => (on ? enable.mutate() : disable.mutate(otherDevices))}
      />
      <SelectField
        label={t('notifications.reminder')}
        hint={notifyPush ? undefined : t('notifications.reminderNeedsPush')}
        value={reminderMinutes}
        disabled={!notifyPush || update.isPending}
        onChange={(event) => {
          const minutes = Number(event.target.value);
          if (isReminderMinutes(minutes)) update.mutate({ reminder_minutes: minutes });
        }}
      >
        {REMINDER_MINUTES.map((minutes) => (
          <option key={minutes} value={minutes}>
            {t('notifications.minutes', { count: minutes })}
          </option>
        ))}
      </SelectField>
      <SwitchRow
        label={t('notifications.emailConfirmation')}
        hint={t('notifications.emailConfirmationHint')}
        checked={notifyEmailConfirmation}
        disabled={update.isPending}
        onCheckedChange={(on) => update.mutate({ notify_email_confirmation: on })}
      />
      {failed ? <FormAlert>{t('notifications.error')}</FormAlert> : null}
    </>
  );
}
