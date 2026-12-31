import React, { useState } from 'react';
import { Bell } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './Card';
import Button from './Button';
import { canNotify } from '../utils/desktop-notification';
import { NotifySettings, loadNotifySettings, saveNotifySettings } from '../utils/notify-settings';
import { playSound, unlockSound } from '../utils/sound';
import { useTranslation } from 'react-i18next';

const NotificationSettings: React.FC = () => {
  const { t } = useTranslation();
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
          {t('notify.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-fg-muted">
        <p>
          {t('notify.text')}
        </p>
        {permission === null ? (
          <p>{t('notify.unsupported')}</p>
        ) : isOn ? (
          <div className="flex flex-wrap items-center gap-3">
            <span role="status" className="font-medium text-ok-fg">{t('notify.on')}</span>
            <Button variant="outline" size="sm" className="max-sm:min-h-11" onClick={() => change({ enabled: false })}>
              {t('notify.off')}
            </Button>
          </div>
        ) : (
          <>
            <Button onClick={notifyMe}>{t('notify.enable')}</Button>
            {permission === 'denied' && (
              <p role="alert" className="text-danger-fg">
                {t('notify.blocked')}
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
          {t('notify.sound')}
        </label>
        <p>
          {t('notify.ios')}
        </p>
      </CardContent>
    </Card>
  );
};

export default NotificationSettings;
