import { THEME_KEY, isThemeId, type ThemeId } from '../src/context/useTheme';

// The toolbar and the app's own ThemeProvider both choose the theme. These keep
// them on the same one, through the app's real mechanism: data-theme on <html>
// and the saved choice.
let currentTheme: ThemeId | undefined;

/** Applies the toolbar's theme, including to any ThemeProvider on the page. */
export function applyTheme(theme: ThemeId) {
  if (currentTheme === theme) return;
  currentTheme = theme;
  document.documentElement.dataset.theme = theme;
  // Read by a provider that mounts next.
  localStorage.setItem(THEME_KEY, theme);
  // Heard by the ones already mounted, after the render this is called from.
  queueMicrotask(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, newValue: theme }));
  });
}

/** Calls back when a story, not the toolbar, changes the theme. */
export function onThemeChosen(callback: (theme: ThemeId) => void) {
  new MutationObserver(() => {
    const { theme } = document.documentElement.dataset;
    if (!isThemeId(theme) || theme === currentTheme) return;
    applyTheme(theme);
    callback(theme);
  }).observe(document.documentElement, { attributeFilter: ['data-theme'] });
}
