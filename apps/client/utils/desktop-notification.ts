export const canNotify = () => typeof Notification !== 'undefined' && window.isSecureContext !== false;

/** The message a click in a notification of the service worker sends to a tab. */
export const OPEN_MESSAGE = 'open-email';

export async function showNotification(
  { title, body }: { title: string; body: string },
  tag: string,
  path: string,
  onClick: () => void,
) {
  // The same tag replaces a notification instead of adding one.
  const options = { body, tag, icon: '/icon-192.png' };
  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      onClick();
      notification.close();
    };
  } catch {
    // Phones only allow notifications of a service worker.
    try {
      await navigator.serviceWorker.register('/sw.js');
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(title, { ...options, data: { path } });
    } catch (error) {
      console.error('Could not show a notification', error);
    }
  }
}
