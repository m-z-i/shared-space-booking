// Push after installing the app (FR-NOTIF-005): the first-launch prompt and the silent
// re-subscription after a re-install. Small: loaded with the app shell; the dialog is lazy.
import { useEffect, useState } from 'react';
import { useDeviceEndpointQuery, useNotificationMutations, useNotificationSettingsQuery } from './api';
import { pushAvailability, pushOptIn } from './model';
import { browserPushInfo } from './push';

const ASKED_KEY = 'ssb.push-prompt.v1';

function loadAsked(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === 'asked';
  } catch {
    return true; // storage blocked: do not ask on every launch
  }
}

function saveAsked() {
  try {
    localStorage.setItem(ASKED_KEY, 'asked');
  } catch {
    // Storage blocked: the prompt is gone for this session only.
  }
}

/**
 * Whether to show the "Turn on notifications" prompt now, and its actions. Re-subscribes this
 * device silently when the browser already granted permission and push is still on.
 */
export function usePushOptIn(userId: string, onHome: boolean) {
  const [info] = useState(browserPushInfo);
  const [asked, setAsked] = useState(loadAsked);
  const relevant = info.standalone && pushAvailability(info) === 'ready';
  const settings = useNotificationSettingsQuery(userId, relevant);
  const device = useDeviceEndpointQuery(relevant);
  const { enable } = useNotificationMutations(userId);

  const action =
    relevant && settings.data && device.isSuccess
      ? pushOptIn(info, {
          asked,
          notifyPush: settings.data.notifyPush,
          thisDevice: device.data !== null && settings.data.deviceEndpoints.includes(device.data),
        })
      : null;

  const resubscribe = action === 'resubscribe' && enable.isIdle;
  useEffect(() => {
    if (resubscribe) enable.mutate();
  }, [resubscribe, enable]);

  const close = () => {
    saveAsked();
    setAsked(true);
  };

  return {
    prompt: action === 'prompt' && onHome,
    turnOn: () => {
      close();
      enable.mutate();
    },
    notNow: close,
  };
}
