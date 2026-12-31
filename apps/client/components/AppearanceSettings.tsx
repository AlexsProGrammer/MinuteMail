import React, { useState } from 'react';
import { Languages } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { Language, LANGUAGES, chooseLanguage } from '../i18n';
import { errorMessage } from '../utils/errors';
import { loadTheme, saveTheme, Theme, THEMES } from '../utils/theme';
import { Card, CardContent, CardHeader, CardTitle } from './Card';

/** Each language by its own name, so that it is found in any other one. */
const NAMES: Record<Language, string> = { en: 'English', de: 'Deutsch' };
const field = 'rounded-md border border-line-strong bg-surface px-2 py-1 text-fg-soft';

const AppearanceSettings: React.FC = () => {
  const { t } = useTranslation();
  const { user, refreshUser } = useAuth();
  const [theme, setTheme] = useState(loadTheme);

  const changeLanguage = async (language: Language | null) => {
    try {
      await api.patch('/settings/preferences', { language });
      chooseLanguage(language);
      await refreshUser();
    } catch (error) {
      toast.error(errorMessage(error, t('appearance.languageFailed')));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center">
          <Languages className="mr-2 h-5 w-5 shrink-0" aria-hidden />
          {t('appearance.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-fg-muted">
        <label className="flex flex-wrap items-center justify-between gap-2">
          {t('appearance.language')}
          <select
            className={field}
            value={user?.language ?? ''}
            onChange={(event) => void changeLanguage((event.target.value || null) as Language | null)}
          >
            <option value="">{t('appearance.languageAuto')}</option>
            {LANGUAGES.map((language) => (
              <option key={language} value={language}>
                {NAMES[language]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-wrap items-center justify-between gap-2">
          {t('appearance.theme')}
          <select
            className={field}
            value={theme}
            onChange={(event) => {
              const next = event.target.value as Theme;
              saveTheme(next);
              setTheme(next);
            }}
          >
            {THEMES.map((option) => (
              <option key={option} value={option}>
                {t(`appearance.${option}`)}
              </option>
            ))}
          </select>
        </label>
        <p>{t('appearance.themeHint')}</p>
      </CardContent>
    </Card>
  );
};

export default AppearanceSettings;
