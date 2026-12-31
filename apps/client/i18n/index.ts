import dayjs from 'dayjs';
import 'dayjs/locale/de';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import relativeTime from 'dayjs/plugin/relativeTime';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import api from '../api/axios';
import de from '../locales/de.json';
import en from '../locales/en.json';

export const LANGUAGES = ['en', 'de'] as const;
export type Language = (typeof LANGUAGES)[number];

/** The account's choice, kept on this device for the pages without a login. */
const KEY = 'language';

const known = (value: unknown): value is Language => LANGUAGES.includes(value as Language);

const browserLanguage = (): Language =>
  (navigator.languages ?? [navigator.language]).map((entry) => entry.slice(0, 2).toLowerCase()).find(known) ?? 'en';

const stored = () => {
  const value = localStorage.getItem(KEY);
  return known(value) ? value : null;
};

/** Switches without a reload. Null follows the browser. */
export function chooseLanguage(language: Language | null | undefined) {
  if (known(language)) localStorage.setItem(KEY, language);
  else localStorage.removeItem(KEY);
  void i18n.changeLanguage(known(language) ? language : browserLanguage());
}

dayjs.extend(localizedFormat);
dayjs.extend(relativeTime);

i18n.on('languageChanged', (language) => {
  dayjs.locale(language);
  document.documentElement.lang = language;
  // The server writes emails in the language that is shown, unless the account says otherwise.
  api.defaults.headers.common['Accept-Language'] = language;
});

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, de: { translation: de } },
  lng: stored() ?? browserLanguage(),
  fallbackLng: 'en',
  // The texts are part of the app, so they are there before the first render.
  initAsync: false,
  // React escapes.
  interpolation: { escapeValue: false },
});

window.addEventListener('languagechange', () => {
  if (!stored()) void i18n.changeLanguage(browserLanguage());
});

export default i18n;
