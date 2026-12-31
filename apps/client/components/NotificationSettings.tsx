import React, { useState } from 'react';
import { Bell } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './Card';
import Button from './Button';
import { canNotify } from '../utils/desktop-notification';
import { NotifySettings, loadNotifySettings, saveNotifySettings } from '../utils/notify-settings';
import { playSound, unlockSound } from '../utils/sound';

const NotificationSettings: React.FC = () => {
  const [settings, setSettings] = useState(loadNotifySettings);
  const [permission, setPermission] = useState(() => (canNotify() ? Notification.permission : null));

  const change = (next: Partial<NotifySettings>) => {
    const updated = { ...settings, ...next };
    setSettings(updated);
    saveNotifySettings(updated);
  };

  // Only a click asks for permission.
  const notifyMe = async () => {
    const answer = await Notification.requestPermission();
    setPermission(answer);
    if (answer === 'granted') change({ enabled: true });
  };

  const isOn = settings.enabled && permission === 'granted';

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center">
          <Bell className="mr-2 h-5 w-5 shrink-0" aria-hidden />
          Notifications
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-slate-600">
        <p>
          A desktop notification for a new email while MinuteMail is in a background tab. It names the sender and
          the subject, but never a code.
        </p>
        {permission === null ? (
          <p>This browser cannot show notifications here.</p>
        ) : isOn ? (
          <div className="flex flex-wrap items-center gap-3">
            <span role="status" className="font-medium text-green-700">Notifications are on</span>
            <Button variant="outline" size="sm" className="max-sm:min-h-11" onClick={() => change({ enabled: false })}>
              Turn off
            </Button>
          </div>
        ) : (
          <>
            <Button onClick={notifyMe}>Notify me</Button>
            {permission === 'denied' && (
              <p role="alert" className="text-red-700">
                Notifications are blocked. Allow them for this site in the settings of your browser.
              </p>
            )}
          </>
        )}
        <label className="flex items-center gap-2 min-h-11">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={settings.sound}
            onChange={(event) => {
              change({ sound: event.target.checked });
              if (!event.target.checked) return;
              unlockSound();
              // Once, to hear what was switched on.
              setTimeout(playSound, 100);
            }}
          />
          Play a sound for new emails
        </label>
        <p>
          On iPhone and iPad, notifications only work if MinuteMail is added to the home screen, and only while the
          app is still running: a closed or suspended app gets none. These settings apply to this device only.
        </p>
      </CardContent>
    </Card>
  );
};

export default NotificationSettings;
