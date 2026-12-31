/** Kept per device, not in the account. */
export interface NotifySettings {
  enabled: boolean;
  sound: boolean;
}

const KEY = 'minutemail.notifications';

export function loadNotifySettings(): NotifySettings {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { enabled: stored?.enabled === true, sound: stored?.sound === true };
  } catch {
    return { enabled: false, sound: false };
  }
}

export function saveNotifySettings(settings: NotifySettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage is blocked: the choice lasts until the page is left.
  }
}
