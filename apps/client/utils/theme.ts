export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/** Per device: a phone and a desktop can differ. */
const KEY = 'theme';

export function loadTheme(): Theme {
  const stored = localStorage.getItem(KEY) as Theme;
  return THEMES.includes(stored) ? stored : 'system';
}

const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)');

function apply() {
  const theme = loadTheme();
  const dark = theme === 'dark' || (theme === 'system' && !!systemDark()?.matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1e293b' : '#ffffff');
}

export function saveTheme(theme: Theme) {
  localStorage.setItem(KEY, theme);
  apply();
}

/** Once, before the first render. Follows the system and other tabs from then on. */
export function initTheme() {
  apply();
  systemDark()?.addEventListener('change', apply);
  window.addEventListener('storage', apply);
}
